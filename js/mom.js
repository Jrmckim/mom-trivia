// Mom's phone. First she seals her answers, then she invites the family, then she judges.

import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { useGame, Zari, QR, RankPicker, Notice, LETTERS } from './ui.js';
import { needsPrep, prepValid, truthText, normOpt, playable } from './questions.js';

export function Mom({ store, code, momKey, joinUrl }) {
  const { game, players, loaded } = useGame(store, code);
  const [secret, setSecret] = useState(null);
  const [denied, setDenied] = useState(false);
  const [prep, setPrep] = useState({});
  const [step, setStep] = useState(-1); // -1 welcome, 0..n-1 questions, n review
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const state = game?.state || { phase: 'lobby' };

  useEffect(() => {
    store
      .load(code, momKey)
      .then((s) => {
        if (!s) return setDenied(true);
        setSecret(s);
        setPrep(s.prep || {});
      })
      .catch(() => setDenied(true));
  }, []);

  if (denied) return html`<${Notice} title="This link isn't right">Scan the code on your gift again.<//>`;
  if (!loaded || !secret) return html`<${Notice} title="Opening your gift">One moment.<//>`;

  const qs = secret.questions.filter(needsPrep);
  const save = async (next) => {
    setPrep(next);
    setSaveError('');
    try {
      const ok = await store.savePrep(code, momKey, next);
      if (!ok) throw new Error('refused');
      return true;
    } catch {
      setSaveError("That didn't save. Check your connection and tap the button again.");
      return false;
    }
  };

  let body;
  if (state.phase !== 'lobby') {
    body = html`<${Judge} store=${store} code=${code} momKey=${momKey} state=${state} secret=${secret} prep=${prep} game=${game} />`;
  } else if (prep._done && !editing) {
    body = html`<${Done} joinUrl=${joinUrl} players=${players} onEdit=${() => (setEditing(true), setStep(qs.length))} />`;
  } else if (step < 0) {
    body = html`
      <section class="mom-card mom-welcome">
        <h1 class="wordmark">Merry Christmas, Mom</h1>
        <p>This year your gift is a game show, and the subject is you.</p>
        <p>Tonight the family will compete to prove who knows you best. Before they can, we need the right answers, and only you have them.</p>
        <p>There are ${qs.length} quick questions. Nobody sees what you say until the game.</p>
        <button class="btn" onClick=${() => setStep(firstOpen(qs, prep))}>Start my answers</button>
      </section>
    `;
  } else if (step < qs.length) {
    const q = qs[step];
    body = html`
      <${PrepStep}
        key=${q.id}
        q=${q}
        index=${step}
        total=${qs.length}
        initial=${prep[q.id]}
        error=${saveError}
        onBack=${() => setStep(step - 1)}
        onNext=${async (p) => (await save({ ...prep, [q.id]: p })) && setStep(editing ? qs.length : step + 1)}
      />
    `;
  } else {
    const missing = qs.filter((q) => !prepValid(q, prep[q.id]));
    body = html`
      <section class="mom-card">
        <h1>Check your answers</h1>
        <p>Tap any answer to change it.</p>
        <ol class="review">
          ${qs.map(
            (q, i) => html`
              <li key=${q.id}>
                <button type="button" onClick=${() => setStep(i)}>
                  <span class="review-q">${q.prepPrompt || q.prompt}</span>
                  <span class=${'review-a' + (prepValid(q, prep[q.id]) ? '' : ' is-missing')}>${truthText(q, prep) || 'Not answered yet'}</span>
                </button>
              </li>
            `
          )}
        </ol>
        ${saveError && html`<p class="error">${saveError}</p>`}
        <button class="btn" disabled=${missing.length > 0} onClick=${async () => (await save({ ...prep, _done: true })) && setEditing(false)}>
          ${missing.length ? `${missing.length} left to answer` : 'Seal my answers'}
        </button>
      </section>
    `;
  }

  return html`
    <div class="mom">
      <${Zari} />
      <main class="mom-main">${body}</main>
    </div>
  `;
}

const firstOpen = (qs, prep) => {
  const i = qs.findIndex((q) => !prepValid(q, prep[q.id]));
  return i < 0 ? qs.length : i;
};

function PrepStep({ q, index, total, initial, error, onBack, onNext }) {
  const [p, setP] = useState(initial || (q.type === 'mc' && q.prep === 'write' ? { truth: '', decoys: ['', '', ''] } : {}));
  const [busy, setBusy] = useState(false);
  const [numText, setNumText] = useState(initial?.value !== undefined ? String(initial.value) : '');
  const ok = prepValid(q, p);
  const next = async () => {
    setBusy(true);
    await onNext(p);
    setBusy(false);
  };
  const setDecoy = (i, v) => setP({ ...p, decoys: p.decoys.map((d, j) => (j === i ? v : d)) });
  const dupes = q.prep === 'write' && [p.truth, ...p.decoys].every((s) => s.trim()) && !ok;

  return html`
    <section class="mom-card">
      <p class="mom-progress">Question ${index + 1} of ${total}</p>
      <progress class="mom-bar" max=${total} value=${index + 1}></progress>
      <h1>${q.prepPrompt || q.prompt}</h1>
      ${q.prepHint && html`<p class="mom-hint">${q.prepHint}</p>`}

      ${q.type === 'mc' &&
      q.prep === 'write' &&
      html`
        <label class="field">
          <span>Your real answer</span>
          <input value=${p.truth} onInput=${(e) => setP({ ...p, truth: e.target.value })} maxlength="60" />
        </label>
        ${p.decoys.map(
          (d, i) => html`
            <label class="field" key=${i}>
              <span>Fake answer ${i + 1}</span>
              <input value=${d} onInput=${(e) => setDecoy(i, e.target.value)} maxlength="60" />
            </label>
          `
        )}
        ${dupes && html`<p class="error">Two of these are the same. Make all four different.</p>`}
      `}

      ${q.type === 'mc' &&
      q.prep === 'pick' &&
      html`
        <div class=${'choices' + (q.options.some((o) => normOpt(o).image) ? ' choices-photos' : '')}>
          ${q.options.map(normOpt).map(
            (o, i) => html`
              <button type="button" key=${i} class=${'choice' + (p.correct === i ? ' is-on' : '')} aria-pressed=${p.correct === i} onClick=${() => setP({ correct: i })}>
                ${o.image ? html`<img src=${o.image} alt=${'Photo ' + LETTERS[i]} />` : null}
                ${o.text ? html`<span>${o.text}</span>` : null}
              </button>
            `
          )}
        </div>
      `}

      ${q.type === 'rank' &&
      html`<${RankPicker} items=${q.items.map((text, k) => ({ k, text }))} value=${p.order || []} onChange=${(order) => setP({ order })} top=${q.top || 'Most'} bottom=${q.bottom || 'Least'} />`}

      ${q.type === 'number' &&
      html`
        <label class="field">
          <span>Your answer${q.unit ? ` (${q.unit})` : ''}</span>
          <input
            inputmode="decimal"
            value=${numText}
            onInput=${(e) => {
              const text = e.target.value;
              const n = Number(text.replace(/,/g, ''));
              setNumText(text);
              setP(text.trim() !== '' && Number.isFinite(n) ? { value: n } : {});
            }}
          />
        </label>
      `}

      ${error && html`<p class="error">${error}</p>`}
      <div class="mom-nav">
        <button type="button" class="btn-quiet" onClick=${onBack}>Back</button>
        <button type="button" class="btn" disabled=${!ok || busy} onClick=${next}>${busy ? 'Saving' : 'Save and continue'}</button>
      </div>
    </section>
  `;
}

function Done({ joinUrl, players, onEdit }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const data = { title: 'Mom Trivia', text: 'Join my trivia game. It is all about me.', url: joinUrl };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
    } catch {
      /* she closed the share sheet */
    }
  };
  return html`
    <section class="mom-card mom-done">
      <h1>Your answers are sealed</h1>
      <p>Now invite the family. Send them the link, or let them scan this.</p>
      <${QR} text=${joinUrl} label="Scan to join the game" />
      <button class="btn" onClick=${share}>${copied ? 'Link copied' : 'Send the link to the family'}</button>
      <p class="mom-joined">${players.length ? `${players.map((p) => p.emoji + ' ' + p.name).join(', ')} ${players.length === 1 ? 'has' : 'have'} joined.` : 'Nobody has joined yet.'}</p>
      <p class="mom-hint">Keep this page open during the game. You are the judge.</p>
      <button class="btn-quiet" onClick=${onEdit}>Change my answers</button>
    </section>
  `;
}

function Judge({ store, code, momKey, state, secret, prep, game }) {
  const [choice, setChoice] = useState(null);
  const [sentFor, setSentFor] = useState('');
  const [error, setError] = useState('');
  const key = state.q ? state.q.id + ':' + state.startsAt : '';
  const full = state.q ? playable(secret.questions, prep).find((q) => q.id === state.q.id) : null;
  const said = full ? truthText(full, prep) : '';

  useEffect(() => setChoice(null), [key]);

  const pick = async () => {
    setError('');
    try {
      const ok = await store.momPick(code, momKey, state.q.id, choice);
      if (!ok) throw new Error('refused');
      setSentFor(key);
    } catch {
      setError("That didn't send. Tap the button again.");
    }
  };

  if (state.phase === 'judging') {
    if (sentFor === key) return html`<section class="mom-card"><h1>Chosen</h1><p>Look at the TV to see who wrote it.</p></section>`;
    return html`
      <section class="mom-card">
        <p class="mom-progress">You are the judge</p>
        <h1>${state.q.prompt}</h1>
        <p class="mom-hint">Tap your favourite. You won't see who wrote it until you choose.</p>
        <div class="choices">
          ${(state.shortAnswers || []).map(
            (a) => html`<button type="button" key=${a.k} class=${'choice' + (choice === a.k ? ' is-on' : '')} aria-pressed=${choice === a.k} onClick=${() => setChoice(a.k)}><span>${a.text}</span></button>`
          )}
        </div>
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${choice === null} onClick=${pick}>This one is my favourite</button>
      </section>
    `;
  }
  if (state.phase === 'question') {
    return html`
      <section class="mom-card">
        <p class="mom-progress">Question ${state.qi + 1} of ${state.total}</p>
        <h1>${state.q.prompt}</h1>
        ${state.q.type === 'short'
          ? html`<p>They are writing their answers. You pick your favourite next.</p>`
          : html`<p>They are answering now.</p>${said && html`<p class="mom-said">You said: <b>${said}</b></p>`}`}
      </section>
    `;
  }
  if (state.phase === 'final') {
    return html`<section class="mom-card"><h1 class="wordmark">That's the game</h1><p>${game.meta?.closing || 'Merry Christmas.'}</p></section>`;
  }
  return html`<section class="mom-card"><h1>Look at the TV</h1><p>${state.phase === 'reveal' && said ? html`You said: <b>${said}</b>` : 'The scores are up.'}</p></section>`;
}
