// Picks the screen from the link:
//   (no key)       a player's phone
//   ?host=<key>    the TV
//   ?mom=<key>     Santhi's phone (this is the link behind the gift QR code)
//   ?g=<code>      a different game, e.g. ?g=test for rehearsals
//   ?seat=2        a second player in the same browser (for rehearsing alone with several tabs)

import { html, render, useState, useEffect } from '../vendor/preact-htm.js';
import { config } from './config.js';
import { createLocalStore } from './store-local.js';
import { createSupabaseStore } from './store-supabase.js';
import { Host } from './host.js';
import { Player } from './player.js';
import { Mom } from './mom.js';
import { Notice } from './ui.js';
import { show, questions } from '../content/questions.js';
import { withExtras } from './questions.js';

const params = new URLSearchParams(location.search);
const code = (params.get('g') || config.defaultGame).toLowerCase().replace(/[^a-z0-9-]/g, '');
const hostKey = params.get('host');
const momKey = params.get('mom');
const seat = (params.get('seat') || '').replace(/[^a-z0-9]/gi, '');
const role = hostKey ? 'host' : momKey ? 'mom' : 'player';
const local = params.get('backend') === 'local' || config.backend !== 'supabase';

const base = location.origin + location.pathname;
const extra = new URLSearchParams();
if (code !== config.defaultGame) extra.set('g', code);
if (params.get('backend')) extra.set('backend', params.get('backend'));
const joinUrl = base + (extra.toString() ? '?' + extra : '');

document.documentElement.dataset.role = role;
// Name the browser tab by who it is for, so several tabs on one computer can be told apart.
const who = { host: 'TV', mom: "Santhi's phone" }[role] || (seat ? `Player ${seat}` : '');
if (who) document.title = `${who} | Santhi Trivia`;

// The questions and wording live in content/questions.js; the store only holds what changes
// during a game. Stitch the two together so the screens see one game.
const withContent = (s) => ({
  ...s,
  load: async (c, k) => {
    const r = await s.load(c, k);
    if (!r || !r.role) return null;
    const prep = r.prep || {};
    return { ...r, prep, base: questions, questions: withExtras(questions, prep) };
  },
  watch: (c, cb) => s.watch(c, ({ game, players }) => cb({ game: game && { ...game, title: show.title, meta: show }, players })),
});

function App() {
  const [store, setStore] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const s = local ? createLocalStore() : createSupabaseStore(config);
        await s.init();
        setStore(withContent(s));
      } catch (e) {
        console.error(e);
        setFailed(true);
      }
    })();
  }, []);

  if (failed) return html`<${Notice} title="Can't reach the game">Check your internet connection, then reload this page.<//>`;
  if (!store) return html`<${Notice} title="Santhi Trivia">Loading.<//>`;
  if (role === 'host') return html`<${Host} store=${store} code=${code} hostKey=${hostKey} joinUrl=${joinUrl} />`;
  if (role === 'mom') return html`<${Mom} store=${store} code=${code} momKey=${momKey} joinUrl=${joinUrl} />`;
  return html`<${Player} store=${store} code=${code} seat=${seat} />`;
}

render(html`<${App} />`, document.getElementById('app'));
