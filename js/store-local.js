// Demo backend: the whole game lives in this browser's localStorage, and tabs talk to each
// other over a BroadcastChannel. Same interface as store-supabase.js.
// Demo keys: the TV is ?host=host and Mom is ?mom=mom.

const K = (code, part) => `mt:${code}:${part}`;
const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export function createLocalStore() {
  const bc = new BroadcastChannel('mom-trivia');
  const listeners = new Set();
  const fire = () => listeners.forEach((fn) => fn());
  const changed = () => {
    bc.postMessage(1);
    fire();
  };
  bc.onmessage = fire;
  window.addEventListener('storage', fire);

  function ensure(code) {
    if (read(K(code, 'game'))) return;
    write(K(code, 'game'), { code, state: { phase: 'lobby' }, updated: Date.now() });
    write(K(code, 'secret'), { hostKey: 'host', momKey: 'mom', prep: {} });
    write(K(code, 'players'), []);
    write(K(code, 'answers'), []);
  }
  const secret = (code) => read(K(code, 'secret'));
  const isHost = (code, key) => secret(code)?.hostKey === key;
  const isMomOrHost = (code, key) => isHost(code, key) || secret(code)?.momKey === key;

  return {
    now: () => Date.now(),
    async init() {},
    async getGame(code) {
      ensure(code);
      return read(K(code, 'game'));
    },
    watch(code, cb) {
      ensure(code);
      const push = () => cb({ game: read(K(code, 'game')), players: read(K(code, 'players'), []).map(({ photo, ...p }) => p) });
      listeners.add(push);
      push();
      return () => listeners.delete(push);
    },
    async load(code, key) {
      ensure(code);
      const s = secret(code);
      const role = s.hostKey === key ? 'host' : s.momKey === key ? 'mom' : null;
      return role ? { role, prep: s.prep } : null;
    },
    async savePrep(code, key, prep) {
      if (!isMomOrHost(code, key)) return false;
      write(K(code, 'secret'), { ...secret(code), prep });
      changed();
      return true;
    },
    async setState(code, key, state) {
      if (!isHost(code, key)) return false;
      write(K(code, 'game'), { ...read(K(code, 'game')), state, updated: Date.now() });
      changed();
      return true;
    },
    async join(code, player) {
      const list = read(K(code, 'players'), []).filter((p) => p.id !== player.id);
      const old = read(K(code, 'players'), []).find((p) => p.id === player.id);
      list.push({ id: player.id, name: player.name.slice(0, 24), emoji: player.emoji, photo: player.photo || null, joined: old?.joined || Date.now() });
      list.sort((a, b) => a.joined - b.joined);
      write(K(code, 'players'), list);
      changed();
      return true;
    },
    async photos(code) {
      return read(K(code, 'players'), []).filter((p) => p.photo).map((p) => ({ emoji: p.emoji, photo: p.photo }));
    },
    async answer(code, qid, pid, value) {
      const state = read(K(code, 'game')).state;
      if (state.phase !== 'question' || state.q?.id !== qid) return 'late';
      const list = read(K(code, 'answers'), []);
      if (list.some((a) => a.qid === qid && a.pid === pid)) return 'dup';
      list.push({ qid, pid, value, at: Date.now() });
      write(K(code, 'answers'), list);
      changed();
      return 'ok';
    },
    async answers(code, key) {
      return isHost(code, key) ? read(K(code, 'answers'), []) : [];
    },
    async momPick(code, key, qid, value) {
      if (!isMomOrHost(code, key)) return false;
      const list = read(K(code, 'answers'), []).filter((a) => !(a.qid === qid && a.pid === 'mom'));
      list.push({ qid, pid: 'mom', value, at: Date.now() });
      write(K(code, 'answers'), list);
      changed();
      return true;
    },
    async kick(code, key, pid) {
      if (!isHost(code, key)) return false;
      write(K(code, 'players'), read(K(code, 'players'), []).filter((p) => p.id !== pid));
      changed();
      return true;
    },
    async reset(code, key, wipePrep) {
      if (!isHost(code, key)) return false;
      write(K(code, 'players'), []);
      write(K(code, 'answers'), []);
      write(K(code, 'game'), { ...read(K(code, 'game')), state: { phase: 'lobby' }, updated: Date.now() });
      if (wipePrep) write(K(code, 'secret'), { ...secret(code), prep: {} });
      changed();
      return true;
    },
  };
}
