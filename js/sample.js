// sample.html: the TV, Santhi's phone and two players' phones side by side, in a made-up game
// that lives only in this browser. Nothing here touches the real game.
//
// The answers below are invented so there is something to look at. Four more players, who have
// no phone on screen, answer in the background so the rounds have six people in them.

import { createLocalStore } from './store-local.js';

const SAMPLE = {
  // The first two have a phone on screen.
  players: [
    { id: 'sample-priya', name: 'Priya', emoji: 'a02' },
    { id: 'sample-arjun', name: 'Arjun', emoji: 'a05' },
    { id: 'sample-dad', name: 'Dad', emoji: 'a06' },
    { id: 'sample-grandma', name: 'Grandma', emoji: 'a11' },
    { id: 'sample-ravi', name: 'Uncle Ravi', emoji: 'a13' },
    { id: 'sample-meena', name: 'Meena', emoji: 'a08' },
  ],
  // What Santhi said in her prep session.
  prep: {
    movie: { truth: 'The Sound of Music', decoys: ['Home Alone', 'Titanic', 'Sholay'] },
    'dog-pet': { correct: 3 },
    unread: { value: 1432 },
    wordle: { truth: 'ADIEU', decoys: ['CRANE', 'STARE', 'AUDIO'] },
    'two-truths': { truths: ['I once won a dance competition', 'I failed my first driving test'], lie: 'I have never eaten sushi' },
    'free-trip': { truth: 'Hawaii', decoys: ['Paris', 'Tokyo', 'Banff'] },
    _done: true,
  },
  // What each player taps, in the order of `players`. Photo options go by file name.
  picks: {
    'photo-1': ['k4t', 'w9b', 'k4t', 'k4t', 'w9b', 'k4t'],
    movie: ['The Sound of Music', 'Sholay', 'Home Alone', 'The Sound of Music', 'Titanic', 'The Sound of Music'],
    'dog-pet': ['pet1', 'pet4', 'pet2', 'pet4', 'pet3', 'pet4'],
    'photo-2': ['h2r', 'h2r', 'm7c', 'h2r', 'm7c', 'h2r'],
    wordle: ['ADIEU', 'CRANE', 'ADIEU', 'AUDIO', 'STARE', 'CRANE'],
    'two-truths': ['I have never eaten sushi', 'I once won a dance competition', 'I have never eaten sushi', 'I failed my first driving test', 'I failed my first driving test', 'I have never eaten sushi'],
    'free-trip': ['Hawaii', 'Tokyo', 'Hawaii', 'Paris', 'Banff', 'Hawaii'],
    'photo-3': ['d5x', 'd5x', 'q3n', 'd5x', 'd5x', 'q3n'],
  },
  numbers: { unread: [900, 12000, 1500, 40, 2500, 800] },
  // How Santhi ranks the players when a ranking round comes up, by name.
  rankings: {
    race: ['Dad', 'Priya', 'Uncle Ravi', 'Grandma', 'Meena', 'Arjun'],
    friend: ['Arjun', 'Uncle Ravi', 'Dad', 'Priya', 'Meena', 'Grandma'],
  },
  // Where each player thinks Santhi will rank them.
  spots: { race: [1, 1, 2, 4, 5, 2], friend: [2, 1, 1, 6, 4, 3] },
  written: {
    shabu: ['Did someone say cheese?', 'I will come down when the vacuum is gone.', 'This is my step now. Pay the toll.', 'I heard the fridge open.', 'Nobody move. I dropped a treat.', 'I am the manager of these stairs.'],
    arrested: [
      'Petting a police dog without asking.',
      'Going the wrong way around a roundabout. Twice.',
      'Refusing to leave Costco at closing time.',
      'Bringing home a third dog and hiding it.',
      'Arguing with a parking meter and winning.',
      'Smuggling leftovers out of a wedding.',
    ],
    'first-law': [
      'Dogs are welcome in every restaurant.',
      'Roundabouts are cancelled.',
      'Free samples at Costco are a human right.',
      'Everyone calls their mother once a day.',
      'Nobody leaves the house without a jacket.',
      'Guests must take leftovers home.',
    ],
    surprise: [
      'She remembers every little thing you tell her.',
      'Her laugh. You can hear it from the driveway.',
      'She never lets anyone leave hungry.',
      'She shows up, every single time.',
      'She makes every house feel like home.',
      'She stops for every dog, and they all love her back.',
    ],
  },
  // Whose written answer Santhi picks, as a position in `players`.
  favourite: { shabu: 2, arrested: 1, 'first-law': 3 },
};

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = createLocalStore();
const params = new URLSearchParams(location.search);

// Each visit gets its own game, kept in the address so a reload carries on with it.
let code = (params.get('g') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
if (!code) {
  code = 'smp' + Date.now().toString(36);
  history.replaceState(null, '', '?g=' + code);
  // Clear out sample games from earlier visits.
  Object.keys(localStorage)
    .filter((k) => /^mt:(me:|sent:)?smp[a-z0-9]+/.test(k) && !k.includes(code))
    .forEach((k) => localStorage.removeItem(k));
}

const frames = { tv: $('f-tv'), mom: $('f-mom'), p1: $('f-p1'), p2: $('f-p2') };
const phones = [frames.p1, frames.p2];
let game = null;
let players = [];
const acts = new Map();

async function setUp() {
  const fresh = !localStorage.getItem(`mt:${code}:game`);
  await store.getGame(code);
  if (fresh) {
    await store.savePrep(code, 'mom', SAMPLE.prep);
    for (const p of SAMPLE.players) await store.join(code, p);
  }
  // The two phones on screen are already signed in as the first two players.
  SAMPLE.players.slice(0, 2).forEach((p, i) => localStorage.setItem(`mt:me:${code}:${i + 1}`, JSON.stringify(p)));
  $('c-p1').textContent = `${SAMPLE.players[0].name}'s phone`;
  $('c-p2').textContent = `${SAMPLE.players[1].name}'s phone`;

  const link = (extra) => `index.html?backend=local&g=${code}&${extra}`;
  frames.tv.src = link('host=host');
  frames.mom.src = link('mom=mom');
  frames.p1.src = link('seat=1');
  frames.p2.src = link('seat=2');

  store.watch(code, (now) => {
    game = now.game;
    players = now.players;
    // After "Play again" the TV clears the room; put the background players back.
    if (game?.state.phase === 'lobby') {
      SAMPLE.players.slice(2).forEach((p) => {
        if (!players.some((x) => x.id === p.id)) store.join(code, p);
      });
    }
    describe();
  });
  setInterval(tick, 300);
}

// ---------- the bar at the top

function describe() {
  const st = game?.state || { phase: 'lobby' };
  const n = st.q ? `Question ${st.qi + 1} of ${st.total}` : '';
  const text = {
    lobby: 'Everyone has joined and Santhi has finished her answers. She starts the game from her phone.',
    question: st.q?.secret ? `${n}. The surprise: the TV and Santhi's phone show a fake question. Everyone else is told to write their favourite thing about her.` : Date.now() < st.startsAt ? `${n} is coming up.` : st.q?.self ? `${n}. Santhi ranks everyone on her phone while they each guess their own spot.` : `${n}. Everyone is answering.`,
    judging: st.q?.self ? `${n}. Everyone has guessed. The TV waits for Santhi to finish her ranking.` : `${n}. The answers pop up one at a time, then Santhi picks on her phone.`,
    reveal: st.reveal?.secret ? `${n}. The TV tells Santhi the question was fake, then shows what everyone wrote about her. Nobody scores.` : `${n}. The answer is on the TV. It stays there until Santhi taps her button.`,
    final: 'The final scores, shown for the first time.',
  }[st.phase];
  $('status').textContent = text || '';
  const label = {
    lobby: "Tap Santhi's Start",
    question: 'Everyone is answering',
    judging: 'Santhi is choosing',
    reveal: "Tap Santhi's Next",
    final: 'That was the last one',
  }[st.phase];
  $('next').textContent = label || 'Next';
  $('next').disabled = !momButton();
}

// Santhi moves the game on from her phone. This presses her button for you.
const momButton = () => {
  const b = frames.mom.contentDocument?.querySelector('.mom-go');
  return b && !b.disabled ? b : null;
};
$('next').addEventListener('click', () => {
  const b = momButton();
  if (!b) return;
  show(b);
  b.click();
});
$('restart').addEventListener('click', () => {
  location.href = location.pathname;
});

// ---------- playing the phones

const auto = () => $('auto').checked;
function show(el) {
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function valueFor(q, i) {
  if (q.type === 'mc') {
    const want = SAMPLE.picks[q.id]?.[i];
    const at = q.options.findIndex((o) => (o.text && o.text === want) || (o.image && want && o.image.includes(`/${want}.`)));
    const idx = at >= 0 ? at : (i + q.id.length) % q.options.length;
    return { idx, k: q.options[idx].k };
  }
  if (q.type === 'number') return SAMPLE.numbers[q.id]?.[i] ?? 10 * (i + 1);
  if (q.type === 'rank' && q.self) return Math.min(q.items.length, SAMPLE.spots[q.id]?.[i] ?? i + 1);
  if (q.type === 'rank') return q.items.map((it) => it.k);
  return SAMPLE.written[q.id]?.[i] ?? `Sample answer ${i + 1}`;
}

// Type into a field the way a thumb would, so the phone shows the words going in.
async function type(el, text) {
  const win = el.ownerDocument.defaultView;
  const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, 'value').set;
  for (let n = 1; n <= text.length; n++) {
    set.call(el, text.slice(0, n));
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
    await wait(26);
  }
}


// A phone that is on screen: tap its real buttons.
async function tapPhone(frame, q, i) {
  const doc = frame.contentDocument;
  // The surprise round opens with a stop screen. Tap through it first.
  const gate = doc?.querySelector('.hush .btn');
  if (gate) {
    gate.click();
    await wait(900);
  }
  const form = doc?.querySelector('.answer');
  if (!form) return false;
  const v = valueFor(q, i);
  if (q.type === 'mc') {
    const b = form.querySelectorAll('.pick')[v.idx];
    if (!b) return false;
    b.click();
    return true;
  }
  if (q.type === 'rank' && q.self) {
    const spot = form.querySelectorAll('.spot')[v - 1];
    if (!spot) return false;
    spot.click();
    await wait(800);
    const go = doc.querySelector('.answer > .btn');
    if (!go || go.disabled) return false;
    go.click();
    return true;
  }
  const field = form.querySelector(q.type === 'number' ? 'input' : 'textarea');
  if (!field) return false;
  show(field);
  await type(field, String(v));
  await wait(600);
  const go = doc.querySelector('.answer form .btn');
  if (!go || go.disabled) return false;
  go.click();
  return true;
}

// A player with no phone on screen: send the answer straight in.
async function sendAnswer(q, p, i) {
  const v = valueFor(q, i);
  await store.answer(code, q.id, p.id, q.type === 'mc' ? v.k : v);
  return true;
}

async function momPicks(st) {
  const doc = frames.mom.contentDocument;
  const choices = [...(doc?.querySelectorAll('.choice') || [])];
  if (!choices.length || choices.length < (st.shortAnswers || []).length) return false;
  const want = SAMPLE.written[st.q.id]?.[SAMPLE.favourite[st.q.id]];
  const c = choices.find((b) => b.textContent.trim() === want) || choices[0];
  show(c);
  await wait(500);
  c.click();
  await wait(1100);
  const go = doc.querySelector('.mom-card > .btn');
  if (!go || go.disabled) return false;
  show(go);
  go.click();
  return true;
}

// A ranking round: Santhi taps the players into her order on her phone, then locks it in.
async function momRanks(st) {
  const doc = frames.mom.contentDocument;
  const items = [...(doc?.querySelectorAll('.rank-item') || [])];
  if (items.length < st.q.items.length) return false;
  const want = (SAMPLE.rankings[st.q.id] || []).filter((n) => st.q.items.some((it) => it.text === n));
  const names = [...want, ...st.q.items.map((it) => it.text).filter((n) => !want.includes(n))];
  for (const n of names) {
    const b = [...doc.querySelectorAll('.rank-item')].find((x) => x.querySelector('.rank-text')?.textContent.trim() === n);
    if (!b) return false;
    if (b.classList.contains('is-set')) continue;
    show(b);
    b.click();
    await wait(700);
  }
  await wait(900);
  const go = doc.querySelector('.mom-card > .btn');
  if (!go || go.disabled) return false;
  show(go);
  go.click();
  return true;
}

// Do something once. If it could not be done yet, it is tried again on the next tick.
function once(key, fn) {
  if (acts.has(key)) return;
  acts.set(key, 'busy');
  fn()
    .then((ok) => (ok ? acts.set(key, 'done') : acts.delete(key)))
    .catch(() => acts.delete(key));
}

function tick() {
  describe();
  const st = game?.state;
  if (!st?.q) return;
  const now = Date.now();
  const key = st.q.id + ':' + st.startsAt;

  if (st.phase === 'question' && now >= st.startsAt) {
    SAMPLE.players.forEach((p, i) => {
      const onScreen = i < phones.length;
      if (onScreen && !auto()) return;
      if (!players.some((x) => x.id === p.id)) return;
      const due = st.startsAt + (st.q.type === 'short' ? 2500 + i * 2800 : 2200 + i * 1800);
      if (now < due) return;
      once(`${key}:${p.id}`, () => (onScreen ? tapPhone(phones[i], st.q, i) : sendAnswer(st.q, p, i)));
    });
  }
  if (st.q.self && auto() && (st.phase === 'question' || st.phase === 'judging') && now >= st.startsAt + 1500) once(`${key}:rank`, () => momRanks(st));
  if (st.phase === 'judging' && !st.q.self && auto()) {
    // Give the cards time to pop up on the TV, and a beat to read them.
    if (now >= (st.judgingAt || 0) + 1200 + (st.shortAnswers || []).length * 2400 + 2500) once(`${key}:mom`, () => momPicks(st));
  }
}

// ---------- fitting the four screens on the page

const TV = { w: 1280, h: 720 };
const PHONE_W = 375;

function place(id, frame, x, y, w, h, fw, fh) {
  const el = $(id);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.width = w + 'px';
  const box = el.querySelector('.box');
  box.style.width = w + 'px';
  box.style.height = h + 'px';
  frame.style.width = fw + 'px';
  frame.style.height = fh + 'px';
  frame.style.transform = `scale(${w / fw})`;
}

function layout() {
  const pad = 12;
  const gap = 10;
  const cap = 22;
  const stage = $('stage');
  const W = stage.clientWidth - pad * 2;
  const H = stage.clientHeight - pad * 2;
  if (W < 200 || H < 200) return;

  if (W / H > 1.55) {
    // Wide window: everything in one row.
    const h = H - cap;
    let s = h / 667;
    let pw = PHONE_W * s;
    let tvW = W - 3 * pw - 3 * gap;
    if (tvW * (9 / 16) > h) tvW = h * (16 / 9);
    const tvH = tvW * (9 / 16);
    place('s-tv', frames.tv, pad, pad, tvW, tvH, TV.w, TV.h);
    ['s-mom', 's-p1', 's-p2'].forEach((id, i) => {
      place(id, [frames.mom, frames.p1, frames.p2][i], pad + tvW + gap + i * (pw + gap), pad, pw, h, PHONE_W, h / s);
    });
    return;
  }

  // Tall window: the TV on top, the three phones underneath.
  let tvW = W;
  let tvH = tvW * (9 / 16);
  let phoneH = H - tvH - cap * 2 - gap;
  if (phoneH < H * 0.42) {
    phoneH = H * 0.42;
    tvH = H - phoneH - cap * 2 - gap;
    tvW = tvH * (16 / 9);
  }
  let s = Math.min(1, (W - gap * 2) / 3 / PHONE_W);
  if (phoneH / s < 600) s = phoneH / 600;
  const pw = PHONE_W * s;
  const rowW = pw * 3 + gap * 2;
  place('s-tv', frames.tv, pad + (W - tvW) / 2, pad, tvW, tvH, TV.w, TV.h);
  ['s-mom', 's-p1', 's-p2'].forEach((id, i) => {
    place(id, [frames.mom, frames.p1, frames.p2][i], pad + (W - rowW) / 2 + i * (pw + gap), pad + cap + tvH + gap, pw, phoneH, PHONE_W, phoneH / s);
  });
}

// The bar can change height (fonts loading, wrapping), so follow the stage itself.
new ResizeObserver(layout).observe($('stage'));
layout();
setUp();
