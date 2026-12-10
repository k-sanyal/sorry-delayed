
import {
  PAPER_W, PAPER_H, AIRPORTS_MIN, AIRPORTS_MAX, AIRPORT_MIN_SPACING, AIRPORT_MARGIN_U, AIRPORT_MARGIN_V,
} from './config.js';
import { hash2, mulberry32 } from './rng.js';

const AIRPORT_SALT = 0xa1290;
const MAX_ATTEMPTS = 600;

export const TOWNS = [
  { name: 'Lunley', code: 'LNL' },
  { name: 'Belmouth', code: 'BLM' },
  { name: 'Wickholm', code: 'WCK' },
  { name: 'Pellgate', code: 'PLL' },
  { name: 'Velenley', code: 'VLN' },
  { name: 'Coringstead', code: 'CRN' },
  { name: 'Wenley', code: 'WNL' },
  { name: 'Molhaven', code: 'MLH' },
  { name: 'Selwell', code: 'SLW' },
  { name: 'Ostby', code: 'OST' },
];

/**
 * Place airports by "dart throwing": random points, rejecting any that land
 * too close to an existing one. Returns [{ id, name, code, u, v }].
 */
export function generateAirports(seed) {
  const rand = mulberry32(hash2(seed, AIRPORT_SALT));
  const count = Math.min(TOWNS.length, AIRPORTS_MIN + Math.floor(rand() * (AIRPORTS_MAX - AIRPORTS_MIN + 1)));
  const airports = [];
  const towns = [...TOWNS];

  for (let attempt = 0; attempt < MAX_ATTEMPTS && airports.length < count; attempt++) {
    const u = AIRPORT_MARGIN_U + rand() * (1 - 2 * AIRPORT_MARGIN_U);
    const v = AIRPORT_MARGIN_V + rand() * (1 - 2 * AIRPORT_MARGIN_V);
    const tooClose = airports.some((a) =>
      Math.hypot((a.u - u) * PAPER_W, (a.v - v) * PAPER_H) < AIRPORT_MIN_SPACING);
    if (tooClose) continue;

    const { name, code } = towns.splice(Math.floor(rand() * towns.length), 1)[0];
    airports.push({ id: airports.length, name, code, u, v });
  }
  return airports;
}
