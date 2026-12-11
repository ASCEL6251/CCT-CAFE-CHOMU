// First-person scroll walkthrough: scroll position -> camera along a spline through the cafe.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildWorld, type Pin } from './scene/world';
import { loadAssets } from './scene/assets';
import { createGuide } from './scene/guide';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

gsap.registerPlugin(ScrollTrigger);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// camera keyframes [position, look-at]; index i <-> chapters[i]
const KEYS: [THREE.Vector3, THREE.Vector3][] = [
  [V(-3.4, 1.68, 14.5), V(4.2, 1.75, 0.5)], // hero: eye level, the host in front, kitchen + walk behind him
  [V(0, 1.75, 13), V(0, 1.8, 0)], // arrival
  [V(-0.6, 1.75, 5.5), V(6.5, 1.7, 2.2)], // kitchen (look right)
  [V(1.2, 2.4, -0.4), V(-7.6, 3.1, 0.6)], // vintage library (look left, both floors + roof in frame)
  [V(-3.0, 1.7, 4.75), V(-9.5, 1.6, 4.75)], // at the open glass doors
  [V(-6.5, 1.65, 5.7), V(-11.2, 1.45, 3.0)], // inside, along the glass-front bookcases
  [V(-4.1, 1.7, 5.6), V(-3.0, 1.8, 9.5)], // back out through the doors, turning to the stairs
  [V(-4.4, 1.75, 8.05), V(-9.8, 3.4, 8.05)], // foot of the timber side stair
  [V(-10.0, 5.3, 8.05), V(-11.0, 5.1, 6.0)], // top of the stair, on the landing
  [V(-10.6, 5.25, 6.3), V(-7.6, 4.3, 3.9)], // terrace: tables, benches, oil lamps (close view)
  [V(-8.6, 4.85, 3.7), V(-2.0, 4.1, 1.6)], // seated at a bench, looking out over the plaza (between the columns)
  [V(-6.1, 5.3, 5.6), V(4.0, 5.0, 4.2)], // step onto the white bridge
  [V(0.2, 5.85, 5.9), V(6.5, 5.1, 3.0)], // crossing over the walk (mid-span)
  [V(6.3, 5.3, 3.4), V(8.0, 4.3, -0.9)], // counter-roof lounge: tables, benches, lamps
  [V(7.0, 5.3, -1.6), V(7.0, 1.6, -7.5)], // head of the new stair, looking down
  [V(7.0, 1.75, -6.9), V(4.2, 1.4, -12.5)], // foot of the stair, turning to the garden walk
  [V(0, 1.75, -4), V(0, 1.7, -22)], // garden walk
  [V(-1.0, 2.2, -6.2), V(-9.0, 1.3, -10.3)], // the CCT kitchen beside the dining hall (look left)
  [V(0.6, 1.75, -10.5), V(7.2, 1.0, -14)], // gazebos (look right)
  [V(-0.6, 1.75, -18), V(-10.5, 1.6, -18)], // chalk hall (look left)
  [V(0, 1.75, -33.5), V(0, 3.4, -44)], // gate
  [V(0, 1.75, -48), V(0, 1.9, -64)], // lawn
  [V(-1.8, 1.8, -57.5), V(-6.5, 0.8, -63)], // bullock cart
  [V(0, 1.8, -64.5), V(0, 3.6, -80)], // pavilion
  [V(0, 3.15, -72.8), V(0, 5.1, -78)], // stairs
  [V(-2.4, 5.0, -78.4), V(6, 4.3, -80.5)], // deck
  [V(-6, 5.6, -73.2), V(0, 4, -82)], // step out (transition)
  [V(-17, 21, -28), V(0, 0, -54)], // finale aerial
];

export async function startJourney(opts: {
  canvas: HTMLCanvasElement;
  journey: HTMLElement;
  pinLayer: HTMLElement;
  onChapter: (i: number) => void;
  onProgress: (p: number) => void;
  onPin: (pin: Pin) => void;
  onReady: () => void;
  onLoad?: (p: number) => void;
  reducedMotion: boolean;
  mode?: 'day' | 'night';
}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const mem = (navigator as any).deviceMemory as number | undefined;
  // "weak" = genuinely low-end hardware. Modern phones are NOT weak: they get the full world,
  // just without real-time shadows, so they don't look like a cut-down version.
  const weak = cores <= 4 || (mem !== undefined && mem <= 3);
  const low = weak;
  const dpr = window.devicePixelRatio || 1;
  // pixel budget. Phones have 2-3x screens: rendering at 1x there is what made the scene look
  // soft and cheap, so phones now render near-native (up to 2x) and only fall back when frames run long.
  // The floor stays at ~1x CSS pixels so the image never turns to mush.
  // Ceilings: 1.5x on laptops/desktops (with 4x MSAA a 2x retina render adds cost, not visible detail),
  // 1.75x on phones. The adaptive scaler below steps down from there whenever frames run long.
  const maxPr = Math.min(dpr, weak ? 1.25 : coarse ? 1.75 : 1.5);
  const minPr = Math.min(maxPr, weak ? 0.75 : 0.9);
  // start one notch below the ceiling and climb only if frames have headroom,
  // so the first seconds (shader warm-up) never stutter
  let pr = Math.min(maxPr, coarse || weak ? 1.25 : 1.5);

  // the composer renders into its own target, so the canvas itself needs no MSAA, depth or stencil
  const renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x0c1120, 0.015);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  // the host loads alongside the world, so he's warmed up with it and is there from the first frame
  const guideGroup = new THREE.Group();
  const guideJob = createGuide(guideGroup, '/3d-v2/people/host.glb')
    // until the Sketchfab host model is in place, a restyled stand-in plays the part
    .catch(() => createGuide(guideGroup, '/3d-v2/people/readyplayer.me.glb', { restyle: true }))
    .catch((e) => { console.warn('host failed to load', e); return null; });
  const assets = await loadAssets(renderer, (a, b) => opts.onLoad?.(0.7 * (a / b)));
  scene.environment = assets.env;
  scene.environmentIntensity = 0.35;
  const world = buildWorld(scene, { pixelRatio: pr, low, assets });
  // crisp textures at grazing angles (floors, walls, the walk): full anisotropic filtering everywhere
  const sharpen = (root: THREE.Object3D) =>
    root.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      (Array.isArray(mats) ? mats : [mats]).forEach((m: any) => {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) {
          const t = m[k] as THREE.Texture | undefined;
          if (t && t.anisotropy < maxAniso) { t.anisotropy = maxAniso; t.needsUpdate = true; }
        }
      });
    });
  sharpen(scene);

  // post-processing: half-res bloom makes every bulb, sign and fairy light glow like the real place
  // MSAA on the HDR target: smooth edges on rails, chairs and roof lines. Tile-based phone GPUs resolve
  // MSAA almost for free, so phones get 4x too (only when half-float targets can be multisampled).
  const ext = renderer.extensions;
  const canMsaa = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
  // phones render at 1.5-2x already, where 2x MSAA is enough and saves memory bandwidth
  const samples = !canMsaa || weak ? 0 : coarse ? 2 : 4;
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), low ? 0.55 : 0.65, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const shadowsOK = !weak && !coarse;
  renderer.shadowMap.enabled = shadowsOK;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // the sun follows the camera, so re-render its shadow map only when the view actually moved
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // ---------- day / night ----------
  const fog = scene.fog as THREE.FogExp2;
  const NIGHT = { fog: new THREE.Color(0x0c1120), bg: new THREE.Color(0x05070d), exp: 1.45, bloom: low ? 0.55 : 0.65, density: 0.015 };
  const DAY = { fog: new THREE.Color(0xcddbeb), bg: new THREE.Color(0xb9d2ea), exp: 0.62, bloom: 0.06, density: 0.0026 };
  const day = { t: opts.mode === 'day' ? 1 : 0 };
  const applyDay = () => {
    const t = day.t;
    world.setDaylight(t);
    fog.color.copy(NIGHT.fog).lerp(DAY.fog, t);
    fog.density = THREE.MathUtils.lerp(NIGHT.density, DAY.density, t);
    (scene.background as THREE.Color).copy(NIGHT.bg).lerp(DAY.bg, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(NIGHT.exp, DAY.exp, t);
    bloom.strength = THREE.MathUtils.lerp(NIGHT.bloom, DAY.bloom, t);
    if (t > 0.5) ensureDayEnv();
    scene.environment = t > 0.5 ? dayEnv : nightEnv;
    scene.environmentIntensity = THREE.MathUtils.lerp(0.35, 0.9, t);
  };
  // day image-based lighting is generated from the live sky so reflections and shading match it
  let dayEnv: THREE.Texture | null = null;
  const nightEnv = assets.env;
  const ensureDayEnv = () => {
    if (dayEnv) return;
    // image-based light from the same photo the visitor sees
    const pm = new THREE.PMREMGenerator(renderer);
    dayEnv = pm.fromEquirectangular(assets.daySky).texture;
    pm.dispose();
  };
  const setShadows = (on: boolean) => {
    world.sun.castShadow = on && shadowsOK;
  };
  setShadows(day.t > 0.5);
  applyDay();
  // ---------- GPU warm-up helpers ----------
  // Every texture is uploaded and every shader compiled while the loader still covers the screen.
  // Without this the GPU does that work on the first frames that SEE each object: the hero's
  // crane shot sees most of the world at once, which is exactly the lag at the start.
  const uploadTextures = (root: THREE.Object3D) => {
    const seen = new Set<THREE.Texture>();
    root.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      (Array.isArray(mats) ? mats : [mats]).forEach((m: any) => {
        for (const k in m) {
          const t = m[k];
          if (t && t.isTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); }
        }
        const u = m.uniforms as Record<string, { value: any }> | undefined;
        if (u) for (const k in u) { const t = u[k]?.value; if (t && t.isTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } }
      });
    });
  };
  const idle = () => new Promise<void>((r) => ((window as any).requestIdleCallback ?? setTimeout)(() => r(), { timeout: 120 }));

  // the host joins the scene before the warm-up, so his textures and shaders are ready too
  const guide = await guideJob;
  if (guide) {
    sharpen(guideGroup);
    scene.add(guideGroup);
  }

  const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[0]), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[1]), false, 'centripetal');
  const SEG = KEYS.length - 1;

  // ---------- resize ----------
  const resize = () => {
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    renderer.setPixelRatio(pr);
    world.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(pr);
    composer?.setSize(w, h);
    // bloom is a soft glow: compute it at CSS-pixel scale whatever the render scale, so going
    // sharper on a 3x phone doesn't multiply the blur cost
    bloom?.setSize(w, h);
    camera.aspect = w / h;
    // wider FOV on portrait screens so the scene still reads
    camera.fov = w / h < 0.8 ? 74 : 62;
    camera.updateProjectionMatrix();
  };
  resize();

  uploadTextures(scene);
  if (scene.environment) renderer.initTexture(scene.environment);
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  // ---------- the host's route: the camera's own path, measured and put on the floor ----------
  // He walks LEAD metres ahead of the visitor along the path the camera takes, with his feet on
  // whatever floor is under him. Every route point is checked once, here, against the real geometry:
  // it only counts if there is floor at a normal depth under it AND his whole body fits there
  // (nothing over his footprint, nothing within ~30 cm of his legs, hips or shoulders). Where the
  // camera passes over a bench, a table or a fence he steps sideways around it; where nothing fits
  // he waits before it instead of walking through.
  const N = 1600;
  const pathPts: THREE.Vector3[] = [];
  const pathDist = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    pathPts.push(posCurve.getPoint(i / N));
    if (i) pathDist[i] = pathDist[i - 1] + pathPts[i].distanceTo(pathPts[i - 1]);
  }
  /** where he actually stands for each path sample (x,z) and the floor height there (NaN: nowhere) */
  const route = pathPts.map((p) => p.clone());
  const floorY = new Float32Array(N + 1).fill(NaN);

  // solid, visible, opaque meshes, bucketed in a 2 m grid so each probe only tests what's near it
  scene.updateMatrixWorld(true);
  const CELL = 2;
  const grid = new Map<number, THREE.Object3D[]>();
  const bigSolids: THREE.Object3D[] = [];
  const cellKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  {
    const bb = new THREE.Box3();
    const add = (m: THREE.Mesh) => {
      const x0 = Math.floor(bb.min.x / CELL), x1 = Math.floor(bb.max.x / CELL);
      const z0 = Math.floor(bb.min.z / CELL), z1 = Math.floor(bb.max.z / CELL);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) bigSolids.push(m);
      else for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz);
        (grid.get(k) ?? grid.set(k, []).get(k)!).push(m);
      }
    };
    const im4 = new THREE.Matrix4();
    const visit = (o: THREE.Object3D) => {
      if (!o.visible || o === guideGroup) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (mats.some((x) => !x.transparent && x.depthWrite !== false)) {
          // dense meshes (the terrain is ~58k triangles) get a BVH so a ray costs microseconds
          const g = m.geometry as THREE.BufferGeometry & { boundsTree?: unknown };
          const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
          if (tris > 600 && !g.boundsTree) computeBoundsTree.call(g);
          if (!g.boundingBox) g.computeBoundingBox();
          const inst = m as unknown as THREE.InstancedMesh;
          if (inst.isInstancedMesh) {
            // one proxy per instance (posts, pickets, chairs...), so a ray only meets the few nearby
            for (let k = 0; k < inst.count; k++) {
              inst.getMatrixAt(k, im4);
              const px = new THREE.Mesh(g, mats[0]);
              px.matrixAutoUpdate = false;
              px.matrixWorld.multiplyMatrices(inst.matrixWorld, im4);
              if (tris > 600) px.raycast = acceleratedRaycast;
              bb.copy(g.boundingBox!).applyMatrix4(px.matrixWorld);
              add(px);
            }
          } else {
            if (tris > 600) m.raycast = acceleratedRaycast;
            bb.copy(g.boundingBox!).applyMatrix4(m.matrixWorld);
            add(m);
          }
        }
      }
      for (const c of o.children) visit(c);
    };
    for (const c of scene.children) visit(c);
  }
  const nearCache = { key: NaN, list: [] as THREE.Object3D[] };
  /** solids within ~2-4 m of (x,z) */
  const solidsNear = (x: number, z: number) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const key = cellKey(cx, cz);
    if (key === nearCache.key) return nearCache.list;
    const set = new Set<THREE.Object3D>(bigSolids);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of grid.get(cellKey(cx + i, cz + j)) ?? []) set.add(m);
    nearCache.key = key; nearCache.list = [...set];
    return nearCache.list;
  };
  const rc = new THREE.Raycaster();
  rc.firstHitOnly = true;
  const pv = V(0, 0, 0);
  const firstHit = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
    rc.set(from, dir); rc.near = 0.01; rc.far = far;
    const h = rc.intersectObjects(solidsNear(from.x, from.z), false);
    return h.length ? h[0] : null;
  };
  const DOWN = V(0, -1, 0);
  /** the floor under an eye-level point: 1.3-2.6 m down. Anything closer is furniture -> NaN */
  const floorUnder = (x: number, eyeY: number, z: number) => {
    const h = firstHit(pv.set(x, eyeY, z), DOWN, 2.8);
    return h && h.distance >= 1.3 ? h.point.y : NaN;
  };
  const RING = Array.from({ length: 8 }, (_, k) => V(Math.sin((k / 8) * Math.PI * 2), 0, Math.cos((k / 8) * Math.PI * 2)));
  /** does a standing man fit at (x, fy, z)? footprint flat and free overhead, nothing touching his body */
  const bodyFits = (x: number, fy: number, z: number) => {
    for (const [ox, oz] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const h = firstHit(pv.set(x + ox, fy + 2.0, z + oz), DOWN, 2.3);
      if (!h || Math.abs(h.point.y - fy) > 0.06) return false; // table, rail, picket top, step edge
    }
    for (const hgt of [0.2, 0.5, 0.85, 1.3]) {
      for (const d of RING) if (firstHit(pv.set(x, fy + hgt, z), d, 0.36)) return false;
    }
    return true;
  };
  /** nothing in the way at knee, hip and chest height between two points */
  const clearBetween = (a: THREE.Vector3, b: THREE.Vector3, fy: number) => {
    const d = V(b.x - a.x, 0, b.z - a.z);
    const len = d.length();
    if (len < 0.02) return true;
    d.divideScalar(len);
    for (const hgt of [0.3, 0.75, 1.2]) if (firstHit(V(a.x, fy + hgt, a.z), d, len + 0.25)) return false;
    return true;
  };
  /** is this point on (or right beside) a staircase? */
  const onStair = (p: THREE.Vector3, margin = 0.45) => world.stairs.some((st) => {
    const rx = p.x - st.o.x, rz = p.z - st.o.z;
    const along = rx * st.d.x + rz * st.d.z, lat = rx * -st.d.z + rz * st.d.x;
    return Math.abs(lat) < st.half + margin && along > -st.run * 2 && along < st.run * (st.steps + 1);
  });

  // measured once per device: the result is cached, so a returning visitor skips it entirely
  // the key covers where every solid is, so moving a table or bench invalidates old routes
  let sig = grid.size * 31 + bigSolids.length;
  for (const list of [bigSolids, ...grid.values()]) for (const o of list) {
    const e = o.matrixWorld.elements;
    sig = (sig * 31 + Math.round(e[12] * 50) * 3 + Math.round(e[13] * 50) * 5 + Math.round(e[14] * 50) * 7) | 0;
  }
  for (let i = 0; i <= N; i += 50) sig = (sig * 33 + Math.round(pathPts[i].x * 100) * 7 + Math.round(pathPts[i].z * 100)) | 0;
  const CACHE_KEY = `cct-route-v3-${sig}`;
  const cached = (() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const bin = atob(raw);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const f = new Float32Array(bytes.buffer);
      return f.length === (N + 1) * 3 ? f : null;
    } catch { return null; }
  })();
  if (cached) {
    for (let i = 0; i <= N; i++) { route[i].x = cached[i * 3]; route[i].z = cached[i * 3 + 1]; floorY[i] = cached[i * 3 + 2]; }
  } else {
    const off = new Float32Array(N + 1).fill(NaN);
    const side = V(0, 0, 0);
    const cand = V(0, 0, 0);
    const OFFS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
    let prevOff = 0;
    const solve = (i: number) => {
      const p = pathPts[i];
      if (onStair(p, 1.6)) {
        // the stair snapping in placeGuide puts him on the treads; here the height is the tread's
        let fy = NaN;
        for (const st of world.stairs) {
          const rx = p.x - st.o.x, rz = p.z - st.o.z;
          const along = rx * st.d.x + rz * st.d.z, lat = rx * -st.d.z + rz * st.d.x;
          if (Math.abs(lat) > st.half + 1.6 || along < -st.run * 2 || along > st.run * (st.steps + 1)) continue;
          const tread = THREE.MathUtils.clamp(Math.floor(along / st.run + 0.5) + 1, 0, st.steps);
          const ty = st.o.y + tread * st.rise;
          if (p.y - ty > 0.6 && p.y - ty < 3.2) { fy = ty; break; }
        }
        if (isNaN(fy)) fy = floorUnder(p.x, p.y, p.z);
        if (!isNaN(fy)) { off[i] = 0; floorY[i] = fy; }
        return;
      }
      const a = pathPts[Math.max(0, i - 2)], b = pathPts[Math.min(N, i + 2)];
      side.set(-(b.z - a.z), 0, b.x - a.x);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const order = [...OFFS].sort((x, y) => Math.abs(x - prevOff) * 0.6 + Math.abs(x) - (Math.abs(y - prevOff) * 0.6 + Math.abs(y)));
      for (const o of order) {
        cand.copy(p).addScaledVector(side, o);
        const fy = floorUnder(cand.x, p.y, cand.z);
        if (isNaN(fy) || !bodyFits(cand.x, fy, cand.z)) continue;
        if (o !== 0 && !clearBetween(V(p.x, 0, p.z), cand, fy)) continue; // not on the far side of a fence
        off[i] = o; floorY[i] = fy; prevOff = o;
        route[i].set(cand.x, p.y, cand.z);
        return;
      }
    };
    const STEP = 2;
    for (let i = 0; i <= N; i += STEP) {
      solve(i);
      if (i % 40 === 0) await idle();
    }
    if (N % STEP) solve(N);
    // in-between samples: halfway between two good neighbours on the same floor, else measure
    for (let i = 1; i < N; i += STEP) {
      const a = i - 1, b = i + 1;
      if (isNaN(floorY[a]) || isNaN(floorY[b])) continue;
      if (Math.abs(floorY[a] - floorY[b]) < 0.03 && Math.abs(off[a] - off[b]) < 0.4) {
        route[i].copy(route[a]).lerp(route[b], 0.5);
        floorY[i] = (floorY[a] + floorY[b]) / 2;
        off[i] = (off[a] + off[b]) / 2;
      } else solve(i);
    }
    // ease the sideways detours in and out (a gentle arc, not a sidestep), keeping only eased
    // points that still fit
    const sm = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      if (isNaN(off[i])) { sm[i] = NaN; continue; }
      let s = 0, wsum = 0;
      for (let k = -10; k <= 10; k++) {
        const j = i + k;
        if (j < 0 || j > N || isNaN(off[j])) continue;
        const w = 1 - Math.abs(k) / 11;
        s += Math.abs(off[j]) > Math.abs(off[i]) ? off[j] * w * 1.5 : off[j] * w; // detours win
        wsum += Math.abs(off[j]) > Math.abs(off[i]) ? w * 1.5 : w;
      }
      sm[i] = s / wsum;
    }
    for (let i = 0; i <= N; i++) {
      if (isNaN(sm[i]) || Math.abs(sm[i] - off[i]) < 0.03) continue;
      const p = pathPts[i];
      const a = pathPts[Math.max(0, i - 2)], b = pathPts[Math.min(N, i + 2)];
      side.set(-(b.z - a.z), 0, b.x - a.x).normalize();
      cand.copy(p).addScaledVector(side, sm[i]);
      const fy = floorUnder(cand.x, p.y, cand.z);
      if (!isNaN(fy) && Math.abs(fy - floorY[i]) < 0.06 && bodyFits(cand.x, fy, cand.z)) {
        route[i].set(cand.x, p.y, cand.z);
        floorY[i] = fy;
      }
      if (i % 80 === 0) await idle();
    }
    try {
      const f = new Float32Array((N + 1) * 3);
      for (let i = 0; i <= N; i++) { f[i * 3] = route[i].x; f[i * 3 + 1] = route[i].z; f[i * 3 + 2] = floorY[i]; }
      const bytes = new Uint8Array(f.buffer);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
      for (let k = 0; k < localStorage.length; k++) { const key = localStorage.key(k); if (key?.startsWith('cct-route-') && key !== CACHE_KEY) localStorage.removeItem(key); }
      localStorage.setItem(CACHE_KEY, btoa(bin));
    } catch { /* private mode / full storage: just measure again next time */ }
  }
  /** index of the path sample at a given curve parameter / walked distance */
  const idxAtU = (u: number) => Math.round(THREE.MathUtils.clamp(u, 0, 1) * N);
  const idxAtDist = (d: number) => {
    let lo = 0, hi = N;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pathDist[m] < d) lo = m + 1; else hi = m; }
    return lo;
  };
  const LEAD = 3.4; // metres ahead of the visitor
  /** the route sample he stands on when the visitor is at path sample ci */
  const routeIdx = (ci: number) => {
    let gi = idxAtDist(pathDist[ci] + LEAD);
    // nowhere to stand there (furniture, the aerial finale): he waits at the last spot that has one
    while (gi > 0 && isNaN(floorY[gi])) gi--;
    return gi;
  };
  const gst = { pos: V(0, 0, 0), heading: 0, speed: 0, stride: 0, climb: 0, mode: 'greet' as 'greet' | 'walk' | 'present', look: V(0, 0, 0), point: V(0, 0, 0) };
  let gY = NaN;
  const gPrev = V(NaN, 0, 0);
  const gTmp = V(0, 0, 0);
  const gPos = V(NaN, 0, 0);
  const gStep = V(0, 0, 0);
  let gSpeedAvg = 0;
  /** where he greets from: a few steps in front of the hero camera, slightly right of centre */
  const greetSpot = (() => {
    const [p, t] = KEYS[0];
    const f = t.clone().sub(p).setY(0).normalize();
    const r = V(-f.z, 0, f.x);
    let first: THREE.Vector3 | null = null;
    for (const d of [3.4, 3.0, 3.8]) for (const lat of [0.55, 0.9, 0.2, -0.4]) {
      const at = p.clone().addScaledVector(f, d).addScaledVector(r, lat);
      const fy = floorUnder(at.x, p.y, at.z);
      if (isNaN(fy)) continue;
      at.y = fy;
      first ??= at;
      if (bodyFits(at.x, fy, at.z)) return at;
    }
    return first ?? p.clone().addScaledVector(f, 3.4).setY(p.y - 1.68);
  })();
  // at each stop he steps into view beside the visitor to present the spot: a clear patch of floor
  // on the same level, a few metres ahead, that he can walk to in a straight line from the route
  const spots = new Map<number, THREE.Vector3 | null>();
  const presentSpot = (ci: number) => {
    if (spots.has(ci)) return spots.get(ci)!;
    let found: THREE.Vector3 | null = null;
    const [p, t] = KEYS[Math.min(ci, KEYS.length - 1)];
    const camFloor = floorUnder(p.x, p.y, p.z);
    const ri = routeIdx(idxAtU(ci / SEG));
    const from = route[ri];
    if (!isNaN(camFloor) && !isNaN(floorY[ri]) && Math.abs(floorY[ri] - camFloor) < 0.35 && !onStair(from)) {
      const f = t.clone().sub(p).setY(0).normalize();
      const r = V(-f.z, 0, f.x);
      search: for (const d of [3.0, 2.6, 3.5]) for (const lat of [0.7, 1.0, -0.7, 0.35, -1.0]) {
        const at = p.clone().addScaledVector(f, d).addScaledVector(r, lat);
        const fy = floorUnder(at.x, p.y, at.z);
        if (isNaN(fy) || Math.abs(fy - camFloor) > 0.12 || onStair(at)) continue; // same floor only
        if (!bodyFits(at.x, fy, at.z)) continue;
        // the visitor sees all of him: nothing between the eye and his knees, hips and chest
        for (const hgt of [0.4, 0.9, 1.4]) {
          const a = V(p.x, fy + hgt, p.z);
          const dir = V(at.x, fy + hgt, at.z).sub(a);
          if (firstHit(a, dir.clone().normalize(), dir.length() - 0.3)) continue search;
        }
        // and he can walk there from the route without stepping through anything
        const len = Math.hypot(at.x - from.x, at.z - from.z);
        const n = Math.ceil(len / 0.3);
        for (let k = 1; k < n; k++) {
          const x = THREE.MathUtils.lerp(from.x, at.x, k / n), z = THREE.MathUtils.lerp(from.z, at.z, k / n);
          const fk = floorUnder(x, p.y, z);
          if (isNaN(fk) || Math.abs(fk - fy) > 0.12 || !bodyFits(x, fk, z)) continue search;
        }
        found = V(at.x, fy, at.z);
        break;
      }
    }
    spots.set(ci, found);
    return found;
  };
  // work out every chapter's presenting spot now, behind the loader, so stopping never hitches
  {
    for (let ci = 1; ci <= SEG; ci++) { presentSpot(ci); if (ci % 4 === 0) await idle(); }
  }
  // ---------- full rehearsal behind the loader ----------
  // Play the whole walk once, hidden: draw the scene from ~55 viewpoints spread evenly along the
  // path (every chapter and the stretches between), with the host in place. Every buffer, texture
  // and shader variant the walk will ever need is on the GPU before the visitor sees a frame, so
  // the first pass through each part of the cafe is as smooth as the second.
  {
    const VIEWS = SEG * 2;
    const p = V(0, 0, 0), t = V(0, 0, 0);
    const heroFwd0 = KEYS[0][1].clone().sub(KEYS[0][0]).setY(0).normalize();
    const shots: [THREE.Vector3, THREE.Vector3][] = [[KEYS[0][0].clone().addScaledVector(heroFwd0, -4.5), KEYS[0][1].clone()]];
    for (let k = 0; k <= VIEWS; k++) {
      posCurve.getPoint(k / VIEWS, p);
      tgtCurve.getPoint(k / VIEWS, t);
      shots.push([p.clone(), t.clone()]);
    }
    for (let k = 0; k < shots.length; k++) {
      const [sp, stg] = shots[k];
      camera.position.copy(sp);
      camera.lookAt(stg);
      camera.updateMatrixWorld();
      if (guide) {
        const gi = routeIdx(Math.min(N, Math.round((Math.max(0, k - 1) / VIEWS) * N)));
        gst.pos.set(route[gi].x, floorY[gi], route[gi].z);
        gst.look.copy(sp); gst.point.copy(stg);
        gst.mode = k % 2 ? 'walk' : 'present';
        gst.speed = k % 2 ? 1.2 : 0;
        guide.update(gst, k * 0.37, 1 / 60);
      }
      world.update(k * 0.37);
      if (world.sun.castShadow) { world.followSun(sp); renderer.shadowMap.needsUpdate = true; }
      composer.render(1 / 60);
      opts.onLoad?.(0.7 + 0.3 * ((k + 1) / shots.length));
      if (k % 2 === 1) await idle(); // yield so the loader bar and the page stay responsive
    }
    renderer.shadowMap.needsUpdate = true;
    gst.mode = 'greet'; gst.speed = 0;
    guide?.reset();
  }
  let restW = 0;
  const gRest = V(0, 0, 0);
  const placeGuide = (u: number, dt: number, time: number, camPos: THREE.Vector3, lookAt: THREE.Vector3, introT: number) => {
    if (!guide) return;
    // continuous position along the route (no snapping from sample to sample)
    const cf = THREE.MathUtils.clamp(u, 0, 1) * N;
    const c0 = Math.floor(cf), c1 = Math.min(N, c0 + 1);
    const want = pathDist[c0] + (pathDist[c1] - pathDist[c0]) * (cf - c0) + LEAD;
    let g1 = idxAtDist(want);
    let g0 = Math.max(0, g1 - 1);
    let gf = pathDist[g1] > pathDist[g0] ? THREE.MathUtils.clamp((want - pathDist[g0]) / (pathDist[g1] - pathDist[g0]), 0, 1) : 0;
    if (isNaN(floorY[g0]) || isNaN(floorY[g1])) { g1 = routeIdx(c0); g0 = g1; gf = 0; }
    gTmp.copy(route[g0]).lerp(route[g1], gf);
    gTmp.y = floorY[g0] + (floorY[g1] - floorY[g0]) * gf;
    // at the hero he stands facing you; the first scroll steps him onto the route
    const w = 1 - THREE.MathUtils.smoothstep(u * SEG, 0.02, 0.45);
    if (w > 0) gTmp.lerp(greetSpot, w);
    let gOnStair = false;
    // stairs: the camera climbs beside the treads, he climbs ON them, on the centre line, foot by foot
    for (const st of world.stairs) {
      const rx = gTmp.x - st.o.x, rz = gTmp.z - st.o.z;
      const along = rx * st.d.x + rz * st.d.z;
      const lat = rx * -st.d.z + rz * st.d.x;
      const L = st.run * (st.steps - 1);
      if (Math.abs(lat) > 2.2 || along < -1.6 || along > L + 1.6) continue;
      const tread = THREE.MathUtils.clamp(Math.floor(along / st.run + 0.5) + 1, 0, st.steps);
      const ty = st.o.y + tread * st.rise;
      if (Math.abs(ty - gTmp.y) > 1.1) continue;  // walking past it at another level, not up it
      const ws = THREE.MathUtils.smoothstep(along, -1.6, -0.35) * (1 - THREE.MathUtils.smoothstep(along, L + 0.35, L + 1.6));
      let nl = lat * (1 - ws);
      if (along > -0.3 && along < L + 0.3) nl = THREE.MathUtils.clamp(nl, -(st.half - 0.2), st.half - 0.2);
      gTmp.x = st.o.x + st.d.x * along - st.d.z * nl;
      gTmp.z = st.o.z + st.d.z * along + st.d.x * nl;
      if (along > -st.run / 2 && along < L + st.run / 2) { gTmp.y = ty; gOnStair = true; }
      break;
    }
    // resting at a chapter: walk over to that chapter's presenting spot (if it has a clear one)
    const ch = Math.round(u * SEG);
    const atRest = introT >= 1 && Math.abs(vel) < 2e-4 && Math.abs(u * SEG - ch) < 0.02 && ch > 0;
    const spot = atRest && !gOnStair ? presentSpot(ch) : null;
    if (spot) gRest.copy(spot);
    restW += ((spot ? 1 : 0) - restW) * Math.min(1, dt * 1.6);
    if (restW > 0.001) gTmp.lerp(gRest, THREE.MathUtils.smootherstep(restW, 0, 1));
    // glide toward the target: soaks up small jumps (scroll flicks, detours) at a walking pace
    if (isNaN(gPos.x) || gPos.distanceTo(gTmp) > 6) gPos.copy(gTmp);
    else {
      gStep.copy(gTmp).sub(gPos).multiplyScalar(1 - Math.exp(-dt * 9));
      const maxStep = 3.2 * dt;
      const hl = Math.hypot(gStep.x, gStep.z);
      if (hl > maxStep) { gStep.x *= maxStep / hl; gStep.z *= maxStep / hl; }
      gPos.add(gStep);
      if (gOnStair) gPos.y = gTmp.y;
    }
    gTmp.copy(gPos);
    // motion -> heading, speed and stride (distance-driven, so the feet never slide)
    if (isNaN(gPrev.x)) gPrev.copy(gTmp);
    const dx = gTmp.x - gPrev.x, dz = gTmp.z - gPrev.z;
    const moved = Math.hypot(dx, dz);
    if (moved > 0.004 && gSpeedAvg > 0.08) gst.heading = Math.atan2(dx, dz);
    gSpeedAvg += (moved / Math.max(dt, 1e-3) - gSpeedAvg) * Math.min(1, dt * 6);
    // stride: one full cycle (two steps) per ~1.4 m on the flat; on stairs, one step per tread
    const rise = gTmp.y - gPrev.y;
    const climbNow = moved > 1e-4 ? THREE.MathUtils.clamp(rise / moved, -1, 1) : 0;
    gst.climb += (climbNow - gst.climb) * Math.min(1, dt * 8);
    gst.stride += moved * (Math.PI * 2 / (Math.abs(gst.climb) > 0.25 ? 0.62 : 1.4));
    gPrev.copy(gTmp);
    // body height follows the treads quickly but not instantly: a step up, not a teleport
    if (isNaN(gY) || Math.abs(gTmp.y - gY) > 1.5) gY = gTmp.y;
    gY += (gTmp.y - gY) * Math.min(1, dt * 14);
    gst.pos.copy(gTmp);
    gst.pos.y = gY;
    gst.speed = gSpeedAvg;
    // hysteresis so he doesn't flicker between walking and standing at low speed
    const walking = gst.mode === 'walk' ? gSpeedAvg > 0.08 : gSpeedAvg > 0.2;
    gst.mode = walking ? 'walk' : (u * SEG < 0.5 || introT < 1) ? 'greet' : 'present';
    gst.look.copy(camPos);
    gst.point.copy(lookAt);
    guide.update(gst, time, dt);
  };

  let resizeRaf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(resize);
  }).observe(opts.canvas);

  // ---------- adaptive resolution ----------
  // Average the frame time; if the GPU can't keep up, drop the render scale a notch,
  // and creep back up once there's headroom. Steps are coarse and rate-limited so the
  // canvas never visibly "breathes".
  // Each change reallocates the render targets (a one-frame hitch), so: nothing during the opening
  // seconds (one-off warm-up spikes aren't a slow GPU), and stepping UP only while the camera rests.
  let ftAvg = 16.7, sinceChange = 0, settleFrames = 0;
  const adapt = (ms: number, resting: boolean) => {
    if (intro.t < 1 || ++settleFrames < 90) return;
    // a lone long frame is a one-off (a shader compiled, a tab switch), not a slow GPU: don't let it
    // drag the resolution down for the rest of the visit
    if (ms > 70) return;
    ftAvg += (ms - ftAvg) * 0.05;
    if (++sinceChange < 45) return;
    let next = pr;
    // aim for a steady 60 fps: step down as soon as frames average over ~20 ms (a missed vsync),
    // and only climb back when there's clear headroom
    if (ftAvg > 20 && pr > minPr) next = Math.max(minPr, pr - (ftAvg > 30 ? 0.25 : 0.15));
    else if (resting && ftAvg < 13 && pr < maxPr && sinceChange > 240) next = Math.min(maxPr, pr + 0.15);
    if (next !== pr) {
      pr = Math.round(next * 100) / 100;
      sinceChange = 0;
      resize();
    }
  };

  // ---------- scroll -> progress ----------
  let target = 0;
  let current = 0;
  let vel = 0;
  const SMOOTH_TIME = 0.32; // seconds the camera takes to settle behind the scroll
  ScrollTrigger.create({
    trigger: opts.journey,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      target = self.progress;
      opts.onProgress(self.progress);
    },
  });

  // dwell: camera eases into each keyframe so the reader gets a still moment per chapter
  const dwell = (p: number) => {
    const x = p * SEG;
    const i = Math.min(Math.floor(x), SEG - 1);
    const f = x - i;
    const eased = f - (Math.sin(f * Math.PI * 2) / (Math.PI * 2)) * 0.85;
    return (i + eased) / SEG;
  };

  // ---------- pointer look-around ----------
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!coarse) {
    window.addEventListener('pointermove', (e) => {
      look.tx = (e.clientX / innerWidth - 0.5) * 2;
      look.ty = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  // ---------- pins ----------
  const pinEls = world.pins.map((p) => {
    const b = document.createElement('button');
    b.className = 'pin';
    b.type = 'button';
    b.innerHTML = `<span class="pin-dot" aria-hidden="true"></span><span class="pin-label">${p.label}</span>`;
    b.setAttribute('aria-label', `${p.label}: view photo`);
    b.addEventListener('click', () => opts.onPin(p));
    opts.pinLayer.appendChild(b);
    return b;
  });
  const tmp = new THREE.Vector3();

  // ---------- loop ----------
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(opts.journey);

  // hero reveal: an eye-level walk-in, a few steps toward the host who is waving you in. It starts
  // as the loader's smoke veil opens, and the first scroll hands control straight to the walkthrough.
  const intro = { t: opts.reducedMotion ? 1 : 0 };
  let introTween: gsap.core.Tween | null = null;
  const startIntro = () => {
    if (opts.reducedMotion) return;
    introTween = gsap.to(intro, { t: 1, duration: 3.2, ease: 'power3.out', delay: 0.85 });
  };
  const heroFwd = KEYS[0][1].clone().sub(KEYS[0][0]).setY(0).normalize();
  const introFrom = KEYS[0][0].clone().addScaledVector(heroFwd, -4.5);
  const introLookFrom = KEYS[0][1].clone();

  const clock = new THREE.Clock();
  let lastChapter = -1;
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  let first = true;

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const lastCamPos = new THREE.Vector3(Infinity, 0, 0);
  const lastCamTgt = new THREE.Vector3();
  let shadowTick = 0;
  let frameNo = 0;

  const frame = () => {
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const time = clock.elapsedTime;
    if (!visible && !first) return;
    if (!first) adapt(rawDt * 1000, Math.abs(target - current) < 1e-4 && Math.abs(vel) < 1e-4);

    // smooth follow of scroll: a critically damped spring, so the camera eases in AND out
    // of motion with continuous velocity (no sudden starts/stops between wheel ticks)
    if (opts.reducedMotion) current = target;
    else {
      const omega = 2 / SMOOTH_TIME;
      const x = omega * dt;
      const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const change = current - target;
      const temp = (vel + omega * change) * dt;
      vel = (vel - omega * temp) * exp;
      current = target + (change + temp) * exp;
      if (Math.abs(target - current) < 1e-6 && Math.abs(vel) < 1e-6) { current = target; vel = 0; }
    }
    const u = dwell(THREE.MathUtils.clamp(current, 0, 1));
    posCurve.getPoint(u, pos);
    tgtCurve.getPoint(u, tgt);

    // gentle walking bob proportional to speed (only at eye level)
    const speed = Math.abs(vel) * 12; // same scale as the old (target - current) * 60 at 5/s follow
    if (pos.y < 6) pos.y += Math.sin(time * 7) * Math.min(speed, 1) * 0.035;

    // intro fly-in
    if (intro.t < 1) {
      if (target > 0.002 && introTween && introTween.isActive()) { introTween.timeScale(3); introTween = null; }
      pos.lerp(introFrom, 1 - intro.t);
      tgt.lerp(introLookFrom, 1 - intro.t);
      // footsteps during the walk-in
      pos.y += Math.sin(intro.t * 30) * 0.018 * (1 - intro.t);
    }

    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 3));
    look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 3));
    camera.position.copy(pos);
    if (day.t > 0) world.followSun(pos);
    camera.lookAt(tgt);
    camera.rotateY(-look.x * 0.07);
    camera.rotateX(-look.y * 0.04);

    // chapter index = nearest keyframe
    const ci = Math.round(current * SEG);
    if (ci !== lastChapter) {
      lastChapter = ci;
      opts.onChapter(ci);
    }

    // shadows: only re-render when the camera moved (sun follows it) or a few times a second for walkers
    if (world.sun.castShadow) {
      shadowTick++;
      if (lastCamPos.distanceToSquared(pos) > 1e-4 || lastCamTgt.distanceToSquared(tgt) > 1e-4 || shadowTick >= 6) {
        renderer.shadowMap.needsUpdate = true;
        lastCamPos.copy(pos);
        lastCamTgt.copy(tgt);
        shadowTick = 0;
      }
    }

    camera.updateMatrixWorld();
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);

    world.update(time);
    placeGuide(u, dt, time, camera.position, tgt, intro.t);
    frameNo++;
    world.updateSkyLife(time, dt, camera.position);
    composer.render(dt);

    // project pins
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    world.pins.forEach((p, i) => {
      const el = pinEls[i];
      const d = camera.position.distanceTo(p.pos);
      tmp.copy(p.pos).project(camera);
      const onScreen = tmp.z < 1 && Math.abs(tmp.x) < 0.92 && Math.abs(tmp.y) < 0.85;
      const near = d < 17 && d > 1.2;
      if (onScreen && near) {
        const fade = THREE.MathUtils.clamp((17 - d) / 5, 0, 1);
        el.style.transform = `translate3d(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px, 0)`;
        el.style.opacity = String(fade);
        el.classList.add('on');
      } else if (el.classList.contains('on')) {
        el.classList.remove('on');
        el.style.opacity = '0';
      }
    });

    if (first) {
      first = false;
      opts.onReady();
      startIntro();
    }
  };
  // render on the same ticker as Lenis + ScrollTrigger: scroll is read and drawn in one frame,
  // instead of two independent rAF loops racing each other (the source of the stepped feel)
  gsap.ticker.add(frame);

  /** Draw the walk from evenly spaced viewpoints (shadow map included) while a cover screen is up. */
  const rehearseLook = async () => {
    const VIEWS = SEG;
    const p = V(0, 0, 0), t = V(0, 0, 0);
    gsap.ticker.remove(frame);
    try {
      for (let k = 0; k <= VIEWS; k++) {
        posCurve.getPoint(k / VIEWS, p);
        tgtCurve.getPoint(k / VIEWS, t);
        camera.position.copy(p);
        if (day.t > 0) world.followSun(p);
        camera.lookAt(t);
        camera.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
        composer.render(1 / 60);
        if (k % 3 === 2) await idle();
      }
    } finally {
      renderer.shadowMap.needsUpdate = true;
      lastCamPos.set(Infinity, 0, 0);
      clock.getDelta(); // the rehearsal's time isn't a slow frame
      settleFrames = 0;
      gsap.ticker.add(frame);
    }
  };

  return {
    /** scroll position (px) for chapter i, so UI can jump to it */
    chapterScroll(i: number) {
      const r = opts.journey.getBoundingClientRect();
      const top = r.top + scrollY;
      const span = opts.journey.offsetHeight - innerHeight;
      return top + (i / SEG) * span;
    },
    segments: SEG,
    /** Cross-fade the whole scene between night and day. Resolves when the new look is ready. */
    async setMode(mode: 'day' | 'night', instant = false) {
      const target = mode === 'day' ? 1 : 0;
      setShadows(mode === 'day');
      renderer.shadowMap.needsUpdate = true;
      renderer.compile(scene, camera); // pre-build shader variants so the fade never stutters
      if (instant || opts.reducedMotion) {
        day.t = target;
        applyDay();
        // the switch screen covers the scene: walk the path once, hidden, so every shadow and
        // lighting variant for the new look is built now and not on the visitor's first pass
        await rehearseLook();
        return;
      }
      await new Promise<void>((res) => gsap.to(day, { t: target, duration: 1.4, ease: 'power2.inOut', onUpdate: applyDay, onComplete: res }));
    },
  };
}
