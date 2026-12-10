
import {
  PAPER_W, PAPER_H,
  STORMS_MIN, STORMS_MAX, STORM_FREQUENCY, STORM_EARLIEST, STORM_LATEST, STORM_DURATION_MIN, STORM_DURATION_MAX,
  STORM_RADIUS_MIN_CM, STORM_RADIUS_MAX_CM, STORM_DROP_INTERVAL, STORM_CELL_SPEED,
  WIND_MIN, WIND_MAX,
} from './config.js';
import { hash2, hash3, mulberry32 } from './rng.js';
import { valueNoise } from './noise.js';

export const ASPECT = PAPER_W / PAPER_H;

export const PIGMENTS = [
  { name: 'indigo', absorb: [1.3, 0.95, 0.45] },
  { name: "payne's grey", absorb: [1.05, 0.9, 0.75] },
  { name: 'prussian', absorb: [1.45, 0.7, 0.4] },
  { name: 'sepia', absorb: [0.55, 0.85, 1.2] },
  { name: 'violet dusk', absorb: [0.7, 1.15, 0.55] },
];

const WIND_SALT = 0x77a1;
const STORM_SALT = 0x5703;

/** Wind at an hour: where it blows *toward*, as an angle and a vector in sheet space. */
export function windAt(seed, hour) {
  const base = hash2(seed, WIND_SALT);
  const baseAngle = (base / 4294967296) * Math.PI * 2;
  const baseStrength = WIND_MIN + (hash2(seed, WIND_SALT + 1) / 4294967296) * (WIND_MAX - WIND_MIN);
  const angle = baseAngle + 1.2 * (valueNoise(seed ^ WIND_SALT, hour / 3, 0.5) - 0.5);
  const strength = baseStrength * (0.75 + 0.5 * valueNoise(seed ^ (WIND_SALT + 2), hour / 2, 0.5));
  return { angle, strength, x: Math.cos(angle) * strength, y: Math.sin(angle) * strength };
}

const COMPASS = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];

/** "from the SW, moderate" — weather reports name where the wind comes *from*. */
export function describeWind(w) {
  const from = w.angle + Math.PI;
  const idx = Math.round(((from % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 4)) % 8;
  const force = w.strength < 0.45 ? 'light' : w.strength < 0.75 ? 'moderate' : 'brisk';
  return `from the ${COMPASS[idx]}, ${force}`;
}

/**
 * The day's storm cells. Each drifts with the wind (as it was when the cell
 * formed) and drops paint every STORM_DROP_INTERVAL hours while it lives.
 */
export function stormsForDay(seed) {
  const r0 = mulberry32(hash2(seed, STORM_SALT));
  const count = Math.round((STORMS_MIN + Math.floor(r0() * (STORMS_MAX - STORMS_MIN + 1))) * STORM_FREQUENCY);
  const storms = [];
  for (let i = 0; i < count; i++) {
    const r = mulberry32(hash3(seed, STORM_SALT, i));
    const start = STORM_EARLIEST + r() * (STORM_LATEST - STORM_EARLIEST);
    const duration = STORM_DURATION_MIN + r() * (STORM_DURATION_MAX - STORM_DURATION_MIN);
    const radiusCm = STORM_RADIUS_MIN_CM + r() * (STORM_RADIUS_MAX_CM - STORM_RADIUS_MIN_CM);
    const wind = windAt(seed, start);
    storms.push({
      id: i,
      start,
      end: start + duration,
      u: 0.12 + r() * 0.76,
      v: 0.12 + r() * 0.76,
      radius: radiusCm / (PAPER_H * 100),
      intensity: 0.55 + r() * 0.5,
      pigment: PIGMENTS[Math.floor(r() * PIGMENTS.length)],
      vu: (wind.x * STORM_CELL_SPEED) / ASPECT,
      vv: wind.y * STORM_CELL_SPEED,
    });
  }
  return storms.sort((a, b) => a.start - b.start);
}

/** Where a cell's centre is at an hour. */
export function stormCentre(storm, hour) {
  const t = hour - storm.start;
  return { u: storm.u + storm.vu * t, v: storm.v + storm.vv * t };
}

/**
 * Every paint drop with time in [h0, h1), sorted by time. A drop is
 * { time, u, v, radius, water, pigment: [r, g, b] absorbance, seed }.
 */
export function dropsBetween(seed, storms, h0, h1) {
  const drops = [];
  for (const s of storms) {
    if (s.end <= h0 || s.start >= h1) continue;
    const n = Math.max(1, Math.floor((s.end - s.start) / STORM_DROP_INTERVAL));
    const k0 = Math.max(0, Math.ceil((h0 - s.start) / STORM_DROP_INTERVAL));
    for (let k = k0; k < n; k++) {
      const time = s.start + k * STORM_DROP_INTERVAL;
      if (time >= h1) break;
      if (time < h0) continue;
      const r = mulberry32(hash3(seed, STORM_SALT + 100 + s.id, k));
      const env = Math.sin(Math.PI * (k + 0.5) / n);
      const c = stormCentre(s, time);
      const jitterA = r() * Math.PI * 2;
      const jitterR = Math.sqrt(r()) * s.radius * 1.3;
      const amount = s.intensity * (0.35 + 0.65 * env);
      drops.push({
        time,
        u: c.u + (Math.cos(jitterA) * jitterR) / ASPECT,
        v: c.v + Math.sin(jitterA) * jitterR,
        radius: s.radius * (0.35 + 0.65 * env) * (0.6 + 0.4 * r()),
        water: 0.6 + 0.5 * env,
        pigment: s.pigment.absorb.map((a) => a * amount * 0.34),
        seed: r() * 100,
      });
    }
  }
  return drops.sort((a, b) => a.time - b.time);
}

