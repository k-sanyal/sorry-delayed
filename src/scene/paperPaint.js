
export function applyWatercolor(material, sim, grainTexture, grainRepeat) {
  const uniforms = {
    uSimFlow: { value: sim.flowTexture },
    uSimDeposit: { value: sim.depositTexture },
    uPaintGrain: { value: grainTexture },
    uPaintGrainRepeat: { value: grainRepeat },
  };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        uniform sampler2D uSimFlow;
        uniform sampler2D uSimDeposit;
        uniform sampler2D uPaintGrain;
        uniform vec2 uPaintGrainRepeat;
      `)
      .replace('#include <map_fragment>', /* glsl */ `
        #include <map_fragment>
        vec4 simFlow = texture2D(uSimFlow, vMapUv);
        vec3 simDeposit = texture2D(uSimDeposit, vMapUv).rgb;
        float paintGrain = texture2D(uPaintGrain, vMapUv * uPaintGrainRepeat).r;
        vec3 absorb = (simFlow.gba + simDeposit) * mix(1.25, 0.8, paintGrain);
        float paintWet = smoothstep(0.02, 0.4, simFlow.r);
        diffuseColor.rgb *= exp(-absorb) * mix(1.0, 0.9, paintWet);
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.3, paintWet);
      `);
  };
  material.needsUpdate = true;

  return {
    /** The sim swaps textures every step; point the material at the current ones. */
    sync() {
      uniforms.uSimFlow.value = sim.flowTexture;
      uniforms.uSimDeposit.value = sim.depositTexture;
    },
  };
}
