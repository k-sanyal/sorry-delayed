
import { PAPER_W, PAPER_H, NAV_GRID_W, NAV_GRID_H } from './config.js';

export const FREE = 0;
export const WET = 1;

const CELL_W = PAPER_W / NAV_GRID_W;
const CELL_H = PAPER_H / NAV_GRID_H;

export function createGrid() {
  return { w: NAV_GRID_W, h: NAV_GRID_H, cells: new Uint8Array(NAV_GRID_W * NAV_GRID_H) };
}

export function cellOf(p) {
  return {
    i: Math.min(NAV_GRID_W - 1, Math.max(0, Math.floor(p.x / CELL_W))),
    j: Math.min(NAV_GRID_H - 1, Math.max(0, Math.floor(p.y / CELL_H))),
  };
}

export function cellCentre(i, j) {
  return { x: (i + 0.5) * CELL_W, y: (j + 0.5) * CELL_H };
}

/**
 * Is the segment a -> b dry all the way? Samples every half cell.
 * `ignore` is a cell index allowed to be wet (the plane's own cell when airborne:
 * rain falling on a plane doesn't stop it, rain ahead of it does).
 */
export function lineOfSight(grid, a, b, ignore = -1) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(len / (Math.min(CELL_W, CELL_H) * 0.5)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const { i, j } = cellOf({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const idx = i + j * grid.w;
    if (idx !== ignore && grid.cells[idx] !== FREE) return false;
  }
  return true;
}
