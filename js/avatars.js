// The little faces players pick when they join. Each one is a plain line drawing on a coloured
// disc, told apart by its hair and its colour. A player's choice is stored as the avatar's id.

const INK = '#2b2622';
const FACE = '#fffdf7';
const DARK = '#2b2622';
const BROWN = '#7d4e2d';
const GREY = '#cfc8bc';
const RED = '#b23a26';

const line = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const crop = (fill) => `<path d="M12 32C11 11 53 11 52 32C44 25 38 27 32 27C26 27 20 25 12 32Z" fill="${fill}" ${line}/>`;
const glasses = `<g fill="rgb(255 255 255 / 0.5)" ${line} stroke-width="2.2"><circle cx="24.5" cy="38" r="5.6"/><circle cx="39.5" cy="38" r="5.6"/><path d="M30.1 38h3.8" fill="none"/></g>`;

// Each style gives what sits behind the head and what sits on top of it.
const STYLES = {
  crop: (h) => ({ top: crop(h) }),
  part: (h) => ({ top: `<path d="M12 33C9 11 50 7 53 31C47 22 35 20 25 26C20 29 16 31 12 33Z" fill="${h}" ${line}/>` }),
  bun: (h) => ({ back: `<circle cx="32" cy="11" r="7.5" fill="${h}" ${line}/>`, top: crop(h) }),
  curls: (h) => ({
    top: [[15, 28, 7], [22, 19, 8], [32, 15, 8.5], [42, 19, 8], [49, 28, 7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${h}" ${line}/>`).join(''),
  }),
  long: (h) => ({
    back: `<path d="M8 62V32C8 7 56 7 56 32V62Z" fill="${h}" ${line}/>`,
    top: `<path d="M13 31C16 15 48 15 51 31C42 24 22 24 13 31Z" fill="${h}" ${line}/>`,
  }),
  bob: (h) => ({
    back: `<path d="M8 50V32C8 8 56 8 56 32V50Q32 60 8 50Z" fill="${h}" ${line}/>`,
    top: `<path d="M13 30C14 13 50 13 51 30Z" fill="${h}" ${line}/>`,
  }),
  spiky: (h) => ({ top: `<path d="M12 32L13 17L21 23L25 9L32 20L39 8L43 22L51 15L52 32C44 26 20 26 12 32Z" fill="${h}" ${line}/>` }),
  pigtails: (h) => ({ back: `<circle cx="9" cy="31" r="7" fill="${h}" ${line}/><circle cx="55" cy="31" r="7" fill="${h}" ${line}/>`, top: crop(h) }),
  ponytail: (h) => ({ back: `<path d="M48 20C60 16 62 34 55 44C54 36 52 30 46 26Z" fill="${h}" ${line}/>`, top: crop(h) }),
  bald: (h) => ({ top: `<path d="M12.5 34q-3-5 1-9M51.5 34q3-5-1-9" fill="none" ${line} stroke="${h}" stroke-width="4"/>` }),
  cap: () => ({ top: `<path d="M13 30C13 9 51 9 51 30Z" fill="${RED}" ${line}/><path d="M12 30H56q3 0 3 3t-3 3H12Z" fill="${RED}" ${line}/>` }),
  toque: () => ({
    top: `<path d="M13 28C13 8 51 8 51 28Z" fill="${RED}" ${line}/><rect x="10" y="25" width="44" height="8" rx="4" fill="${FACE}" ${line}/><circle cx="32" cy="8" r="5" fill="${FACE}" ${line}/>`,
  }),
  bow: (h) => ({ top: crop(h) + `<path d="M40 14L31 9V20ZM40 14L49 9V20Z" fill="${RED}" ${line}/><circle cx="40" cy="14.5" r="2.6" fill="${RED}" ${line}/>` }),
};

const EXTRAS = {
  glasses,
  moustache: (h) => `<path d="M24 45q4-5 8-1q4-4 8 1q-4 3-8 0q-4 3-8 0Z" fill="${h}" ${line} stroke-width="2"/>`,
  beard: (h) => `<path d="M12.6 40C13 64 51 64 51.4 40C46 47 40 44 32 44C24 44 18 47 12.6 40Z" fill="${h}" ${line}/><path d="M27 49q5 3.5 10 0" fill="none" stroke="${FACE}" stroke-width="2.5" stroke-linecap="round"/>`,
};

export const AVATARS = [
  { id: 'a01', bg: '#f1d47a', style: 'crop', hair: DARK },
  { id: 'a02', bg: '#f4b8a6', style: 'long', hair: DARK },
  { id: 'a03', bg: '#c5dfb4', style: 'curls', hair: DARK },
  { id: 'a04', bg: '#dcc8ec', style: 'bun', hair: DARK },
  { id: 'a05', bg: '#b9d0ee', style: 'spiky', hair: DARK },
  { id: 'a06', bg: '#f0b27a', style: 'bald', hair: DARK, extras: ['glasses'] },
  { id: 'a07', bg: '#9fd3c7', style: 'cap' },
  { id: 'a08', bg: '#f1d47a', style: 'pigtails', hair: BROWN },
  { id: 'a09', bg: '#9fd3c7', style: 'bob', hair: BROWN },
  { id: 'a10', bg: '#b9d0ee', style: 'part', hair: BROWN },
  { id: 'a11', bg: '#dcc8ec', style: 'bun', hair: GREY, extras: ['glasses'] },
  { id: 'a12', bg: '#c5dfb4', style: 'crop', hair: GREY, extras: ['moustache'] },
  { id: 'a13', bg: '#f4b8a6', style: 'crop', hair: DARK, extras: ['beard'] },
  { id: 'a14', bg: '#c5dfb4', style: 'toque' },
  { id: 'a15', bg: '#f0b27a', style: 'bow', hair: DARK },
  { id: 'a16', bg: '#f4b8a6', style: 'ponytail', hair: BROWN },
];

const BY_ID = Object.fromEntries(AVATARS.map((a) => [a.id, a]));

// Anything that isn't one of our ids (an old emoji, say) still gets a face, always the same one.
const pick = (id) => {
  if (BY_ID[id]) return BY_ID[id];
  let h = 0;
  for (const ch of String(id || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
};

// Every drawing gets its own clip id. A shared one breaks as soon as the first copy on the page is hidden.
let drawn = 0;

export function avatarSvg(id) {
  const a = pick(id);
  const clip = 'av-disc-' + ++drawn;
  const { back = '', top = '' } = STYLES[a.style](a.hair);
  const extras = a.extras || [];
  const noMouth = extras.includes('beard') || extras.includes('moustache');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">
<defs><clipPath id="${clip}"><circle cx="32" cy="32" r="30"/></clipPath></defs>
<circle cx="32" cy="32" r="30.5" fill="${a.bg}"/>
<g clip-path="url(#${clip})">${back}
<circle cx="32" cy="37" r="20" fill="${FACE}" ${line}/>
<circle cx="20.5" cy="45" r="3.2" fill="#f4b8a6" opacity="0.75"/><circle cx="43.5" cy="45" r="3.2" fill="#f4b8a6" opacity="0.75"/>
<circle cx="24.5" cy="38" r="2.4" fill="${INK}"/><circle cx="39.5" cy="38" r="2.4" fill="${INK}"/>
${noMouth ? '' : `<path d="M26 46q6 5 12 0" fill="none" ${line}/>`}
${extras.includes('beard') ? EXTRAS.beard(a.hair) : ''}${top}${extras.includes('glasses') ? EXTRAS.glasses : ''}${extras.includes('moustache') ? EXTRAS.moustache(a.hair) : ''}</g>
<circle cx="32" cy="32" r="30.5" fill="none" stroke="${INK}" stroke-width="2.5"/>
</svg>`;
}
