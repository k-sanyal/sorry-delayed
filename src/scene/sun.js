
import * as THREE from 'three';
import {
  WINDOW_WALL_X, WINDOW_BOTTOM, WINDOW_TOP, WINDOW_Z_MIN, WINDOW_Z_MAX,
  BLIND_SLAT_SPACING, BLIND_SLAT_DEPTH, BLIND_SLAT_TILT,
  SUN_DISTANCE, SHADOW_MAP_SIZE, DAY_START_HOUR, DAY_END_HOUR, DESK_Z,
} from '../config.js';

const SUN_KEYS = [
  [6,  '#ffd2a8', 1.2, '#8ea3c4', 0.35],
  [8,  '#fff0dc', 3.2, '#b9c7dc', 0.45],
  [12, '#fff8ee', 4.2, '#c9d4e2', 0.55],
  [16, '#ffd9a6', 3.8, '#c8bfb2', 0.50],
  [18, '#ffae66', 2.6, '#a99a9a', 0.40],
  [20, '#ff7f5a', 0.6, '#5d6688', 0.30],
];

/** Pure: sun parameters for an hour of the day. */
export function sunAt(hour) {
  const h = Math.min(DAY_END_HOUR, Math.max(DAY_START_HOUR, hour));
  const t = (h - DAY_START_HOUR) / (DAY_END_HOUR - DAY_START_HOUR);

  const elevation = THREE.MathUtils.degToRad(12 + 40 * Math.sin(Math.PI * t));
  const azimuth = THREE.MathUtils.degToRad(35 - 70 * t);

  let i = 0;
  while (i < SUN_KEYS.length - 2 && h > SUN_KEYS[i + 1][0]) i++;
  const [h0, c0, s0, f0, fi0] = SUN_KEYS[i];
  const [h1, c1, s1, f1, fi1] = SUN_KEYS[i + 1];
  const k = (h - h0) / (h1 - h0);
  return {
    elevation,
    azimuth,
    color: new THREE.Color(c0).lerp(new THREE.Color(c1), k),
    intensity: s0 + (s1 - s0) * k,
    fillColor: new THREE.Color(f0).lerp(new THREE.Color(f1), k),
    fillIntensity: fi0 + (fi1 - fi0) * k,
  };
}

export function createSun(scene) {
  const target = new THREE.Object3D();
  target.position.set(0, 0, DESK_Z);
  scene.add(target);

  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.target = target;
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.002;
  sun.shadow.radius = 5;
  sun.shadow.blurSamples = 12;
  const sc = sun.shadow.camera;
  sc.left = -1.4; sc.right = 1.4; sc.top = 1.4; sc.bottom = -1.4;
  sc.near = 0.5; sc.far = SUN_DISTANCE + 3;
  scene.add(sun);

  const fill = new THREE.HemisphereLight('#c9d4e2', '#6b4a33', 0.5);
  scene.add(fill);

  scene.add(buildWindow());

  function setHour(hour) {
    const s = sunAt(hour);
    const dir = new THREE.Vector3(
      -Math.cos(s.elevation) * Math.cos(s.azimuth),
      Math.sin(s.elevation),
      Math.cos(s.elevation) * Math.sin(s.azimuth),
    );
    sun.position.copy(target.position).addScaledVector(dir, SUN_DISTANCE);
    sun.color.copy(s.color);
    sun.intensity = s.intensity;
    fill.color.copy(s.fillColor);
    fill.intensity = s.fillIntensity;
  }

  return { sun, fill, setHour };
}

function buildWindow() {
  const group = new THREE.Group();
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const T = 0.05;
  const x = WINDOW_WALL_X;
  const BIG = 4;

  function block(w, h, d, px, py, pz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shadowOnly);
    m.position.set(px, py, pz);
    m.castShadow = true;
    group.add(m);
    return m;
  }

  const midZ = (WINDOW_Z_MIN + WINDOW_Z_MAX) / 2;
  const winD = WINDOW_Z_MAX - WINDOW_Z_MIN;
  block(T, BIG, BIG, x, WINDOW_TOP + BIG / 2, 0);
  block(T, BIG, BIG, x, WINDOW_BOTTOM - BIG / 2, 0);
  block(T, WINDOW_TOP - WINDOW_BOTTOM, BIG, x, (WINDOW_TOP + WINDOW_BOTTOM) / 2, WINDOW_Z_MIN - BIG / 2);
  block(T, WINDOW_TOP - WINDOW_BOTTOM, BIG, x, (WINDOW_TOP + WINDOW_BOTTOM) / 2, WINDOW_Z_MAX + BIG / 2);
  block(T, WINDOW_TOP - WINDOW_BOTTOM, 0.04, x, (WINDOW_TOP + WINDOW_BOTTOM) / 2, midZ);

  for (let y = WINDOW_BOTTOM + BLIND_SLAT_SPACING / 2; y < WINDOW_TOP; y += BLIND_SLAT_SPACING) {
    const slat = block(BLIND_SLAT_DEPTH, 0.002, winD, x + 0.04, y, midZ);
    slat.rotation.z = -BLIND_SLAT_TILT;
  }
  return group;
}
