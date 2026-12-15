// The menu book. Scrolling turns the pages; a page in flight is cut into strips that hinge on one another, so
// the paper peels up at its edge, curls over and settles spine first, like a real one.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const D = Math.PI / 180, SPAN = 0.78, LEAD = 0.12, REST = 0.55; // share of a step spent turning; pauses before the first and after the last
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

export function createBook(root: HTMLElement, scrollTo: (y: number) => void) {
  const scroller = root.querySelector<HTMLElement>('#book-scroll')!, book = root.querySelector<HTMLElement>('#book')!;
  const leaves = [...book.querySelectorAll<HTMLElement>('[data-leaf]')], cast = book.querySelector<HTMLElement>('.cast')!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('#book-tabs button')];
  const single = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
  const N = leaves.length, strips = single.matches ? 7 : 10, steps = N + LEAD + REST;
  // a phone on its side is too low for a readable book: there the pages lie next to one another instead
  const low = matchMedia('(max-height: 480px)');
  root.classList.toggle('is-book', !low.matches);

  // ---- strips, cut from copies of the two pages a little before the book comes into view ----
  const bends: ({ el: HTMLElement; parts: { el: HTMLElement; a: HTMLElement; b: HTMLElement }[] } | null)[] = leaves.map(() => null);
  const cut = (k: number) => {
    if (k === 0 || bends[k]) return; // the cover is board: it does not bend
    const bend = document.createElement('div'); bend.className = 'bend'; bend.setAttribute('aria-hidden', 'true'); bend.inert = true;
    bend.style.setProperty('--sw', `calc(var(--pw) / ${strips})`);
    const [front, back] = ['.front', '.back'].map((s) => leaves[k].querySelector<HTMLElement>(`${s} > .inner`)!);
    let host: HTMLElement = bend; const parts: { el: HTMLElement; a: HTMLElement; b: HTMLElement }[] = [];
    for (let i = 0; i < strips; i++) {
      const s = document.createElement('div'); s.className = 'strip'; s.style.setProperty('--i', String(i));
      const halves = [front, back].map((src, side) => {
        const h = document.createElement('div'), copy = src.cloneNode(true) as HTMLElement;
        h.className = side ? 'half b' : 'half';
        copy.querySelectorAll('img').forEach((im) => { im.loading = 'eager'; im.decoding = 'sync'; im.alt = ''; });
        h.append(copy, document.createElement('s')); return h;
      });
      s.append(...halves); host.append(s); host = s; parts.push({ el: s, a: halves[0], b: halves[1] });
    }
    leaves[k].append(bend); bends[k] = { el: bend, parts };
  };

  // ---- one frame ----
  const was = new Array<number>(N).fill(-1);
  let shown = -1;
  const place = (k: number, t: number) => {
    const leaf = leaves[k], a = 180 * smooth(t), z = (N - k) * 0.8 + ((k + 1) - (N - k)) * 0.8 * t + Math.sin(t * Math.PI) * 3;
    const flying = t > 0.001 && t < 0.999, bend = bends[k];
    leaf.classList.toggle('turning', flying && !!bend);
    leaf.classList.toggle('gone', single.matches && t > 0.999);
    if (!flying || !bend) { leaf.style.transform = `translateZ(${z.toFixed(2)}px) rotateY(${(-a).toFixed(2)}deg)`; return; }
    leaf.style.transform = `translateZ(${z.toFixed(2)}px)`;
    // the free edge runs ahead while it is being lifted and lags behind while it comes down
    const curl = 78 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI) ** 0.6, per = Math.max(-a, Math.min(180 - a, curl)) / (strips - 1);
    // light falls off with the angle; each strip fades from its own shade to the next one's, so no seams show
    const dark = (i: number, up: number) => 0.44 * (1 - Math.max(0, up * Math.cos((a + per * i) * D)));
    bend.parts.forEach((p, i) => {
      p.el.style.transform = `rotateY(${(-(i ? per : a)).toFixed(3)}deg)`;
      [p.a, p.b].forEach((h, side) => {
        const up = side ? -1 : 1;
        h.style.setProperty('--d', dark(i - 0.5, up).toFixed(3)); h.style.setProperty('--e', dark(i + 0.5, up).toFixed(3));
      });
    });
  };
  const state = { p: 0 };
  const render = () => {
    const x = state.p * steps - LEAD;
    let air = 0, side = 0.5;
    for (let k = 0; k < N; k++) {
      const t = Math.min(1, Math.max(0, (x - k) / SPAN));
      if (t !== was[k]) { was[k] = t; place(k, t); }
      if (t > 0 && t < 1) { air = Math.sin(t * Math.PI); side = 0.5 + Math.cos(Math.PI * smooth(t)) * 0.28; }
    }
    cast.style.transform = `translateZ(${N * 0.8 + 0.6}px)`;
    cast.style.clipPath = single.matches || was[0] < 1 ? 'inset(0 0 0 50%)' : ''; // no page on the left to fall on
    cast.style.setProperty('--o', (air * 0.8).toFixed(3)); cast.style.setProperty('--x', `${(side * 100).toFixed(1)}%`);
    const open = single.matches ? 0 : smooth(was[0]);
    book.style.setProperty('--shift', `calc(var(--pw) * ${((open - 1) / 2).toFixed(4)})`);
    const page = Math.round(Math.min(N, Math.max(0, x + 0.35)));
    if (page !== shown) {
      shown = page;
      if (low.matches) { book.querySelectorAll<HTMLElement>('[inert]:not(.bend)').forEach((e) => { e.inert = false; }); return; }
      tabs.forEach((b) => b.classList.toggle('on', Number(b.dataset.page) === page));
      const on = tabs.find((b) => b.classList.contains('on')), bar = on?.parentElement;
      if (on && bar && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
      // only the open pages can be reached with the keyboard
      leaves.forEach((l, k) => { l.querySelector<HTMLElement>('.front')!.inert = k !== page; l.querySelector<HTMLElement>('.back')!.inert = k !== page - 1; });
      book.querySelector<HTMLElement>('.page.last')!.inert = page !== N;
    }
  };

  gsap.to(state, { p: 1, ease: 'none', onUpdate: render, scrollTrigger: { trigger: scroller, start: 'top top', end: 'bottom bottom', scrub: 0.35 } });
  const reset = () => { root.classList.toggle('is-book', !low.matches); was.fill(-1); shown = -1; render(); requestAnimationFrame(() => ScrollTrigger.refresh()); };
  single.addEventListener('change', reset); low.addEventListener('change', reset);
  render();

  const ahead = new IntersectionObserver((e) => {
    if (!e.some((q) => q.isIntersecting)) return;
    ahead.disconnect();
    const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 60));
    let k = 1;
    const next = () => { if (k >= N) return; cut(k); was[k] = -1; k++; render(); idle(next, { timeout: 400 }); };
    idle(next, { timeout: 400 });
  }, { rootMargin: '250% 0px' });
  ahead.observe(scroller);

  // a tab, or a tap on a page, turns to it
  const goto = (page: number) => {
    const top = scroller.getBoundingClientRect().top + scrollY, room = scroller.offsetHeight - innerHeight;
    scrollTo(top + (room * Math.min(steps, Math.max(0, page - 1 + SPAN + LEAD + 0.08))) / steps);
  };
  tabs.forEach((b) => b.addEventListener('click', () => goto(Number(b.dataset.page))));
  book.addEventListener('click', (e) => {
    if (low.matches || (e.target as Element).closest('a')) return;
    const r = book.getBoundingClientRect(), mid = single.matches ? innerWidth * 0.3 : r.left + 0;
    goto(Math.min(N, Math.max(1, shown + (e.clientX > mid ? 1 : -1))));
  });
}
