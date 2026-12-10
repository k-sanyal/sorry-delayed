
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import {
  SIM_WIDTH, SIM_HEIGHT, SIM_STEPS_PER_HOUR, SIM_EVAPORATION_PER_HOUR, SIM_SPREAD,
  SIM_DRY_RESIST, SIM_DEPOSIT, SIM_EDGE_FLOW, SIM_PAINT_DRIFT, NAV_GRID_W, NAV_GRID_H,
  SIM_MAX_STEPS_PER_FRAME, NAV_READ_INTERVAL_STEPS, DRYER_RADIUS, DRYER_WATER_LOSS, DRYER_PIGMENT_KEEP,
} from '../config.js';

const MAX_SNAPSHOTS = Math.ceil(SIM_MAX_STEPS_PER_FRAME / NAV_READ_INTERVAL_STEPS) + 1;
import { ASPECT } from '../rules.js';
import * as glsl from './shaders.js';

function makeTarget() {
  return new THREE.WebGLRenderTarget(SIM_WIDTH, SIM_HEIGHT, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
  });
}

/** Ping-pong pair: read from .read, write to .write, then swap(). */
function pingPong() {
  const pair = { read: makeTarget(), write: makeTarget() };
  pair.swap = () => { [pair.read, pair.write] = [pair.write, pair.read]; };
  return pair;
}

/**
 * @param renderer  THREE.WebGLRenderer
 * @param grain     texture with the paper grain (greyscale, repeat wrapping)
 * @param grainRepeat [x, y] repeats of the grain across the sheet (match the paper's bump map)
 */
export function createWatercolor(renderer, grain, grainRepeat) {
  const A = pingPong();
  const B = pingPong();
  const texel = new THREE.Vector2(1 / SIM_WIDTH, 1 / SIM_HEIGHT);
  const repeat = new THREE.Vector2(...grainRepeat);
  const evaporate = SIM_EVAPORATION_PER_HOUR / SIM_STEPS_PER_HOUR;

  const shared = { uGrain: { value: grain }, uGrainRepeat: { value: repeat } };

  const flowMat = new THREE.ShaderMaterial({
    vertexShader: glsl.vertex,
    fragmentShader: glsl.updateFlow,
    uniforms: {
      ...shared,
      uA: { value: null },
      uTexel: { value: texel },
      uWind: { value: new THREE.Vector2() },
      uSpread: { value: SIM_SPREAD },
      uResist: { value: SIM_DRY_RESIST },
      uEdgeFlow: { value: SIM_EDGE_FLOW / SIM_HEIGHT },
      uEvaporate: { value: evaporate },
      uDeposit: { value: SIM_DEPOSIT },
    },
  });

  const depositMat = new THREE.ShaderMaterial({
    vertexShader: glsl.vertex,
    fragmentShader: glsl.updateDeposit,
    uniforms: {
      ...shared,
      uA: { value: null },
      uB: { value: null },
      uEvaporate: { value: evaporate },
      uDeposit: { value: SIM_DEPOSIT },
    },
  });

  const splatMat = new THREE.ShaderMaterial({
    vertexShader: glsl.vertex,
    fragmentShader: glsl.splat,
    uniforms: {
      ...shared,
      uA: { value: null },
      uCenter: { value: new THREE.Vector2() },
      uRadius: { value: 0.05 },
      uAspect: { value: ASPECT },
      uWater: { value: 1 },
      uPigment: { value: new THREE.Vector3() },
      uSeed: { value: 0 },
    },
  });

  const dryMat = new THREE.ShaderMaterial({
    vertexShader: glsl.vertex,
    fragmentShader: glsl.dry,
    uniforms: {
      uTex: { value: null },
      uCenter: { value: new THREE.Vector2() },
      uRadius: { value: DRYER_RADIUS },
      uAspect: { value: ASPECT },
      uWaterLoss: { value: DRYER_WATER_LOSS },
      uKeep: { value: DRYER_PIGMENT_KEEP },
      uIsFlow: { value: 1 },
    },
  });

  const wetTarget = new THREE.WebGLRenderTarget(NAV_GRID_W, NAV_GRID_H * MAX_SNAPSHOTS, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  });
  const wetPixels = new Uint8Array(NAV_GRID_W * NAV_GRID_H * MAX_SNAPSHOTS * 4);
  let snapshots = 0;
  const wetMat = new THREE.ShaderMaterial({
    vertexShader: glsl.vertex,
    fragmentShader: glsl.wetness,
    uniforms: { uA: { value: null }, uGrid: { value: new THREE.Vector2(NAV_GRID_W, NAV_GRID_H) } },
  });

  const quad = new FullScreenQuad(null);

  function run(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  function clear() {
    const prev = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    for (const t of [A.read, A.write, B.read, B.write]) {
      renderer.setRenderTarget(t);
      renderer.clear(true, false, false);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(prev, prevAlpha);
  }

  return {
    /** Current textures, for the paper material. */
    get flowTexture() { return A.read.texture; },
    get depositTexture() { return B.read.texture; },

    reset: clear,

    /** Draw the current wetness into the next atlas slot. Returns the slot. */
    snapshotWetness() {
      const slot = snapshots++;
      wetMat.uniforms.uA.value = A.read.texture;
      wetTarget.viewport.set(0, slot * NAV_GRID_H, NAV_GRID_W, NAV_GRID_H);
      wetTarget.scissor.copy(wetTarget.viewport);
      wetTarget.scissorTest = true;
      run(wetMat, wetTarget);
      renderer.setRenderTarget(null);
      return slot;
    },

    /**
     * Read back every snapshot taken since the last call (one GPU sync).
     * Returns read(slot, cellIndex) -> water 0..1 (row 0 = near edge of the sheet).
     */
    readSnapshots() {
      if (snapshots) renderer.readRenderTargetPixels(wetTarget, 0, 0, NAV_GRID_W, NAV_GRID_H * snapshots, wetPixels);
      snapshots = 0;
      return (slot, k) => wetPixels[(slot * NAV_GRID_W * NAV_GRID_H + k) * 4] / 255;
    },

    /** Drop paint (one drop from rules.dropsBetween). */
    splat(drop) {
      const u = splatMat.uniforms;
      u.uA.value = A.read.texture;
      u.uCenter.value.set(drop.u, drop.v);
      u.uRadius.value = drop.radius;
      u.uWater.value = drop.water;
      u.uPigment.value.set(...drop.pigment);
      u.uSeed.value = drop.seed;
      run(splatMat, A.write);
      A.swap();
      renderer.setRenderTarget(null);
    },

    /** Blow the paint off at sheet point (u, v) for one step: both layers. */
    dry(u, v) {
      dryMat.uniforms.uCenter.value.set(u, v);
      for (const [pair, isFlow] of [[A, 1], [B, 0]]) {
        dryMat.uniforms.uTex.value = pair.read.texture;
        dryMat.uniforms.uIsFlow.value = isFlow;
        run(dryMat, pair.write);
        pair.swap();
      }
      renderer.setRenderTarget(null);
    },

    /**
     * Advance one fixed step.
     * @param wind {x, y} in sheet space from rules.windAt (strength-scaled)
     */
    step(wind) {
      depositMat.uniforms.uA.value = A.read.texture;
      depositMat.uniforms.uB.value = B.read.texture;
      run(depositMat, B.write);
      B.swap();

      const drift = SIM_PAINT_DRIFT / SIM_STEPS_PER_HOUR;
      flowMat.uniforms.uWind.value.set((wind.x * drift) / ASPECT, wind.y * drift);
      flowMat.uniforms.uA.value = A.read.texture;
      run(flowMat, A.write);
      A.swap();
      renderer.setRenderTarget(null);
    },
  };
}
