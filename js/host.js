// The TV. This screen runs the game: it starts questions, closes them, scores them and moves on.
// Nobody needs to touch it. Santhi moves the game on from her phone, and this screen follows.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { useGame, useNow, QR, Edge, Chip, Avatar, Who, Confetti, Notice, SHAPES, LETTERS } from './ui.js';
import { playable, publicQuestion, scoreQuestion, shortList, needsPrep, prepValid, fmtFor, TYPE_LABEL, cardsShown, secretShown, liveOrder, stateKeyOf, finalShown } from './questions.js';
import { rankPlayers, plural, clamp, ordinal } from './util.js';

const INTRO_MS = 4000; // time to read the question before answering opens
const SPOT_MS = 2800; // a question with four photos first shows each one on its own, large, for this long
const fourPhotos = (q) => q.type === 'mc' && q.options.length > 2 && q.options.some((o) => o.image);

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
  const stateKey = stateKeyOf(state);

  const loadSecret = async () => {
    const s = await store.load(code, hostKey);
    if (!s || s.role !== 'host') {
      setDenied(true);
      return null;
    }
    setSecret(s);
    return s;
  };

  // Keep an eye on Santhi's progress while everyone is in the lobby.
  useEffect(() => {
    loadSecret().catch(() => {});
    const t = setInterval(() => live.current.state.phase === 'lobby' && loadSecret().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, []);

  // Collect answers the whole time. Santhi's taps on her phone arrive the same way.
  useEffect(() => {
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
    const q = publicQuestion(qs[i], s.prep, String(t0), live.current.players);
    const introMs = INTRO_MS + (fourPhotos(q) ? q.options.length * SPOT_MS : 0);
    await store.setState(code, hostKey, {
      phase: 'question',
      qi: i,
      total: qs.length,
      q,
      introMs,
      startsAt: t0 + introMs,
      endsAt: t0 + introMs + q.time * 1000,
      scores: scores || {},
    });
  };

  const reveal = async (all, pick) => {
    const { state, players, secret } = live.current;
    const q = playable(secret.questions, secret.prep)[state.qi];
    const { reveal, results } = scoreQuestion({ q, pub: state.q, prep: secret.prep, answers: all, players, startsAt: state.startsAt, endsAt: state.endsAt, pick });
    const scores = { ...(state.scores || {}) };
    Object.entries(results).forEach(([pid, r]) => (scores[pid] = (scores[pid] || 0) + r.points));
    const { judgingAt, ...rest } = state;
    // The surprise round times its reveal from this moment: first the twist, then the answers.
    await store.setState(code, hostKey, { ...rest, phase: 'reveal', reveal, results, scores, ...(reveal.secret ? { revealAt: store.now() } : {}) });
  };

  const lock = () =>
    step(async () => {
      const all = await store.answers(code, hostKey);
      setAnswers(all);
      const { state } = live.current;
      // The surprise round has no favourite to pick: straight to the reveal.
      if (state.q.secret) return reveal(all, null);
      if (state.q.type === 'short') {
        const list = shortList(all.filter((a) => a.qid === state.q.id && a.pid !== 'mom'), state.startsAt);
        if (list.length) {
          await store.setState(code, hostKey, { ...state, phase: 'judging', judgingAt: store.now(), shortAnswers: list.map(({ k, text }) => ({ k, text })) });
          return;
        }
      }
      if (state.q.self) {
        // Santhi ranks the players on her phone while they guess. Nothing is shown until she is done.
        const hers = all.find((a) => a.qid === state.q.id && a.pid === 'mom');
        if (liveOrder(state.q, hers?.value)) return reveal(all, hers.value);
        await store.setState(code, hostKey, { ...state, phase: 'judging', judgingAt: store.now() });
        return;
      }
      await reveal(all, null);
    });

  const judge = (pick) => step(async () => reveal(await store.answers(code, hostKey), pick));

  const next = () =>
    step(async () => {
      const { state } = live.current;
      if (state.phase === 'lobby') return startQuestion(0, {});
      if (state.phase === 'reveal') {
        // The scores stay hidden all game. `at` starts the slow reveal on the last screen.
        if (state.qi >= state.total - 1) return store.setState(code, hostKey, { phase: 'final', total: state.total, scores: state.scores, at: store.now() });
        return startQuestion(state.qi + 1, state.scores);
      }
    });

  // Removing a player also notes their id in the lobby state. Their phone reads that and goes back
  // to the join screen; without it the phone would rejoin by itself, as it does after a reset.
  const kick = async (pid) => {
    const { state } = live.current;
    if (state.phase === 'lobby') await store.setState(code, hostKey, { ...state, removed: [...(state.removed || []), pid].slice(-40) });
    await store.kick(code, hostKey, pid);
  };

  const reset = async (wipePrep) => {
    const msg = wipePrep
      ? "Reset everything? This clears the players, the scores AND Santhi's answers."
      : "Reset the game? This clears the players and scores. Santhi's answers are kept.";
    if (!confirm(msg)) return;
    setMenu(false);
    await store.reset(code, hostKey, wipePrep);
    setAnswers([]);
    loadSecret().catch(() => {});
  };

  // Close the question when time runs out or everyone is in; reveal as soon as Santhi picks.
  useEffect(() => {
    if (!secret) return;
    if (state.phase === 'question') {
      const mine = answers.filter((a) => a.qid === state.q.id && a.pid !== 'mom');
      const allIn = players.length > 0 && askedOf(state.q, players).every((p) => mine.some((a) => a.pid === p.id));
      if (now >= state.endsAt + 500 || (allIn && now >= state.startsAt)) lock();
    }
    if (state.phase === 'judging') {
      const pick = answers.find((a) => a.qid === state.q.id && a.pid === 'mom');
      if (pick && (!state.q.self || liveOrder(state.q, pick.value))) judge(pick.value);
    }
  }, [now, answers, state.phase, secret]);

  const needs = secret ? secret.questions.filter(needsPrep) : [];
  const prepDone = secret ? needs.filter((q) => prepValid(q, secret.prep[q.id], secret.prep)).length : 0;
  const momReady = !!secret && prepDone === needs.length && (needs.length === 0 || !!secret.prep._done);

  // The one thing that moves the game on at each moment. Santhi's phone asks for it; the Options
  // menu and the space bar are only there as a backup.
  const primary = (() => {
    if (state.phase === 'lobby') {
      if (!players.length) return null;
      if (momReady) return { label: 'Start the game', run: next };
      if (prepDone > 0) return { label: 'Start without waiting for Santhi', run: () => confirm('Santhi has not finished. Questions she has not answered will be skipped. Start anyway?') && next(), clickOnly: true };
      return null;
    }
    if (state.phase === 'question') return now >= state.startsAt ? { label: 'Close this question now', run: lock } : null;
    if (state.phase === 'judging') {
      const what = state.q.self ? 'ranking' : 'pick';
      return { label: `Carry on without Santhi's ${what}`, run: () => confirm(`Carry on without Santhi's ${what}? Nobody scores.`) && judge(null), clickOnly: true };
    }
    if (state.phase === 'reveal') return { label: state.qi >= state.total - 1 ? 'Show the final results' : 'Next question', run: next };
    if (state.phase === 'final') return { label: 'Play again', run: () => reset(false), clickOnly: true };
    return null;
  })();
  live.current.primary = primary;

  // Santhi tapped the button on her phone. Each tap names the moment it was made for, so a late
  // or repeated tap can never skip a question.
  useEffect(() => {
    if (!secret || !answers.some((a) => a.pid === 'mom' && a.qid === '_go:' + stateKey)) return;
    if (primary && !primary.clickOnly) primary.run();
  }, [answers, stateKey, !!primary, !!secret]);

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
      ${state.phase === 'lobby' && html`<${Lobby} ...${view} needs=${needs.length} prepDone=${prepDone} momReady=${momReady} onKick=${kick} />`}
      ${state.phase === 'question' && html`<${Question} ...${view} answered=${answeredNow} />`}
      ${state.phase === 'judging' && html`<${Judging} ...${view} />`}
      ${state.phase === 'reveal' && html`<${Reveal} ...${view} />`}
      ${state.phase === 'final' && html`<${Final} ...${view} />`}
      <${Edge} flip />
      <div class="tv-controls">
        <button class="btn-ghost" onClick=${() => setMenu(!menu)} aria-expanded=${menu}>Options</button>
        ${menu &&
        html`
          <div class="tv-menu">
            ${primary && html`<button onClick=${() => (setMenu(false), primary.run())}>${primary.label}</button>`}
            <button onClick=${() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(), setMenu(false))}>Full screen on or off</button>
            <button onClick=${() => reset(false)}>Reset the game, keep Santhi's answers</button>
            <button onClick=${() => reset(true)}>Reset everything</button>
          </div>
        `}
      </div>
    </div>
  `;
}

// Who has to answer this question. Anyone who joined after a ranking round went up sits it out.
const askedOf = (q, players) => (q.self ? players.filter((p) => q.items.some((it) => it.k === p.id)) : players);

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
          ${momReady ? "Santhi's answers are sealed. She starts the game from her phone." : needs ? `Waiting for Santhi. She has answered ${prepDone} of ${needs}.` : ''}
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
    <p class="q-meta">Question ${state.qi + 1} of ${state.total}<span class="q-type">${state.q.byMom ? 'Santhi wrote this one' : state.q.label || TYPE_LABEL[state.q.type]}</span></p>
    <h1 class="q-prompt">${state.q.prompt}</h1>
  </header>
`;

function OptionTiles({ options, correct, picks, byId }) {
  const revealed = correct !== undefined;
  const photos = options.some((o) => o.image);
  return html`
    <div class=${'opts' + (photos ? ' opts-photos' : '') + (photos && options.length > 2 ? ' opts-four' : '') + (options.length === 2 ? ' opts-two' : '') + (!photos && options.length === 3 ? ' opts-three' : '')}>
      ${options.map((o, i) => {
        const who = revealed ? Object.entries(picks || {}).filter(([, k]) => k === o.k) : [];
        return html`
          <div key=${o.k} class=${`opt opt-${i}` + (revealed ? (o.k === correct ? ' is-right' : ' is-wrong') : '')}>
            <span class="opt-shape">${SHAPES[i]}${photos ? ' ' + LETTERS[i] : ''}</span>
            ${o.image ? html`<img class="opt-img" src=${o.image} alt=${o.text || 'Photo ' + (i + 1)} />` : null}
            ${o.text ? html`<span class="opt-text">${o.text}</span>` : null}
            ${revealed && html`<span class="opt-who">${who.map(([pid]) => html`<${Avatar} key=${pid} id=${byId[pid]?.emoji} title=${byId[pid]?.name} />`)}</span>`}
          </div>
        `;
      })}
    </div>
  `;
}

function Question({ state, players, now, answered }) {
  const q = state.q;
  const intro = now < state.startsAt;
  // Four photos are too small to take in at once, so each gets the screen to itself first.
  const spot = intro && fourPhotos(q) && state.introMs ? Math.floor((now - (state.startsAt - state.introMs)) / SPOT_MS) : -1;
  if (spot >= 0 && spot < q.options.length) {
    const o = q.options[spot];
    return html`
      <main class="question has-photos has-four is-spot">
        <${QHead} state=${state} />
        <div class="spot-photo">
          <figure key=${o.k} class=${'opt-' + spot}>
            <figcaption>${SHAPES[spot]} ${LETTERS[spot]}</figcaption>
            <img src=${o.image} alt=${'Photo ' + LETTERS[spot]} />
          </figure>
        </div>
      </main>
    `;
  }
  return html`
    <main class=${'question' + (intro ? ' is-intro' : '') + (q.options?.some((o) => o.image) ? ' has-photos' : '') + (fourPhotos(q) ? ' has-four' : '') + (q.self ? ' is-self' : '') + (q.self && q.items.length > 8 ? ' is-crowd' : '')}>
      <${QHead} state=${state} />
      ${intro
        ? html`<div class="q-ready"><span class="q-ready-num">${Math.ceil((state.startsAt - now) / 1000)}</span><span>Phones ready</span></div>`
        : html`
            <div class="q-body">
              ${q.type === 'mc' && html`<${OptionTiles} options=${q.options} />`}
              ${q.type === 'rank' &&
              html`
                <div class="rank-tv">
                  <p class="rank-ends">${q.self ? `Santhi is ranking all of you on her phone right now. Guess your own spot, from 1 (“${q.top}”) to ${q.items.length} (“${q.bottom}”).` : `Order them from “${q.top}” to “${q.bottom}”`}</p>
                  <div class="rank-tv-items">${q.items.map((it) => html`<span key=${it.k} class="rank-tv-item">${it.av && html`<${Avatar} id=${it.av} />`}${it.text}</span>`)}</div>
                </div>
              `}
              ${q.type === 'number' && html`<p class="q-hint">Type your best guess. The closest one wins.</p>`}
              ${q.type === 'short' &&
              html`
                <div class=${q.image ? 'q-pic' : ''}>
                  ${q.image && html`<img src=${q.image} alt="" />`}
                  <p class="q-hint">Type your answer. Santhi picks her favourite, and she won't know who wrote what.</p>
                </div>
              `}
            </div>
            <footer class="q-foot">
              <${Timer} state=${state} now=${now} />
              <p class="q-answered">${answered} of ${askedOf(q, players).length} answered</p>
            </footer>
          `}
    </main>
  `;
}

// Everyone's written answers, all the same size. While Santhi chooses they are anonymous; once she
// has chosen, each card shows who wrote it and hers is marked.
function Cards({ list, shown, q, byId, pick, known }) {
  const cols = list.length <= 4 ? 2 : list.length <= 9 ? 3 : 4;
  // Shrink the type on every card together until the longest answer fits, so nothing is cut off
  // and the cards stay the same size.
  const grid = useRef(null);
  const texts = list.map((a) => a.text).join('\n');
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const clipped = () => [...el.querySelectorAll('.card-text')].some((t) => t.scrollHeight > t.clientHeight + 1);
    const fit = () => {
      let scale = 1;
      el.style.setProperty('--fit', '1');
      while (scale > 0.5 && clipped()) {
        scale -= 0.06;
        el.style.setProperty('--fit', scale.toFixed(2));
      }
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [texts, known]);
  return html`
    <div class=${'judging-body' + (q.image ? ' has-pic' : '')}>
      ${q.image && html`<img class="judging-pic" src=${q.image} alt="" />`}
      <div ref=${grid} class=${'cards cards-' + cols + (list.length > 4 ? ' is-many' : '') + (list.length > 6 ? ' cards-dense' : '') + (known ? ' is-known' : '')}>
        ${list.map(
          (a, i) => html`
            <div key=${a.k} class=${'card ' + (i < shown ? 'is-in' : 'is-waiting') + (known && a.k === pick ? ' is-pick' : '')}>
              <span class="card-text">${a.text}</span>
              <span class="card-by">${known && html`<${Who} player=${byId[a.pid]} />`}</span>
              ${known && a.k === pick && html`<span class="card-stamp">Santhi's pick</span>`}
            </div>
          `
        )}
      </div>
    </div>
  `;
}

function Judging({ state, now, byId }) {
  if (state.q.self) {
    return html`
      <main class="judging">
        <${QHead} state=${state} />
        <div class="judging-wait"><p class="judging-big">Santhi is still deciding</p></div>
        <p class="judging-note">Her order goes up as soon as she is done.</p>
      </main>
    `;
  }
  const list = state.shortAnswers || [];
  const shown = cardsShown(state, now);
  return html`
    <main class="judging">
      <${QHead} state=${state} />
      <${Cards} list=${list} shown=${shown} q=${state.q} byId=${byId} />
      <p class="judging-note">${shown < list.length ? `Here is what you wrote. ${shown} of ${list.length}` : 'Santhi is choosing her favourite on her phone.'}</p>
    </main>
  `;
}

// Who got this one. No points: the scores stay hidden until the end.
function RoundList({ state, players }) {
  const rows = players
    .map((p) => ({ ...p, r: state.results?.[p.id] || { points: 0, tag: 'No answer' } }))
    .sort((a, b) => b.r.points - a.r.points || a.name.localeCompare(b.name));
  return html`
    <ol class=${'round' + (rows.length > 7 ? ' is-dense' : '')}>
      ${rows.map(
        (p) => html`
          <li key=${p.id} class=${p.r.ok ? 'is-ok' : ''}>
            <${Chip} player=${p} />
            <span class="round-tag">${p.r.tag}</span>
          </li>
        `
      )}
    </ol>
  `;
}

function Reveal({ state, players, byId, now }) {
  const q = state.q;
  const rv = state.reveal || {};
  if (rv.secret) {
    // The surprise: the question on the TV was a decoy, and these are for Santhi.
    const list = rv.answers || [];
    const shown = secretShown(state, now);
    return html`
      <main class="reveal judging is-surprise">
        <header class="q-head">
          <p class="q-meta">Question ${state.qi + 1} of ${state.total}<span class="q-type">Surprise</span></p>
          <h1 class="q-prompt">That question was fake. We asked everyone for their favourite thing about Santhi.</h1>
        </header>
        ${list.length
          ? html`<${Cards} list=${list} shown=${shown} q=${q} byId=${byId} known />`
          : html`<div class="judging-wait"><p class="judging-big">We love you, Santhi</p></div>`}
        <p class="judging-note">${shown < list.length ? '' : 'No points for this one. It was never a real question.'}</p>
      </main>
    `;
  }
  if (q.type === 'short') {
    const list = rv.answers || [];
    return html`
      <main class="reveal judging">
        <${QHead} state=${state} />
        ${list.length
          ? html`<${Cards} list=${list} shown=${list.length} q=${q} byId=${byId} pick=${rv.pick} known />`
          : html`<div class="judging-wait"><p class="judging-big">Nobody answered this one</p></div>`}
        <p class="judging-note">${rv.winner ? html`Santhi's favourite was written by ${byId[rv.winner]?.name || 'someone'}.` : list.length ? 'Santhi did not pick one this time.' : ''}</p>
      </main>
    `;
  }
  const photos = q.type === 'mc' && q.options.some((o) => o.image);
  const wide = photos || q.self;
  return html`
    <main class=${'reveal' + (photos ? ' has-photos' : '') + (q.self ? ' is-ranked' : '')}>
      <${QHead} state=${state} />
      <div class=${'reveal-cols' + (wide ? ' is-wide' : '')}>
        <section class="reveal-answer">
          ${q.type === 'mc' && html`<${OptionTiles} options=${q.options} correct=${rv.correct} picks=${rv.picks} byId=${byId} />`}
          ${q.type === 'rank' &&
          html`
            <p class="reveal-label">
              ${(rv.order || []).length ? "Santhi's order" : 'Santhi did not rank this one, so nobody scores.'}
              ${q.self && (rv.order || []).length > 0 && html`<span class="reveal-label-side">The stickers show who guessed each spot</span>`}
            </p>
            <ol class=${'reveal-order' + (q.self ? ' is-self' : '') + ((rv.order || []).length > (q.self ? 7 : 5) ? ' is-dense' : '') + (q.self && (rv.order || []).length > 5 && (rv.order || []).length < 8 ? ' is-mid' : '')}>
              ${(rv.order || []).map((k, i) => {
                if (!q.self) return html`<li key=${k}><span class="reveal-order-num">${i + 1}</span>${q.items.find((it) => it.k === k)?.text}</li>`;
                // Everyone who thought this spot was theirs. The person who really has it goes first.
                const here = players.filter((p) => rv.guesses?.[p.id] === i + 1).sort((a, b) => (b.id === k) - (a.id === k));
                return html`
                  <li key=${k}>
                    <span class="reveal-spot"><span class="reveal-order-num">${i + 1}</span><${Who} player=${byId[k]} /></span>
                    <span class=${'stickers' + (here.length > 3 ? ' is-many' : '')}>
                      ${here.map((p, n) => html`<span key=${p.id} class=${'sticker sticker-' + ((i + n) % 4) + (p.id === k ? ' is-right' : '')}><${Who} player=${p} /></span>`)}
                    </span>
                  </li>
                `;
              })}
            </ol>
          `}
          ${q.type === 'number' &&
          html`
            <p class="reveal-label">Santhi says</p>
            <p class="reveal-number">${fmtFor(q)(rv.value)}<span>${q.unit}</span></p>
          `}
        </section>
        ${!wide &&
        html`
          <aside class="reveal-round">
            <${RoundList} state=${state} players=${players} />
          </aside>
        `}
      </div>
    </main>
  `;
}

// `shown` rows are up, counted from last place.
function Board({ players, scores, shown }) {
  const rows = rankPlayers(players, scores);
  const top = Math.max(1, ...rows.map((r) => r.score));
  return html`
    <ol class=${'board' + (rows.length > 7 ? ' board-dense' : '')}>
      ${rows.map(
        (r, i) => html`
          <li key=${r.id} class=${(r.place === 1 ? 'is-lead' : '') + (rows.length - i <= shown ? ' is-up' : ' is-hidden')}>
            <span class="board-place">${r.place}</span>
            <span class="board-name"><${Who} player=${r} /></span>
            <span class="board-bar"><i style=${`transform:scaleX(${r.score / top})`}></i></span>
            <span class="board-score">${r.score.toLocaleString()}</span>
          </li>
        `
      )}
    </ol>
  `;
}

// The only time the scores are shown. They go up from last place to first.
function Final({ state, players, game, now }) {
  const rows = rankPlayers(players, state.scores);
  const winners = rows.filter((r) => r.place === 1);
  const shown = finalShown(state, rows.length, now);
  const done = shown >= rows.length;
  return html`
    <main class="final">
      ${done && html`<${Confetti} />`}
      <header class="final-head">
        <p class="final-kicker">${!done ? 'The final scores' : winners.length > 1 ? 'It is a tie. They know Santhi best' : 'Knows Santhi best'}</p>
        <h1 class=${'final-winner' + (done ? '' : ' is-pending')}>
          ${!done
            ? 'Who knows Santhi best?'
            : winners.length
              ? winners.map((w, i) => html`${i > 0 ? ' and ' : ''}<${Who} key=${w.id} player=${w} />`)
              : 'Nobody played'}
        </h1>
      </header>
      <${Board} players=${players} scores=${state.scores} shown=${shown} />
      ${done && game.meta?.closing && html`<p class="final-closing">${game.meta.closing}</p>`}
    </main>
  `;
}
