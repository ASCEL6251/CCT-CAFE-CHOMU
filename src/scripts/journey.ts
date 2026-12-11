// First-person scroll walkthrough: scroll position -> camera along a spline through the cafe.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildWorld, type Pin } from './scene/world';
import { loadAssets } from './scene/assets';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GradePass } from './scene/grade';
import { createMotes } from './scene/motes';
import { createPeople, loadPeopleModels } from './scene/people';

gsap.registerPlugin(ScrollTrigger);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// camera keyframes [position, look-at]; index i <-> chapters[i]
const KEYS: [THREE.Vector3, THREE.Vector3][] = [
  [V(-3.4, 1.68, 14.5), V(4.2, 1.75, 0.5)], // hero: eye level, kitchen + walk ahead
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
  const maxPr = Math.min(dpr, weak ? 1.25 : coarse ? 2 : 1.5);
  const minPr = Math.min(maxPr, weak ? 0.75 : 0.9);
  // the start-up benchmark (behind the loader) moves this up or down to what the GPU can hold
  let pr = Math.min(maxPr, weak ? 1 : 1.5);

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
  // two guests at a gazebo table: their characters download alongside the scene
  const peopleModels = loadPeopleModels().catch((e) => { console.warn('guests failed to load', e); return null; });
  const assets = await loadAssets(renderer, (a, b) => opts.onLoad?.(0.7 * (a / b)));
  scene.environment = assets.env;
  scene.environmentIntensity = 0.35;
  // phones light the 8 lamps that matter for the view (6 on low-end), desktops all of them
  const world = buildWorld(scene, { pixelRatio: pr, low, assets, lightBudget: weak ? 6 : coarse ? 8 : undefined });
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

  // ---------- two guests ----------
  // Only two people in the whole cafe, on facing sofas in the first gazebo (the "Gazebos" stop looks
  // straight at them): she has chai and faces the path, he sits across the table, talking.
  // Two skinned characters cost next to nothing; a crowd would.
  let guests: ReturnType<typeof createPeople> | null = null;
  {
    const models = await peopleModels;
    const near = world.seatSpots.filter((p) => Math.abs(p.x - 7.2) < 1.6 && Math.abs(p.z + 13) < 1.6);
    const far = near.filter((p) => p.z < -13).sort((a, b) => a.x - b.x)[0];
    const front = near.filter((p) => p.z > -13).sort((a, b) => b.x - a.x)[0];
    if (models && far && front) {
      const group = new THREE.Group();
      scene.add(group);
      guests = createPeople(group, [
        { ...far, act: 'chai', model: 'woman', look: { shirt: 0x7a2b35, pants: 0x2a2433 } },
        { ...front, act: 'talk', model: 'man', look: { shirt: 0xe6dfd0, pants: 0x2f3542 } },
      ], models, { low });
      sharpen(group);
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
    grade.setDay(t);
    motes.setDay(t);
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
  // ---------- quality ladder ----------
  // Resolution alone can't rescue a slow GPU: at the lowest render scale the HDR multisampling and
  // the bloom blur are still most of the frame. Once the resolution is at its floor, the
  // adaptive scaler (and the start-up benchmark) step down through these levels instead:
  //   0  full quality
  //   1  no MSAA
  //   2  bloom computed at quarter size (same glow, a fraction of the blur cost)
  //   3  no bloom, no sun shadows; then the resolution may sink a little further (prFloor)
  const prFloor = Math.min(minPr, 0.7);
  let quality = 0;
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
    bloom.enabled = quality < 3;
    grade.setFxaa(s === 0); // MSAA off -> FXAA on (a uniform, no recompile)
    setShadows(sunWanted);
    renderer.shadowMap.needsUpdate = true;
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

  const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[0]), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[1]), false, 'centripetal');
  const SEG = KEYS.length - 1;

  // the camera's view volume, for the light pool's "is this lamp's light in the frame" test
  const vf = new THREE.Frustum(), vm = new THREE.Matrix4();
  const viewFrustum = () => vf.setFromProjectionMatrix(vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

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
    const bs = quality >= 2 ? 0.5 : 1;
    bloom?.setSize(Math.max(2, Math.round(w * bs)), Math.max(2, Math.round(h * bs)));
    camera.aspect = w / h;
    // wider FOV on portrait screens so the scene still reads
    camera.fov = w / h < 0.8 ? 74 : 62;
    camera.updateProjectionMatrix();
    motes.setView(h * pr, camera.fov);
  };
  resize();

  uploadTextures(scene);
  if (scene.environment) renderer.initTexture(scene.environment);
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  // ---------- full rehearsal behind the loader ----------
  // Play the whole walk once, hidden: draw the scene from ~55 viewpoints spread evenly along the
  // path (every chapter and the stretches between). Every buffer, texture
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
      world.update(k * 0.37);
      guests?.update(k * 0.37, 1 / 60, sp);
      world.updateLights(sp, viewFrustum(), 1, true);
      if (world.sun.castShadow) { world.followSun(sp); renderer.shadowMap.needsUpdate = true; }
      composer.render(1 / 60);
      opts.onLoad?.(0.7 + 0.3 * ((k + 1) / shots.length));
      if (k % 2 === 1) await idle(); // yield so the loader bar and the page stay responsive
    }
    renderer.shadowMap.needsUpdate = true;
  }
  // ---------- start-up benchmark ----------
  // Time a few real frames from the opening view, still behind the loader, and step down until one
  // fits comfortably in a 60 fps frame. A slow laptop or phone then starts at a setting it can hold,
  // instead of stuttering through the opening seconds while the adaptive scaler catches up.
  // Measured on the heaviest stretches of the walk (library, terrace, bridge, the aerial finale),
  // not just the opening view: a phone that only just holds the hero would stutter in the library.
  // A fast GPU climbs instead, toward a native-sharp render.
  {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const view = (k: number) => {
      camera.position.copy(KEYS[k][0]);
      camera.lookAt(KEYS[k][1]);
      camera.updateMatrixWorld();
      world.updateLights(camera.position, viewFrustum(), 1, true);
    };
    const gpuMs = (n = 3) => {
      composer.render(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait for the GPU
      const t0 = performance.now();
      for (let i = 0; i < n; i++) composer.render(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - t0) / n;
    };
    let worst = 0, worstMs = 0;
    for (const k of [0, 5, 9, 12, KEYS.length - 1]) {
      view(k);
      const ms = gpuMs(2);
      if (ms > worstMs) { worstMs = ms; worst = k; }
      await idle();
    }
    view(worst);
    // a GPU that just idled runs at low clocks (phones especially): a short burst first lets it spin
    // up, so the measurement reflects the walk, not a cold start
    for (let i = 0; i < 8; i++) composer.render(1 / 60);
    gpuMs(1);
    let ms = gpuMs(4);
    for (let tries = 0; tries < 8 && ms > 14; tries++) {
      if (!stepDown(ms > 24 ? 0.3 : 0.15)) break;
      ms = gpuMs(4);
    }
    // headroom: sharpen toward the screen's own resolution, but stop well inside the frame budget
    while (ms < 7 && pr < maxPr - 0.001) {
      const prev = pr;
      pr = Math.min(maxPr, Math.round((pr + 0.25) * 100) / 100);
      resize();
      gpuMs(1);
      ms = gpuMs(4);
      if (ms > 11) { pr = prev; resize(); break; }
    }
    // The loader's own animations share the GPU while this runs, so these timings read high:
    // the scaler may still climb (one notch at a time, only while the view rests) up to the ceiling.
  }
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
  let upWait = 8000, sinceUp = Infinity; // milliseconds
  // one notch cheaper: resolution first, then the quality ladder, then the last bit of resolution
  function stepDown(dPr = 0.15) {
    if (pr > minPr + 0.001) pr = Math.round(Math.max(minPr, pr - dPr) * 100) / 100;
    else if (quality < 3) { quality++; applyQuality(); }
    else if (pr > prFloor + 0.001) pr = Math.round(Math.max(prFloor, pr - dPr) * 100) / 100;
    else return false;
    resize();
    return true;
  }
  // one notch better, the same ladder in reverse
  function stepUp() {
    if (pr < minPr - 0.001) pr = Math.round(Math.min(minPr, pr + 0.1) * 100) / 100;
    else if (quality > 0) { quality--; applyQuality(); }
    else if (pr < maxPr - 0.001) pr = Math.round(Math.min(maxPr, pr + 0.15) * 100) / 100;
    else return false;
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
      if (stepDown(ftAvg > 30 ? 0.25 : 0.15)) {
        // a step up that didn't hold: wait twice as long before trying again (no see-sawing)
        if (sinceUp < 10000) upWait = Math.min(upWait * 2, 120000);
        sinceChange = 0; ftAvg = 17;
      }
    } else if (resting && ftAvg < 17.4 && sinceChange > upWait) {
      // Frames are capped by the display (16.7 ms at 60 Hz), so their spacing can't show how much
      // headroom is left. While the view is still and every frame is on time, try one notch up;
      // if that turns out too slow, the branch above steps back and the next try waits twice as long.
      if (stepUp()) { sinceChange = 0; sinceUp = 0; }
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

  // 120 Hz phones and laptops would otherwise draw the scene twice as often as the eye needs: double
  // the GPU work, a hot phone, and a phone that throttles itself into stutter a minute later.
  // Draw at most ~one frame per 10.5 ms: 60 fps on 120 Hz, 72 on 144 Hz, every frame at 60/90 Hz.
  let lastDraw = -1e9;
  const frame = () => {
    const now = performance.now();
    if (now - lastDraw < 10.5) return;
    lastDraw = now;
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

    world.updateLights(camera.position, frustum, dt);
    world.update(time);
    frameNo++;
    world.updateSkyLife(time, dt, camera.position);
    motes.update(time, camera.position);
    guests?.update(time, dt, camera.position, frustum);
    grade.uniforms.uTime.value = time;
    composer.render(dt);

    // project pins
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    // phones: the chapter text fills the lower half, so pins live only in the upper part of the frame
    const textTop = w < 760 ? 0.08 : -1; // in clip space: y below this is the text column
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
        world.updateLights(p, viewFrustum(), 1, true);
        renderer.shadowMap.needsUpdate = true;
        composer.render(1 / 60);
        if (k % 3 === 2) await idle();
      }
    } finally {
      renderer.shadowMap.needsUpdate = true;
      lastCamPos.set(Infinity, 0, 0);
      clock.getDelta(); // the rehearsal's time isn't a slow frame
      settle = 0;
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
