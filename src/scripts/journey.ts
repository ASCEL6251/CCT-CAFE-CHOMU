// First-person scroll walkthrough: scroll position -> camera along a spline through the cafe.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { GATE_FOV, gatePoint, gateView } from './scene/gate';
import { buildWorld, type Pin } from './scene/world';
import { loadAssets } from './scene/assets';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GradePass } from './scene/grade';
import { createMotes } from './scene/motes';
import { createPeople, loadPeopleModels } from './scene/people';
import { NETA, NETA_FLOOR, netaPoint as N } from './scene/neta';

gsap.registerPlugin(ScrollTrigger);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// camera keyframes [position, look-at, (position, look-at on an upright phone)]; index i <-> chapters[i]
type Key = [THREE.Vector3, THREE.Vector3, THREE.Vector3?, THREE.Vector3?];
const KEYS: Key[] = [
  [V(-3.6, 1.85, 21.8), V(3.5, 2.85, 8.6), V(-2.6, 1.85, 22.4), V(3.4, 3.1, 11.6)], // hero: the plaza, Neta on the right, the walk ahead
  [N(-1.0, 1.8, 6.0), N(-1.25, 2.5, 0), N(-0.2, 1.85, 8.4), N(0, 3.0, 0)], // Neta: the shop front, both hosts at the door
  [N(0.1, 1.98, -0.3), N(-0.5, 1.45, -4.2), N(0.1, 1.98, -0.3), N(-0.6, 1.5, -4.2)], // inside Neta: shelves and the gaddi
  [N(-0.2, 1.85, 4.2), V(0.6, 2.2, 4.0)], // back out onto the plaza
  [V(0, 1.75, 13), V(0, 1.8, 0)], // arrival
  [V(-1.6, 1.75, 3.1), V(6.5, 2.25, -1.3)], // billing counter (look right): the CCT board clear of the bridge and the caption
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
  [V(-0.2, 2.0, -9.5), V(-9.0, 1.75, -9.55)], // the CCT kitchen beside the dining hall (look left)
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

// three.js writes the lamp loop out once per lamp, so twelve lamps make every shader enormous: the first visit
// spent most of its loading time building them. One real loop does the same, and it skips the costly part of the
// lighting wherever a lamp's light has already run out, which also makes night as cheap to draw as day.
{
  const C = THREE.ShaderChunk as Record<string, string>, src = C.lights_fragment_begin;
  const i = src.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), j = src.indexOf('#pragma unroll_loop_end', i), k = src.indexOf('#endif', j);
  const call = src.slice(i, j).match(/RE_Direct\( directLight,[^;]+;/)?.[0];
  if (i > 0 && j > i && k > j && call) C.lights_fragment_begin = `${src.slice(0, i)}#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		PointLight pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) ${call}
	}
${src.slice(k)}`;
  // dev: ?cold makes every shader new to the browser, to see what a first visit costs
  if (import.meta.env.DEV && location.search.includes('cold')) C.common += `\n#define COLD_${Date.now()} 1\nfloat cold${Date.now()}( float x ) { return x * ${(Math.random() + 1).toFixed(6)}; }\n`;
}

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
  onLost?: () => void;
  /** the visitor has been carried through the gate and stands at the first stop */
  onArrive?: () => void;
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
  const maxPr = Math.min(dpr, weak ? 1.25 : coarse ? 2 : 1.5);
  const minPr = Math.min(maxPr, weak ? 0.8 : 1);
  const prFloor = Math.min(maxPr, weak ? 0.7 : 0.85);
  // the start-up benchmark (behind the loader) moves this up or down to what the GPU can hold
  let pr = maxPr;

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

  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 400) /* a nearer near plane costs depth precision: far surfaces start to flicker */;
  // the hosts at Neta and two guests in a gazebo: their characters download alongside the scene
  const peopleModels = loadPeopleModels().catch((e) => { console.warn('guests failed to load', e); return null; });
  performance.mark('cct:start');
  const assets = await loadAssets(renderer, (a, b) => opts.onLoad?.(0.78 * (a / b)), coarse || weak);
  performance.mark('cct:assets');
  scene.environment = assets.env;
  scene.environmentIntensity = 0.35;
  // phones light the 8 lamps that matter for the view (6 on low-end), desktops the nearest 12
  const world = buildWorld(scene, { pixelRatio: pr, low, phone: coarse, gate: !opts.reducedMotion, assets, lightBudget: weak ? 6 : coarse ? 8 : 12 });
  performance.mark('cct:world');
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

  // ---------- people ----------
  // Four in all: a woman greeting at Neta's door and a man showing cloth beside it, and the same two
  // faces in other colours on facing sofas in the first gazebo. They never hold up the opening: if the
  // characters arrive late they are prepared off-screen and join the scene when they are ready.
  let guests: ReturnType<typeof createPeople> | null = null;
  const seatPeople = (models: NonNullable<Awaited<typeof peopleModels>>) => {
    const near = world.seatSpots.filter((p) => Math.abs(p.x - 7.2) < 1.6 && Math.abs(p.z + 13) < 1.6);
    const far = near.filter((p) => p.z < -13).sort((a, b) => a.x - b.x)[0];
    const front = near.filter((p) => p.z > -13).sort((a, b) => b.x - a.x)[0];
    const at = (x: number, z: number) => { const p = N(x, NETA_FLOOR, z); return { x: p.x, y: p.y, z: p.z }; };
    const group = new THREE.Group();
    const all = createPeople(group, [
      { ...at(-1.02, 0.95), yaw: NETA.ry - 0.06, pose: 'stand', act: 'namaste', model: 'woman' },
      { ...at(1.22, 1.0), yaw: NETA.ry - 0.28, pose: 'stand', act: 'show', model: 'man' },
      ...(far ? [{ ...far, act: 'chai' as const, model: 'woman' as const, look: { tint: { ghagra: 0x9fd0c4, odhni: 0xa8d8b8, choli: 0x8fb7d8 } } }] : []),
      ...(front ? [{ ...front, act: 'talk' as const, model: 'man' as const, look: { tint: { jacket: 0x6f8fb0, safa: 0xd8e6c0, kurta: 0xf0e6d2 } } }] : []),
    ], models, { low });
    sharpen(group);
    return { group, all };
  };
  {
    const models = await Promise.race([peopleModels, new Promise<'late'>((r) => setTimeout(() => r('late'), 2500))]);
    if (models === 'late') {
      peopleModels.then(async (m) => {
        if (!m) return;
        const p = seatPeople(m);
        p.group.traverse((o) => { for (const k of ['map', 'normalMap'] as const) { const t = ((o as THREE.Mesh).material as any)?.[k]; if (t) renderer.initTexture(t); } });
        try { await renderer.compileAsync(p.group, camera, scene); } catch { /* compiled on first sight instead */ }
        scene.add(p.group);
        guests = p.all;
      });
    } else if (models) {
      const p = seatPeople(models);
      scene.add(p.group);
      guests = p.all;
    }
  }

  // post-processing: half-res bloom makes every bulb, sign and fairy light glow like the real place
  // MSAA on the HDR target (desktops): smooth edges on rails, chairs and roof lines.
  const ext = renderer.extensions;
  const canMsaa = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
  // Phones: no MSAA. In WebGL a multisampled target is written out and resolved through memory,
  // which costs a phone about a third of its frame; FXAA in the final pass smooths the edges
  // instead, and the saved time goes into a sharper (higher) render scale.
  const samples = !canMsaa || weak || coarse ? 0 : 4;
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), low ? 0.55 : 0.65, 0.45, 0.92);
  composer.addPass(bloom);
  // final pass: tone mapping + film grade + vignette + grain in one draw (replaces OutputPass)
  const grade = new GradePass();
  grade.setFxaa(samples === 0);
  composer.addPass(grade);
  // fireflies at night, sunlit dust by day: one draw call that drifts around the viewer
  const motes = createMotes(weak ? 140 : coarse ? 240 : 420);
  scene.add(motes.points);
  const shadowsOK = !weak && !coarse;
  renderer.shadowMap.enabled = shadowsOK;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the sun follows the camera, so re-render its shadow map only when the view actually moved
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // ---------- day / night ----------
  const fog = scene.fog as THREE.FogExp2;
  const NIGHT = { fog: new THREE.Color(0x0c1120), bg: new THREE.Color(0x05070d), exp: 1.45, bloom: low ? 0.55 : 0.65, density: 0.015 };
  const DAY = { fog: new THREE.Color(0xcddbeb), bg: new THREE.Color(0xb9d2ea), exp: 0.7, bloom: 0.07, density: 0.0026 };
  const day = { t: opts.mode === 'day' ? 1 : 0 };
  const applyDay = () => {
    const t = day.t;
    world.setDaylight(t);
    fog.color.copy(NIGHT.fog).lerp(DAY.fog, t);
    fog.density = THREE.MathUtils.lerp(NIGHT.density, DAY.density, t);
    (scene.background as THREE.Color).copy(NIGHT.bg).lerp(DAY.bg, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(NIGHT.exp, DAY.exp, t);
    bloom.strength = THREE.MathUtils.lerp(NIGHT.bloom, DAY.bloom, t);
    bloom.enabled = quality < 3 && t < 0.999;
    if (t > 0.5) ensureDayEnv();
    scene.environment = t > 0.5 ? dayEnv : nightEnv;
    scene.environmentIntensity = THREE.MathUtils.lerp(0.35, 0.9, t);
    grade.setDay(t);
    motes.setDay(t);
  };
  // day image-based lighting is generated from the live sky so reflections and shading match it
  let dayEnv: THREE.Texture | null = null;
  const nightEnv = assets.env;
  const ensureDayEnv = () => {
    if (dayEnv) return;
    // image-based light from the same photo the visitor sees
    // (same size as the night map, so switching never makes the GPU rebuild its shaders)
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    c.getContext('2d')!.drawImage(assets.daySky.image as CanvasImageSource, 0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer);
    dayEnv = pm.fromEquirectangular(t).texture;
    pm.dispose();
    t.dispose();
  };
  // ---------- quality ladder ----------
  // From best to cheapest. Multisampling goes first (the final pass smooths edges instead), so the picture
  // stays sharp; then the resolution comes down towards one pixel per CSS pixel, then the glow is computed
  // at quarter size, then glow and sun shadows go. Only the very last rung is softer than the screen.
  const rungs: { pr: number; quality: number }[] = [];
  if (samples) rungs.push({ pr: maxPr, quality: 0 });
  for (let v = maxPr; v > minPr + 0.05; v -= 0.2) rungs.push({ pr: Math.round(v * 100) / 100, quality: 1 });
  rungs.push({ pr: minPr, quality: 1 }, { pr: minPr, quality: 2 }, { pr: minPr, quality: 3 }, { pr: prFloor, quality: 3 });
  let rung = 0, quality = rungs[0].quality;
  pr = rungs[0].pr;
  let sunWanted = false;
  const setShadows = (on: boolean) => {
    sunWanted = on;
    world.sun.castShadow = on && shadowsOK && quality < 3;
  };
  const applyQuality = () => {
    const s = quality >= 1 ? 0 : samples;
    for (const t of [composer.renderTarget1, composer.renderTarget2]) {
      if (t.samples !== s) { t.samples = s; t.dispose(); } // re-created at the new sample count on next use
    }
    bloom.enabled = quality < 3 && day.t < 0.999; // in full daylight there is nothing for it to do
    world.lawn.setDensity([1, 0.8, 0.55, 0.35][quality]);
    grade.setFxaa(s === 0); // MSAA off -> FXAA on (a uniform, no recompile)
    setShadows(sunWanted);
    renderer.shadowMap.needsUpdate = true;
  };
  applyQuality();
  setShadows(day.t > 0.5);
  world.setLampsFull(day.t < 0.5);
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

  const SEG = KEYS.length - 1;
  // an upright phone sees a narrow slice: the stops that need it stand further back and aim differently
  let upright = opts.canvas.clientWidth / Math.max(1, opts.canvas.clientHeight) < 0.8;
  const keyPos = (k: number) => (upright && KEYS[k][2]) || KEYS[k][0];
  const keyTgt = (k: number) => (upright && KEYS[k][3]) || KEYS[k][1];
  const curve = (f: (k: number) => THREE.Vector3) => new THREE.CatmullRomCurve3(KEYS.map((_, k) => f(k).clone()), false, 'centripetal');
  let posCurve = curve(keyPos), tgtCurve = curve(keyTgt);

  // the camera's view volume, for the light pool's "is this lamp's light in the frame" test
  const vf = new THREE.Frustum(), vm = new THREE.Matrix4();
  const viewFrustum = () => vf.setFromProjectionMatrix(vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

  // ---------- resize ----------
  let walkFov = 62, shotFor = 0;
  const resize = () => {
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    renderer.setPixelRatio(pr);
    world.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(pr);
    composer?.setSize(w, h);
    // bloom is a soft glow: compute it at CSS-pixel scale whatever the render scale, so going
    // sharper on a 3x phone doesn't multiply the blur cost
    const bs = quality >= 2 ? 0.5 : 1;
    bloom?.setSize(Math.max(2, Math.round(w * bs)), Math.max(2, Math.round(h * bs)));
    camera.aspect = w / h;
    if (w / h < 0.8 !== upright) { upright = !upright; posCurve = curve(keyPos); tgtCurve = curve(keyTgt); }
    // wider FOV on portrait screens so the scene still reads
    walkFov = camera.fov = w / h < 0.8 ? 74 : 62;
    shotFor = 0;
    camera.updateProjectionMatrix();
    motes.setView(h * pr, camera.fov);
  };
  resize();

  performance.mark('cct:people');
  uploadTextures(scene);
  performance.mark('cct:upload');
  world.bakeGround(renderer);
  if (scene.environment) renderer.initTexture(scene.environment);
  opts.onLoad?.(0.84);
  await idle();
  // three.js builds a different shader for drawing to the screen than for drawing to an off-screen picture, and
  // everything here is drawn off-screen first: without this line the whole set is built twice, the second time
  // one by one while the visitor waits.
  renderer.setRenderTarget(composer.renderTarget1);
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  renderer.setRenderTarget(null);
  opts.onLoad?.(0.9);
  performance.mark('cct:compile');
  // ---------- warm-up behind the loader ----------
  // Every mesh is drawn exactly once into a tiny off-screen target, a few at a time, so all its buffers
  // are on the GPU before the visitor sees a frame. (This used to be ~55 full-size renders of the walk.)
  const warmUp = async () => {
    const list: THREE.Object3D[] = [], lights: THREE.Object3D[] = [];
    scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o); else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) list.push(o); });
    const small = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
    const auto = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    const culled = list.map((o) => o.frustumCulled);
    lights.forEach((l) => l.layers.enable(1));
    list.forEach((o) => { o.frustumCulled = false; });
    camera.layers.set(1);
    const step = Math.max(12, Math.ceil(list.length / 14));
    for (let k = 0; k < list.length; k += step) {
      const part = list.slice(k, k + step);
      part.forEach((o) => o.layers.enable(1));
      renderer.setRenderTarget(small);
      renderer.render(scene, camera);
      part.forEach((o) => o.layers.disable(1));
      opts.onLoad?.(0.9 + 0.08 * Math.min(1, (k + step) / list.length));
      await idle();
    }
    renderer.setRenderTarget(null);
    camera.layers.set(0);
    list.forEach((o, i) => { o.frustumCulled = culled[i]; });
    lights.forEach((l) => l.layers.disable(1));
    small.dispose();
    renderer.shadowMap.needsUpdate = auto;
  };
  await warmUp();
  performance.mark('cct:warm');
  // ---------- picture quality for this device ----------
  // The first visit times the two heaviest views and picks the render scale the GPU can hold; the
  // answer is remembered, so a return visit opens without measuring anything again.
  const REMEMBER = `cct-q4:${Math.round(Math.max(screen.width, screen.height))}:${dpr}`;
  const remember = () => { try { localStorage.setItem(REMEMBER, JSON.stringify({ rung, of: rungs.length })); } catch { /* private mode */ } };
  let known: { rung: number; of: number } | null = null;
  try { known = JSON.parse(localStorage.getItem(REMEMBER) ?? 'null'); } catch { known = null; }
  {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const view = (k: number) => {
      camera.position.copy(keyPos(k));
      camera.lookAt(keyTgt(k));
      camera.updateMatrixWorld();
      if (world.sun.castShadow) { world.followSun(camera.position); renderer.shadowMap.needsUpdate = true; }
      world.updateLights(camera.position, viewFrustum(), 1, true);
      world.lawn.update(camera, opts.canvas.clientHeight * pr);
    };
    const gpuMs = (n = 3) => {
      composer.render(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait for the GPU
      const t0 = performance.now();
      for (let i = 0; i < n; i++) composer.render(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - t0) / n;
    };
    if (known && known.of === rungs.length) {
      setRung(known.rung | 0);
      view(0);
      composer.render(1 / 60);
    } else {
      view(KEYS.length - 1);
      const last = gpuMs(2);
      await idle();
      view(0);
      // a GPU that just idled runs at low clocks (phones especially): a short burst lets it spin up first
      for (let i = 0; i < 8; i++) composer.render(1 / 60);
      let ms = Math.max(gpuMs(3), last * 0.9);
      for (let tries = 0; tries < 6 && ms > 14; tries++) {
        if (!setRung(rung + (ms > 26 ? 2 : 1))) break;
        ms = gpuMs(3);
        await idle();
      }
      remember();
    }
    opts.onLoad?.(1);
    performance.mark('cct:bench');
  }
  // what the scaler settles on during the visit is the better answer for next time
  addEventListener('pagehide', remember);
  opts.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); opts.onLost?.(); });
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
  let ftAvg = 16.7, sinceChange = 0, settle = 0, prevMs = 16.7;
  let upWait = 4000, sinceUp = Infinity; // milliseconds
  function setRung(k: number) {
    const to = THREE.MathUtils.clamp(k, 0, rungs.length - 1);
    if (to === rung) return false;
    const was = quality;
    rung = to; pr = rungs[to].pr; quality = rungs[to].quality;
    if (quality !== was) applyQuality();
    resize();
    return true;
  }
  const adapt = (ms: number, resting: boolean) => {
    if (intro.t < 1 || (settle += ms) < 1500) return;
    // A LONE long frame is a one-off (a shader compiled, a tab switch), not a slow GPU: skip it.
    // Long frames in a row are a GPU that can't keep up (or a phone that has heated up and slowed
    // down): those must count, or the scaler would never react to exactly the case it exists for.
    const lone = ms > 70 && prevMs < 40;
    prevMs = ms;
    if (lone) return;
    ms = Math.min(ms, 100);
    sinceUp += ms;
    ftAvg += (ms - ftAvg) * 0.08;
    // time-based, so a phone running at 10 fps reacts within a second, not after 45 slow frames
    if ((sinceChange += ms) < 700) return;
    // aim for a steady 60 fps: step down as soon as frames average over ~20 ms (a missed vsync),
    // and only climb back when there's clear headroom (and the camera is still, so nobody sees it)
    if (ftAvg > 20) {
      if (setRung(rung + (ftAvg > 30 ? 2 : 1))) {
        // a step up that didn't hold: wait twice as long before trying again (no see-sawing)
        if (sinceUp < 10000) upWait = Math.min(upWait * 2, 120000);
        sinceChange = 0; ftAvg = 17;
      }
    } else if (resting && ftAvg < 17.4 && sinceChange > upWait) {
      // Frames are capped by the display (16.7 ms at 60 Hz), so their spacing can't show how much
      // headroom is left. While the view is still and every frame is on time, try one notch up;
      // if that turns out too slow, the branch above steps back and the next try waits twice as long.
      if (setRung(rung - 1)) { sinceChange = 0; sinceUp = 0; }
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

  // hero reveal: an eye-level walk-in, a few steps into the plaza. It starts
  // as the loader's smoke veil opens, and the first scroll hands control straight to the walkthrough.
  const intro = { t: world.gate ? 0 : 1, doors: 0, zoom: 1 };
  let introTween: gsap.core.Timeline | null = null;
  const arrive = () => {
    if (intro.t < 1 || !world.gate?.root.parent) return;
    world.gate.remove();
    camera.fov = walkFov; camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  };
  /** the leaves swing in, the camera walks through and comes to rest at the first stop: one unbroken shot */
  const enter = (quick: boolean, zoom = 1) => {
    if (!world.gate || introTween) return;
    const k = quick ? 0.62 : 1;
    intro.zoom = zoom;
    introTween = gsap.timeline({ onComplete: arrive })
      .to(intro, { doors: 1, duration: 2.5 * k, ease: 'power2.inOut' }, 0)
      .to(intro, { t: 1, duration: 4.1 * k, ease: 'sine.inOut' }, 0.5 * k)
      .call(() => opts.onArrive?.(), [], 3.75 * k); // the first words come up as the camera settles
    if (import.meta.env.DEV && location.search.includes('hold')) (window as any).__tl = introTween.pause(); // dev: step through the shot with __tl.time(s)
  };
  const gateQ = new THREE.Quaternion(), heroQ = new THREE.Quaternion(), gp = new THREE.Vector3();
  let gatePath: THREE.CatmullRomCurve3 | null = null, gateFov = GATE_FOV;
  /** where the camera is at moment intro.t of the opening shot; call with the walk's own pose already set */
  const gateShot = (zoom: number) => {
    const t = intro.t, sm = THREE.MathUtils.smoothstep, aspect = camera.aspect;
    if (!gatePath || shotFor !== aspect) {
      shotFor = aspect;
      const v = gateView(aspect), m = new THREE.Matrix4();
      gatePath = new THREE.CatmullRomCurve3([gatePoint(0, v.y, v.dist), gatePoint(0, v.y * 0.72 + 0.5, v.dist * 0.5), gatePoint(0, 2.05, 1.6), gatePoint(0, 1.9, -1.4), keyPos(0).clone()], false, 'centripetal');
      gateQ.setFromRotationMatrix(m.lookAt(gatePoint(0, 0, 1), gatePoint(0, 0, 0), camera.up));
    }
    gp.copy(camera.position).sub(keyPos(0)).multiplyScalar(sm(t, 0.7, 1)); // if the visitor has already started to scroll
    gatePath.getPointAt(t, camera.position).add(gp);
    camera.position.y += Math.sin(t * 34) * 0.02 * Math.sin(Math.PI * t); // footsteps
    heroQ.copy(camera.quaternion);
    camera.quaternion.copy(gateQ).slerp(heroQ, sm(t, 0.52, 1));
    gateFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(GATE_FOV / 2)) / zoom));
    camera.fov = THREE.MathUtils.lerp(gateFov, walkFov, sm(t, 0.02, 0.9));
    camera.updateProjectionMatrix();
  };

  let lastChapter = -1, time = 0, lastTick = performance.now();
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  let first = true;

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const lastCamPos = new THREE.Vector3(Infinity, 0, 0);
  const lastCamTgt = new THREE.Vector3();
  let shadowTick = 0;
  let afterDraw: (() => void) | null = null, relight = false;
  let frameNo = 0;

  // 120 Hz phones and laptops would otherwise draw the scene twice as often as the eye needs: double
  // the GPU work, a hot phone, and a phone that throttles itself into stutter a minute later.
  // Draw at most ~one frame per 10.5 ms: 60 fps on 120 Hz, 72 on 144 Hz, every frame at 60/90 Hz.
  let lastDraw = -1e9;
  const frame = () => {
    const now = performance.now();
    if (now - lastDraw < 10.5) return;
    lastDraw = now;
    const rawDt = (now - lastTick) / 1000;
    lastTick = now;
    const dt = Math.min(rawDt, 0.05);
    time += dt;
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

    const free = import.meta.env.DEV && ((window as any).__cam as number[] | undefined); // dev: look from anywhere
    if (free) { pos.set(free[0], free[1], free[2]); tgt.set(free[3], free[4], free[5]); }
    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 3));
    look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 3));
    camera.position.copy(pos);
    camera.lookAt(tgt);
    camera.rotateY(-look.x * 0.07);
    camera.rotateX(-look.y * 0.04);
    if (intro.t < 1 && !free) {
      // scrolling already? walk faster, never cut
      if (target > 0.002 && introTween) introTween.timeScale(2.4);
      gateShot(intro.zoom);
      world.gate!.swing(intro.doors);
      world.gate!.flicker(time);
      pos.copy(camera.position);
    }
    if (day.t > 0) world.followSun(pos);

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

    world.updateLights(camera.position, frustum, dt, first || relight);
    relight = false;
    world.update(time);
    world.lawn.update(camera, opts.canvas.clientHeight * pr);
    frameNo++;
    world.updateSkyLife(time, dt, camera.position);
    motes.update(time, camera.position);
    guests?.update(time, dt, camera.position, frustum);
    grade.uniforms.uTime.value = time;
    composer.render(dt);
    if (afterDraw) { const f = afterDraw; afterDraw = null; f(); }

    // project pins
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    // phones: the chapter text fills the lower half, so pins live only in the upper part of the frame
    const textTop = w < 760 || w < h ? 0.08 : -1; // in clip space: y below this is the text column
    world.pins.forEach((p, i) => {
      const el = pinEls[i];
      const d = camera.position.distanceTo(p.pos);
      tmp.copy(p.pos).project(camera);
      const onScreen = tmp.z < 1 && Math.abs(tmp.x) < 0.92 && Math.abs(tmp.y) < 0.85 && tmp.y > textTop;
      const near = d < 17 && d > 1.2;
      if (onScreen && near) {
        const fade = THREE.MathUtils.clamp((17 - d) / 5, 0, 1) * THREE.MathUtils.clamp((tmp.y - textTop) / 0.12, 0, 1);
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
    }
  };
  // render on the same ticker as Lenis + ScrollTrigger: scroll is read and drawn in one frame,
  // instead of two independent rAF loops racing each other (the source of the stepped feel)
  gsap.ticker.add(frame);
  // dev: how long the GPU needs for one frame of the current view, at a chosen quality
  if (import.meta.env.DEV) (window as any).__grab = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => new Promise<void>((r) => { afterDraw = () => { g.drawImage(opts.canvas, x, y, w, h); r(); }; });
  if (import.meta.env.DEV) (window as any).__scene = { scene, camera, renderer, world };
  if (import.meta.env.DEV) (window as any).__gpu = (o: { pr?: number; quality?: number; n?: number; off?: string } = {}) => {
    const was = { rung }, px = new Uint8Array(4), gl = renderer.getContext();
    if (o.pr) pr = o.pr;
    if (o.quality !== undefined) { quality = o.quality; applyQuality(); }
    resize();
    const hid: THREE.Object3D[] = [];
    if (o.off === 'grass') { world.lawn.group.visible = false; hid.push(world.lawn.group); }
    const one = () => { composer.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    for (let i = 0; i < 8; i++) one();
    const t0 = performance.now(), n = o.n ?? 12; for (let i = 0; i < n; i++) one();
    const ms = (performance.now() - t0) / n;
    renderer.info.autoReset = false; renderer.info.reset(); composer.render(1 / 60);
    const r = { ms: Math.round(ms * 10) / 10, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, px: `${opts.canvas.width}x${opts.canvas.height}`, was, now: { pr, quality } };
    renderer.info.autoReset = true;
    hid.forEach((h) => { h.visible = true; });
    pr = rungs[rung].pr; quality = rungs[rung].quality; applyQuality(); resize();
    return r;
  };

  // dev: photographs the closed gate for the loader (see scripts/gate-poster.mjs)
  if (import.meta.env.DEV) (window as any).__poster = async (w: number, h: number) => {
    const gate = world.gate!, keep = { t: intro.t, pr, quality }, u = grade.uniforms, v = [u.uVignette.value, u.uGrain.value];
    quality = 0; applyQuality();
    renderer.setPixelRatio(1); composer.setPixelRatio(1); renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; intro.t = 0; gateShot(1); gate.swing(0); gate.flames.visible = false;
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    world.followSun(camera.position); renderer.shadowMap.needsUpdate = true; world.updateLights(camera.position, frustum, 1, true); world.lawn.update(camera, h);
    u.uVignette.value = 0; u.uGrain.value = 0;
    composer.render(1 / 60); composer.render(1 / 60);
    const blob = await new Promise<Blob>((r) => opts.canvas.toBlob((b) => r(b!), 'image/png'));
    const lamps = gate.diyas.map((p) => { const q = p.clone().project(camera); return [+(((q.x + 1) / 2) * 100).toFixed(2), +(((1 - q.y) / 2) * 100).toFixed(2)]; });
    [u.uVignette.value, u.uGrain.value] = v; gate.flames.visible = true; intro.t = keep.t; pr = keep.pr; quality = keep.quality; applyQuality(); resize();
    return { blob, lamps };
  };

  if (import.meta.env.DEV) (window as any).__shoot = async () => {
    const out: unknown[] = [];
    for (const [k, w, h] of [['wide', 2592, 1080], ['tall', 1280, 1280]] as const) {
      const r = await (window as any).__poster(w, h), name = `${day.t > 0.5 ? 'day' : 'night'}-${k}`;
      await fetch(`http://127.0.0.1:4399/?name=${name}&lamps=${encodeURIComponent(JSON.stringify(r.lamps))}`, { method: 'POST', body: r.blob });
      out.push(name, r.blob.size);
    }
    return out;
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
    hasGate: !!world.gate,
    enter,
    /** the visitor went straight to the menu: no opening shot */
    skipIntro() { introTween?.kill(); intro.t = 1; arrive(); },
    /**
     * Night and day, dissolved into each other while the visitor stands in the scene: no cover, no second
     * loading screen. The other mode needs its own shaders (the sun casts shadows, most lamps are out), so
     * those are built first, a few at a time, while the present view stays alive. Then one picture of it is
     * laid over the canvas, the light changes underneath, and the picture fades away.
     */
    async setMode(mode: 'day' | 'night') {
      const goal = mode === 'day' ? 1 : 0, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
      if (goal) { ensureDayEnv(); await nap(30); }
      const reps = new Map<string, THREE.Object3D>();
      scene.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (!m.material || Array.isArray(m.material)) return;
        const key = `${m.material.uuid}${m.isInstancedMesh ? (m.instanceColor ? 'c' : 'i') : ''}${m.receiveShadow ? 's' : ''}${(m as any).isSkinnedMesh ? 'k' : ''}`;
        if (!reps.has(key)) reps.set(key, o);
      });
      const list = [...reps.values()], lights: THREE.Object3D[] = [], tiny = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
      scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o); });
      // run `work` with the other mode's lights in place, then put the present ones back before the next frame
      const asIf = (work: () => void) => {
        const sunWas = world.sun.castShadow, lampsWas = world.lampsFull();
        setShadows(goal === 1); world.setLampsFull(goal === 0);
        work();
        renderer.setRenderTarget(null);
        world.sun.castShadow = sunWas; world.setLampsFull(lampsWas); renderer.shadowMap.needsUpdate = true;
      };
      // the browser builds all the shaders side by side in the background...
      const known = new Set(renderer.info.programs);
      asIf(() => { renderer.setRenderTarget(composer.renderTarget1); renderer.compile(scene, camera); });
      const fresh = (renderer.info.programs ?? []).filter((p) => !known.has(p)) as unknown as { isReady(): boolean }[], end = performance.now() + 6000;
      while (fresh.some((p) => !p.isReady()) && performance.now() < end) await nap(30);
      // ...then each material is drawn once, shadow included, into a tiny picture nobody sees: whatever the
      // graphics driver still has to prepare is prepared in small bites, not all at once when the light changes
      for (let i = 0; fresh.length && i < list.length; i += 6) {
        const part = list.slice(i, i + 6), cull = part.map((o) => o.frustumCulled), mask = camera.layers.mask;
        asIf(() => {
          renderer.shadowMap.needsUpdate = goal === 1;
          lights.forEach((l) => l.layers.enable(1));
          part.forEach((o) => { o.frustumCulled = false; o.layers.enable(1); });
          camera.layers.set(1);
          renderer.setRenderTarget(tiny); renderer.render(scene, camera);
          camera.layers.mask = mask;
          part.forEach((o, n) => { o.frustumCulled = cull[n]; o.layers.disable(1); });
          lights.forEach((l) => l.layers.disable(1));
        });
        await nap(24);
      }
      tiny.dispose();
      const still = document.createElement('canvas');
      still.setAttribute('aria-hidden', 'true');
      still.style.cssText = 'transition:opacity 1.5s ease-in-out;pointer-events:none';
      await new Promise<void>((done) => {
        afterDraw = () => {
          still.width = opts.canvas.width; still.height = opts.canvas.height;
          still.getContext('2d')!.drawImage(opts.canvas, 0, 0);
          opts.canvas.after(still);
          setShadows(goal === 1); world.setLampsFull(goal === 0);
          day.t = goal; applyDay();
          renderer.shadowMap.needsUpdate = true; lastCamPos.set(Infinity, 0, 0);
          relight = true; settle = 0;
          done();
        };
      });
      await nap(120); // the first frames in the new light are drawn unseen
      still.style.opacity = '0';
      await nap(opts.reducedMotion ? 50 : 1550);
      still.remove();
    },
  };
}
