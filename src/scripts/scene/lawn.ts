// The lawn. Two layers that share one colour function, so you never see where one ends:
//   ground  a painted turf texture, broken up over distance, with soil and shade wherever something stands on it
//   blades  real grass round the visitor: two fields of instanced tufts that wrap round the camera, so the
//           garden can be any size while the GPU only ever draws a fixed number of blades
// What stands on the grass is read from the scene itself: one top-down picture of everything below knee
// height, taken once behind the loader. Grass never grows through a path, a stone or a chair leg, and every
// trunk, post and planter gets its ring of earth without anybody placing one.
import * as THREE from 'three';

const RECT = { x0: -14, x1: 14, z0: -86, z1: 4 };
const SHARED = /* glsl */ `
  uniform sampler2D uStand; uniform vec4 uRect; uniform float uStripe;
  float lwHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float lwNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lwHash(i), lwHash(i + vec2(1, 0)), f.x), mix(lwHash(i + vec2(0, 1)), lwHash(i + vec2(1, 1)), f.x), f.y); }
  /** how the colour of the turf drifts across the garden */
  vec3 lwTint(vec2 w){
    float a = lwNoise(w * 0.33) * 0.6 + lwNoise(w * 1.15 + 4.0) * 0.4, b = lwNoise(w * 0.19 + 9.0);
    vec3 t = vec3(mix(0.8, 1.14, a));
    t *= mix(vec3(0.9, 1.0, 0.98), vec3(1.2, 1.04, 0.78), smoothstep(0.3, 0.8, b));
    float s = smoothstep(-0.3, 0.3, sin(w.x * 2.45)); // the mower's lanes
    return t * mix(1.0, mix(0.9, 1.08, s), uStripe);
  }
  /** 1 where something stands on the ground, softened by "lod" */
  float lwStand(vec2 w, float lod){
    vec2 q = vec2((w.x - uRect.x) / uRect.z, (uRect.y - w.y) / uRect.w);
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
    return textureLod(uStand, q, lod).r;
  }`;

export interface LawnOptions { map: THREE.Texture; normal: THREE.Texture; wind: { value: number }; tier: 'full' | 'phone' | 'weak' }

export function createLawn(o: LawnOptions) {
  const W = RECT.x1 - RECT.x0, D = RECT.z1 - RECT.z0;
  const target = new THREE.WebGLRenderTarget(560, 1600, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  const shared = { uStand: { value: target.texture }, uRect: { value: new THREE.Vector4(RECT.x0, RECT.z1, W, D) } };

  // ---------- ground ----------
  const tile = (t: THREE.Texture) => { const k = t.clone(); k.repeat.set(1, 1); k.needsUpdate = true; return k; };
  const map = tile(o.map), normalMap = tile(o.normal);
  /** turf for a flat plane; texture scale comes from world metres, whatever the plane's size */
  const groundMaterial = (stripe = 0) => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 1, envMapIntensity: 0.35 });
    m.normalScale.set(0.8, 0.8);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uStripe: { value: stripe } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vW;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vec4 lw = modelMatrix * vec4(position, 1.0); vW = lw.xz;
          vMapUv = lw.xz / 2.3; vNormalMapUv = vMapUv;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vW;\n${SHARED}`)
        .replace('#include <map_fragment>', /* glsl */ `
          vec3 g1 = texture2D(map, vMapUv).rgb, g2 = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * vMapUv * 0.41 + 0.37).rgb;
          vec3 turf = mix(g1, g2, 0.42) * lwTint(vW);
          float near = lwStand(vW, 1.6), wide = lwStand(vW, 4.2);
          vec3 earth = vec3(0.125, 0.08, 0.045) * (0.6 + 0.7 * lwNoise(vW * 11.0) + 0.35 * lwNoise(vW * 37.0));
          turf = mix(turf, earth, smoothstep(0.22, 0.75, near) * 0.85);
          turf *= 1.0 - 0.5 * smoothstep(0.04, 0.6, wide);
          diffuseColor.rgb *= turf;`);
    };
    m.customProgramCacheKey = () => 'lawn-ground';
    return m;
  };

  // ---------- blades ----------
  const eye = { value: new THREE.Vector3() }, rise = { value: 1 }, px = { value: 0.0016 };
  const field = (count: number, size: number, blades: number, spread: number, height: number, width: number, inner: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (let b = 0; b < blades; b++) {
      const k = pos.length / 3;
      pos.push(-1, 0, b, 1, 0, b, -1, 0.5, b, 1, 0.5, b, 0, 1, b);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    // a jittered grid: even cover with no bald spots and no rows
    const n = Math.ceil(Math.sqrt(count)), off = new Float32Array(n * n * 4), order = Array.from({ length: n * n }, (_, i) => i);
    let seed = 7 + count; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // so "draw fewer" thins evenly
    order.forEach((c, i) => off.set([((c % n) + rnd()) / n, (Math.floor(c / n) + rnd()) / n, rnd(), rnd()], i * 4));
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = n * n;
    const centre = { value: new THREE.Vector2() };
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.35, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, {
        uStripe: { value: 0.6 }, uC: centre, uEye: eye, uRise: rise, uPx: px, uWind: o.wind,
        uS: { value: size }, uSpread: { value: spread }, uH: { value: height }, uW: { value: width }, uInner: { value: inner },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${SHARED}
          attribute vec4 aOff; uniform vec2 uC; uniform vec3 uEye; uniform float uRise, uPx, uWind, uS, uSpread, uH, uW, uInner;
          varying vec4 vBlade; varying vec2 vW;`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec2 q = uC + (fract(aOff.xy - uC / uS + 0.5) - 0.5) * uS;
          float far = distance(q, uEye.xz), id = position.z, t = position.y;
          float h1 = lwHash(aOff.wz * 13.0 + id), h2 = lwHash(aOff.zw * 29.0 + id * 1.7), h3 = lwHash(vec2(aOff.w, id) * 41.0);
          float ang = (aOff.z + id * 0.381) * 6.2832; vec2 dir = vec2(cos(ang), sin(ang)), foot = q + dir * uSpread * h2;
          float open = 1.0 - step(0.3, lwStand(foot, 0.0));
          float grow = open * (1.0 - 0.45 * smoothstep(0.1, 0.8, lwStand(q, 3.0))) * uRise;
          grow *= 1.0 - smoothstep(0.74, 0.98, distance(q, uC) / (uS * 0.5));
          if (uInner > 0.0) grow *= smoothstep(uInner * 0.55, uInner, far);
          if (q.x < uRect.x || q.x > uRect.x + uRect.z || q.y > uRect.y || q.y < uRect.y - uRect.w) grow = 0.0;
          float H = uH * (0.5 + 0.8 * h1) * (0.75 + 0.5 * lwNoise(q * 0.9)) * grow;
          vec2 look = normalize(uEye.xz - foot + 1e-4), own = vec2(-dir.y, dir.x), face = vec2(-look.y, look.x);
          vec2 side = normalize(mix(own, face * (dot(own, face) < 0.0 ? -1.0 : 1.0), 0.62));
          float wide = max(uW * (0.75 + 0.5 * h3), far * uPx) * (1.0 - t * t) * step(0.004, H);
          float gust = sin(uWind * 1.5 + q.x * 0.55 + q.y * 0.4) * 0.6 + sin(uWind * 2.9 + q.x * 1.9) * 0.25 + 0.2;
          vec3 blade = vec3(foot.x, H * t * (1.0 - 0.16 * t), foot.y);
          blade.xz += dir * H * (0.2 + 0.65 * h2) * t * t + vec2(0.8, 0.5) * H * 0.3 * t * t * gust + side * position.x * wide;
          vBlade = vec4(t, h3, smoothstep(uS * 0.12, uS * 0.42, far), h1); vW = q;
          vec3 objectNormal = normalize(vec3(dir.x * 0.35, 1.0, dir.y * 0.35));`)
        .replace('#include <begin_vertex>', 'vec3 transformed = blade;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec4 vBlade; varying vec2 vW;\n${SHARED}`)
        // both faces of a blade are lit from above, like the turf it grows from
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <map_fragment>', /* glsl */ `
          vec3 fresh = mix(vec3(0.16, 0.36, 0.05), vec3(0.26, 0.44, 0.075), vBlade.y);
          fresh = mix(fresh, vec3(0.085, 0.25, 0.05), step(0.74, vBlade.w));
          vec3 c = mix(vec3(0.032, 0.082, 0.014), fresh, smoothstep(0.0, 0.85, vBlade.x));
          c = mix(c, vec3(0.125, 0.265, 0.046), vBlade.z * 0.7);
          diffuseColor.rgb = c * lwTint(vW);`);
    };
    m.customProgramCacheKey = () => 'lawn-blades';
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.noShadow = true;
    return { mesh, centre, size, full: n * n };
  };
  const fields = o.tier === 'weak'
    ? [field(3600, 9, 3, 0.07, 0.085, 0.006, 0)]
    : o.tier === 'phone'
      ? [field(7800, 8.5, 4, 0.06, 0.085, 0.0055, 0), field(5200, 24, 3, 0.15, 0.09, 0.012, 6)]
      : [field(17000, 11, 4, 0.055, 0.088, 0.0048, 0), field(15000, 36, 3, 0.15, 0.092, 0.011, 7.5)];
  const group = new THREE.Group();
  fields.forEach((f) => group.add(f.mesh));

  // ---------- what stands on the grass ----------
  /** `skip`: the planes the grass grows on, and anything that is only light */
  const bake = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, skip: THREE.Object3D[]) => {
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 0, 0.8);
    cam.position.set((RECT.x0 + RECT.x1) / 2, 0.4, (RECT.z0 + RECT.z1) / 2);
    cam.up.set(0, 0, -1);
    cam.lookAt(cam.position.x, 0, cam.position.z);
    cam.updateMatrixWorld();
    const hidden: THREE.Object3D[] = [];
    const hide = (x: THREE.Object3D) => { if (x.visible) { x.visible = false; hidden.push(x); } };
    skip.forEach(hide); hide(group);
    scene.traverse((x) => { if ((x as THREE.Points).isPoints || (x as THREE.Sprite).isSprite) hide(x); });
    const keep = { bg: scene.background, over: scene.overrideMaterial, env: scene.environment, rt: renderer.getRenderTarget(), col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), sh: renderer.shadowMap.needsUpdate };
    scene.background = null;
    scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false });
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(keep.rt);
    renderer.setClearColor(keep.col, keep.a);
    scene.overrideMaterial.dispose();
    scene.overrideMaterial = keep.over; scene.background = keep.bg; scene.environment = keep.env;
    renderer.shadowMap.needsUpdate = keep.sh;
    hidden.forEach((x) => { x.visible = true; });
  };

  const fwd = new THREE.Vector3();
  return {
    group, groundMaterial, bake,
    /** keep the fields ahead of the visitor; from the air the painted turf is enough */
    update(cam: THREE.PerspectiveCamera, pixelHeight: number) {
      eye.value.copy(cam.position);
      cam.getWorldDirection(fwd); fwd.y = 0;
      if (fwd.lengthSq() > 1e-5) fwd.normalize();
      for (const f of fields) f.centre.value.set(cam.position.x + fwd.x * f.size * 0.4, cam.position.z + fwd.z * f.size * 0.4);
      rise.value = 1 - THREE.MathUtils.smoothstep(cam.position.y, 3.6, 7.5);
      group.visible = rise.value > 0.01 && cam.position.z < 18;
      px.value = (1.15 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / Math.max(1, pixelHeight);
    },
    /** 1 = every tuft; the quality ladder thins the lawn before it drops anything people would miss */
    setDensity(k: number) { for (const f of fields) (f.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(f.full * k); },
  };
}
export type Lawn = ReturnType<typeof createLawn>;
