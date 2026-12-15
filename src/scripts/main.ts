import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createLoader } from './loader';
import { createBook } from './book';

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
  $('#stage').dataset.ch = String(i);
  if (!introDone) return;
  const el = chapterEls.find((c) => Number(c.dataset.i) === i) ?? null;
  if (el === activeEl) return;
  if (activeEl) {
    const prev = activeEl;
    prev.setAttribute('aria-hidden', 'true');
    prev.classList.add('leaving');
    gsap.to(prev.children, { autoAlpha: 0, y: -14, filter: fine ? 'blur(4px)' : 'none', duration: 0.35, stagger: 0.03, ease: 'power2.in', overwrite: true, onComplete: () => prev.classList.remove('active', 'leaving') });
  }
  activeEl = el;
  if (!el) return;
  el.classList.remove('leaving');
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
// The haveli gate: lamps light as the cafe loads, then the doors open and the camera walks through.
root.classList.add('is-loading');
lenis?.stop();
const freeScroll = () => { root.classList.remove('is-loading'); lenis?.start(); };
/** once the hero has settled, fetch and decode the page's photos one by one in idle time, so nothing decodes mid-scroll */
const warmPhotos = () => setTimeout(() => {
  const list = [...document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')];
  const ric = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
  const next = () => {
    const i = list.shift();
    if (!i) return;
    i.loading = 'eager';
    i.decode().catch(() => {}).finally(() => ric(next, { timeout: 2000 }));
  };
  ric(next, { timeout: 2000 });
}, 5000);
let skipGate = false;
const arrived = () => { root.classList.remove('is-entering'); introDone = true; showChapter(wantChapter); };
const gate = createLoader({
  reduced,
  onOpen: ({ quick, zoom }) => {
    freeScroll();
    warmPhotos();
    // a page reopened half-way down has no use for the opening shot
    if (journeyApi?.hasGate && scrollY < 60) { root.classList.add('is-entering'); journeyApi.enter(quick, zoom); }
    else { journeyApi?.skipIntro(); setTimeout(arrived, 100); }
  },
  onSkip: () => {
    freeScroll();
    skipGate = true; journeyApi?.skipIntro();
    arrived();
    requestAnimationFrame(() => { ScrollTrigger.refresh(); scrollTo('#menu', true); });
    warmPhotos();
  },
});
const loaderReady = () => { if (skipGate) journeyApi?.skipIntro(); gate.open(); };
function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

let journeyApi: { chapterScroll(i: number): number; setMode(m: Mode): Promise<void>; hasGate: boolean; enter(quick: boolean, zoom: number): void; skipIntro(): void } | null = null;
const stage = $('#stage');
const SEGS = Number(getComputedStyle($('#journey')).getPropertyValue('--segs')) || 14;
const fallbackBg: Record<number, string> = { 0: 'entrance', 4: 'v-arrival', 5: 'v-container-kiosk', 6: 'v-arrival', 19: 'garden-walk', 20: 'v-container-kiosk', 21: 'v-gazebo-sofa', 22: 'v-chalk-dining', 23: 'entrance', 24: 'lawn-pavilion', 25: 'bullock-cart', 26: 'lawn-pavilion', 27: 'lawn-wide', 28: 'v-tent-deck', 30: 'lawn-pavilion' };

// start downloading the 3D engine + scene code right away, in parallel with the fonts
const journeyMod = webglOK() ? import('./journey') : null;
journeyMod?.catch(() => {});
async function boot() {
  await Promise.race([
    Promise.all([document.fonts.load('400 96px "Young Serif"'), document.fonts.load('400 16px "Manrope Variable"'), document.fonts.load('400 40px Lobster')]),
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
      onLoad: (p) => gate.progress(0.12 + p * 0.8),
      onLost: () => { journeyApi = null; bootFallback(); },
      onChapter: (i) => showChapter(i),
      onProgress: (p) => {
        railFill.style.transform = `scaleY(${p})`;
        cue.classList.toggle('gone', p > 0.015);
        // "tap a ring" is said once, for a few seconds, the first time the walk starts
        if (!hintSaid && p > 0.04) { hintSaid = true; hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 5200); }
        skipBtn.classList.toggle('gone', p > 0.92 || p < 0.015);
      },
      onPin: (p) => { hint.classList.remove('show'); openLightbox(p.img, p.label, p.caption); },
      onReady: loaderReady,
      onArrive: arrived,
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
      skipBtn.classList.toggle('gone', s.progress > 0.92 || s.progress < 0.015);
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
skipBtn.classList.add('gone');
boot();

// dev-only helper for checking each camera stop: __jump(i) lands on chapter i instantly
if (import.meta.env.DEV) {
  (window as any).__jump = (i: number) => {
    const y = journeyApi ? journeyApi.chapterScroll(i) : 0;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  };
}

// ---------------- day / night ----------------
// The scene cross-fades while you stand in it: no cover, no second loading screen. The page's own colours
// fade with it. Left alone, the site follows the real sun over Chomu, even if it sets during a visit.
const dnToast = $('#dn-toast');
let switching = false, toastT = 0;
const say = (text: string) => { dnToast.textContent = text; dnToast.classList.add('show'); clearTimeout(toastT); toastT = window.setTimeout(() => dnToast.classList.remove('show'), 3600); };
const labelToggles = () => $$('[data-theme-toggle]').forEach((b) => b.setAttribute('aria-label', `Switch to ${currentMode() === 'day' ? 'night' : 'day'} view`));
async function setTheme(next: Mode, byHand: boolean) {
  if (switching || next === currentMode()) return;
  switching = true;
  if (byHand) { try { sessionStorage.setItem('cct-theme', next); } catch { /* private mode */ } }
  const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date());
  say(next === 'day' ? `Daylight at CCT. It is ${time} in Chomu` : `The lamps are lit. It is ${time} in Chomu`);
  root.classList.add('theme-fade');
  root.dataset.theme = next;
  labelToggles();
  await Promise.all([journeyApi?.setMode(next) ?? Promise.resolve(), new Promise((r) => setTimeout(r, reduced ? 50 : 900))]);
  root.classList.remove('theme-fade');
  switching = false;
}
const switchMode = () => setTheme(currentMode() === 'day' ? 'night' : 'day', true);
setInterval(() => {
  let chosen = null; try { chosen = sessionStorage.getItem('cct-theme'); } catch { /* private mode */ }
  const sun = (window as any).cctSun as (() => Mode) | undefined;
  if (!chosen && sun && journeyApi && !document.hidden) setTheme(sun(), false);
}, 60_000);
labelToggles();
$$('[data-theme-toggle]').forEach((b) => {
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

  // the menu book
  createBook($('#menu'), (y) => scrollTo(y));

  // through the arch: the wall grows past you until the photograph is all there is
  const win = $('#garden-window'), wall = $('.aw-wall', win), shot = $('.aw-photo', win), caps = $$('.aw-cap > *', win);
  gsap.set(caps, { autoAlpha: 0, y: 40 });
  const grow = () => { const a = wall.clientWidth / 10; return Math.max((innerWidth / a) * 1.32, (innerHeight / a) * 1.5); };
  gsap.timeline({ scrollTrigger: { trigger: win, start: 'top top', end: 'bottom bottom', scrub: 0.4, invalidateOnRefresh: true } })
    .fromTo(wall, { scale: 1 }, { scale: () => grow(), ease: 'power2.in', duration: 0.7 })
    .fromTo($('img', shot), { scale: 1.18 }, { scale: 1, ease: 'none', duration: 0.8 }, 0)
    .fromTo(shot, { '--shade': 0.15 }, { '--shade': 1, ease: 'none', duration: 0.25 }, 0.5)
    .to(caps, { autoAlpha: 1, y: 0, stagger: 0.04, ease: 'power2.out', duration: 0.18 }, 0.6)
    .to({}, { duration: 0.12 });

  // one gate, dressed for different days
  const occ = $('#occasions'), shots = $$('.occ-mask figure', occ), lines = $$('.occ-list li', occ), bar = $('.occ-list', occ);
  occ.classList.add('is-occ');
  const occTl = gsap.timeline({ scrollTrigger: { trigger: occ, start: 'top top', end: 'bottom bottom', scrub: 0.4, onUpdate: (s) => {
    bar.style.setProperty('--p', String((s.progress * (shots.length - 1) + 1) / shots.length));
    const k = Math.round(s.progress * (shots.length - 1) + 0.05);
    lines.forEach((l, i) => { l.classList.toggle('on', i === k); l.setAttribute('aria-hidden', String(i !== k)); });
  } } });
  bar.style.setProperty('--p', String(1 / shots.length));
  shots.forEach((f, i) => {
    if (!i) return;
    occTl.fromTo(f, { yPercent: 101, y: 0 }, { yPercent: 0, ease: 'power1.inOut', duration: 0.75 }, i - 1 + 0.15)
      .fromTo($('img', f), { scale: 1.3 }, { scale: 1, ease: 'power1.out', duration: 0.85 }, i - 1 + 0.15)
      .to($('img', shots[i - 1]), { scale: 1.12, ease: 'none', duration: 0.75 }, i - 1 + 0.15);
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
  if (!reduced) qTween = gsap.fromTo(qBar, { scaleX: 0 }, { scaleX: 1, duration: 7, ease: 'none', onComplete: () => showQuote(qi + 1) });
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
// quick contact bar on phones: out of the way during the walk
const act = $('#act');
ScrollTrigger.create({ trigger: '#journey', start: 'bottom 70%', onEnter: () => act.classList.add('on'), onLeaveBack: () => act.classList.remove('on') });
ScrollTrigger.create({
  trigger: '.footer-sign', start: 'top 85%',
  onEnter: () => $('#f-cct').classList.add('lit'),
  onLeaveBack: () => $('#f-cct').classList.remove('lit'),
});
if (!reduced) gsap.fromTo('.footer-photo img', { scale: 1.2, yPercent: -6 }, { scale: 1, yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'top top', scrub: 0.4 } });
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
