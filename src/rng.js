
function mix(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash two integers to an unsigned 32-bit integer. */
export function hash2(a, b) {
  let h = mix((a | 0) + 0x9e3779b9);
  h = mix(h ^ Math.imul(b | 0, 0x85ebca6b));
  return h;
}

/** Hash three integers (typically seed, x, y) to an unsigned 32-bit integer. */
export function hash3(a, b, c) {
  let h = hash2(a, b);
  h = mix(h ^ Math.imul(c | 0, 0xc2b2ae35));
  return h;
}

/** Same as hash3 but scaled to [0, 1). */
export function hash3Float(a, b, c) {
  return hash3(a, b, c) / 4294967296;
}

/** FNV-1a string hash, for turning text seeds like "monday" into numbers. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: returns a function that yields floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
