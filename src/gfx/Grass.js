import * as THREE from 'three';

/*
 * Césped realista para la cancha (parche de MeshStandardMaterial):
 *  - Franjas de corte que cambian con el ángulo de visión (la hierba peinada hacia ti se ve oscura y la peinada
 *    en sentido contrario, clara), como en las transmisiones de TV.
 *  - Variación de color a gran escala (manchas amarillentas/verdes) con ruido en coordenadas de mundo.
 *  - Brillo rasante leve (sheen) y aspecto más rugoso a lo lejos para quitar el «verde plástico».
 * stripeW: ancho de la franja en metros · turf: sintético (franjas más regulares y brillo más plástico).
 */
export function enhanceGrass(mat, { stripeW = 5.5, turf = false, strength = 1 } = {}) {
  mat.userData.grass = { uStripeW: { value: stripeW }, uStripeK: { value: (turf ? 0.1 : 0.16) * strength }, uMacro: { value: turf ? 0.05 : 0.11 }, uTurf: { value: turf ? 1 : 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.grass);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGrassW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vGrassW; uniform float uStripeW, uStripeK, uMacro, uTurf;
float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 V = normalize(cameraPosition - vGrassW);
  // Franja de corte: la dirección del peinado alterna; el brillo depende de hacia dónde se mira.
  float s = mod(floor(vGrassW.x / uStripeW), 2.0) * 2.0 - 1.0;
  float face = clamp(V.x * 1.6, -1.0, 1.0);
  float dist = length(cameraPosition.xz - vGrassW.xz);
  float stripe = s * (0.35 + 0.65 * abs(face)) * sign(face + 0.0001);
  // Las franjas se notan más desde lejos y en ángulo rasante (como en la tele)
  float graze = 1.0 - clamp(V.y, 0.0, 1.0);
  float k = uStripeK * mix(0.55, 1.0, clamp(dist / 40.0, 0.0, 1.0)) * mix(0.7, 1.15, graze);
  diffuseColor.rgb *= 1.0 + stripe * k;
  // Variación de color a gran escala: hierba más seca/amarilla y más densa/oscura
  float m1 = gNoise(vGrassW.xz / 9.0), m2 = gNoise(vGrassW.xz / 27.0 + 13.0), m3 = gNoise(vGrassW.xz * 0.9);
  float mac = (m1 * 0.6 + m2 * 0.4) - 0.5;
  diffuseColor.rgb *= 1.0 + mac * uMacro * 1.6;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.04, 0.78), clamp(mac * 1.4, 0.0, 1.0) * uMacro * 2.5 * (1.0 - uTurf));
  diffuseColor.rgb *= 0.94 + m3 * 0.12;
  // Brillo rasante de la hoja (suave, más fuerte en sintético)
  diffuseColor.rgb += vec3(0.02, 0.035, 0.015) * pow(graze, 4.0) * (1.0 + uTurf);
}`);
  };
  mat.customProgramCacheKey = () => 'grass' + (turf ? 1 : 0);
  mat.needsUpdate = true;
  return mat;
}
