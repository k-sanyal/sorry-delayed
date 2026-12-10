
import { PAPER_W, PAPER_H } from './config.js';

export function toMetres(u, v) {
  return { x: u * PAPER_W, y: v * PAPER_H };
}

export function toLocal(u, v) {
  return { x: (u - 0.5) * PAPER_W, z: -(v - 0.5) * PAPER_H };
}

export function localToSheet(x, z) {
  return { u: x / PAPER_W + 0.5, v: -z / PAPER_H + 0.5 };
}

/** Distance in metres from point p to segment ab (all in metres). */
export function distanceToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-12;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
