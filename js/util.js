// Small shared helpers.

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Deterministic string hash (FNV-1a) so shuffles can be recomputed after a reload.
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleSeeded(list, seed) {
  return list
    .map((item, i) => ({ item, key: hash(seed + ':' + i) }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.item);
}

export const readLS = (key, fallback = null) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const writeLS = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: the game still works for this visit */
  }
};

export const fmtNum = (n) =>
  Number.isInteger(n) ? n.toLocaleString() : Number(n.toFixed(2)).toLocaleString();

export const plural = (n, one, many) => (n === 1 ? one : many || one + 's');

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Players ranked by score, ties share a place.
export function rankPlayers(players, scores = {}) {
  const rows = players
    .map((p) => ({ ...p, score: scores[p.id] || 0 }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let place = 0;
  let prev = null;
  rows.forEach((r, i) => {
    if (r.score !== prev) place = i + 1;
    r.place = place;
    prev = r.score;
  });
  return rows;
}
