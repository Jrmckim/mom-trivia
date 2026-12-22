// Santhi's phone. First she seals her answers, then she invites the family, then she runs the game:
// she starts it, moves it on after each answer, and picks her favourite written answers.

import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { useGame, Edge, QR, RankPicker, Notice, Who, LETTERS, useNow } from './ui.js';
import { needsPrep, prepValid, truthText, truthOf, normOpt, playable, extraQuestions, withExtras, MAX_EXTRA, cardsShown, liveOrder, stateKeyOf } from './questions.js';

const prepSteps = (base) => base.filter(needsPrep);
const stepValid = (q, prep) => prepValid(q, prep[q.id]);

// When Santhi's answer to a question is a photo, this is that photo.
const pickedPhoto = (q, prep) => {
  const t = q.type === 'mc' && needsPrep(q) ? truthOf(q, prep) : null;
  return t ? t.options[t.correct].image || '' : '';
};
import { uid } from './util.js';

export function Mom({ store, code, momKey, joinUrl }) {
  const { game, players, loaded } = useGame(store, code);
  const [secret, setSecret] = useState(null);
  const [denied, setDenied] = useState(false);
  const [prep, setPrep] = useState({});
  const [step, setStep] = useState(-1); // -1 welcome, 0..n-1 questions, n her own question, n+1 review
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(null); // null, 'new', or the id of one of her own questions
  const [saveError, setSaveError] = useState('');
  const [goFor, setGoFor] = useState({ key: '', at: 0 });
  const now = useNow(store, 500);
  const state = game?.state || { phase: 'lobby' };
  const stateKey = stateKeyOf(state);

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

  const qs = prepSteps(secret.base);
  const own = extraQuestions(prep);

  // Ask the TV to move the game on. The request names this exact moment, so it can only count once.
  const going = goFor.key === stateKey;
  const go = async () => {
    setGoFor({ key: stateKey, at: store.now() });
    try {
      if (!(await store.momPick(code, momKey, '_go:' + stateKey, store.now()))) throw new Error('refused');
    } catch {
      setGoFor({ key: '', at: 0 });
    }
  };
  const control = { go, going, stuck: going && now - goFor.at > 6000 };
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

  const saveOwn = async (q, answer) => {
    const list = prep._extra || [];
    const _extra = list.some((x) => x.id === q.id) ? list.map((x) => (x.id === q.id ? q : x)) : [...list, q];
    if (await save({ ...prep, _extra, [q.id]: answer })) setAdding(null);
  };
  const removeOwn = async (id) => {
    const { [id]: gone, ...rest } = prep;
    if (await save({ ...rest, _extra: (prep._extra || []).filter((x) => x.id !== id) })) setAdding(null);
  };

  let body;
  if (state.phase !== 'lobby') {
    body = html`<${Judge} store=${store} code=${code} momKey=${momKey} state=${state} questions=${withExtras(secret.base, prep)} prep=${prep} game=${game} players=${players} control=${control} />`;
  } else if (prep._done && !editing && qs.every((q) => stepValid(q, prep))) {
    body = html`<${Done} joinUrl=${joinUrl} players=${players} control=${control} onEdit=${() => (setEditing(true), setStep(qs.length + 1))} />`;
  } else if (adding) {
    const q = own.find((x) => x.id === adding);
    body = html`<${OwnQuestion} key=${adding} q=${q} answer=${q && prep[q.id]} error=${saveError} onCancel=${() => setAdding(null)} onSave=${saveOwn} onRemove=${removeOwn} />`;
  } else if (step < 0 && !prep._done) {
    body = html`
      <section class="mom-card mom-welcome">
        <h1 class="wordmark">Merry Christmas, Santhi</h1>
        <p>This year your gift is a game show, and the subject is you.</p>
        <p>Tonight the family will compete to prove who knows you best. Before they can, we need the right answers, and only you have them.</p>
        <p>There are ${qs.length} quick questions. Take as long as you like. Nobody sees what you say until the game.</p>
        <button class="btn" onClick=${() => setStep(firstOpen(qs, prep))}>Start my answers</button>
      </section>
    `;
  } else if (step >= 0 && step < qs.length) {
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
        onNext=${async (p) => (await save({ ...prep, [q.id]: p })) && setStep(editing ? qs.length + 1 : step + 1)}
      />
    `;
  } else if (step === qs.length) {
    // Its own screen, so adding a question is a choice she makes rather than a button she scrolls past.
    body = html`
      <section class="mom-card">
        <p class="mom-progress">One more thing</p>
        <h1>${own.length ? 'Do you want to add another question?' : 'Do you want to ask the family a question of your own?'}</h1>
        <p class="mom-hint">Something only you know the answer to. They pick from four answers, or guess a number.</p>
        ${own.length > 0 &&
        html`
          <ol class="review">
            ${own.map(
              (q) => html`
                <li key=${q.id}>
                  <button type="button" onClick=${() => setAdding(q.id)}>
                    <span class="review-q">${q.prompt}</span>
                    <span class="review-a">${truthText(q, prep)}</span>
                  </button>
                </li>
              `
            )}
          </ol>
        `}
        ${own.length < MAX_EXTRA
          ? html`<button type="button" class="btn" onClick=${() => setAdding('new')}>${own.length ? 'Yes, add another' : 'Yes, add a question'}</button>`
          : html`<p class="mom-hint">That is the most you can add.</p>`}
        <button type="button" class="btn btn-second" onClick=${() => setStep(qs.length + 1)}>${own.length ? "No, that's all" : "No, I don't want to add one"}</button>
        <button type="button" class="btn-quiet" onClick=${() => setStep(qs.length - 1)}>Back</button>
      </section>
    `;
  } else {
    const missing = qs.filter((q) => !stepValid(q, prep));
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
                  ${pickedPhoto(q, prep)
                    ? html`<img class="review-img" src=${pickedPhoto(q, prep)} alt="The photo you picked" />`
                    : html`<span class=${'review-a' + (stepValid(q, prep) ? '' : ' is-missing')}>${truthText(q, prep) ? (q.prep === 'lie' ? 'Your lie: ' : '') + truthText(q, prep) : 'Not answered yet'}</span>`}
                </button>
              </li>
            `
          )}
        </ol>
        <h2 class="review-head">Questions of your own</h2>
        ${own.length === 0 && html`<p class="mom-hint">You chose not to add one. You can still change your mind.</p>`}
        ${own.length > 0 &&
        html`
          <ol class="review">
            ${own.map(
              (q) => html`
                <li key=${q.id}>
                  <button type="button" onClick=${() => setAdding(q.id)}>
                    <span class="review-q">${q.prompt}</span>
                    <span class="review-a">${truthText(q, prep)}</span>
                  </button>
                </li>
              `
            )}
          </ol>
        `}
        ${own.length < MAX_EXTRA
          ? html`<button type="button" class="btn-add" onClick=${() => setAdding('new')}>${own.length ? 'Add another question' : 'Add a question of your own'}</button>`
          : html`<p class="mom-hint">That is the most you can add.</p>`}
        ${saveError && html`<p class="error">${saveError}</p>`}
        <button class="btn" disabled=${missing.length > 0} onClick=${async () => (await save({ ...prep, _done: true })) && setEditing(false)}>
          ${missing.length ? `${missing.length} left to answer` : 'Seal my answers'}
        </button>
      </section>
    `;
  }

  return html`
    <div class="mom">
      <${Edge} />
      <main class="mom-main">${body}</main>
    </div>
  `;
}

// Where she picks up: her first unanswered question, or the screen after the last one.
const firstOpen = (qs, prep) => {
  const i = qs.findIndex((q) => !stepValid(q, prep));
  return i < 0 ? qs.length : i;
};

function PrepStep({ q, index, total, initial, error, onBack, onNext }) {
  const blank = q.type !== 'mc' ? {} : q.prep === 'write' ? { truth: '', decoys: ['', '', ''] } : q.prep === 'lie' ? { truths: ['', ''], lie: '' } : {};
  const [p, setP] = useState(initial || blank);
  const [busy, setBusy] = useState(false);
  const [numText, setNumText] = useState(initial?.value !== undefined ? String(initial.value) : '');
  const ok = prepValid(q, p);
  const next = async () => {
    setBusy(true);
    await onNext(p);
    setBusy(false);
  };
  // Updates build on the latest answer, so filling several boxes quickly never drops one.
  const setDecoy = (i, v) => setP((old) => ({ ...old, decoys: old.decoys.map((d, j) => (j === i ? v : d)) }));
  const typed = q.prep === 'write' ? [p.truth, ...p.decoys] : q.prep === 'lie' ? [p.lie, ...p.truths] : [];
  const dupes = typed.length > 0 && typed.every((s) => s.trim()) && !ok;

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
          <input value=${p.truth} onInput=${(e) => setP((old) => ({ ...old, truth: e.target.value }))} maxlength="60" />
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
      q.prep === 'lie' &&
      html`
        ${p.truths.map(
          (t, i) => html`
            <label class="field" key=${i}>
              <span>True thing ${i + 1}</span>
              <textarea rows="2" maxlength="80" value=${t} onInput=${(e) => setP((old) => ({ ...old, truths: old.truths.map((x, j) => (j === i ? e.target.value : x)) }))}></textarea>
            </label>
          `
        )}
        <label class="field field-lie">
          <span>Your lie</span>
          <textarea rows="2" maxlength="80" value=${p.lie} onInput=${(e) => setP((old) => ({ ...old, lie: e.target.value }))}></textarea>
        </label>
        ${dupes && html`<p class="error">Two of these are the same. Make all three different.</p>`}
      `}

      ${q.type === 'mc' &&
      q.prep === 'pick' &&
      html`
        <div class=${'choices' + (q.options.some((o) => normOpt(o).image) ? ' choices-photos' + (q.options.length > 2 ? ' is-big' : '') : '')}>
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

// Santhi writes a question of her own: the question, how the family answers it, and the right answer.
function OwnQuestion({ q, answer, error, onCancel, onSave, onRemove }) {
  const [prompt, setPrompt] = useState(q?.prompt || '');
  const [type, setType] = useState(q?.type || 'mc');
  const [truth, setTruth] = useState(answer?.truth || '');
  const [decoys, setDecoys] = useState(answer?.decoys || ['', '', '']);
  const [numText, setNumText] = useState(answer?.value !== undefined ? String(answer.value) : '');
  const [busy, setBusy] = useState(false);

  const num = Number(numText.replace(/,/g, ''));
  const p = type === 'mc' ? { truth, decoys } : numText.trim() !== '' && Number.isFinite(num) ? { value: num } : {};
  const shape = type === 'mc' ? { type, prep: 'write' } : { type };
  const ok = prompt.trim().length >= 5 && prepValid(shape, p);
  const dupes = type === 'mc' && [truth, ...decoys].every((s) => s.trim()) && !prepValid(shape, p);
  const looksLikeYear = type === 'number' && Number.isInteger(num) && num >= 1900 && num <= 2100;

  const run = async (fn) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  const submit = () =>
    run(() =>
      onSave(
        { id: q?.id || 'mom-' + uid(), type, prompt: prompt.trim(), ...(looksLikeYear ? { format: 'year' } : {}) },
        type === 'mc' ? { truth: truth.trim(), decoys: decoys.map((d) => d.trim()) } : p
      )
    );

  return html`
    <section class="mom-card">
      <p class="mom-progress">A question of your own</p>
      <h1>${q ? 'Change your question' : 'Ask them something'}</h1>
      <label class="field">
        <span>Your question</span>
        <textarea rows="2" maxlength="110" value=${prompt} onInput=${(e) => setPrompt(e.target.value)} placeholder="What was the name of my first pet?"></textarea>
      </label>
      <fieldset class="kind">
        <legend>How do they answer?</legend>
        <div class="choices">
          <button type="button" class=${'choice' + (type === 'mc' ? ' is-on' : '')} aria-pressed=${type === 'mc'} onClick=${() => setType('mc')}><span>They pick from four answers</span></button>
          <button type="button" class=${'choice' + (type === 'number' ? ' is-on' : '')} aria-pressed=${type === 'number'} onClick=${() => setType('number')}><span>They guess a number, closest wins</span></button>
        </div>
      </fieldset>

      ${type === 'mc' &&
      html`
        <label class="field">
          <span>The real answer</span>
          <input value=${truth} onInput=${(e) => setTruth(e.target.value)} maxlength="60" />
        </label>
        ${decoys.map(
          (d, i) => html`
            <label class="field" key=${i}>
              <span>Fake answer ${i + 1}</span>
              <input value=${d} onInput=${(e) => setDecoys((old) => old.map((x, j) => (j === i ? e.target.value : x)))} maxlength="60" />
            </label>
          `
        )}
        ${dupes && html`<p class="error">Two of these are the same. Make all four different.</p>`}
      `}
      ${type === 'number' &&
      html`
        <label class="field">
          <span>The real answer</span>
          <input inputmode="decimal" value=${numText} onInput=${(e) => setNumText(e.target.value)} />
        </label>
      `}

      ${error && html`<p class="error">${error}</p>`}
      <div class="mom-nav">
        <button type="button" class="btn-quiet" onClick=${onCancel}>Cancel</button>
        <button type="button" class="btn" disabled=${!ok || busy} onClick=${submit}>${busy ? 'Saving' : q ? 'Save my question' : 'Add this question'}</button>
      </div>
      ${q && html`<button type="button" class="btn-quiet" disabled=${busy} onClick=${() => run(() => onRemove(q.id))}>Remove this question</button>`}
    </section>
  `;
}

// The button that moves the game on. The TV does the work, so if it is closed nothing happens.
const GoButton = ({ label, control, disabled }) => html`
  <button class="btn mom-go" disabled=${disabled || control.going} onClick=${control.go}>${control.going ? 'One moment' : label}</button>
  ${control.stuck && html`<p class="mom-hint">Nothing happening? Check that the game is open on the TV.</p>`}
`;

function Done({ joinUrl, players, control, onEdit }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const data = { title: 'Santhi Trivia', text: 'Join my trivia game. It is all about me.', url: joinUrl };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
    } catch {
      /* she closed the share sheet */
    }
  };
  const invite = html`
    <p>${players.length ? 'Anyone still to join can scan this, or you can send them the link.' : 'Now invite the family. Send them the link, or let them scan this.'}</p>
    <${QR} text=${joinUrl} label="Scan to join the game" />
    <button class="btn btn-second" onClick=${share}>${copied ? 'Link copied' : 'Send the link to the family'}</button>
  `;
  return html`
    <section class="mom-card mom-done">
      <h1>Your answers are sealed</h1>
      ${!players.length && invite}
      <h2 class="mom-sub">${players.length ? `${players.length} in the game` : 'Nobody has joined yet'}</h2>
      ${players.length > 0 && html`<div class="mom-joined">${players.map((p) => html`<${Who} key=${p.id} player=${p} />`)}</div>`}
      <${GoButton} label=${players.length ? 'Start the game' : 'Waiting for players'} control=${control} disabled=${!players.length} />
      <p class="mom-hint">You run the game from this phone, so keep this page open. Start when everyone is in and the game is on the TV. Along the way you will pick your favourite answers and rank the players, right here.</p>
      ${players.length > 0 && invite}
      <button class="btn-quiet" onClick=${onEdit}>Change my answers</button>
    </section>
  `;
}

function Judge({ store, code, momKey, state, questions, prep, game, players, control }) {
  // Santhi's choice belongs to one question. Keeping the question with it means a choice from the
  // last question can never leak into the next one.
  const [picked, setPicked] = useState({ key: '', value: null });
  const [sentFor, setSentFor] = useState('');
  const [error, setError] = useState('');
  const key = state.q ? state.q.id + ':' + state.startsAt : '';
  const now = useNow(store, 250);
  const choice = picked.key === key ? picked.value : null;
  const setChoice = (value) => setPicked({ key, value });
  const full = state.q ? playable(questions, prep).find((q) => q.id === state.q.id) : null;
  const mine = full && needsPrep(full) && full.type === 'mc' ? truthOf(full, prep)?.correct : undefined;
  const self = !!state.q?.self;
  const said = full && needsPrep(full) && !self && !pickedPhoto(full, prep) ? truthText(full, prep) : '';
  const saidLabel = full?.prep === 'lie' ? 'Your lie' : 'You said';
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  // A ranking round: she puts the people playing in order, right now, while they guess their spot.
  const myOrder = self ? state.reveal?.order || (Array.isArray(choice) ? choice : []) : [];
  const orderList = html`<ol class="mom-order">${myOrder.map((id, i) => html`<li key=${id}><span>${i + 1}</span><${Who} player=${byId[id]} /></li>`)}</ol>`;
  const ranking = () => {
    if (sentFor === key) return html`<section class="mom-card"><h1>Locked in</h1><p>Your order goes up on the TV as soon as everyone has guessed their spot. Be ready to defend it.</p>${orderList}</section>`;
    const order = Array.isArray(choice) ? choice : [];
    return html`
      <section class="mom-card">
        <p class="mom-progress">Question ${state.qi + 1} of ${state.total}</p>
        <h1>${state.q.momPrompt || state.q.prompt}</h1>
        <p class="mom-hint">${state.q.momHint || 'They are each guessing where you will put them.'}</p>
        <${RankPicker} items=${state.q.items} value=${order} onChange=${setChoice} top=${state.q.top} bottom=${state.q.bottom} />
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${!liveOrder(state.q, { order })} onClick=${pick}>This is my order</button>
      </section>
    `;
  };

  const pick = async () => {
    setError('');
    try {
      const ok = await store.momPick(code, momKey, state.q.id, self ? { order: choice } : choice);
      if (!ok) throw new Error('refused');
      setSentFor(key);
    } catch {
      setError("That didn't send. Tap the button again.");
    }
  };

  if (self && (state.phase === 'question' || state.phase === 'judging')) return ranking();
  if (state.phase === 'judging') {
    if (sentFor === key) return html`<section class="mom-card"><h1>Chosen</h1><p>Look at the TV to see who wrote it.</p></section>`;
    const up = cardsShown(state, now);
    const allUp = up >= (state.shortAnswers || []).length;
    return html`
      <section class="mom-card">
        <p class="mom-progress">You are the judge</p>
        <h1>${state.q.prompt}</h1>
        ${state.q.image && html`<img class="mom-pic" src=${state.q.image} alt="" />`}
        <p class="mom-hint">${allUp ? "Tap your favourite. You won't see who wrote it until you choose." : 'The answers are going up on the TV one at a time. Read along.'}</p>
        <div class="choices">
          ${(state.shortAnswers || []).slice(0, up).map(
            (a) => html`<button type="button" key=${a.k} class=${'choice' + (choice === a.k ? ' is-on' : '')} aria-pressed=${choice === a.k} onClick=${() => setChoice(a.k)}><span>${a.text}</span></button>`
          )}
        </div>
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${choice === null || !allUp} onClick=${pick}>This one is my favourite</button>
      </section>
    `;
  }
  if (state.phase === 'question') {
    const photos = state.q.type === 'mc' && state.q.options.some((o) => o.image);
    return html`
      <section class="mom-card">
        <p class="mom-progress">Question ${state.qi + 1} of ${state.total}</p>
        <h1>${state.q.prompt}</h1>
        ${state.q.type === 'short'
          ? html`<p>They are writing their answers. You pick your favourite next.</p>${state.q.image && html`<img class="mom-pic" src=${state.q.image} alt="" />`}`
          : photos
              ? html`
                  <p>${mine === undefined ? 'They are choosing between these right now.' : 'They are guessing which one you picked.'}</p>
                  <div class=${'mom-photos' + (state.q.options.length > 2 ? ' is-grid' : '')}>
                    ${state.q.options.map(
                      (o, i) => html`
                        <figure key=${o.k} class=${o.k === mine ? 'is-mine' : ''}>
                          <img src=${o.image} alt=${'Photo ' + LETTERS[i]} />
                          <figcaption>${LETTERS[i]}${o.k === mine ? ', your pick' : ''}</figcaption>
                        </figure>
                      `
                    )}
                  </div>
                `
              : html`<p>They are answering now.</p>${said && html`<p class="mom-said">${saidLabel}: <b>${said}</b></p>`}`}
      </section>
    `;
  }
  if (state.phase === 'final') {
    return html`<section class="mom-card"><h1 class="wordmark">That's the game</h1><p>The scores are going up on the TV.</p><p>${game.meta?.closing || 'Merry Christmas.'}</p></section>`;
  }
  // The answer is up on the TV. Nothing moves until Santhi says so.
  const last = state.qi >= state.total - 1;
  if (state.reveal?.secret) {
    return html`
      <section class="mom-card">
        <h1>Look at the TV</h1>
        <p>This one is for you.</p>
        <p class="mom-hint">Take your time. Tap when you are ready to see the scores.</p>
        <${GoButton} label=${last ? 'Show the final scores' : 'Next question'} control=${control} />
      </section>
    `;
  }
  const won = state.reveal?.answers?.find((a) => a.k === state.reveal.pick);
  return html`
    <section class="mom-card">
      <p class="mom-progress">Question ${state.qi + 1} of ${state.total}</p>
      <h1>The answer is on the TV</h1>
      ${said && html`<p class="mom-said">${saidLabel}: <b>${said}</b></p>`}
      ${won && html`<p class="mom-said">Your favourite: <b>${won.text}</b></p>`}
      ${self && myOrder.length > 0 && html`<p>Your list. The stickers on the TV show where they each thought they were.</p>${orderList}`}
      <p class="mom-hint">Take your time. Tap when the room is ready to move on.</p>
      <${GoButton} label=${last ? 'Show the final scores' : 'Next question'} control=${control} />
    </section>
  `;
}
