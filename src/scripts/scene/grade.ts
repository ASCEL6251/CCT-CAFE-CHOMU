// Final pass of the 3D image: replaces three's OutputPass and does, in the same single draw,
// what turns a clean render into a film still:
//   ACES tone mapping (same as before) -> a touch less saturation -> cool shadows / warm highlights
//   -> soft S-curve -> vignette -> fine moving grain -> sRGB.
// Kept deliberately gentle: the cafe keeps its own colours and lights, it just reads as photographed.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const vertexShader = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uDay;
uniform float uAspect;
uniform float uGrain;
uniform float uVignette;
uniform vec2 uTexel;
uniform float uFxaa;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 tm(vec2 uv) { return ACESFilmicToneMapping(texture2D(tDiffuse, uv).rgb); }
// perceptual luma (sqrt ~ display gamma), what the eye sees as an edge
float lum(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }

// FXAA (the classic 4-tap + 4-tap variant): used when the scene is rendered without MSAA (phones),
// smooths stair-stepped edges on rails, roofs and fences for a handful of extra texture reads.
vec3 fxaa(vec2 uv, vec3 rgbM) {
  vec3 rgbNW = tm(uv + vec2(-1.0, -1.0) * uTexel);
  vec3 rgbNE = tm(uv + vec2(1.0, -1.0) * uTexel);
  vec3 rgbSW = tm(uv + vec2(-1.0, 1.0) * uTexel);
  vec3 rgbSE = tm(uv + vec2(1.0, 1.0) * uTexel);
  float lNW = lum(rgbNW), lNE = lum(rgbNE), lSW = lum(rgbSW), lSE = lum(rgbSE), lM = lum(rgbM);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.0312, lMax * 0.125)) return rgbM; // flat area: nothing to smooth
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * uTexel;
  vec3 rgbA = 0.5 * (tm(uv + dir * (1.0 / 3.0 - 0.5)) + tm(uv + dir * (2.0 / 3.0 - 0.5)));
  vec3 rgbB = rgbA * 0.5 + 0.25 * (tm(uv - dir * 0.5) + tm(uv + dir * 0.5));
  float lB = lum(rgbB);
  return (lB < lMin || lB > lMax) ? rgbA : rgbB;
}

void main() {
  vec3 col = tm(vUv);
  if (uFxaa > 0.5) col = fxaa(vUv, col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // a little less colour: less "game", more "film"
  col = mix(vec3(l), col, mix(0.9, 1.04, uDay));
  // split toning: inky blue shadows, champagne highlights (milder by day)
  float hi = smoothstep(0.04, 0.65, l);
  vec3 shadowTint = mix(vec3(0.93, 0.97, 1.07), vec3(0.98, 0.99, 1.02), uDay);
  vec3 highTint = mix(vec3(1.05, 1.0, 0.91), vec3(1.045, 1.0, 0.925), uDay);
  col *= mix(shadowTint, highTint, hi);
  vec4 outc = sRGBTransferOETF(vec4(max(col, 0.0), 1.0));
  // gentle S-curve in display space
  vec3 c = clamp(outc.rgb, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.14);
  // vignette, shaped to the screen
  vec2 q = vUv - 0.5;
  q.x *= mix(1.0, uAspect, 0.5);
  float v = smoothstep(0.85, 0.2, length(q));
  c *= mix(1.0 - uVignette, 1.0, v);
  // fine film grain, strongest in the mid-tones, new pattern every frame
  float n = hash(gl_FragCoord.xy + fract(uTime * 7.31) * vec2(1937.0, 731.0)) - 0.5;
  float ml = dot(c, vec3(0.333));
  c += n * uGrain * (1.0 - abs(ml - 0.45) * 1.4);
  gl_FragColor = vec4(c, 1.0);
}`;

export class GradePass extends Pass {
  uniforms = {
    tDiffuse: { value: null as THREE.Texture | null },
    toneMappingExposure: { value: 1 },
    uTime: { value: 0 },
    uDay: { value: 0 },
    uAspect: { value: 1 },
    uGrain: { value: 0.045 },
    uVignette: { value: 0.34 },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uFxaa: { value: 0 },
  };
  private material: THREE.RawShaderMaterial;
  private quad: FullScreenQuad;

  constructor() {
    super();
    this.material = new THREE.RawShaderMaterial({ name: 'GradeShader', uniforms: this.uniforms, vertexShader, fragmentShader });
    // same tone curve the renderer was set to (ACES), done here instead of in every material
    this.material.defines = { ACES_FILMIC_TONE_MAPPING: '' };
    this.quad = new FullScreenQuad(this.material);
  }

  /** w, h: the render size in device pixels (EffectComposer passes size x pixel ratio) */
  setSize(w: number, h: number) {
    this.uniforms.uAspect.value = w / Math.max(1, h);
    this.uniforms.uTexel.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
  }

  /** edge smoothing for targets rendered without MSAA */
  setFxaa(on: boolean) {
    this.uniforms.uFxaa.value = on ? 1 : 0;
  }

  /** 0 = night look, 1 = day look */
  setDay(t: number) {
    this.uniforms.uDay.value = t;
    this.uniforms.uVignette.value = THREE.MathUtils.lerp(0.36, 0.14, t);
    this.uniforms.uGrain.value = THREE.MathUtils.lerp(0.05, 0.03, t);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
    }
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}
