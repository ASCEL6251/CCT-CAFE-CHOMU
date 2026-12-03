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
  const low = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
  const pr = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2);

  const renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x0c1120, 0.015);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  const assets = await loadAssets(renderer, (a, b) => opts.onLoad?.(a / b));
  scene.environment = assets.env;
  scene.environmentIntensity = 0.35;
  const world = buildWorld(scene, { pixelRatio: pr, low, assets });

  // post-processing: half-res bloom makes every bulb, sign and fairy light glow like the real place
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: low ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), low ? 0.55 : 0.65, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    world.sun.castShadow = on && !low;
  };
  setShadows(day.t > 0.5);
  applyDay();
  renderer.compile(scene, camera);
  // characters stream in after the scene is visible, so they never delay the first frame
  let people: Awaited<ReturnType<typeof createPeople>> | null = null;
  createPeople(scene, world.crowdSpecs, { low }).then((p) => (people = p)).catch((e) => console.warn('people failed to load', e));

  const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[0]), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => k[1]), false, 'centripetal');
  const SEG = KEYS.length - 1;

  // ---------- resize ----------
  const resize = () => {
    const w = opts.canvas.clientWidth, h = opts.canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    // wider FOV on portrait screens so the scene still reads
    camera.fov = w / h < 0.8 ? 74 : 62;
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(opts.canvas);

  // ---------- scroll -> progress ----------
  let target = 0;
  let current = 0;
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

  const intro = { t: opts.reducedMotion ? 1 : 0 };
  if (!opts.reducedMotion) gsap.to(intro, { t: 1, duration: 2.6, ease: 'power3.out', delay: 0.15 });
  const introFrom = V(0, 9, 38);

  const clock = new THREE.Clock();
  let lastChapter = -1;
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  let first = true;

  const frame = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    if (!visible && !first) return;

    // smooth follow of scroll
    const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    current += (target - current) * k;
    const u = dwell(THREE.MathUtils.clamp(current, 0, 1));
    posCurve.getPoint(u, pos);
    tgtCurve.getPoint(u, tgt);

    // gentle walking bob proportional to speed (only at eye level)
    const speed = Math.abs(target - current) * 60;
    if (pos.y < 6) pos.y += Math.sin(time * 7) * Math.min(speed, 1) * 0.035;

    // intro fly-in
    if (intro.t < 1) pos.lerp(introFrom, 1 - intro.t);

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

    world.update(time);
    people?.update(time, dt, camera.position);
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
    }
  };
  renderer.setAnimationLoop(frame);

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
