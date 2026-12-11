import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createVeil, type VeilTheme } from './veil';

gsap.registerPlugin(ScrollTrigger);
// phones: the URL bar sliding in/out changes the viewport height on every scroll direction change.
// Re-measuring every trigger then makes the walkthrough jump, so ignore those resizes.
ScrollTrigger.config({ ignoreMobileResize: true });

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll(s)) as T[];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
type Mode = 'day' | 'night';
const currentMode = (): Mode => (root.dataset.theme === 'day' ? 'day' : 'night');

const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const narrow = matchMedia('(max-width: 760px)');

// ---------------- smooth scroll ----------------
let lenis: Lenis | null = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const scrollTo = (y: number | string | HTMLElement, immediate = false) => {
  if (lenis) lenis.scrollTo(y as any, { duration: immediate ? 0 : 1.6, immediate });
  else {
    const el = typeof y === 'string' ? $(y) : y;
    const top = typeof el === 'number' ? el : el.getBoundingClientRect().top + scrollY;
    window.scrollTo({ top });
  }
};

// ---------------- nav ----------------
const nav = $('#nav');
let lastY = 0;
ScrollTrigger.create({
  start: 0,
  end: 'max',
  onUpdate: (s) => {
    // hide on a clear scroll down, show on a clear scroll up; small steps (a slow drag, a touch
    // settling) change nothing, so the bar never flickers half-way in and out
    const y = s.scroll();
    const d = y - lastY;
    if (Math.abs(d) < 6) return;
    if (d > 0 && y > 500) nav.classList.add('hide');
    else if (d < 0 || y <= 500) nav.classList.remove('hide');
    lastY = y;
  },
});
nav.classList.add('on-stage');
ScrollTrigger.create({
  trigger: '#journey', start: 'top top', end: 'bottom top+=80',
  onToggle: (s) => { nav.classList.toggle('on-stage', s.isActive); nav.classList.toggle('solid', !s.isActive); },
});
const navAnchors = $$<HTMLAnchorElement>('.nav-links a');
navAnchors.forEach((a) => {
  const sec = $(a.getAttribute('href')!);
  if (!sec) return;
  ScrollTrigger.create({
    trigger: sec, start: 'top 50%', end: 'bottom 50%',
    onToggle: (s) => a.classList.toggle('on', s.isActive),
  });
});

// ---------------- full screen ----------------
// Real Fullscreen API where the browser has it (Android, desktop, iPad). iPhone Safari only allows
// video full screen, so there we point to "Add to Home Screen", which opens the site edge to edge
// through the web manifest (display: fullscreen).
const fsBtn = $<HTMLButtonElement>('#fs-btn');
const fsToast = $('#fs-toast');
const docEl = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
const fsDoc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean };
const fsElement = () => document.fullscreenElement ?? fsDoc.webkitFullscreenElement ?? null;
const fsSupported = !!(document.fullscreenEnabled || fsDoc.webkitFullscreenEnabled);
const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as any).standalone === true;
let toastTimer = 0;
function toast(msg: string) {
  fsToast.textContent = msg;
  fsToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => fsToast.classList.remove('show'), 4200);
}
function syncFs() {
  const on = !!fsElement() || standalone;
  root.classList.toggle('is-fullscreen', on);
  fsBtn.setAttribute('aria-pressed', String(on));
  fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Enter full screen');
  fsBtn.title = on ? 'Exit full screen' : 'Full screen';
  // the canvas resizes itself (ResizeObserver); triggers need one re-measure for the new height
  requestAnimationFrame(() => ScrollTrigger.refresh());
}
if (standalone) fsBtn.hidden = true; // already edge to edge as an installed app
fsBtn.addEventListener('click', async () => {
  try {
    if (fsElement()) {
      await (document.exitFullscreen?.() ?? fsDoc.webkitExitFullscreen?.());
    } else if (fsSupported) {
      const req = docEl.requestFullscreen?.bind(docEl) ?? docEl.webkitRequestFullscreen?.bind(docEl);
      await req?.({ navigationUI: 'hide' } as FullscreenOptions);
      // keep the phone upright in full screen where the browser allows it (Android)
      (screen.orientation as any)?.lock?.('portrait').catch?.(() => {});
    } else {
      toast('On iPhone, tap Share → “Add to Home Screen” to open CCT full screen.');
    }
  } catch {
    toast('Full screen isn’t available in this browser.');
  }
});
document.addEventListener('fullscreenchange', syncFs);
document.addEventListener('webkitfullscreenchange', syncFs);
syncFs();

// ---------------- mobile full-screen sheet ----------------
const sheet = $('#sheet');
const openBtn = $<HTMLButtonElement>('#menu-open');
let sheetOpen = false;
function openSheet() {
  if (sheetOpen) return;
  sheetOpen = true;
  sheet.hidden = false;
  openBtn.setAttribute('aria-expanded', 'true');
  lenis?.stop();
  const tl = gsap.timeline();
  tl.fromTo(sheet, { clipPath: 'circle(0% at calc(100% - 40px) 34px)' }, { clipPath: 'circle(150% at calc(100% - 40px) 34px)', duration: reduced ? 0 : 0.8, ease: 'power3.inOut' })
    .fromTo('.sheet-links span', { yPercent: 110 }, { yPercent: 0, duration: 0.8, stagger: 0.06, ease: 'power4.out' }, '-=0.35')
    .fromTo('.sheet-links small, .sheet-foot > *', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.03 }, '-=0.6');
  $<HTMLElement>('#menu-close').focus();
}
function closeSheet(after?: () => void) {
  if (!sheetOpen) return after?.();
  sheetOpen = false;
  openBtn.setAttribute('aria-expanded', 'false');
  gsap.to(sheet, {
    clipPath: 'circle(0% at calc(100% - 40px) 34px)', duration: reduced ? 0 : 0.6, ease: 'power3.inOut',
    onComplete: () => { sheet.hidden = true; lenis?.start(); openBtn.focus(); after?.(); },
  });
}
openBtn.addEventListener('click', openSheet);
$('#menu-close').addEventListener('click', () => closeSheet());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen) closeSheet(); });

// anchor links (desktop + sheet)
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!;
    const el = id.length > 1 ? $(id) : null;
    if (!el) return;
    e.preventDefault();
    closeSheet(() => scrollTo(id === '#top' ? 0 : el));
  }),
);

// ---------------- chapters UI (walkthrough) ----------------
const chapterEls = $$('.chapter');
const railBtns = $$<HTMLButtonElement>('.rail button');
const railFill = $('#rail-fill');
const cue = $('#scroll-cue');
const hint = $('#hint');
let hintSaid = false;
const hudN = $('#hud-n');
const skipBtn = $<HTMLButtonElement>('#hud-skip');
// split each chapter's body into words once, so it can resolve word by word (screen readers get the sentence)
$$('.chapter [data-words]').forEach((b) => {
  const text = b.textContent!.trim();
  b.setAttribute('aria-label', text);
  b.innerHTML = text.split(/\s+/).map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
});
let activeEl: HTMLElement | null = null;
let shownN = '00';
let rollTl: gsap.core.Timeline | null = null;
function rollNumber(n: string) {
  if (n === shownN) return;
  shownN = n;
  if (reduced) { hudN.textContent = n; return; }
  // one roll at a time: a fast scroll through several chapters must never leave two rolls fighting
  // over the numeral (that is what showed it cut in half)
  rollTl?.kill();
  rollTl = gsap.timeline()
    .to(hudN, { yPercent: -105, duration: 0.26, ease: 'power2.in' })
    .call(() => { hudN.textContent = n; })
    .fromTo(hudN, { yPercent: 105 }, { yPercent: 0, duration: 0.6, ease: 'power3.out' });
}
// chapters stay hidden until the visitor has entered; then the CURRENT one is shown
// (they may already have scrolled or jumped during the entry animation)
let introDone = false;
let wantChapter = 0;
function showChapter(i: number) {
  wantChapter = i;
  if (!introDone) return;
  const el = chapterEls.find((c) => Number(c.dataset.i) === i) ?? null;
  if (el === activeEl) return;
  if (activeEl) {
    const prev = activeEl;
    prev.setAttribute('aria-hidden', 'true');
    gsap.to(prev.children, { autoAlpha: 0, y: -14, filter: fine ? 'blur(4px)' : 'none', duration: 0.35, stagger: 0.03, ease: 'power2.in', overwrite: true, onComplete: () => prev.classList.remove('active') });
  }
  activeEl = el;
  if (!el) return;
  el.classList.add('active');
  el.setAttribute('aria-hidden', 'false');
  const body = el.querySelector<HTMLElement>('[data-words]');
  const parts = Array.from(el.children).filter((c) => c !== body);
  // blur-in only where there is GPU to spare; phones get the same rise without the filter
  gsap.fromTo(parts, { autoAlpha: 0, y: 22, filter: fine ? 'blur(8px)' : 'none' }, { autoAlpha: 1, y: 0, filter: fine ? 'blur(0px)' : 'none', duration: 0.9, stagger: 0.09, ease: 'power3.out', delay: 0.12, overwrite: true });
  if (body) {
    gsap.set(body, { autoAlpha: 1, y: 0, filter: 'none', overwrite: true });
    // blur per word only where there is GPU to spare; phones get a plain rise
    gsap.fromTo(body.querySelectorAll('.w'), { autoAlpha: 0, y: fine ? 0 : 6, filter: fine ? 'blur(10px)' : 'none' }, { autoAlpha: 1, y: 0, filter: fine ? 'blur(0px)' : 'none', duration: 0.9, stagger: 0.02, ease: 'power2.out', delay: 0.3, overwrite: true });
  }
  if (el.dataset.n) rollNumber(el.dataset.n);
  railBtns.forEach((b) => b.classList.toggle('on', Number(b.dataset.goto) === i));
}

// ---------------- lightbox ----------------
const lb = $<HTMLDialogElement>('#lightbox');
function openLightbox(src: string, title: string, text = '') {
  $<HTMLImageElement>('#lb-img').src = src;
  $<HTMLImageElement>('#lb-img').alt = title;
  $('#lb-title').textContent = title;
  $('#lb-text').textContent = text;
  lb.showModal();
  lenis?.stop();
  gsap.fromTo(lb, { scale: 0.96, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'power3.out' });
}
lb.addEventListener('close', () => lenis?.start());
lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
$$<HTMLButtonElement>('.g-open').forEach((b) => b.addEventListener('click', () => openLightbox(b.dataset.src!, b.dataset.label!)));

// ---------------- loader + 3D ----------------
// Reference-style opening: a thin line drawing of the CCT gate draws itself while a big serif counter
// runs to 100. When the scene is ready an "Enter" ring appears; entering zooms through the numeral
// straight into the walkthrough.
const loader = $('#loader');
const bar = $('#loader-bar');
const countEl = $('#ld-count');
const enterBtn = $<HTMLButtonElement>('#ld-enter');
const ldNote = $('#ld-note');
root.classList.add('is-loading');
lenis?.stop();
gsap.set(bar, { scaleX: 0.04 });
gsap.set(countEl, { x: 0, y: 0, xPercent: -50, yPercent: -54 });
const artPaths = $$<SVGPathElement>('#ld-art path');
const draw = gsap.timeline({ paused: true });
artPaths.forEach((path, k) => {
  if (path.hasAttribute('stroke-dasharray')) {
    const o = Number(getComputedStyle(path).opacity) || 1; // keep faint guide lines faint
    gsap.set(path, { opacity: 0 });
    draw.to(path, { opacity: o, duration: 0.2 }, 0.75);
    return;
  }
  const len = Math.ceil(path.getTotalLength());
  gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
  draw.to(path, { strokeDashoffset: 0, duration: 0.35, ease: 'none' }, (k / artPaths.length) * 0.65);
});
const artText = $$('#ld-art text');
gsap.set(artText, { opacity: 0 });
draw.to(artText, { opacity: (i: number) => (i === 0 ? 1 : 0.75), duration: 0.15, stagger: 0.04 }, 0.8);
gsap.from(countEl, { autoAlpha: 0, duration: 1.2, ease: 'power2.out' });
gsap.to('.ld-brand', { autoAlpha: 1, duration: 1.2, delay: 0.3, ease: 'power2.out' });
const shown = { p: 0 };
const paintLoad = () => {
  countEl.textContent = String(Math.round(shown.p * 100)).padStart(3, '0');
  draw.progress(shown.p);
};
const setLoad = (p: number, dur = 0.6) =>
  gsap.to(shown, { p, duration: reduced ? 0 : dur, ease: 'power2.out', overwrite: true, onUpdate: paintLoad });
// a little motion straight away, even before the first progress report
setLoad(0.06, 1.2);
// smoke veil shared by the day/night switch
const veil = createVeil();
const VEIL: Record<Mode, VeilTheme> = {
  day: { color: '#f4efe6', shade: '#d6c9b3' },   // warm paper-white smoke, like morning cloud
  night: { color: '#252838', shade: '#07080d' }, // dusk-ink smoke
};
let ready = false;
let entered = false;
const enterKeys = new Set(['Enter', ' ', 'ArrowDown', 'PageDown']);
const intent = (e: Event) => {
  if (e instanceof KeyboardEvent && !enterKeys.has(e.key)) return;
  enter();
};
const loaderReady = () => {
  if (ready) return;
  ready = true;
  gsap.to(bar, { scaleX: 1, duration: 0.5 });
  setLoad(1, 0.9);
  ldNote.textContent = 'The garden is lit';
  enterBtn.disabled = false;
  const ring = $('circle', enterBtn) as unknown as SVGCircleElement;
  const len = 2 * Math.PI * 59;
  gsap.timeline({ delay: reduced ? 0 : 0.7 })
    .set(enterBtn, { visibility: 'visible' })
    .fromTo(ring, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: reduced ? 0 : 1.2, ease: 'power3.inOut' })
    .fromTo(enterBtn, { autoAlpha: 0, scale: 0.92 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power3.out' }, 0)
    .call(() => { if (!entered && document.activeElement === document.body) enterBtn.focus({ preventScroll: true }); });
  addEventListener('wheel', intent, { passive: true });
  addEventListener('touchmove', intent, { passive: true });
  addEventListener('keydown', intent);
};
function enter() {
  if (!ready || entered) return;
  entered = true;
  removeEventListener('wheel', intent);
  removeEventListener('touchmove', intent);
  removeEventListener('keydown', intent);
  root.classList.remove('is-loading');
  lenis?.start();
  gsap.timeline({ onComplete: () => loader.remove() })
    .to('.ld-enter, .ld-brand, .ld-note, .ld-line', { autoAlpha: 0, duration: 0.45, ease: 'power2.in' })
    .to('#ld-art', { autoAlpha: 0, scale: 1.18, duration: 1, ease: 'power2.in' }, 0)
    // fly through the middle "0"
    .to(countEl, { scale: reduced ? 1 : 11, autoAlpha: 0, duration: reduced ? 0.2 : 1.4, ease: 'power3.in' }, 0.05)
    .to(loader, { autoAlpha: 0, duration: reduced ? 0.2 : 1, ease: 'power1.inOut' }, reduced ? 0 : 0.6)
    .call(() => { introDone = true; showChapter(wantChapter); }, [], reduced ? 0.1 : 1.05);
  // once the hero has settled, quietly fetch + decode the page's photos one by one in idle time,
  // so nothing downloads or decodes in the middle of the walk later
  setTimeout(() => {
    const urls = [...new Set([...document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')].map((i) => i.currentSrc || i.src).filter(Boolean))];
    const ric = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
    const next = () => {
      const u = urls.shift();
      if (!u) return;
      const im = new Image();
      im.decoding = 'async';
      im.src = u;
      im.decode().catch(() => {}).finally(() => ric(next, { timeout: 2000 }));
    };
    ric(next, { timeout: 2000 });
  }, 6000);
}
enterBtn.addEventListener('click', enter);
function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

let journeyApi: { chapterScroll(i: number): number; setMode(m: Mode, instant?: boolean): Promise<void> } | null = null;
const stage = $('#stage');
const SEGS = Number(getComputedStyle($('#journey')).getPropertyValue('--segs')) || 14;
const fallbackBg: Record<number, string> = { 0: 'entrance', 1: 'v-arrival', 2: 'v-container-kiosk', 3: 'v-arrival', 16: 'garden-walk', 17: 'v-container-kiosk', 18: 'v-gazebo-sofa', 19: 'v-chalk-dining', 20: 'entrance', 21: 'lawn-pavilion', 22: 'bullock-cart', 23: 'lawn-pavilion', 24: 'lawn-wide', 25: 'v-tent-deck', 27: 'lawn-pavilion' };

// start downloading the 3D engine + scene code right away, in parallel with the fonts
const journeyMod = webglOK() ? import('./journey') : null;
journeyMod?.catch(() => {});
async function boot() {
  await Promise.race([
    Promise.all([document.fonts.load('400 96px "Bodoni Moda Variable"'), document.fonts.load('400 16px "Manrope Variable"')]),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  if (!webglOK()) return bootFallback();
  try {
    const { startJourney } = await (journeyMod ?? import('./journey'));
    journeyApi = await startJourney({
      canvas: $<HTMLCanvasElement>('#scene'),
      journey: $('#journey'),
      pinLayer: $('#pins'),
      reducedMotion: reduced,
      mode: currentMode(),
      onLoad: (p) => { gsap.to(bar, { scaleX: 0.1 + p * 0.85, duration: 0.3, overwrite: true }); setLoad(Math.max(shown.p, Math.min(0.99, 0.06 + p * 0.93))); },
      onChapter: (i) => showChapter(i),
      onProgress: (p) => {
        railFill.style.transform = `scaleY(${p})`;
        cue.classList.toggle('gone', p > 0.015);
        // "tap a ring" is said once, for a few seconds, the first time the walk starts
        if (!hintSaid && p > 0.04) { hintSaid = true; hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 5200); }
        skipBtn.classList.toggle('gone', p > 0.92 || (narrow.matches && p < 0.015));
      },
      onPin: (p) => { hint.classList.remove('show'); openLightbox(p.img, p.label, p.caption); },
      onReady: loaderReady,
    });
  } catch (err) {
    console.error(err);
    bootFallback();
  }
}
function bootFallback() {
  stage.classList.add('no-webgl');
  ScrollTrigger.create({
    trigger: '#journey', start: 'top top', end: 'bottom bottom',
    onUpdate: (s) => {
      const i = Math.round(s.progress * SEGS);
      railFill.style.transform = `scaleY(${s.progress})`;
      cue.classList.toggle('gone', s.progress > 0.015);
      skipBtn.classList.toggle('gone', s.progress > 0.92 || (narrow.matches && s.progress < 0.015));
      if (fallbackBg[i]) stage.style.backgroundImage = `url(/media/${fallbackBg[i]}.webp)`;
      showChapter(i);
    },
  });
  stage.style.backgroundImage = `url(/media/entrance.webp)`;
  loaderReady();
}
railBtns.forEach((b) =>
  b.addEventListener('click', () => {
    const i = Number(b.dataset.goto);
    const j = $('#journey');
    scrollTo(journeyApi ? journeyApi.chapterScroll(i) : j.offsetTop + (i / SEGS) * (j.offsetHeight - innerHeight));
  }),
);
skipBtn.addEventListener('click', () => scrollTo('.intro'));
if (narrow.matches) skipBtn.classList.add('gone');
boot();

// dev-only helper for checking each camera stop: __jump(i) lands on chapter i instantly
if (import.meta.env.DEV) {
  (window as any).__jump = (i: number) => {
    const y = journeyApi ? journeyApi.chapterScroll(i) : 0;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  };
}

// ---------------- day / night switch ----------------
const dn = $('#daynight');
let switching = false;
async function switchMode() {
  if (switching) return;
  switching = true;
  const next: Mode = currentMode() === 'day' ? 'night' : 'day';
  $('#dn-word').textContent = next === 'day' ? 'Day' : 'Night';
  $('#dn-sub').textContent = next === 'day' ? 'Switching on the sun over Chomu' : 'Lighting the lamps and fairy lights';
  // the smoke veil closes in from every edge, the world swaps under full cover, then it opens again
  dn.className = `daynight to-${next}`;
  veil.setTheme(VEIL[next]);
  const parts = $$('.wm-wrap > *', dn);
  const dnBar = $('#dn-bar');
  const sheetWasOpen = sheetOpen;
  const v = { p: veil.progress };
  await gsap.timeline()
    .set(dn, { visibility: 'visible', opacity: 1 })
    .set(parts, { y: 18, autoAlpha: 0 })
    .set(dnBar, { scaleX: 0, autoAlpha: 1 })
    .to(v, { p: 1, duration: reduced ? 0.01 : 1.5, ease: 'power2.inOut', onUpdate: () => veil.set(v.p) })
    .to(parts, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.08, ease: 'power3.out' }, reduced ? 0 : 0.95)
    .to(dnBar, { scaleX: 0.4, duration: 0.6, ease: 'power2.out' }, reduced ? 0 : 1.0);
  if (sheetWasOpen) closeSheet();
  root.dataset.theme = next;
  try { localStorage.setItem('cct-theme', next); } catch {}
  $$('[data-theme-toggle]').forEach((b) => b.setAttribute('aria-label', `Switch to ${next === 'day' ? 'night' : 'day'} view`));
  // swap instantly underneath (nobody can see it), giving the GPU a beat to warm the new shaders
  const fill = gsap.to(dnBar, { scaleX: 0.9, duration: 1.2, ease: 'power1.inOut' });
  await Promise.all([journeyApi?.setMode(next, true) ?? Promise.resolve(), new Promise((r) => setTimeout(r, reduced ? 50 : 900))]);
  fill.kill();
  await gsap.timeline()
    .to(dnBar, { scaleX: 1, duration: 0.3, ease: 'power2.out' })
    .to(dnBar, { autoAlpha: 0, duration: 0.3 })
    .to(parts, { y: -14, autoAlpha: 0, duration: 0.45, stagger: 0.05, ease: 'power2.in' }, 0.15)
    .to(v, { p: 0, duration: reduced ? 0.01 : 2.0, ease: 'power2.inOut', onUpdate: () => veil.set(v.p) }, 0.35)
    .set(dn, { visibility: 'hidden' });
  ScrollTrigger.refresh();
  switching = false;
}
$$('[data-theme-toggle]').forEach((b) => {
  b.setAttribute('aria-label', `Switch to ${currentMode() === 'day' ? 'night' : 'day'} view`);
  b.addEventListener('click', switchMode);
});

// =====================================================================
// Sections below the walkthrough
// =====================================================================
if (!reduced) {
  // intro: words light up as you read down
  const intro = $('[data-scrub-words]');
  if (intro) {
    const words = intro.textContent!.trim().split(/\s+/);
    intro.setAttribute('aria-label', intro.textContent!.trim());
    intro.innerHTML = words.map((w) => `<span class="sw" aria-hidden="true">${w}</span>`).join(' ');
    gsap.to(intro.querySelectorAll('.sw'), {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: intro, start: 'top 80%', end: 'bottom 45%', scrub: 0.6 },
    });
  }

  // section headings rise in line by line
  $$('.display').forEach((h) => {
    gsap.from(h, { yPercent: 24, autoAlpha: 0, filter: fine ? 'blur(12px)' : 'none', duration: 1.3, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 88%' } });
  });
  $$('.eyebrow, .menu-lede, .fr-lede, .addr, .intro-meta > div, .visit-list > div, .footer-grid .f-col').forEach((el) => {
    gsap.from(el, { y: 24, autoAlpha: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
  });

  // spaces: images unmask + gentle parallax, index follows
  const listItems = $$('#spaces-list li');
  $$('.space').forEach((fig, i) => {
    const wrap = $('.space-img', fig);
    const img = $('img', fig);
    gsap.fromTo(wrap, { clipPath: 'inset(18% 8% 18% 8% round 2px)' }, { clipPath: 'inset(0% 0% 0% 0% round 2px)', ease: 'none', scrollTrigger: { trigger: fig, start: 'top 95%', end: 'top 35%', scrub: 0.6 } });
    gsap.fromTo(img, { yPercent: -8 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from($$('figcaption > *', fig), { y: 18, autoAlpha: 0, stagger: 0.06, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: fig, start: 'top 60%' } });
    ScrollTrigger.create({
      trigger: fig, start: 'top 55%', end: 'bottom 55%',
      onToggle: (s) => s.isActive && listItems.forEach((li, k) => li.classList.toggle('on', k === i)),
    });
  });
  listItems.forEach((li, i) => li.addEventListener('click', () => scrollTo($$('.space')[i])));

  // menu: each card sinks back as the next one slides over it
  const cards = $$('[data-card]');
  cards.forEach((card, i) => {
    if (i === cards.length - 1) return;
    gsap.to(card, {
      scale: 0.93, filter: 'brightness(0.82)', ease: 'none',
      scrollTrigger: { trigger: cards[i + 1], start: 'top bottom', end: 'top 20%', scrub: true },
    });
  });
  cards.forEach((card) => {
    gsap.from($$('.mc-items li', card), { x: 24, autoAlpha: 0, stagger: 0.06, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: card, start: 'top 70%' } });
  });

  // film opens from an inset card to full bleed
  gsap.to('#film-frame', {
    clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
    scrollTrigger: { trigger: '.film', start: 'top 80%', end: 'top 10%', scrub: 0.6 },
  });
  gsap.from('.film-cap > *', { y: 30, autoAlpha: 0, stagger: 0.1, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.film', start: 'top 30%' } });

  // franchise steps draw a progress line
  const steps = $('#fr-steps');
  const stepItems = $$('li', steps);
  ScrollTrigger.create({
    trigger: steps, start: 'top 70%', end: 'bottom 55%', scrub: true,
    onUpdate: (s) => {
      steps.style.setProperty('--p', String(s.progress));
      stepItems.forEach((li, k) => li.classList.toggle('on', s.progress >= k / (stepItems.length - 1) - 0.02));
    },
  });
}

// reel video plays only while visible
const video = $<HTMLVideoElement>('#reel-video');
new IntersectionObserver(([e]) => {
  if (e.isIntersecting && !reduced) video.play().catch(() => {});
  else video.pause();
}, { threshold: 0.2 }).observe(video);

// gallery: pinned horizontal travel on desktop, native swipe on touch
const track = $('#gallery-track');
const gCount = $('#g-count');
const gItems = $$('.g-item');
ScrollTrigger.matchMedia({
  '(min-width: 900px)': () => {
    if (reduced) return;
    const dist = () => track.scrollWidth - innerWidth + 80;
    gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: '#gallery', start: 'top top', end: () => `+=${dist()}`, pin: '.gallery-pin', scrub: 0.6, invalidateOnRefresh: true,
        onUpdate: (s) => (gCount.textContent = String(Math.min(gItems.length, Math.floor(s.progress * gItems.length) + 1)).padStart(2, '0')),
      },
    });
  },
});

// reviews: auto-advancing quotes with a progress bar
const quotes = $$('.quote');
const qBar = $('#q-bar');
let qi = 0;
let qTween: gsap.core.Tween | null = null;
function showQuote(n: number) {
  const prev = quotes[qi];
  qi = (n + quotes.length) % quotes.length;
  const next = quotes[qi];
  if (prev !== next) {
    gsap.to(prev, { autoAlpha: 0, y: -14, duration: 0.45, ease: 'power2.in', onComplete: () => prev.classList.remove('on') });
    next.classList.add('on');
    gsap.fromTo(next, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, delay: 0.3, ease: 'power3.out' });
  }
  qTween?.kill();
  qTween = gsap.fromTo(qBar, { scaleX: 0 }, { scaleX: 1, duration: reduced ? 0 : 7, ease: 'none', onComplete: () => showQuote(qi + 1) });
}
$('#q-prev').addEventListener('click', () => showQuote(qi - 1));
$('#q-next').addEventListener('click', () => showQuote(qi + 1));
ScrollTrigger.create({ trigger: '.reviews', start: 'top 70%', once: true, onEnter: () => showQuote(0) });

// marquee: steady drift, nudged by scroll speed
const marquee = $('#marquee');
if (!reduced) {
  const loop = gsap.to(marquee, { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });
  ScrollTrigger.create({
    trigger: '.marquee', start: 'top bottom', end: 'bottom top',
    onUpdate: (s) => {
      const v = gsap.utils.clamp(-4, 4, s.getVelocity() / 400);
      gsap.to(loop, { timeScale: 1 + Math.abs(v), duration: 0.3, overwrite: true });
      gsap.to(loop, { timeScale: 1, duration: 1.2, delay: 0.3 });
    },
  });
}

// lazy map
const mapFrame = $('#map-frame');
$('#map-load').addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = mapFrame.dataset.src!;
  f.title = 'CCT Chomu on Google Maps';
  f.loading = 'lazy';
  f.referrerPolicy = 'no-referrer-when-downgrade';
  mapFrame.appendChild(f);
  $('#map-load').remove();
});

// franchise form -> WhatsApp (front-end only, no backend)
const form = $<HTMLFormElement>('#fr-form');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const status = $('#form-status');
  if (!form.checkValidity()) {
    form.classList.add('tried');
    status.textContent = 'Please add your name, city and a valid phone number.';
    return;
  }
  const d = new FormData(form);
  const text = `Hi CCT! Franchise enquiry\nName: ${d.get('name')}\nCity: ${d.get('city')}\nPhone: ${d.get('phone')}\nBudget: ${d.get('budget')}\n${d.get('msg') || ''}`;
  status.textContent = 'Opening WhatsApp…';
  window.open(`https://wa.me/917073707291?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});

// footer: live IST clock, today's row, the sign lights up
const clock = $('#clock');
const tick = () => (clock.textContent = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date()));
tick();
setInterval(tick, 20_000);
const today = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Kolkata' }).format(new Date());
$(`.hours li[data-day="${today}"]`)?.classList.add('today');
ScrollTrigger.create({
  trigger: '.footer-sign', start: 'top 95%',
  onEnter: () => $('#f-cct').classList.add('lit'),
  onLeaveBack: () => $('#f-cct').classList.remove('lit'),
});
if (!reduced) gsap.from('.footer-call', { y: 40, autoAlpha: 0, duration: 1.1, ease: 'power4.out', scrollTrigger: { trigger: '.footer', start: 'top 80%' } });
$('#to-top').addEventListener('click', () => scrollTo(0));

// ---------------- pointer ring (mouse only) ----------------
if (fine && !reduced) {
  const cur = $('#cursor');
  const cx = gsap.quickTo(cur, 'x', { duration: 0.45, ease: 'power3.out' });
  const cy = gsap.quickTo(cur, 'y', { duration: 0.45, ease: 'power3.out' });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    cx(e.clientX);
    cy(e.clientY);
    cur.classList.add('on');
  }, { passive: true });
  document.addEventListener('pointerleave', () => cur.classList.remove('on'));
  document.addEventListener('pointerover', (e) => {
    const t = e.target as Element | null;
    cur.classList.toggle('link', !!t?.closest?.('a, button, label, input, select, textarea, .pin'));
  }, { passive: true });
}

window.addEventListener('load', () => ScrollTrigger.refresh());
