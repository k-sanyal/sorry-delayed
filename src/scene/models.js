
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = `${import.meta.env.BASE_URL}models/`;

const HAIRDRYER_LENGTH = 0.2;
const HAIRDRYER_TURN = new THREE.Euler(0, Math.PI / 2, 0);

const ORGANIZER_HEIGHT = 0.16;
const ORGANIZER_TURN_DEGREES = -120;

const PIN_HEAD_HEIGHT = 0.0128;

/** Fetch and parse a .glb; resolves to its scene, or null if missing/broken. */
async function loadGlb(name) {
  try {
    const res = await fetch(BASE + name);
    if (!res.ok || (res.headers.get('content-type') || '').includes('text/html')) return null;
    const gltf = await new GLTFLoader().parseAsync(await res.arrayBuffer(), BASE);
    gltf.scene.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    return gltf.scene;
  } catch (err) {
    console.warn(`Model ${name} could not be loaded; keeping the built-in one.`, err);
    return null;
  }
}

/** Wrap `model` so its bounding box is scaled by `scale` and centred (x, z) on the origin, with its base at y = `baseY`. */
function fitted(model, scale, baseY = null) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const centre = box.getCenter(new THREE.Vector3());
  const offset = new THREE.Group();
  offset.position.set(-centre.x, baseY === null ? -centre.y : -box.min.y, -centre.z);
  offset.add(model);
  const holder = new THREE.Group();
  holder.scale.setScalar(scale);
  holder.add(offset);
  return holder;
}

const sizeOf = (model) => new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());

/** Replace the hairdryer prop's insides with hairdryer.glb. */
export async function useHairdryerModel(prop) {
  const model = await loadGlb('hairdryer.glb');
  if (!model) return;
  const turned = new THREE.Group();
  turned.rotation.copy(HAIRDRYER_TURN);
  turned.add(model);
  const size = sizeOf(turned);
  prop.clear();
  prop.add(fitted(turned, HAIRDRYER_LENGTH / Math.max(size.x, size.y, size.z)));
}

/** Replace the cup of brushes with organizer.glb, standing on the desk. */
export async function useOrganizerModel(cup) {
  const model = await loadGlb('organizer.glb');
  if (!model) return;
  const size = sizeOf(model);
  cup.clear();
  const holder = fitted(model, ORGANIZER_HEIGHT / size.y, 0);
  holder.rotation.y = THREE.MathUtils.degToRad(ORGANIZER_TURN_DEGREES);
  cup.add(holder);
}

/**
 * Build a pin template from pin.glb. The file's mesh points its needle along
 * its own -z, with the flat disc near z = 0, tilted by its parent nodes. We use
 * the mesh alone: turn needle-down, disc resting on y = 0 (the paper), head up.
 */
export async function loadPinTemplate() {
  const scene = await loadGlb('pin.glb');
  if (!scene) return null;
  let source = null;
  scene.traverse((o) => { if (!source && o.isMesh) source = o; });
  if (!source) return null;

  const geo = source.geometry.clone();
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  let maxR = 0;
  for (let i = 0; i < pos.count; i++) maxR = Math.max(maxR, Math.hypot(pos.getX(i), pos.getZ(i)));
  let discBottom = Infinity;
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (Math.hypot(pos.getX(i), pos.getZ(i)) > maxR * 0.6) discBottom = Math.min(discBottom, pos.getY(i));
    top = Math.max(top, pos.getY(i));
  }
  geo.translate(0, -discBottom, 0);
  const mesh = new THREE.Mesh(geo, source.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(PIN_HEAD_HEIGHT / (top - discBottom));
  const template = new THREE.Group();
  template.add(mesh);
  template.userData.radius = maxR * mesh.scale.x;
  return template;
}
