// Fireflies by night, sunlit dust by day: one Points draw call, no per-frame CPU work.
// Every mote lives in a box that wraps around the camera (in the vertex shader), so the air
// is always full wherever the walk goes, and nothing has to be placed by hand in the cafe.
import * as THREE from 'three';

export function createMotes(count: number) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < count; i++) {
    pos[i * 3] = r();
    pos[i * 3 + 1] = r();
    pos[i * 3 + 2] = r();
    seed[i * 2] = r();
    seed[i * 2 + 1] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 2));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(34, 7, 34) },
      uScale: { value: 500 },
      uDay: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uScale; uniform float uDay;
      varying float vA; varying float vCore;
      void main() {
        float t = uTime * mix(1.0, 0.35, uDay);
        // slow wandering flight, each mote on its own loop
        vec3 drift = vec3(
          sin(t * (0.21 + seed.x * 0.2) + seed.y * 40.0) * 1.6 + t * 0.12,
          sin(t * (0.33 + seed.y * 0.25) + seed.x * 30.0) * 0.55 + mix(0.0, t * 0.05, uDay),
          cos(t * (0.17 + seed.y * 0.2) + seed.x * 50.0) * 1.6);
        vec3 p = position * uBox + drift;
        // wrap around the viewer: x/z in a box centred on the camera, y in a band from near the ground up
        vec3 c = uCam + vec3(0.0, 1.2, 0.0);
        vec3 w = c + mod(p - c + uBox * 0.5, uBox) - uBox * 0.5;
        vec4 mv = modelViewMatrix * vec4(w, 1.0);
        float d = -mv.z;
        // fade at the edges of the box and right in front of the lens, so nothing pops
        vec3 e = abs(w - c) / (uBox * 0.5);
        float edge = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)));
        float nearFade = smoothstep(0.9, 2.4, d);
        // fireflies glow in slow, uneven pulses; dust just glints
        float pulse = pow(0.5 + 0.5 * sin(uTime * (0.9 + seed.x * 1.3) + seed.y * 60.0), 3.0);
        float blink = mix(0.12 + 0.88 * pulse, 0.55 + 0.45 * pulse, uDay);
        vA = edge * nearFade * blink;
        vCore = mix(1.0, 0.6, uDay);
        float size = mix(0.07 + seed.x * 0.05, 0.035 + seed.y * 0.03, uDay);
        gl_PointSize = clamp(size * uScale / max(d, 0.1), 1.0, 22.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay;
      varying float vA; varying float vCore;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        a = a * a;
        if (vA * a < 0.003) discard;
        // HDR warm core at night so the bloom pass gives each firefly a halo
        vec3 night = vec3(1.0, 0.78, 0.38) * 2.6;
        vec3 day = vec3(1.0, 0.97, 0.9) * 0.55;
        gl_FragColor = vec4(mix(night, day, uDay) * a * vA * vCore, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;

  return {
    points,
    /** call every frame */
    update(time: number, cam: THREE.Vector3) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uCam.value.copy(cam);
    },
    /** drawing-buffer height and vertical fov, for a world-size sprite */
    setView(bufferHeight: number, fovDeg: number) {
      mat.uniforms.uScale.value = bufferHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    },
    setDay(t: number) {
      mat.uniforms.uDay.value = t;
    },
  };
}
