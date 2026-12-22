// A player's phone: join once, then answer whatever the TV is showing.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { useGame, useNow, Edge, RankPicker, Notice, Avatar, SHAPES, LETTERS, rememberPhoto } from './ui.js';
import { rankPlayers, readLS, writeLS, uid, ordinal, selfieFrom } from './util.js';
import { fmtFor, finalShown } from './questions.js';
import { AVATARS } from './avatars.js';

export function Player({ store, code, seat }) {
  const slot = code + (seat ? ':' + seat : '');
  const { game, players, loaded } = useGame(store, code);
  const now = useNow(store, 250);
  const [me, setMe] = useState(() => readLS(`mt:me:${slot}`));
  const [sent, setSent] = useState(() => readLS(`mt:sent:${slot}`, {}));
  const state = game?.state || { phase: 'lobby' };
  const rejoining = useRef(0);
  if (me?.photo) rememberPhoto(me.emoji, me.photo);

  // Removed from the TV: forget this player, so the phone goes back to the join screen instead of
  // slipping straight back in.
  const removed = !!me && (state.removed || []).includes(me.id);
  useEffect(() => {
    if (!removed) return;
    try {
      localStorage.removeItem(`mt:me:${slot}`);
      localStorage.removeItem(`mt:sent:${slot}`);
    } catch {
      /* private browsing: nothing was saved anyway */
    }
    setMe(null);
    setSent({});
  }, [removed]);

  // If the game was reset, slip back in under the same name.
  useEffect(() => {
    if (!me || !loaded || !game || removed) return;
    if (players.some((p) => p.id === me.id)) return;
    if (Date.now() - rejoining.current < 4000) return;
    rejoining.current = Date.now();
    // The database refuses a player who was removed from the TV. Then this phone starts again.
    store
      .join(code, me)
      .then((ok) => {
        if (ok !== false) return;
        try {
          localStorage.removeItem(`mt:me:${slot}`);
          localStorage.removeItem(`mt:sent:${slot}`);
        } catch {
          /* nothing was saved */
        }
        setMe(null);
        setSent({});
      })
      .catch(() => {});
  }, [me, loaded, players]);

  if (!loaded) return html`<${Notice} title="Finding the game">One moment.<//>`;
  if (!game) return html`<${Notice} title="No game found">Check the link, or scan the code on the TV again.<//>`;

  const join = async (name, emoji, photo) => {
    const next = { id: me?.id || uid(), name, emoji, ...(photo ? { photo } : {}) };
    await store.join(code, next);
    writeLS(`mt:me:${slot}`, next);
    setMe(next);
  };
  if (!me) return html`<${Join} game=${game} players=${players} onJoin=${join} />`;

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
    body = html`<${Wait} title=${`You're in, ${me.name}`}>Watch the TV. Santhi starts the game when everyone has joined.<//>`;
  } else if (state.phase === 'question') {
    const hush = state.q.secret;
    if (hush && mine && !mine.late) {
      body = html`<${Wait} title="Sent">Do not spill the beans. Pretend you answered “${state.q.prompt}”<//>`;
    } else if (hush && !mine && now <= state.endsAt) {
      // The surprise round. The warning goes up the moment the fake question appears on the TV,
      // before anyone has had time to read it and start typing.
      body = html`<${Answer} key=${key} q=${state.q} me=${me} left=${Math.ceil((state.endsAt - Math.max(now, state.startsAt)) / 1000)} onSubmit=${submit} />`;
    } else if (now < state.startsAt) {
      const left = Math.ceil((state.startsAt - now) / 1000);
      body = left > 5 ? html`<${Wait} title="Look at the TV">Question ${state.qi + 1} of ${state.total}<//>` : html`<${Wait} title="Get ready" big=${left}>Question ${state.qi + 1} of ${state.total}<//>`;
    } else if (mine?.late) {
      body = html`<${Wait} title="Just missed it">That one closed before your answer arrived.<//>`;
    } else if (mine) {
      body = html`<${Wait} title="Locked in">${describe(state.q, mine.value)}<//>`;
    } else if (now > state.endsAt) {
      body = html`<${Wait} title="Time's up">Look at the TV.<//>`;
    } else {
      body = html`<${Answer} key=${key} q=${state.q} me=${me} left=${Math.ceil((state.endsAt - now) / 1000)} onSubmit=${submit} />`;
    }
  } else if (state.phase === 'judging') {
    body = state.q.self
      ? html`<${Wait} title="Santhi is still deciding">${mine?.value ? describe(state.q, mine.value) + '.' : 'Look at the TV.'}<//>`
      : html`<${Wait} title="Santhi is choosing">${mine?.value ? `You wrote: “${mine.value}”` : 'Look at the TV.'}<//>`;
  } else if (state.phase === 'reveal' && state.reveal?.secret) {
    body = html`<${Wait} title="Look at the TV">No points this round. That one was for Santhi.<//>`;
  } else if (state.phase === 'reveal') {
    // Right or wrong only. The scores stay hidden until the end of the game.
    body = html`
      <section class=${'result' + (result?.ok ? ' is-win' : '')}>
        <p class="result-word">${result?.tag || 'No answer'}</p>
        <p class="result-rank">The scores are revealed at the end.</p>
      </section>
    `;
  } else if (state.phase === 'final') {
    body =
      finalShown(state, rows.length, now) < rows.length
        ? html`<${Wait} title="That's the game">Look at the TV. The scores are going up.<//>`
        : html`
            <section class="result is-win">
              <p class="result-tag">Final result</p>
              <p class="result-pts">${row ? ordinal(row.place) : ''}</p>
              <p class="result-rank">${row ? row.score.toLocaleString() : 0} points</p>
              ${game.meta?.closing && html`<p class="result-closing">${game.meta.closing}</p>`}
            </section>
          `;
  }

  return html`
    <div class="phone">
      <${Edge} />
      <header class="phone-head">
        <span class="phone-me"><${Avatar} id=${me.emoji} />${me.name}</span>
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
  if (q.type === 'rank' && q.self) return `You guessed ${ordinal(value)} of ${q.items.length}`;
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

function Join({ game, players, onJoin }) {
  const taken = players.map((p) => p.emoji);
  const [name, setName] = useState('');
  // Everyone is asked for a selfie. A drawn face is the fallback for a phone whose camera won't open.
  const [selfie, setSelfie] = useState(null); // { id, photo }
  const [drawn, setDrawn] = useState(false);
  const [avatar, setAvatar] = useState(() => {
    const free = AVATARS.filter((a) => !taken.includes(a.id));
    const from = free.length ? free : AVATARS;
    return from[Math.floor(Math.random() * from.length)].id;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = name.trim() && (drawn || selfie);
  const snap = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const photo = await selfieFrom(file);
      const id = 'ph' + uid().replace(/[^a-z0-9]/gi, '').slice(-6);
      rememberPhoto(id, photo);
      setSelfie({ id, photo });
      setDrawn(false);
    } catch {
      setError("That photo didn't work. Try again, or use a drawn face.");
    }
  };
  const go = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await (drawn ? onJoin(name.trim(), avatar) : onJoin(name.trim(), selfie.id, selfie.photo));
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
        ${drawn
          ? html`
              <fieldset class="faces">
                <legend>Pick your face</legend>
                <div class="face-grid">
                  ${AVATARS.map(
                    (a) => html`<button type="button" key=${a.id} class=${(a.id === avatar ? 'is-on' : '') + (taken.includes(a.id) && a.id !== avatar ? ' is-taken' : '')} aria-pressed=${a.id === avatar} aria-label=${'Face ' + a.id.slice(1)} disabled=${taken.includes(a.id) && a.id !== avatar} onClick=${() => setAvatar(a.id)}><${Avatar} id=${a.id} /></button>`
                  )}
                </div>
                <button type="button" class="btn-quiet" onClick=${() => setDrawn(false)}>Take a selfie instead</button>
              </fieldset>
            `
          : html`
              <fieldset class="selfie">
                <legend>Your selfie</legend>
                <p class="selfie-why">It goes up on the TV next to your answers.</p>
                <label class=${'selfie-take' + (selfie ? ' has-photo' : '')}>
                  <input type="file" accept="image/*" capture="user" onChange=${snap} />
                  ${selfie ? html`<img src=${selfie.photo} alt="Your selfie" />` : html`<span class="selfie-blank" aria-hidden="true"></span>`}
                  <span class="selfie-label">${selfie ? 'Take it again' : 'Take a selfie'}</span>
                </label>
                <button type="button" class="btn-quiet" onClick=${() => setDrawn(true)}>Camera not working? Use a drawn face</button>
              </fieldset>
            `}
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${!ready || busy}>${busy ? 'Joining' : !name.trim() ? 'Type your name' : ready ? 'Join the game' : 'Take your selfie first'}</button>
      </form>
    </div>
  `;
}

function Answer({ q, me, left, onSubmit }) {
  const [value, setValue] = useState(q.type === 'rank' && !q.self ? [] : '');
  // In the surprise round nobody gets to the typing box without tapping through the warning.
  const [warned, setWarned] = useState(false);
  useEffect(() => {
    if (q.secret) navigator.vibrate?.([200, 100, 200]);
  }, []);
  const ranked = q.type === 'rank' && q.self && q.items.some((it) => it.k === me.id);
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

  if (q.secret && !warned) {
    return html`
      <section class="hush" role="alertdialog" aria-labelledby="hush-title">
        <p class="hush-stop">Stop</p>
        <h1 id="hush-title">Do not answer the question on the TV</h1>
        <p>It is fake. Santhi does not know. Do not say anything, and keep a straight face.</p>
        <p>Your real question is on the next screen.</p>
        <button type="button" class="btn" onClick=${() => setWarned(true)}>Show me the real question</button>
      </section>
    `;
  }

  return html`
    <section class=${'answer' + (q.secret ? ' is-hush' : '')}>
      <p class="answer-left">${left}s</p>
      ${q.secret && html`<p class="hush-pin">The question on the TV is fake. Do not say anything.</p>`}
      <h1 class="answer-prompt">${q.secret ? q.secretPrompt : q.prompt}</h1>
      ${q.image && html`<img class="answer-pic" src=${q.image} alt="" />`}
      ${q.type === 'mc' &&
      html`
        <div class=${'picks' + (q.options.some((o) => o.image) ? ' picks-photos' : '') + (q.options.length === 2 ? ' picks-two' : '')}>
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
      q.self &&
      (ranked
        ? html`
            <p class="spot-how">Santhi is ranking all ${q.items.length} of you right now. Where will she put you? 1 is “${q.top}”, ${q.items.length} is “${q.bottom}”.</p>
            <div class="spots">
              ${q.items.map(
                (_, i) => html`<button type="button" key=${i} class=${'spot' + (value === i + 1 ? ' is-on' : '')} aria-pressed=${value === i + 1} onClick=${() => setValue(i + 1)}>${i + 1}</button>`
              )}
            </div>
            <button class="btn" disabled=${busy || !value} onClick=${() => send(value)}>${value ? `Lock in ${ordinal(value)}` : 'Pick your spot'}</button>
          `
        : html`<p class="spot-how">You joined after this round started, so sit this one out and watch the TV.</p>`)}
      ${q.type === 'rank' &&
      !q.self &&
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
