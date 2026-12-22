// Hooks and small components shared by the TV, the phones and Santhi's screen.

import { html, useState, useEffect, useMemo, useRef } from '../vendor/preact-htm.js';
import { avatarSvg } from './avatars.js';

// Selfies are too big to send with every update, so each screen fetches them once and keeps them
// here. A player whose face is a selfie has a short code beginning "ph" where a drawn face has its id.
const photos = new Map();
export const isPhoto = (id) => typeof id === 'string' && id.startsWith('ph');
export const rememberPhoto = (id, url) => isPhoto(id) && url && photos.set(id, url);

export function useGame(store, code) {
  const [snap, setSnap] = useState({ game: null, players: [], loaded: false });
  const [, setSeen] = useState(0);
  const asked = useRef(0);
  useEffect(() => {
    const missing = snap.players.some((p) => isPhoto(p.emoji) && !photos.has(p.emoji));
    if (!missing || !store.photos || Date.now() - asked.current < 3000) return;
    asked.current = Date.now();
    store
      .photos(code)
      .then((list) => {
        (list || []).forEach((x) => rememberPhoto(x.emoji, x.photo));
        setSeen((n) => n + 1);
      })
      .catch(() => {});
  }, [snap.players]);
  useEffect(
    () =>
      store.watch(code, ({ game, players }) =>
        setSnap((old) => {
          // Never step backwards if an older read lands after a newer one.
          if (old.game && game && game.updated < old.game.updated) return { ...old, players };
          return { game, players, loaded: true };
        })
      ),
    [store, code]
  );
  return snap;
}

// The shared clock, re-read every `ms` so countdowns tick.
export function useNow(store, ms = 250) {
  const [now, setNow] = useState(store.now());
  useEffect(() => {
    const t = setInterval(() => setNow(store.now()), ms);
    return () => clearInterval(t);
  }, [store, ms]);
  return now;
}

export function QR({ text, label }) {
  const svg = useMemo(() => {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c + 2} ${r + 2}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="${label || 'QR code'}"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#2b2622"/></svg>`;
  }, [text]);
  return html`<div class="qr" dangerouslySetInnerHTML=${{ __html: svg }}></div>`;
}

// The woven gold band that frames every screen.
export const Edge = ({ flip }) => html`<div class=${'edge' + (flip ? ' edge-flip' : '')} aria-hidden="true"></div>`;

export const SHAPES = ['▲', '◆', '●', '■', '★', '⬟'];
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// A player's face: the selfie they took when they joined, or a drawn face if they skipped it.
export function Avatar({ id, title }) {
  const svg = useMemo(() => (isPhoto(id) ? '' : avatarSvg(id)), [id]);
  if (isPhoto(id)) return html`<span class="av av-photo" title=${title}>${photos.has(id) && html`<img src=${photos.get(id)} alt="" />`}</span>`;
  return html`<span class="av" title=${title} dangerouslySetInnerHTML=${{ __html: svg }}></span>`;
}

// Face and name together, inline in a sentence or a list.
export const Who = ({ player }) => html`<span class="who"><${Avatar} id=${player?.emoji} /><span>${player?.name || 'Someone'}</span></span>`;

export const Chip = ({ player, children }) => html`
  <span class="chip"><${Avatar} id=${player?.emoji} /><span class="chip-name">${player?.name || 'Someone'}</span>${children}</span>
`;

// Tap items in order. Tap a numbered item again to take it (and everything after it) back out.
export function RankPicker({ items, value, onChange, top, bottom }) {
  const order = value || [];
  const tap = (k) => {
    const at = order.indexOf(k);
    onChange(at >= 0 ? order.slice(0, at) : [...order, k]);
  };
  return html`
    <div class="rank">
      <p class="rank-how">Tap them in order. 1 is “${top}”, ${items.length} is “${bottom}”.</p>
      <ul class="rank-list">
        ${items.map((it) => {
          const at = order.indexOf(it.k);
          return html`
            <li key=${it.k}>
              <button type="button" class=${'rank-item' + (at >= 0 ? ' is-set' : '')} onClick=${() => tap(it.k)} aria-pressed=${at >= 0}>
                <span class="rank-num">${at >= 0 ? at + 1 : ''}</span>
                ${it.av && html`<${Avatar} id=${it.av} />`}
                <span class="rank-text">${it.text}</span>
              </button>
            </li>
          `;
        })}
      </ul>
      ${order.length > 0 && html`<button type="button" class="btn-quiet" onClick=${() => onChange([])}>Start over</button>`}
    </div>
  `;
}

export function Confetti({ count = 46 }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 6,
        dur: 5 + Math.random() * 5,
        size: 0.6 + Math.random() * 0.9,
        hue: i % 4,
        spin: Math.random() * 360,
      })),
    [count]
  );
  return html`
    <div class="confetti" aria-hidden="true">
      ${bits.map(
        (b, i) => html`<i key=${i} class=${'petal petal-' + b.hue} style=${`left:${b.left}%;animation-delay:-${b.delay}s;animation-duration:${b.dur}s;font-size:${b.size}em;--spin:${b.spin}deg`}></i>`
      )}
    </div>
  `;
}

export const Notice = ({ title, children }) => html`
  <main class="notice">
    <${Edge} />
    <div class="notice-body">
      <h1>${title}</h1>
      <p>${children}</p>
    </div>
  </main>
`;
