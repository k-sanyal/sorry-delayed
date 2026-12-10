
import * as THREE from 'three';
import {
  DESK_W, DESK_D, DESK_THICKNESS, DESK_Z,
  MAT_W, MAT_H, MAT_THICKNESS, PAPER_W, PAPER_H, PAPER_CURL,
  BOARD_W, BOARD_H, BACK_WALL_Z,
} from '../config.js';

export const PAPER_GRAIN_REPEAT = [8, 6];
import {
  woodTexture, cuttingMatTexture, paperGrainCanvas, paperGrainTexture, mapPaperTexture,
  corkTexture, plasterTexture, threadTexture, bulletinTexture, posterPlaceholderTexture,
} from './textures.js';

const darkWood = new THREE.MeshStandardMaterial({ color: '#5a3824', roughness: 0.6 });
const lightWood = new THREE.MeshStandardMaterial({ color: '#c99a68', roughness: 0.65 });
const HAIRDRYER_SCALE = 0.7;
const planePaper = new THREE.MeshStandardMaterial({ color: '#f7f3ea', roughness: 0.85, side: THREE.DoubleSide, flatShading: true });

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Revolve a 2D profile [[radius, height], ...] around the y axis. */
function lathe(points, material, segments = 48) {
  const geo = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  return shadowed(new THREE.Mesh(geo, material));
}

/** Flat slab with rounded corners lying on y = 0, UVs spanning 0..1 over the top. */
function roundedSlab(w, d, h, r, material) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -d / 2);
  s.lineTo(w / 2 - r, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  s.lineTo(w / 2, d / 2 - r);
  s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  s.lineTo(-w / 2 + r, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  s.lineTo(-w / 2, -d / 2 + r);
  s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w / 2) / w, (d / 2 - pos.getZ(i)) / d);
  }
  return shadowed(new THREE.Mesh(geo, material));
}

/** A pushpin standing on y = 0 (the needle goes below), from pin.glb. */
let pinTemplate = null;
const waitingPins = [];

export function makePushpin(scale = 1) {
  const g = new THREE.Group();
  if (pinTemplate) g.add(pinTemplate.clone());
  else waitingPins.push(g);
  g.scale.setScalar(scale);
  return g;
}

/** Use `template` (a pin standing on y = 0) for every pin, existing and future. */
export function setPinModel(template) {
  pinTemplate = template;
  for (const g of waitingPins) {
    g.add(template.clone());
    if (g.userData.lying) g.position.y = template.userData.radius * g.scale.x;
  }
  waitingPins.length = 0;
}

/** A folded paper dart. Unit length along -z (nose), keel resting on y = 0. */
export function makePaperPlane(length) {
  const N = [0, 0.02, -0.5];
  const T = [0, 0.1, 0.5];
  const K = [0, 0, 0.5];
  const LW = [-0.3, 0.13, 0.5];
  const RW = [0.3, 0.13, 0.5];
  const tris = [N, T, LW, N, RW, T, N, K, T];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  geo.computeVertexNormals();
  const mesh = shadowed(new THREE.Mesh(geo, planePaper));
  mesh.scale.setScalar(length);
  return mesh;
}

const DESK_TEXTURE_URL = `${import.meta.env.BASE_URL}textures/desk-wood.jpg`;
const DESK_TEXTURE_REPEAT = [1, 1];

function deskMaterial() {
  const material = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
  new THREE.TextureLoader().load(DESK_TEXTURE_URL, (tex) => {
    if (!tex.image || !tex.image.width) return;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...DESK_TEXTURE_REPEAT);
    tex.anisotropy = 8;
    material.map.dispose();
    material.map = tex;
    material.needsUpdate = true;
  }, undefined, () => { /* no photo: keep the procedural wood */ });
  return material;
}

export function buildProps(scene) {
  const desk = shadowed(new THREE.Mesh(
    new THREE.BoxGeometry(DESK_W, DESK_THICKNESS, DESK_D),
    deskMaterial(),
  ));
  desk.position.set(0, -DESK_THICKNESS / 2, DESK_Z);
  scene.add(desk);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 3),
    new THREE.MeshStandardMaterial({ map: plasterTexture(), roughness: 0.95 }),
  );
  wall.position.set(0, 1.0, BACK_WALL_Z - 0.02);
  wall.receiveShadow = true;
  scene.add(wall);

  const mat = roundedSlab(MAT_W, MAT_H, MAT_THICKNESS, 0.012,
    new THREE.MeshStandardMaterial({ map: cuttingMatTexture(), roughness: 0.7 }));
  mat.position.set(0.03, 0, DESK_Z + 0.04);
  mat.rotation.y = -0.035;
  scene.add(mat);

  const grain = paperGrainCanvas();
  const grainTexture = paperGrainTexture(grain, PAPER_GRAIN_REPEAT);
  const paperGeo = new THREE.PlaneGeometry(PAPER_W, PAPER_H, 42, 30);
  paperGeo.rotateX(-Math.PI / 2);
  const p = paperGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const ex = Math.abs(p.getX(i)) / (PAPER_W / 2);
    const ez = Math.abs(p.getZ(i)) / (PAPER_H / 2);
    p.setY(i, PAPER_CURL * (Math.pow(ex, 4) * 0.6 + Math.pow(ez, 6) * 0.4) * (0.5 + 0.5 * ex * ez));
  }
  paperGeo.computeVertexNormals();
  const paperMaterial = new THREE.MeshStandardMaterial({
    map: mapPaperTexture(grain),
    bumpMap: grainTexture,
    bumpScale: 0.6,
    roughness: 0.95,
  });
  const paper = shadowed(new THREE.Mesh(paperGeo, paperMaterial));
  paper.position.set(0.035, MAT_THICKNESS + 0.0005, DESK_Z + 0.03);
  paper.rotation.y = 0.02;
  scene.add(paper);

  const board = new THREE.Group();
  const cork = shadowed(new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_W, BOARD_H, 0.012),
    new THREE.MeshStandardMaterial({ map: corkTexture(), roughness: 0.95 }),
  ));
  cork.position.y = BOARD_H / 2;
  board.add(cork);
  const F = 0.03;
  const frameParts = [
    [BOARD_W + 2 * F, F, 0, BOARD_H + F / 2],
    [BOARD_W + 2 * F, F, 0, -F / 2],
    [F, BOARD_H, -BOARD_W / 2 - F / 2, BOARD_H / 2],
    [F, BOARD_H, BOARD_W / 2 + F / 2, BOARD_H / 2],
  ];
  for (const [w, h, x, y] of frameParts) {
    const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.022), lightWood));
    m.position.set(x, y, 0.004);
    board.add(m);
  }
  board.position.set(-0.02, F, BACK_WALL_Z + 0.05);
  board.rotation.x = -0.07;
  scene.add(board);

  const placeholders = new THREE.Group();
  board.add(placeholders);

  const bulletinMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const pinned = [
    [0.17, 0.221, -0.33, 0.33, 0.025, bulletinMat, board],
    [0.15, 0.21, -0.05, 0.36, -0.03, new THREE.MeshStandardMaterial({ map: posterPlaceholderTexture('OSSEL', '#3b2fd1'), roughness: 0.85 }), placeholders],
    [0.15, 0.21, 0.16, 0.30, 0.04, new THREE.MeshStandardMaterial({ map: posterPlaceholderTexture('TREV', '#c2412d'), roughness: 0.85 }), placeholders],
  ];
  for (const [w, h, x, y, rot, material, parent] of pinned) {
    const sheet = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(w, h), material));
    sheet.position.set(x, y, 0.0075);
    sheet.rotation.z = rot;
    parent.add(sheet);
    const pin = makePushpin(1.1);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(x - Math.sin(rot) * h * 0.42, y + Math.cos(rot) * h * 0.42, 0.008);
    parent.add(pin);
  }
  for (const [x, y] of [[0.36, 0.48], [0.41, 0.45], [0.38, 0.41]]) {
    const pin = makePushpin(1.1);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(x, y, 0.006);
    placeholders.add(pin);
  }

  const spool = new THREE.Group();
  const flange = [[0, 0], [0.026, 0], [0.027, 0.002], [0.026, 0.005], [0.012, 0.0055], [0, 0.0055]];
  const bottom = lathe(flange, lightWood);
  const top = lathe(flange, lightWood);
  top.position.y = 0.045;
  const core = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.0395, 48),
    new THREE.MeshStandardMaterial({ map: threadTexture(), roughness: 0.75 }),
  ));
  core.position.y = 0.0055 + 0.0395 / 2;
  spool.add(bottom, top, core);
  spool.position.set(-0.37, 0, DESK_Z + 0.2);
  scene.add(spool);

  const stamp = new THREE.Group();
  const block = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.035), darkWood));
  block.position.y = 0.008 + 0.011;
  const rubber = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.008, 0.032),
    new THREE.MeshStandardMaterial({ color: '#7d2a22', roughness: 0.8 })));
  rubber.position.y = 0.004;
  const knob = lathe([[0, 0], [0.008, 0], [0.006, 0.02], [0.006, 0.04], [0.013, 0.052], [0.014, 0.062], [0.008, 0.07], [0, 0.071]], darkWood, 32);
  knob.position.y = 0.03;
  stamp.add(block, rubber, knob);
  stamp.position.set(0.38, 0, DESK_Z + 0.25);
  stamp.rotation.y = 0.5;
  scene.add(stamp);

  const pad = new THREE.Group();
  const tin = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.062),
    new THREE.MeshStandardMaterial({ color: '#2e2a28', metalness: 0.7, roughness: 0.35 })));
  tin.position.y = 0.006;
  const ink = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.002, 0.052),
    new THREE.MeshStandardMaterial({ color: '#8f1f1c', roughness: 0.45 })));
  ink.position.y = 0.0125;
  pad.add(tin, ink);
  pad.position.set(0.41, 0, DESK_Z + 0.1);
  pad.rotation.y = -0.2;
  scene.add(pad);

  const cup = new THREE.Group();
  cup.position.set(0.43, 0, DESK_Z - 0.38);
  scene.add(cup);

  const deskPlane = makePaperPlane(0.11);
  deskPlane.position.set(-0.4, 0, DESK_Z - 0.2);
  deskPlane.rotation.y = -0.6;
  scene.add(deskPlane);

  /** Re-type the bulletin for a new day. `lines` are [label, value] pairs. */
  function setBulletin(seedText, lines) {
    if (bulletinMat.map) bulletinMat.map.dispose();
    bulletinMat.map = bulletinTexture(seedText, lines);
    bulletinMat.needsUpdate = true;
  }

  /** Ink the day's town names onto the map sheet. */
  function setMapLabels(airports) {
    const old = paperMaterial.map;
    paperMaterial.map = mapPaperTexture(grain, airports);
    old.dispose();
  }

  const hairdryer = new THREE.Group();
  hairdryer.scale.setScalar(HAIRDRYER_SCALE);
  hairdryer.position.set(-0.4, 0.033 * HAIRDRYER_SCALE, DESK_Z + 0.03);
  hairdryer.rotation.set(0, 1.2, Math.PI / 2);
  scene.add(hairdryer);

  const LOOSE_PINS = [
    [0.40, -0.17, 0.3], [0.425, -0.15, 2.1], [0.45, -0.18, -0.9], [0.39, -0.13, 4.0], [0.46, -0.135, 1.2],
  ];
  for (const [x, z, turn] of LOOSE_PINS) {
    const lying = new THREE.Group();
    lying.position.set(x, 0, DESK_Z + z);
    lying.rotation.y = turn;
    const pin = makePushpin();
    pin.rotation.z = Math.PI / 2;
    pin.userData.lying = true;
    lying.add(pin);
    scene.add(lying);
  }

  return { paper, paperMaterial, grainTexture, board, placeholders, hairdryer, organizer: cup, setBulletin, setMapLabels };
}

