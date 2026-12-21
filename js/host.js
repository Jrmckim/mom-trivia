// The TV. This screen runs the game: it starts questions, closes them, scores them and moves on.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { useGame, useNow, QR, Edge, Chip, Confetti, Notice, SHAPES, LETTERS } from './ui.js';
import { playable, publicQuestion, scoreQuestion, shortList, needsPrep, prepValid, fmtFor, TYPE_LABEL } from './questions.js';
import { rankPlayers, plural, clamp } from './util.js';

const INTRO_MS = 4000; // time to read the question before answering opens
const SCORES_EVERY = 3; // show the leaderboard after every third question

export function Host({ store, code, hostKey, joinUrl }) {
  const { game, players, loaded } = useGame(store, code);
  const now = useNow(store, 200);
  const [secret, setSecret] = useState(null);
  const [denied, setDenied] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [menu, setMenu] = useState(false);
  const state = game?.state || { phase: 'lobby' };
  const live = useRef({});
  live.current = { state, players, secret, now };
  const busy = useRef(false);
  const doneKey = useRef('');
  const stateKey = `${state.phase}:${state.qi}:${state.startsAt}`;

  const loadSecret = async () => {
    const s = await store.load(code, hostKey);
    if (!s || s.role !== 'host') {
      setDenied(true);
      return null;
    }
    setSecret(s);
    return s;
  };

  // Keep an eye on Mom's progress while everyone is in the lobby.
  useEffect(() => {
    loadSecret().catch(() => {});
    const t = setInterval(() => live.current.state.phase === 'lobby' && loadSecret().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, []);

  // Collect answers while a question is open or Mom is judging.
  useEffect(() => {
    if (state.phase !== 'question' && state.phase !== 'judging') return;
    let dead = false;
    const pull = async () => {
      try {
        const all = await store.answers(code, hostKey);
        if (!dead) setAnswers(all);
      } catch {
        /* retry on the next tick */
      }
    };
    pull();
    const t = setInterval(pull, 700);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [state.phase, state.startsAt]);

  useEffect(() => {
    doneKey.current = '';
  }, [stateKey]);

  // Run one transition at a time, and never the same one twice (that would double the points).
  const step = async (fn) => {
    if (busy.current || doneKey.current === stateKey) return;
    busy.current = true;
    try {
      await fn();
      doneKey.current = stateKey;
    } catch (e) {
      console.error(e);
    } finally {
      busy.current = false;
    }
  };

  const startQuestion = async (i, scores) => {
    const s = i === 0 ? (await loadSecret()) || live.current.secret : live.current.secret;
    const qs = playable(s.questions, s.prep);
    if (!qs[i]) return;
    const t0 = store.now();
    const q = publicQuestion(qs[i], s.prep, String(t0));
    await store.setState(code, hostKey, {
      phase: 'question',
      qi: i,
      total: qs.length,
      q,
      startsAt: t0 + INTRO_MS,
      endsAt: t0 + INTRO_MS + q.time * 1000,
      scores: scores || {},
    });
  };

  const reveal = async (all, pick) => {
    const { state, players, secret } = live.current;
    const q = playable(secret.questions, secret.prep)[state.qi];
    const { reveal, results } = scoreQuestion({ q, prep: secret.prep, answers: all, players, startsAt: state.startsAt, endsAt: state.endsAt, pick });
    const scores = { ...(state.scores || {}) };
    Object.entries(results).forEach(([pid, r]) => (scores[pid] = (scores[pid] || 0) + r.points));
    const { shortAnswers, ...rest } = state;
    await store.setState(code, hostKey, { ...rest, phase: 'reveal', reveal, results, scores });
  };

  const lock = () =>
    step(async () => {
      const all = await store.answers(code, hostKey);
      setAnswers(all);
      const { state } = live.current;
      if (state.q.type === 'short') {
        const list = shortList(all.filter((a) => a.qid === state.q.id && a.pid !== 'mom'), state.startsAt);
        if (list.length) {
          await store.setState(code, hostKey, { ...state, phase: 'judging', shortAnswers: list.map(({ k, text }) => ({ k, text })) });
          return;
        }
      }
      await reveal(all, null);
    });

  const judge = (pick) => step(async () => reveal(await store.answers(code, hostKey), pick));

  const next = () =>
    step(async () => {
      const { state } = live.current;
      if (state.phase === 'lobby') return startQuestion(0, {});
      if (state.phase === 'scores') return startQuestion(state.qi + 1, state.scores);
      if (state.phase === 'reveal') {
        if (state.qi >= state.total - 1) return store.setState(code, hostKey, { phase: 'final', total: state.total, scores: state.scores });
        if ((state.qi + 1) % SCORES_EVERY === 0) return store.setState(code, hostKey, { phase: 'scores', qi: state.qi, total: state.total, scores: state.scores });
        return startQuestion(state.qi + 1, state.scores);
      }
    });

  const reset = async (wipePrep) => {
    const msg = wipePrep
      ? "Reset everything? This clears the players, the scores AND Mom's answers."
      : "Reset the game? This clears the players and scores. Mom's answers are kept.";
    if (!confirm(msg)) return;
    setMenu(false);
    await store.reset(code, hostKey, wipePrep);
    setAnswers([]);
    loadSecret().catch(() => {});
  };

  // Close the question when time runs out or everyone is in; reveal as soon as Mom picks.
  useEffect(() => {
    if (!secret) return;
    if (state.phase === 'question') {
      const mine = answers.filter((a) => a.qid === state.q.id && a.pid !== 'mom');
      const allIn = players.length > 0 && players.every((p) => mine.some((a) => a.pid === p.id));
      if (now >= state.endsAt + 500 || (allIn && now >= state.startsAt)) lock();
    }
    if (state.phase === 'judging') {
      const pick = answers.find((a) => a.qid === state.q.id && a.pid === 'mom');
      if (pick) judge(pick.value);
    }
  }, [now, answers, state.phase, secret]);

  const needs = secret ? secret.questions.filter(needsPrep) : [];
  const prepDone = secret ? needs.filter((q) => prepValid(q, secret.prep[q.id])).length : 0;
  const momReady = !!secret && prepDone === needs.length && (needs.length === 0 || !!secret.prep._done);

  const primary = (() => {
    if (state.phase === 'lobby') {
      if (!players.length) return null;
      if (momReady) return { label: 'Start the game', run: next };
      if (prepDone > 0) return { label: 'Start without waiting for Mom', run: () => confirm('Mom has not finished. Questions she has not answered will be skipped. Start anyway?') && next() };
      return null;
    }
    if (state.phase === 'question') return now >= state.startsAt ? { label: 'Close this question now', run: lock } : null;
    if (state.phase === 'reveal') {
      const last = state.qi >= state.total - 1;
      return { label: last ? 'Show the final results' : (state.qi + 1) % SCORES_EVERY === 0 ? 'Show the scores' : 'Next question', run: next };
    }
    if (state.phase === 'scores') return { label: 'Next question', run: next };
    if (state.phase === 'final') return { label: 'Play again', run: () => reset(false), clickOnly: true };
    return null;
  })();
  live.current.primary = primary;

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!live.current.primary?.clickOnly) live.current.primary?.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (denied) return html`<${Notice} title="This TV link isn't right">Open the host link again. It ends in a long key after “host=”.<//>`;
  if (!loaded || !secret) return html`<${Notice} title="Setting up the TV">One moment.<//>`;
  if (!game) return html`<${Notice} title="No game found">There is no game called “${code}”.<//>`;

  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const answeredNow = state.q ? answers.filter((a) => a.qid === state.q.id && a.pid !== 'mom').length : 0;
  const view = { state, players, byId, now, game, joinUrl };

  return html`
    <div class=${'tv phase-' + state.phase}>
      <${Edge} />
      ${state.phase === 'lobby' && html`<${Lobby} ...${view} needs=${needs.length} prepDone=${prepDone} momReady=${momReady} onKick=${(pid) => store.kick(code, hostKey, pid)} />`}
      ${state.phase === 'question' && html`<${Question} ...${view} answered=${answeredNow} />`}
      ${state.phase === 'judging' && html`<${Judging} ...${view} onPick=${judge} />`}
      ${state.phase === 'reveal' && html`<${Reveal} ...${view} />`}
      ${state.phase === 'scores' && html`<${Scores} ...${view} />`}
      ${state.phase === 'final' && html`<${Final} ...${view} />`}
      <${Edge} flip />
      <div class="tv-controls">
        ${primary && html`<button class="btn tv-primary" onClick=${primary.run}>${primary.label}</button>`}
        <button class="btn-ghost" onClick=${() => setMenu(!menu)} aria-expanded=${menu}>Options</button>
        ${menu &&
        html`
          <div class="tv-menu">
            <button onClick=${() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(), setMenu(false))}>Full screen on or off</button>
            <button onClick=${() => reset(false)}>Reset the game, keep Mom's answers</button>
            <button onClick=${() => reset(true)}>Reset everything</button>
          </div>
        `}
      </div>
    </div>
  `;
}

function Lobby({ game, players, joinUrl, needs, prepDone, momReady, onKick }) {
  const shown = joinUrl.replace(/^https?:\/\//, '');
  return html`
    <main class="lobby">
      <header class="lobby-head">
        <h1 class="wordmark">${game.title}</h1>
        ${game.meta?.tagline && html`<p class="tagline">${game.meta.tagline}</p>`}
      </header>
      <section class="lobby-join">
        <${QR} text=${joinUrl} label="Scan to join the game" />
        <div>
          <p class="join-how">Point your phone camera here to join</p>
          <p class="join-url">${shown}</p>
        </div>
      </section>
      <section class="lobby-players">
        <h2>${players.length ? `${players.length} ${plural(players.length, 'player')} in` : 'Nobody has joined yet'}</h2>
        <div class="chips">
          ${players.map((p) => html`<button key=${p.id} class="chip-btn" title="Remove this player" onClick=${() => confirm(`Remove ${p.name}?`) && onKick(p.id)}><${Chip} player=${p} /></button>`)}
        </div>
        <p class="lobby-status">
          ${momReady ? "Mom's answers are sealed. Ready when you are." : needs ? `Waiting for Mom. She has answered ${prepDone} of ${needs}.` : ''}
        </p>
      </section>
    </main>
  `;
}

function Timer({ state, now }) {
  const left = clamp((state.endsAt - now) / 1000, 0, state.q.time);
  const frac = clamp((state.endsAt - now) / (state.endsAt - state.startsAt), 0, 1);
  return html`
    <div class=${'timer' + (left <= 5 ? ' is-low' : '')}>
      <div class="timer-track"><div class="timer-fill" style=${`transform:scaleX(${frac})`}></div></div>
      <span class="timer-num">${Math.ceil(left)}</span>
    </div>
  `;
}

const QHead = ({ state }) => html`
  <header class="q-head">
    <p class="q-meta">Question ${state.qi + 1} of ${state.total}<span class="q-type">${TYPE_LABEL[state.q.type]}</span></p>
    <h1 class="q-prompt">${state.q.prompt}</h1>
  </header>
`;

function OptionTiles({ options, correct, picks, byId }) {
  const revealed = correct !== undefined;
  const photos = options.some((o) => o.image);
  return html`
    <div class=${'opts' + (photos ? ' opts-photos' : '') + (options.length === 2 ? ' opts-two' : '')}>
      ${options.map((o, i) => {
        const who = revealed ? Object.entries(picks || {}).filter(([, k]) => k === o.k) : [];
        return html`
          <div key=${o.k} class=${`opt opt-${i}` + (revealed ? (o.k === correct ? ' is-right' : ' is-wrong') : '')}>
            <span class="opt-shape">${SHAPES[i]}${photos ? ' ' + LETTERS[i] : ''}</span>
            ${o.image ? html`<img class="opt-img" src=${o.image} alt=${o.text || 'Photo ' + (i + 1)} />` : null}
            ${o.text ? html`<span class="opt-text">${o.text}</span>` : null}
            ${revealed && html`<span class="opt-who">${who.map(([pid]) => html`<span key=${pid} title=${byId[pid]?.name}>${byId[pid]?.emoji || '🙂'}</span>`)}</span>`}
          </div>
        `;
      })}
    </div>
  `;
}

function Question({ state, players, now, answered }) {
  const q = state.q;
  const intro = now < state.startsAt;
  return html`
    <main class=${'question' + (intro ? ' is-intro' : '')}>
      <${QHead} state=${state} />
      ${intro
        ? html`<div class="q-ready"><span class="q-ready-num">${Math.ceil((state.startsAt - now) / 1000)}</span><span>Phones ready</span></div>`
        : html`
            <div class="q-body">
              ${q.type === 'mc' && html`<${OptionTiles} options=${q.options} />`}
              ${q.type === 'rank' &&
              html`
                <div class="rank-tv">
                  <p class="rank-ends">Order them from “${q.top}” to “${q.bottom}”</p>
                  <div class="rank-tv-items">${q.items.map((it) => html`<span key=${it.k} class="rank-tv-item">${it.text}</span>`)}</div>
                </div>
              `}
              ${q.type === 'number' && html`<p class="q-hint">Type your best guess. The closest one wins.</p>`}
              ${q.type === 'short' && html`<p class="q-hint">Type your answer. Mom picks her favourite, and she won't know who wrote what.</p>`}
            </div>
            <footer class="q-foot">
              <${Timer} state=${state} now=${now} />
              <p class="q-answered">${answered} of ${players.length} answered</p>
            </footer>
          `}
    </main>
  `;
}

function Judging({ state, onPick }) {
  const list = state.shortAnswers || [];
  return html`
    <main class="judging">
      <${QHead} state=${state} />
      <div class=${'cards' + (list.length > 6 ? ' cards-dense' : '')}>
        ${list.map((a) => html`<button key=${a.k} class="card" title="Pick this one for Mom" onClick=${() => confirm('Pick this answer for Mom?') && onPick(a.k)}>${a.text}</button>`)}
      </div>
      <p class="judging-note">Mom is choosing her favourite on her phone.</p>
    </main>
  `;
}

function RoundList({ state, players }) {
  const rows = players
    .map((p) => ({ ...p, r: state.results?.[p.id] || { points: 0, tag: 'No answer' } }))
    .sort((a, b) => b.r.points - a.r.points || a.name.localeCompare(b.name));
  return html`
    <ol class="round">
      ${rows.map(
        (p) => html`
          <li key=${p.id} class=${p.r.points ? 'is-scoring' : ''}>
            <${Chip} player=${p} />
            <span class="round-tag">${p.r.tag}</span>
            <span class="round-pts">${p.r.points ? '+' + p.r.points : '0'}</span>
          </li>
        `
      )}
    </ol>
  `;
}

function Reveal({ state, players, byId }) {
  const q = state.q;
  const rv = state.reveal || {};
  return html`
    <main class="reveal">
      <${QHead} state=${state} />
      <div class="reveal-cols">
        <section class="reveal-answer">
          ${q.type === 'mc' && html`<${OptionTiles} options=${q.options} correct=${rv.correct} picks=${rv.picks} byId=${byId} />`}
          ${q.type === 'rank' &&
          html`
            <p class="reveal-label">Mom's order</p>
            <ol class="reveal-order">
              ${rv.order.map((k, i) => html`<li key=${k}><span class="reveal-order-num">${i + 1}</span>${q.items.find((it) => it.k === k)?.text}</li>`)}
            </ol>
          `}
          ${q.type === 'number' &&
          html`
            <p class="reveal-label">Mom says</p>
            <p class="reveal-number">${fmtFor(q)(rv.value)}<span>${q.unit}</span></p>
            <div class="reveal-guesses">
              ${Object.entries(rv.guesses || {}).map(([pid, v]) => html`<${Chip} key=${pid} player=${byId[pid]}><b>${fmtFor(q)(v)}</b><//>`)}
            </div>
          `}
          ${q.type === 'short' &&
          html`
            ${rv.winner
              ? html`
                  <p class="reveal-label">Mom's favourite</p>
                  <blockquote class="reveal-quote">${rv.answers.find((a) => a.pid === rv.winner)?.text}</blockquote>
                  <p class="reveal-by">written by <${Chip} player=${byId[rv.winner]} /></p>
                `
              : html`<p class="reveal-label">Nobody answered this one.</p>`}
            <ul class="reveal-others">
              ${(rv.answers || []).filter((a) => a.pid !== rv.winner).map((a) => html`<li key=${a.k}>“${a.text}” <span>${byId[a.pid]?.emoji} ${byId[a.pid]?.name}</span></li>`)}
            </ul>
          `}
        </section>
        <aside class="reveal-round">
          <${RoundList} state=${state} players=${players} />
        </aside>
      </div>
    </main>
  `;
}

function Board({ players, scores }) {
  const rows = rankPlayers(players, scores);
  const top = Math.max(1, ...rows.map((r) => r.score));
  return html`
    <ol class=${'board' + (rows.length > 7 ? ' board-dense' : '')}>
      ${rows.map(
        (r) => html`
          <li key=${r.id} class=${r.place === 1 ? 'is-lead' : ''}>
            <span class="board-place">${r.place}</span>
            <span class="board-name">${r.emoji} ${r.name}</span>
            <span class="board-bar"><i style=${`transform:scaleX(${r.score / top})`}></i></span>
            <span class="board-score">${r.score.toLocaleString()}</span>
          </li>
        `
      )}
    </ol>
  `;
}

const Scores = ({ state, players }) => html`
  <main class="scores">
    <header class="q-head">
      <p class="q-meta">After ${state.qi + 1} of ${state.total} questions</p>
      <h1 class="q-prompt">Who knows Mom best so far</h1>
    </header>
    <${Board} players=${players} scores=${state.scores} />
  </main>
`;

function Final({ state, players, game }) {
  const rows = rankPlayers(players, state.scores);
  const winners = rows.filter((r) => r.place === 1);
  return html`
    <main class="final">
      <${Confetti} />
      <header class="final-head">
        <p class="final-kicker">${winners.length > 1 ? 'It is a tie. They know Mom best' : 'Knows Mom best'}</p>
        <h1 class="final-winner">${winners.map((w) => `${w.emoji} ${w.name}`).join(' and ') || 'Nobody played'}</h1>
      </header>
      <${Board} players=${players} scores=${state.scores} />
      ${game.meta?.closing && html`<p class="final-closing">${game.meta.closing}</p>`}
    </main>
  `;
}
