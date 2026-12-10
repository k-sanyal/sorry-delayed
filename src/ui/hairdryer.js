
import * as THREE from 'three';
import {
  DRYER_HEAT_SECONDS, DRYER_COOL_SECONDS, DRYER_RESTART_HEAT, DRYER_HOVER_HEIGHT,
} from '../config.js';
import { localToSheet } from '../sheet.js';

const MOVE_EASE = 14;
const HOLD_OFFSET = new THREE.Vector3(0.085, 0, 0.02);

/**
 * @param canvas    the WebGL canvas (pointer events)
 * @param camera    for ray casting
 * @param paper     the map paper mesh
 * @param prop      the hairdryer Object3D resting on the desk
 * @param isLive    () => true while the day is playing (the dryer only works then)
 */
export function createHairdryer({ canvas, camera, paper, prop, isLive }) {
  const restPos = prop.position.clone();
  const restQuat = prop.quaternion.clone();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aim = new THREE.Object3D();
  const goalPos = new THREE.Vector3();

  let holding = false;
  let hitWorld = null;
  let target = null;
  let heat = 0;
  let overheated = false;

  function pointOnPaper(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(paper, false)[0];
    return hit ? hit.point.clone() : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isLive()) return;
    hitWorld = pointOnPaper(e);
    if (!hitWorld) return;
    holding = true;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not a live pointer (e.g. synthetic) */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (holding) hitWorld = pointOnPaper(e) || hitWorld;
  });
  const release = () => { holding = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function update(dt) {
    if (!isLive()) holding = false;
    const blowing = holding && !overheated && hitWorld;

    heat += blowing ? dt / DRYER_HEAT_SECONDS : -dt / DRYER_COOL_SECONDS;
    heat = Math.min(1, Math.max(0, heat));
    if (heat >= 1) overheated = true;
    if (overheated && heat <= DRYER_RESTART_HEAT) overheated = false;

    if (blowing) {
      const local = paper.worldToLocal(hitWorld.clone());
      target = localToSheet(local.x, local.z);
    } else {
      target = null;
    }

    const k = 1 - Math.exp(-MOVE_EASE * dt);
    if (holding && hitWorld) {
      goalPos.copy(hitWorld).add(HOLD_OFFSET);
      goalPos.y += DRYER_HOVER_HEIGHT;
      aim.position.copy(goalPos);
      aim.lookAt(hitWorld);
      if (blowing) goalPos.y += Math.sin(performance.now() * 0.09) * 0.0006;
      prop.position.lerp(goalPos, k);
      prop.quaternion.slerp(aim.quaternion, k);
    } else {
      prop.position.lerp(restPos, k);
      prop.quaternion.slerp(restQuat, k);
    }
  }

  return {
    update,
    /** Sheet point being dried right now, or null. */
    get target() { return target; },
    get heat() { return heat; },
    get overheated() { return overheated; },
    /** Real seconds until it works again (only meaningful while overheated). */
    get coolSeconds() { return Math.max(0, heat - DRYER_RESTART_HEAT) * DRYER_COOL_SECONDS; },
    get holding() { return holding; },
  };
}
