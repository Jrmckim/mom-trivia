// What a question needs from Mom, what the players see, and how answers score.
//
// Question shapes (kept in the secret part of the game, never sent to phones early):
//   { id, type: 'mc',     prompt, prep: 'write' }                  Mom types the truth + 3 fakes
//   { id, type: 'mc',     prompt, prep: 'pick', options: [...] }   Mom picks the true option
//   { id, type: 'mc',     prompt, options: [...], answer: 2 }      fixed answer (e.g. real vs AI photo)
//   { id, type: 'rank',   prompt, items: [...], top, bottom }      Mom puts the items in order
//   { id, type: 'number', prompt, unit, format }                   Mom gives a number, closest wins
//   { id, type: 'short',  prompt }                                 Mom picks her favourite live
// An option is a string or { text, image }. Optional on any question: time (seconds),
// prepPrompt (how the question is worded to Mom), prepHint.

import { clamp, shuffleSeeded, fmtNum } from './util.js';

export const DEFAULT_TIME = { mc: 20, rank: 45, number: 30, short: 60 };
export const TYPE_LABEL = {
  mc: 'Multiple choice',
  rank: 'Put them in order',
  number: 'Closest guess wins',
  short: 'Mom picks the best answer',
};

// Years and similar read wrong with a thousands comma: set format: 'year' on the question.
export const fmtFor = (q) => (n) => (q.format === 'year' ? String(n) : fmtNum(n));

export const normOpt = (o) => (typeof o === 'string' ? { text: o } : { text: o.text || '', image: o.image || '' });

export function needsPrep(q) {
  if (q.type === 'mc') return q.prep === 'write' || q.prep === 'pick';
  if (q.type === 'rank') return true;
  if (q.type === 'number') return q.answer === undefined;
  return false;
}

export function prepValid(q, p) {
  if (!needsPrep(q)) return true;
  if (!p) return false;
  if (q.type === 'mc' && q.prep === 'write') {
    const all = [p.truth, ...(p.decoys || [])].map((s) => (s || '').trim().toLowerCase());
    return all.length === 4 && all.every(Boolean) && new Set(all).size === 4;
  }
  if (q.type === 'mc') return Number.isInteger(p.correct) && p.correct >= 0 && p.correct < q.options.length;
  if (q.type === 'rank') {
    return Array.isArray(p.order) && p.order.length === q.items.length && new Set(p.order).size === q.items.length;
  }
  if (q.type === 'number') return typeof p.value === 'number' && Number.isFinite(p.value);
  return true;
}

// The right answer for a question, or null if Mom hasn't given it yet.
export function truthOf(q, prep) {
  const p = prep?.[q.id];
  if (!prepValid(q, p)) return null;
  if (q.type === 'mc') {
    if (q.prep === 'write') return { options: [p.truth, ...p.decoys].map((s) => ({ text: s.trim() })), correct: 0 };
    return { options: q.options.map(normOpt), correct: q.prep === 'pick' ? p.correct : q.answer };
  }
  if (q.type === 'rank') return { order: p.order };
  if (q.type === 'number') return { value: q.answer !== undefined ? q.answer : p.value };
  return {};
}

export const playable = (questions, prep) => questions.filter((q) => truthOf(q, prep));

// Mom's answer in words, for her review screen and her view during the game.
export function truthText(q, prep) {
  const t = truthOf(q, prep);
  if (!t) return '';
  if (q.type === 'mc') return t.options[t.correct].text || 'Photo ' + (t.correct + 1);
  if (q.type === 'rank') return t.order.map((k) => q.items[k]).join(', then ');
  if (q.type === 'number') return fmtFor(q)(t.value) + (q.unit ? ' ' + q.unit : '');
  return '';
}

// What gets published to every phone when the question starts. No answers in here.
export function publicQuestion(q, prep, seed) {
  const t = truthOf(q, prep);
  const pub = { id: q.id, type: q.type, prompt: q.prompt, time: q.time || DEFAULT_TIME[q.type] };
  if (q.type === 'mc') {
    const opts = t.options.map((o, k) => ({ k, ...o }));
    pub.options = q.keepOrder ? opts : shuffleSeeded(opts, seed + q.id);
  }
  if (q.type === 'rank') {
    let items = q.items.map((text, k) => ({ k, text }));
    let tries = 0;
    do {
      items = shuffleSeeded(items, seed + q.id + tries++);
    } while (tries < 5 && items.every((it, i) => it.k === t.order[i]));
    pub.items = items;
    pub.top = q.top || 'Most';
    pub.bottom = q.bottom || 'Least';
  }
  if (q.type === 'number') {
    pub.unit = q.unit || '';
    if (q.format) pub.format = q.format;
  }
  if (q.type === 'short') pub.max = q.max || 90;
  return pub;
}

// Short answers in a stable anonymous order. `k` is what Mom picks.
export function shortList(answers, seed) {
  const clean = answers
    .filter((a) => typeof a.value === 'string' && a.value.trim())
    .map((a) => ({ pid: a.pid, text: a.value.trim() }));
  return shuffleSeeded(clean.sort((a, b) => a.pid.localeCompare(b.pid)), String(seed)).map((a, k) => ({ ...a, k }));
}

// How far apart two orderings are, 0 (reversed) to 1 (identical).
export function rankCloseness(truth, guess) {
  const n = truth.length;
  if (!Array.isArray(guess) || guess.length !== n) return 0;
  let dist = 0;
  truth.forEach((k, i) => {
    const j = guess.indexOf(k);
    dist += j < 0 ? n : Math.abs(i - j);
  });
  const max = Math.floor((n * n) / 2);
  return max ? clamp(1 - dist / max, 0, 1) : 1;
}

const NUMBER_TIERS = [1000, 750, 500, 300, 200];

// Scores one finished question. Returns { reveal, results } where results[pid] = { points, ok, tag }.
export function scoreQuestion({ q, pub, prep, answers, players, startsAt, endsAt, pick }) {
  const t = truthOf(q, prep);
  const mine = answers.filter((a) => a.qid === q.id && a.pid !== 'mom');
  const results = {};
  players.forEach((p) => (results[p.id] = { points: 0, ok: false, tag: 'No answer' }));
  let reveal = {};

  if (q.type === 'mc') {
    const picks = {};
    mine.forEach((a) => {
      picks[a.pid] = a.value;
      const ok = a.value === t.correct;
      const speed = clamp((endsAt - a.at) / (endsAt - startsAt), 0, 1);
      results[a.pid] = { points: ok ? 600 + Math.round(400 * speed) : 0, ok, tag: ok ? 'Correct' : 'Wrong' };
    });
    reveal = { correct: t.correct, picks };
  }

  if (q.type === 'rank') {
    const guesses = {};
    mine.forEach((a) => {
      guesses[a.pid] = a.value;
      const c = rankCloseness(t.order, a.value);
      results[a.pid] = { points: Math.round(1000 * c), ok: c === 1, tag: c === 1 ? 'Perfect order' : Math.round(c * 100) + '% match' };
    });
    reveal = { order: t.order, guesses };
  }

  if (q.type === 'number') {
    const guesses = {};
    const rows = mine
      .filter((a) => typeof a.value === 'number' && Number.isFinite(a.value))
      .map((a) => ({ pid: a.pid, value: a.value, dist: Math.abs(a.value - t.value) }))
      .sort((a, b) => a.dist - b.dist);
    let tier = -1;
    let prev = null;
    rows.forEach((r) => {
      if (r.dist !== prev) tier++;
      prev = r.dist;
      guesses[r.pid] = r.value;
      results[r.pid] = {
        points: NUMBER_TIERS[tier] || 100,
        ok: tier === 0,
        tag: r.dist === 0 ? 'Exactly right' : 'Off by ' + fmtNum(r.dist),
      };
    });
    reveal = { value: t.value, guesses };
  }

  if (q.type === 'short') {
    const list = shortList(mine, startsAt);
    const won = list.find((a) => a.k === pick);
    list.forEach((a) => (results[a.pid] = { points: 0, ok: false, tag: 'Not this time' }));
    if (won) results[won.pid] = { points: 1000, ok: true, tag: "Mom's pick" };
    reveal = { winner: won ? won.pid : null, pick: won ? won.k : null, answers: list };
  }

  return { reveal, results, pub };
}
