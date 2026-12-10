
import * as THREE from 'three';
import { POSTER_ASPECT, SLIP_AREA, SLIP_MAX_W, SLIP_PIN_STAGGER_SECONDS } from '../config.js';
import { hash2 } from '../rng.js';
import { makePushpin } from './props.js';

const SURFACE_Z = 0.0075;
const DROP_Z = 0.06;
const DROP_SECONDS = 0.45;
const HOVER_Z = 0.006;
const MAX_TILT = 0.045;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Biggest grid of slips that fits SLIP_AREA. Returns slip size and centres. */
export function slipLayout(n) {
  const W = SLIP_AREA.x1 - SLIP_AREA.x0;
  const H = SLIP_AREA.y1 - SLIP_AREA.y0;
  let best = { cols: 1, rows: 1, w: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols);
    const w = Math.min(SLIP_MAX_W, (W / cols) * 0.86, (H / rows / POSTER_ASPECT) * 0.86);
    if (w > best.w) best = { cols, rows, w };
  }
  const cellW = W / best.cols;
  const cellH = H / best.rows;
  const positions = [];
  for (let i = 0; i < n; i++) {
    const c = i % best.cols;
    const r = Math.floor(i / best.cols);
    positions.push({ x: SLIP_AREA.x0 + (c + 0.5) * cellW, y: SLIP_AREA.y1 - (r + 0.5) * cellH });
  }
  return { w: best.w, h: best.w * POSTER_ASPECT, positions };
}

export function createSlips(board, placeholders) {
  const group = new THREE.Group();
  board.add(group);
  let items = [];
  let hovered = -1;

  function clear() {
    for (const it of items) {
      group.remove(it.mesh, it.pin);
      it.mesh.geometry.dispose();
      it.mesh.material.map.dispose();
      it.mesh.material.dispose();
    }
    items = [];
    hovered = -1;
  }

  /** Pin a new set of slips (canvases in day order). */
  function setSlips(canvases) {
    clear();
    placeholders.visible = canvases.length === 0;
    const { w, h, positions } = slipLayout(canvases.length);
    const instant = reducedMotion();
    canvases.forEach((cv, i) => {
      const texture = new THREE.CanvasTexture(cv);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }),
      );
      const j = (k) => (hash2(i * 7 + k, canvases.length) % 1000) / 1000 - 0.5;
      const rot = j(1) * 2 * MAX_TILT;
      const x = positions[i].x + j(2) * w * 0.12;
      const y = positions[i].y + j(3) * w * 0.12;
      mesh.rotation.z = rot;
      mesh.position.set(x, y, SURFACE_Z + i * 0.0002);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      mesh.userData.slipIndex = i;

      const pin = makePushpin(0.85);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(x - Math.sin(rot) * h * 0.43, y + Math.cos(rot) * h * 0.43, SURFACE_Z + 0.001);

      group.add(mesh, pin);
      items.push({ mesh, pin, baseZ: mesh.position.z, t: instant ? Infinity : -i * SLIP_PIN_STAGGER_SECONDS });
    });
    update(0);
  }

  function update(dt) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.t += dt;
      const k = Math.min(1, Math.max(0, it.t / DROP_SECONDS));
      const e = 1 - (1 - k) ** 3;
      it.mesh.visible = it.t > 0;
      it.pin.visible = k >= 1;
      it.mesh.position.z = it.baseZ + DROP_Z * (1 - e) + (i === hovered ? HOVER_Z : 0);
    }
  }

  /** Slip index under the ray, or -1. */
  function pick(raycaster) {
    const hit = raycaster.intersectObjects(items.map((it) => it.mesh), false)[0];
    return hit ? hit.object.userData.slipIndex : -1;
  }

  function setHover(i) { hovered = i; }

  return { setSlips, clear: () => { clear(); placeholders.visible = true; }, update, pick, setHover, get count() { return items.length; } };
}
