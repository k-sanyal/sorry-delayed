
import * as THREE from 'three';
import { PARALLAX_AMOUNT, CAMERA_EASE, DESK_Z, BACK_WALL_Z } from '../config.js';

export const VIEWS = {
  desk: { pos: new THREE.Vector3(0.0, 0.92, DESK_Z + 0.92), target: new THREE.Vector3(0.02, 0.0, DESK_Z - 0.04) },
  map: { pos: new THREE.Vector3(0.035, 0.66, DESK_Z + 0.21), target: new THREE.Vector3(0.035, 0.0, DESK_Z + 0.025), parallax: 0.25 },
  board: { pos: new THREE.Vector3(-0.02, 0.44, DESK_Z + 0.78), target: new THREE.Vector3(-0.02, 0.33, BACK_WALL_Z), fitWidth: 1.18 },
};

export function createCameraRig(camera) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pos = VIEWS.desk.pos.clone();
  const target = VIEWS.desk.target.clone();
  const pointer = new THREE.Vector2();
  const pointerGoal = new THREE.Vector2();
  let view = 'desk';

  window.addEventListener('pointermove', (e) => {
    pointerGoal.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });

  const goalPos = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const basePos = new THREE.Vector3();

  /** The view's camera position, moved back along its line of sight if the window is too narrow. */
  function viewPos(v) {
    basePos.copy(v.pos);
    if (!v.fitWidth) return basePos;
    const tanHalfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
    const needed = v.fitWidth / 2 / tanHalfH;
    const dist = v.pos.distanceTo(v.target);
    if (needed > dist) basePos.sub(v.target).multiplyScalar(needed / dist).add(v.target);
    return basePos;
  }

  function update(dt) {
    const still = reduceMotion.matches;
    const k = still ? 1 : 1 - Math.exp(-CAMERA_EASE * dt);
    pointer.lerp(still ? pointerGoal.set(0, 0) : pointerGoal, k);

    const v = VIEWS[view];
    const p = viewPos(v);
    right.subVectors(v.target, p).cross(camera.up).normalize();
    up.crossVectors(right, new THREE.Vector3().subVectors(v.target, p)).normalize();
    goalPos.copy(p)
      .addScaledVector(right, pointer.x * PARALLAX_AMOUNT * (v.parallax ?? 1))
      .addScaledVector(up, -pointer.y * PARALLAX_AMOUNT * 0.6 * (v.parallax ?? 1));

    pos.lerp(goalPos, k);
    target.lerp(v.target, k);
    camera.position.copy(pos);
    camera.lookAt(target);
  }

  return {
    get view() { return view; },
    setView(name) { if (VIEWS[name]) view = name; },
    update,
  };
}
