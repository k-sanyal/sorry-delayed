
import { hash3Float } from './rng.js';

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Value noise in [0, 1]. */
export function valueNoise(seed, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);

  const v00 = hash3Float(seed, x0, y0);
  const v10 = hash3Float(seed, x0 + 1, y0);
  const v01 = hash3Float(seed, x0, y0 + 1);
  const v11 = hash3Float(seed, x0 + 1, y0 + 1);

  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
}

/**
 * Fractal noise: several octaves of value noise, each twice the frequency and
 * half the strength of the previous. Big shapes plus small detail. Result in [0, 1].
 */
export function fbm(seed, x, y, octaves) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(seed + i * 1013, x, y);
    norm += amp;
    amp *= 0.5;
    const rx = OCTAVE_COS * x - OCTAVE_SIN * y;
    const ry = OCTAVE_SIN * x + OCTAVE_COS * y;
    x = rx * 2 + 17.3;
    y = ry * 2 + 9.1;
  }
  return sum / norm;
}

const OCTAVE_COS = Math.cos(0.65);
const OCTAVE_SIN = Math.sin(0.65);
