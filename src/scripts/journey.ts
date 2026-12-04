// First-person scroll walkthrough: scroll position -> camera along a spline through the cafe.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildWorld, type Pin } from './scene/world';
import { loadAssets } from './scene/assets';
import { createPeople } from './scene/people';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

gsap.registerPlugin(ScrollTrigger);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// camera keyframes [position, look-at]; index i <-> chapters[i]
const KEYS: [THREE.Vector3, THREE.Vector3][] = [
  [V(-3.4, 1.9, 14.5), V(4.2, 2.5, 0.5)], // hero: low three-quarter view, kitchen + walk fill the right of frame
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
  const maxPr = Math.min(dpr, weak ? 1.5 : 2);
  const minPr = Math.min(maxPr, weak ? 0.9 : coarse ? 1.1 : 1);
  // phones start one notch below the ceiling and climb only if frames have headroom,
  // so the first seconds (shader warm-up, people streaming in) never stutter
  let pr = coarse ? Math.min(maxPr, 1.5) : maxPr;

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
  // fetch the two character files alongside the world, so they are already in the HTTP cache
  // when the people are built (they used to start downloading only after the hero was showing)
  ['Michelle.glb', 'readyplayer.me.glb'].forEach((f) => fetch(`/3d-v2/people/${f}`).then((r) => r.arrayBuffer()).catch(() => {}));
  const assets = await loadAssets(renderer, (a, b) => opts.onLoad?.(a / b));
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
  const samples = !canMsaa ? 0 : weak || coarse ? 2 : 4;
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

  // characters: built while the world warms up; if they're ready in time they're warmed with it,
  // otherwise they join later at a quiet moment (never mid-intro or mid-scroll)
  let people: Awaited<ReturnType<typeof createPeople>> | null = null;
  let peopleReady: Awaited<ReturnType<typeof createPeople>> | null = null;
  const crowdGroup = new THREE.Group();
  const peopleJob = createPeople(crowdGroup, world.crowdSpecs, { low: low || coarse })
    .then(async (p) => {
      sharpen(crowdGroup);
      uploadTextures(crowdGroup);
      try { await renderer.compileAsync(crowdGroup, camera, scene); } catch {}
      peopleReady = p;
    })
    .catch((e) => console.warn('people failed to load', e));
  const addPeople = () => {
    if (!peopleReady || people) return;
    scene.add(crowdGroup);
    people = peopleReady;
    renderer.shadowMap.needsUpdate = true;
  };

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
  // give the characters a short window to join the warm-up
  await Promise.race([peopleJob, new Promise((r) => setTimeout(r, coarse ? 2500 : 1500))]);
  addPeople();
  // draw the scene once from viewpoints spread along the whole walk (plus the intro crane):
  // uploads every vertex/instance buffer and builds any shader variant compile() missed
  {
    const views: [THREE.Vector3, THREE.Vector3][] = [[V(-1.5, 11, 36), V(1.5, 1.5, 0)], ...KEYS.filter((_, i) => i % 3 === 0), KEYS[KEYS.length - 1]];
    for (const [p, t] of views) {
      camera.position.copy(p);
      camera.lookAt(t);
      camera.updateMatrixWorld();
      composer.render(0);
      await idle(); // yield so the loader bar and the page stay responsive
    }
    renderer.shadowMap.needsUpdate = true;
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
  let ftAvg = 16.7, sinceChange = 0, settleFrames = 0;
  const adapt = (ms: number, resting: boolean) => {
    if (intro.t < 1 || ++settleFrames < 90) return;
    ftAvg += (Math.min(ms, 100) - ftAvg) * 0.05;
    if (++sinceChange < 45) return;
    let next = pr;
    if (ftAvg > 26 && pr > minPr) next = Math.max(minPr, pr - 0.15);
    else if (resting && ftAvg < 15 && pr < maxPr && sinceChange > 180) next = Math.min(maxPr, pr + 0.25);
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

  // hero reveal: a slow crane-down from above the plaza onto the hero view. It starts as the loader's
  // smoke veil opens (it used to run out underneath the veil, so nobody saw it), and the first scroll
  // hands control straight to the walkthrough instead of fighting it.
  const intro = { t: opts.reducedMotion ? 1 : 0 };
  let introTween: gsap.core.Tween | null = null;
  const startIntro = () => {
    if (opts.reducedMotion) return;
    introTween = gsap.to(intro, { t: 1, duration: 3.4, ease: 'expo.out', delay: 0.85 });
  };
  const introFrom = V(-1.5, 11, 36);
  const introLookFrom = V(1.5, 1.5, 0);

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
    // characters that missed the warm-up join once the intro is over and the camera is at rest
    if (!people && peopleReady && intro.t >= 1 && Math.abs(vel) < 1e-4) addPeople();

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
      tgt.lerp(introLookFrom, (1 - intro.t) * 0.6);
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
    // phones re-solve the characters' poses at half rate: small, slow motions read the same,
    // and it halves the biggest per-frame CPU cost
    if (!coarse || (frameNo & 1) === 0) people?.update(time, coarse ? dt * 2 : dt, camera.position, frustum);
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
        return;
      }
      await new Promise<void>((res) => gsap.to(day, { t: target, duration: 1.4, ease: 'power2.inOut', onUpdate: applyDay, onComplete: res }));
    },
  };
}
