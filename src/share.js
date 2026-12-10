
import { SEED_PARAM } from './config.js';
import { hashString } from './rng.js';

/** Turn seed text into a 32-bit number. Plain integers are used as-is; words are hashed. */
export function seedFromText(text) {
  const t = String(text).trim();
  if (/^\d+$/.test(t)) return Number(t) >>> 0;
  return hashString(t.toLowerCase());
}

/** Today's date as a seed, e.g. "20261209", so each real day has its own default map. */
function todaySeedText() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/** Read the seed from the URL, falling back to today's date. */
export function readSeedText() {
  const param = new URLSearchParams(location.search).get(SEED_PARAM);
  return param && param.trim() ? param.trim().slice(0, 32) : todaySeedText();
}

/** Put the seed in the URL without adding a history entry. */
export function writeSeedText(text) {
  const url = new URL(location.href);
  url.searchParams.set(SEED_PARAM, text);
  history.replaceState(null, '', url);
}

/**
 * A fresh seed for the "New day" button. This picks *which* world to show;
 * it is not part of generation, so non-seeded randomness is fine here.
 */
export function randomSeedText() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000);
}

const ROUTES_KEY = 'sorry-delayed:routes:';

/** Routes saved for a seed, as [[fromId, toId], ...]. */
export function loadRoutes(seedText) {
  try {
    const data = JSON.parse(localStorage.getItem(ROUTES_KEY + seedText) || '[]');
    return Array.isArray(data) ? data.filter((r) => Array.isArray(r) && r.length === 2) : [];
  } catch {
    return [];
  }
}

export function saveRoutes(seedText, routes) {
  try {
    localStorage.setItem(ROUTES_KEY + seedText, JSON.stringify(routes));
  } catch {
  }
}
