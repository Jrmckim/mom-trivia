// A player's phone: join once, then answer whatever the TV is showing.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { useGame, useNow, Edge, RankPicker, Notice, SHAPES, LETTERS } from './ui.js';
import { rankPlayers, readLS, writeLS, uid, ordinal } from './util.js';
import { fmtFor } from './questions.js';

const EMOJI = ['🦚', '🐯', '🥭', '🌶️', '🪔', '🎄', '⭐', '🦉', '🐘', '🍪', '🎁', '🧣', '☕', '🪁', '🌙', '🦜'];

export function Player({ store, code, seat }) {
  const slot = code + (seat ? ':' + seat : '');
  const { game, players, loaded } = useGame(store, code);
  const now = useNow(store, 250);
  const [me, setMe] = useState(() => readLS(`mt:me:${slot}`));
  const [sent, setSent] = useState(() => readLS(`mt:sent:${slot}`, {}));
  const state = game?.state || { phase: 'lobby' };
  const rejoining = useRef(0);

  // If the game was reset, slip back in under the same name.
  useEffect(() => {
    if (!me || !loaded || !game) return;
    if (players.some((p) => p.id === me.id)) return;
    if (Date.now() - rejoining.current < 4000) return;
    rejoining.current = Date.now();
    store.join(code, me).catch(() => {});
  }, [me, loaded, players]);

  if (!loaded) return html`<${Notice} title="Finding the game">One moment.<//>`;
  if (!game) return html`<${Notice} title="No game found">Check the link, or scan the code on the TV again.<//>`;

  const join = async (name, emoji) => {
    const next = { id: me?.id || uid(), name, emoji };
    await store.join(code, next);
    writeLS(`mt:me:${slot}`, next);
    setMe(next);
  };
  if (!me) return html`<${Join} game=${game} onJoin=${join} />`;

  const key = state.q ? state.q.id + ':' + state.startsAt : '';
  const mine = sent[key];
  const submit = async (value) => {
    const res = await store.answer(code, state.q.id, me.id, value);
    const next = { ...sent, [key]: res === 'late' ? { late: true } : { value } };
    writeLS(`mt:sent:${slot}`, next);
    setSent(next);
  };

  const rows = rankPlayers(players, state.scores);
  const row = rows.find((r) => r.id === me.id);
  const result = state.results?.[me.id];

  let body;
  if (state.phase === 'lobby') {
    body = html`<${Wait} title=${`You're in, ${me.name}`}>Watch the TV. The game starts when everyone has joined.<//>`;
  } else if (state.phase === 'question') {
    if (now < state.startsAt) {
      body = html`<${Wait} title="Get ready" big=${Math.ceil((state.startsAt - now) / 1000)}>Question ${state.qi + 1} of ${state.total}<//>`;
    } else if (mine?.late) {
      body = html`<${Wait} title="Just missed it">That one closed before your answer arrived.<//>`;
    } else if (mine) {
      body = html`<${Wait} title="Locked in">${describe(state.q, mine.value)}<//>`;
    } else if (now > state.endsAt) {
      body = html`<${Wait} title="Time's up">Look at the TV.<//>`;
    } else {
      body = html`<${Answer} key=${key} q=${state.q} left=${Math.ceil((state.endsAt - now) / 1000)} onSubmit=${submit} />`;
    }
  } else if (state.phase === 'judging') {
    body = html`<${Wait} title="Mom is choosing">${mine?.value ? `You wrote: “${mine.value}”` : 'Look at the TV.'}<//>`;
  } else if (state.phase === 'reveal') {
    body = html`
      <section class=${'result' + (result?.points ? ' is-win' : '')}>
        <p class="result-tag">${result?.tag || 'No answer'}</p>
        <p class="result-pts">${result?.points ? '+' + result.points : '0'}</p>
        ${row && html`<p class="result-rank">You're ${ordinal(row.place)} with ${row.score.toLocaleString()} points</p>`}
      </section>
    `;
  } else if (state.phase === 'scores' || state.phase === 'final') {
    body = html`
      <section class="result is-win">
        <p class="result-tag">${state.phase === 'final' ? 'Final result' : 'So far'}</p>
        <p class="result-pts">${row ? ordinal(row.place) : ''}</p>
        <p class="result-rank">${row ? row.score.toLocaleString() : 0} points</p>
        ${state.phase === 'final' && game.meta?.closing && html`<p class="result-closing">${game.meta.closing}</p>`}
      </section>
    `;
  }

  return html`
    <div class="phone">
      <${Edge} />
      <header class="phone-head">
        <span class="phone-me">${me.emoji} ${me.name}</span>
        <span class="phone-score">${(row?.score || 0).toLocaleString()}</span>
      </header>
      <main class="phone-main">${body}</main>
    </div>
  `;
}

function describe(q, value) {
  if (q.type === 'mc') {
    const i = q.options.findIndex((o) => o.k === value);
    return `You chose ${LETTERS[i]}${q.options[i]?.text ? ': ' + q.options[i].text : ''}`;
  }
  if (q.type === 'rank') return 'Your order: ' + value.map((k) => q.items.find((it) => it.k === k)?.text).join(', ');
  if (q.type === 'number') return `Your guess: ${fmtFor(q)(value)}${q.unit ? ' ' + q.unit : ''}`;
  return `You wrote: “${value}”`;
}

const Wait = ({ title, big, children }) => html`
  <section class="wait">
    ${big !== undefined && html`<p class="wait-big">${big}</p>`}
    <h1>${title}</h1>
    <p>${children}</p>
  </section>
`;

function Join({ game, onJoin }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(EMOJI[Math.floor(Math.random() * EMOJI.length)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async (e) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await onJoin(name.trim(), emoji);
    } catch {
      setError("Couldn't join. Check your connection and try again.");
      setBusy(false);
    }
  };
  return html`
    <div class="phone">
      <${Edge} />
      <form class="join" onSubmit=${go}>
        <h1 class="wordmark">${game.title}</h1>
        <label class="field">
          <span>Your name</span>
          <input value=${name} onInput=${(e) => setName(e.target.value)} maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="What the family calls you" />
        </label>
        <fieldset class="emoji">
          <legend>Pick your marker</legend>
          <div class="emoji-grid">
            ${EMOJI.map((em) => html`<button type="button" key=${em} class=${em === emoji ? 'is-on' : ''} aria-pressed=${em === emoji} onClick=${() => setEmoji(em)}>${em}</button>`)}
          </div>
        </fieldset>
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${!name.trim() || busy}>${busy ? 'Joining' : 'Join the game'}</button>
      </form>
    </div>
  `;
}

function Answer({ q, left, onSubmit }) {
  const [value, setValue] = useState(q.type === 'rank' ? [] : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (v) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(v);
    } catch {
      setError("That didn't send. Try again.");
      setBusy(false);
    }
  };
  const num = Number(String(value).replace(/,/g, ''));
  const numOk = q.type === 'number' && String(value).trim() !== '' && Number.isFinite(num);

  return html`
    <section class="answer">
      <p class="answer-left">${left}s</p>
      <h1 class="answer-prompt">${q.prompt}</h1>
      ${q.type === 'mc' &&
      html`
        <div class=${'picks' + (q.options.some((o) => o.image) ? ' picks-photos' : '')}>
          ${q.options.map(
            (o, i) => html`
              <button key=${o.k} class=${`pick opt-${i}`} disabled=${busy} onClick=${() => send(o.k)}>
                <span class="opt-shape">${SHAPES[i]}${o.image ? ' ' + LETTERS[i] : ''}</span>
                ${o.image ? html`<img src=${o.image} alt=${'Photo ' + LETTERS[i]} />` : null}
                ${o.text ? html`<span>${o.text}</span>` : null}
              </button>
            `
          )}
        </div>
      `}
      ${q.type === 'rank' &&
      html`
        <${RankPicker} items=${q.items} value=${value} onChange=${setValue} top=${q.top} bottom=${q.bottom} />
        <button class="btn" disabled=${busy || value.length !== q.items.length} onClick=${() => send(value)}>Lock in this order</button>
      `}
      ${q.type === 'number' &&
      html`
        <form class="stack" onSubmit=${(e) => (e.preventDefault(), numOk && send(num))}>
          <label class="field">
            <span>Your guess${q.unit ? ` (${q.unit})` : ''}</span>
            <input inputmode="decimal" value=${value} onInput=${(e) => setValue(e.target.value)} autofocus />
          </label>
          <button class="btn" disabled=${busy || !numOk}>Lock in my guess</button>
        </form>
      `}
      ${q.type === 'short' &&
      html`
        <form class="stack" onSubmit=${(e) => (e.preventDefault(), value.trim() && send(value.trim()))}>
          <label class="field">
            <span>Your answer</span>
            <textarea rows="3" maxlength=${q.max} value=${value} onInput=${(e) => setValue(e.target.value)} autofocus></textarea>
            <small>${q.max - value.length} characters left</small>
          </label>
          <button class="btn" disabled=${busy || !value.trim()}>Send my answer</button>
        </form>
      `}
      ${error && html`<p class="error">${error}</p>`}
    </section>
  `;
}
