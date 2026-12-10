
export const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const depositFn = /* glsl */ `
  float depositShare(float waterAfter, float grain) {
    if (waterAfter <= 0.0) return 1.0;
    float shallow = 1.0 - smoothstep(0.0, 0.35, waterAfter);
    return clamp(uDeposit * (1.0 + 5.0 * shallow) * mix(1.4, 0.7, grain), 0.0, 1.0);
  }
`;

/** Pass A: move water and floating pigment. */
export const updateFlow = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uGrain;
  uniform vec2 uGrainRepeat;
  uniform vec2 uTexel;
  uniform vec2 uWind;
  uniform float uSpread;
  uniform float uResist;
  uniform float uEdgeFlow;
  uniform float uEvaporate;
  uniform float uDeposit;
  varying vec2 vUv;
  ${depositFn}

  void main() {
    float grain = texture2D(uGrain, vUv * uGrainRepeat).r;
    vec4 c = texture2D(uA, vUv);
    vec4 n = texture2D(uA, vUv + vec2(0.0, uTexel.y));
    vec4 s = texture2D(uA, vUv - vec2(0.0, uTexel.y));
    vec4 e = texture2D(uA, vUv + vec2(uTexel.x, 0.0));
    vec4 w = texture2D(uA, vUv - vec2(uTexel.x, 0.0));

    float wet = smoothstep(0.0, 0.25, c.r);
    vec2 from = vUv - uWind * wet;
    vec4 moved = texture2D(uA, from);

    vec2 gradW = vec2(e.r - w.r, n.r - s.r) * 0.5;
    vec3 pigment = texture2D(uA, from + gradW * uEdgeFlow).gba;

    float lapW = n.r + s.r + e.r + w.r - 4.0 * c.r;
    vec3 lapP = n.gba + s.gba + e.gba + w.gba - 4.0 * c.gba;
    float rate = uSpread * mix(0.35, 1.0, grain);
    float accepts = c.r > 0.01 ? 1.0 : step(uResist * (1.0 - grain) + 0.0005, lapW);
    float water = moved.r + rate * lapW * accepts;
    pigment += rate * 0.7 * lapP * accepts * wet;

    water = max(0.0, water - uEvaporate);

    pigment *= 1.0 - depositShare(max(0.0, c.r - uEvaporate), grain);

    gl_FragColor = vec4(min(water, 1.5), clamp(pigment, vec3(0.0), vec3(1.6)));
  }
`;

/** Pass B: pigment settling into the paper. Uses the same rule as pass A. */
export const updateDeposit = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform sampler2D uGrain;
  uniform vec2 uGrainRepeat;
  uniform float uEvaporate;
  uniform float uDeposit;
  varying vec2 vUv;
  ${depositFn}

  void main() {
    float grain = texture2D(uGrain, vUv * uGrainRepeat).r;
    vec4 a = texture2D(uA, vUv);
    vec4 b = texture2D(uB, vUv);
    float share = depositShare(max(0.0, a.r - uEvaporate), grain);
    gl_FragColor = vec4(b.rgb + a.gba * share, 1.0);
  }
`;

/** Splat: drop water and pigment in a ragged circle. */
export const splat = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uGrain;
  uniform vec2 uGrainRepeat;
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform float uAspect;
  uniform float uWater;
  uniform vec3 uPigment;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    vec4 a = texture2D(uA, vUv);
    float grain = texture2D(uGrain, vUv * uGrainRepeat).r;
    vec2 d = (vUv - uCenter) * vec2(uAspect, 1.0);
    float ang = atan(d.y, d.x);
    float wobble = 0.12 * sin(ang * 3.0 + uSeed) + 0.07 * sin(ang * 7.0 + uSeed * 1.7)
                 + 0.04 * sin(ang * 13.0 + uSeed * 0.3) + 0.18 * (grain - 0.5);
    float r = length(d) / uRadius - wobble;
    float f = 1.0 - smoothstep(0.7, 1.0, r);
    float centre = 1.0 - smoothstep(0.0, 1.0, r);
    gl_FragColor = vec4(a.r + uWater * f * (0.7 + 0.3 * centre), a.gba + uPigment * f);
  }
`;

/**
 * Wetness for navigation: shrink the water layer to the coarse nav grid.
 * Each output pixel is one grid cell and keeps the *wettest* of 4x4 samples
 * inside it, so a thin wet edge still blocks the cell.
 */
export const wetness = /* glsl */ `
  uniform sampler2D uA;
  uniform vec2 uGrid;
  varying vec2 vUv;

  void main() {
    vec2 cell = floor(vUv * uGrid);
    float wettest = 0.0;
    for (int i = 0; i < 4; i++) {
      for (int j = 0; j < 4; j++) {
        vec2 uv = (cell + (vec2(float(i), float(j)) + 0.5) / 4.0) / uGrid;
        wettest = max(wettest, texture2D(uA, uv).r);
      }
    }
    gl_FragColor = vec4(clamp(wettest, 0.0, 1.0), 0.0, 0.0, 1.0);
  }
`;

/**
 * Hairdryer: hot air blows the paint off the paper in a soft circle.
 * Runs on both layers (the layout is the same in the parts used):
 *   A: r = water, gba = floating pigment -> water and pigment both go
 *   B: rgb = settled pigment            -> lifted away too
 * `uKeep` is the share of pigment left after one step at the centre, so a
 * few dozen steps clear the spot completely. The soft rim keeps a faint
 * trace at the edge, like a wiped watercolour.
 */
export const dry = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform float uAspect;
  uniform float uWaterLoss;
  uniform float uKeep;
  uniform float uIsFlow;
  varying vec2 vUv;

  void main() {
    vec4 t = texture2D(uTex, vUv);
    float r = length((vUv - uCenter) * vec2(uAspect, 1.0)) / uRadius;
    float f = 1.0 - smoothstep(0.55, 1.0, r);
    float keep = mix(1.0, uKeep, f);
    if (uIsFlow > 0.5) {
      gl_FragColor = vec4(max(0.0, t.r - uWaterLoss * f), t.gba * keep);
    } else {
      gl_FragColor = vec4(t.rgb * keep, t.a);
    }
  }
`;
