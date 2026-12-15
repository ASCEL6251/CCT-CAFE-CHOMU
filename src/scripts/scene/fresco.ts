// Hand-painted surfaces of the Shekhawati / Jaipur havelis, drawn on canvas: lime plaster, flower panels,
// arch spandrels, friezes, stone jali, floor rangoli and enamel sign boards.
import * as THREE from 'three';

type G = CanvasRenderingContext2D;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement, rep = false) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

export const PAINT = { pink: '#c9745c', cream: '#f6ead3', white: '#fbf4e6', indigo: '#27477a', green: '#3f6b46', leaf: '#5c8651', red: '#a82e2c', gold: '#d6a545', rani: '#b92c63', ink: '#4a2417' };

/** Lime plaster, near white so the vertex colour gives the shade: trowel marks, stains, hairline cracks */
export function plaster() {
  const [c, g] = mk(512, 512), r = rng(11);
  g.fillStyle = '#efe9e2'; g.fillRect(0, 0, 512, 512);
  const wrap = (x: number, y: number, f: (x: number, y: number) => void) => { for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) f(x + dx, y + dy); };
  for (let i = 0; i < 130; i++) {
    const x = r() * 512, y = r() * 512, s = 30 + r() * 90, d = r() > 0.5;
    wrap(x, y, (px, py) => {
      const q = g.createRadialGradient(px, py, 0, px, py, s);
      q.addColorStop(0, d ? 'rgba(120,88,66,.085)' : 'rgba(255,255,255,.11)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.fillRect(px - s, py - s, s * 2, s * 2);
    });
  }
  g.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = r() * 512, y = r() * 512, l = 14 + r() * 46, a = (r() - 0.5) * 0.9;
    g.strokeStyle = r() > 0.5 ? 'rgba(90,62,44,.05)' : 'rgba(255,255,255,.1)'; g.lineWidth = 1 + r() * 3;
    wrap(x, y, (px, py) => { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + l * 0.5, py + a * 14, px + l, py + a * 22); g.stroke(); });
  }
  for (let i = 0; i < 7; i++) {
    let x = r() * 512, y = r() * 512, a = r() * 6;
    g.strokeStyle = 'rgba(70,44,30,.16)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 11; y += Math.sin(a) * 11; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(80,54,38,.07)' : 'rgba(255,255,255,.16)'; g.fillRect(r() * 512, r() * 512, 1.4, 1.4); }
  return tex(c, true);
}

/** Dressed pink sandstone: courses of blocks with fine joints, bedding streaks and chisel marks */
export function sandstone() {
  const [c, g] = mk(512, 512), r = rng(29);
  for (let j = 0; j < 4; j++) {
    const off = j % 2 ? 85 : 0;
    for (let i = -1; i < 4; i++) {
      const x = i * 171 + off, y = j * 128, k = 214 + ((i + 4) * 37 + j * 53) % 30;
      g.fillStyle = `rgb(${k + 12},${k},${k - 10})`; g.fillRect(x, y, 171, 128);
      g.save(); g.beginPath(); g.rect(x, y, 171, 128); g.clip();
      for (let n = 0; n < 16; n++) { const yy = y + r() * 128; g.strokeStyle = r() > 0.5 ? 'rgba(120,74,50,.09)' : 'rgba(255,248,238,.16)'; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + 60, yy + r() * 10 - 5, x + 110, yy + r() * 10 - 5, x + 171, yy + r() * 8 - 4); g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgba(84,52,36,.5)'; g.lineWidth = 2.2; g.strokeRect(x, y, 171, 128);
      g.strokeStyle = 'rgba(255,246,232,.4)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 3, y + 125); g.lineTo(x + 3, y + 3); g.lineTo(x + 168, y + 3); g.stroke();
    }
  }
  for (let i = 0; i < 4200; i++) { g.fillStyle = r() > 0.5 ? 'rgba(90,56,38,.1)' : 'rgba(255,250,242,.16)'; g.fillRect(r() * 512, r() * 512, 1.5, 1.5); }
  return tex(c, true);
}

/** open flower seen from the front */
function bloom(g: G, x: number, y: number, r: number, petal: string, heart: string, n = 7) {
  g.save(); g.translate(x, y);
  for (let ring = 0; ring < 2; ring++) {
    const rr = r * (ring ? 0.62 : 1);
    g.fillStyle = ring ? PAINT.white : petal; g.strokeStyle = PAINT.ink; g.lineWidth = Math.max(0.8, r * 0.05);
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate(((i + ring * 0.5) / n) * Math.PI * 2);
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(rr * 0.5, -rr * 0.3, rr * 0.42, -rr * 0.95, 0, -rr); g.bezierCurveTo(-rr * 0.42, -rr * 0.95, -rr * 0.5, -rr * 0.3, 0, 0);
      g.globalAlpha = ring ? 0.5 : 1; g.fill(); g.globalAlpha = ring ? 0.4 : 0.75; g.stroke(); g.restore();
    }
  }
  g.globalAlpha = 1; g.fillStyle = heart; g.beginPath(); g.arc(0, 0, r * 0.24, 0, 7); g.fill();
  g.restore();
}
function leaf(g: G, x: number, y: number, l: number, a: number, col: string = PAINT.green) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.32, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.32, 0, 0); g.fill();
  g.strokeStyle = 'rgba(250,240,220,.55)'; g.lineWidth = Math.max(0.6, l * 0.03); g.beginPath(); g.moveTo(l * 0.08, 0); g.lineTo(l * 0.86, 0); g.stroke();
  g.restore();
}
function bud(g: G, x: number, y: number, r: number, a: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, r * 0.4); g.bezierCurveTo(r * 0.8, r * 0.2, r * 0.6, -r * 0.8, 0, -r * 1.2); g.bezierCurveTo(-r * 0.6, -r * 0.8, -r * 0.8, r * 0.2, 0, r * 0.4); g.fill();
  g.fillStyle = PAINT.green; g.beginPath(); g.moveTo(-r * 0.6, 0); g.quadraticCurveTo(0, r * 0.9, r * 0.6, 0); g.quadraticCurveTo(0, r * 0.4, -r * 0.6, 0); g.fill();
  g.restore();
}
/** peacock in profile, facing right, feet at (x, y), h tall */
export function peacock(g: G, x: number, y: number, h: number, dir = 1) {
  g.save(); g.translate(x, y); g.scale((dir * h) / 100, h / 100); g.lineJoin = g.lineCap = 'round';
  // train
  g.fillStyle = '#2f6b52'; g.beginPath(); g.moveTo(-6, -46); g.bezierCurveTo(-40, -44, -74, -18, -96, 10); g.bezierCurveTo(-70, 14, -34, -8, -2, -30); g.closePath(); g.fill();
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
    const t = (i + 1) / 10, px = -10 - t * 78, py = -40 + t * t * 46 + j * (7 - t * 5) - 1;
    g.fillStyle = PAINT.gold; g.beginPath(); g.ellipse(px, py, 4, 2.8, -0.5, 0, 7); g.fill();
    g.fillStyle = PAINT.indigo; g.beginPath(); g.ellipse(px, py, 2.2, 1.6, -0.5, 0, 7); g.fill();
  }
  // body and neck
  g.fillStyle = '#1f5f8c'; g.beginPath(); g.moveTo(-10, -44); g.bezierCurveTo(-6, -22, 18, -22, 20, -42); g.bezierCurveTo(22, -56, 14, -66, 18, -80); g.bezierCurveTo(19, -88, 8, -90, 7, -82); g.bezierCurveTo(6, -66, 2, -56, -10, -44); g.fill();
  g.fillStyle = PAINT.gold; g.beginPath(); g.moveTo(17, -84); g.lineTo(26, -81); g.lineTo(17, -79); g.fill();
  g.strokeStyle = PAINT.gold; g.lineWidth = 1.2; for (const a of [-0.5, -0.15, 0.2]) { g.beginPath(); g.moveTo(12, -88); g.lineTo(12 + Math.sin(a) * 12, -88 - Math.cos(a) * 11); g.stroke(); g.beginPath(); g.arc(12 + Math.sin(a) * 12, -89 - Math.cos(a) * 11, 1.5, 0, 7); g.fillStyle = '#2f9aa0'; g.fill(); }
  g.fillStyle = PAINT.white; g.beginPath(); g.arc(13, -84, 1.6, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(13.3, -84, 0.8, 0, 7); g.fill();
  // wing, legs
  g.fillStyle = PAINT.red; g.beginPath(); g.ellipse(2, -38, 12, 6, 0.25, 0, 7); g.fill(); g.strokeStyle = PAINT.gold; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-6 + i * 5, -38, 4, 0.2, 2.4); g.stroke(); }
  g.strokeStyle = '#7a4a22'; g.lineWidth = 1.8; for (const lx of [3, 11]) { g.beginPath(); g.moveTo(lx, -28); g.lineTo(lx, 0); g.lineTo(lx + 5, 0); g.stroke(); }
  g.restore();
}

/** Flowering plant in a vase between two peacocks: the panel inside blind arches. Aspect 2:3 */
export function flowerPanel(ground = PAINT.cream, seed = 3) {
  const [c, g] = mk(512, 768), r = rng(seed * 991);
  g.fillStyle = ground; g.fillRect(0, 0, 512, 768);
  // border: double line and a running leaf
  g.strokeStyle = PAINT.red; g.lineWidth = 8; g.strokeRect(16, 16, 480, 736);
  g.strokeStyle = PAINT.gold; g.lineWidth = 4; g.strokeRect(50, 50, 412, 668);
  for (let i = 0; i < 18; i++) { const y = 54 + i * 38.5; for (const x of [33, 479]) { leaf(g, x, y, 20, 1.1, PAINT.green); bloom(g, x, y + 24, 7, PAINT.red, PAINT.gold, 5); } }
  for (let i = 0; i < 11; i++) { const x = 60 + i * 38.5; for (const y of [33, 735]) { leaf(g, x, y, 20, 0.2, PAINT.green); bloom(g, x + 26, y, 7, PAINT.red, PAINT.gold, 5); } }
  // plant
  g.strokeStyle = PAINT.green; g.lineCap = 'round';
  const stem = (pts: number[], w: number) => { g.strokeStyle = PAINT.green; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); g.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); g.stroke(); };
  stem([256, 600, 250, 480, 262, 320, 256, 170], 7);
  const cols = [PAINT.red, PAINT.rani, PAINT.indigo, '#d9772c'];
  for (const s of [-1, 1]) {
    [[560, 120, 470], [480, 138, 372], [400, 128, 282], [310, 92, 206]].forEach(([y, dx, ty], i) => {
      stem([256, y, 256 + s * dx * 0.4, y - 10, 256 + s * dx, y - 20, 256 + s * dx, ty], 4.5);
      for (let k = 0; k < 5; k++) { const t = 0.2 + k * 0.16; leaf(g, 256 + s * dx * t * 1.05, y - 12 - t * t * (y - ty) * 0.75, 30 + r() * 10, s > 0 ? -0.9 + t : Math.PI + 0.9 - t, k % 2 ? PAINT.green : PAINT.leaf); }
      bloom(g, 256 + s * dx, ty, 34 - i * 2, cols[i % 4], PAINT.gold, 8);
      bud(g, 256 + s * (dx + 34), ty + 52, 13, s * 0.6, cols[(i + 1) % 4]);
    });
  }
  bloom(g, 256, 158, 46, PAINT.red, PAINT.gold, 10);
  // vase
  g.fillStyle = PAINT.indigo; g.beginPath(); g.moveTo(222, 590); g.lineTo(290, 590); g.bezierCurveTo(282, 612, 322, 630, 312, 668); g.bezierCurveTo(304, 694, 208, 694, 200, 668); g.bezierCurveTo(190, 630, 230, 612, 222, 590); g.fill();
  g.strokeStyle = PAINT.gold; g.lineWidth = 4; for (const y of [592, 640, 662]) { g.beginPath(); g.moveTo(y === 592 ? 222 : 200, y); g.lineTo(y === 592 ? 290 : 312, y); g.stroke(); }
  bloom(g, 256, 651, 12, PAINT.white, PAINT.gold, 6);
  peacock(g, 150, 700, 118, 1); peacock(g, 362, 700, 118, -1);
  weather(g, 512, 768, r);
  return tex(c);
}
function weather(g: G, w: number, h: number, r: () => number) {
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '250,238,215' : '96,60,40'},${r() * 0.16})`; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3); }
  for (let i = 0; i < 12; i++) { const x = r() * w, s = 40 + r() * 90, y = r() * h, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(120,80,50,.07)'); q.addColorStop(1, 'rgba(120,80,50,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
}

/** Two corners of scrolling flowers, for the field above an arch (the arch itself is cut from the geometry) */
export function spandrel(ground = '#b65f49') {
  const [c, g] = mk(1024, 512), r = rng(77);
  g.fillStyle = ground; g.fillRect(0, 0, 1024, 512);
  const half = (s: number) => {
    g.save(); g.translate(512, 0); g.scale(s, 1);
    g.strokeStyle = PAINT.cream; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(40, 40); g.bezierCurveTo(200, 20, 330, 60, 430, 40); g.stroke();
    g.beginPath(); g.moveTo(330, 52); g.bezierCurveTo(440, 90, 470, 200, 452, 330); g.stroke();
    for (const [cx, cy, rr] of [[360, 120, 46], [250, 66, 30], [440, 240, 34]] as const) { g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, rr + 12, 0.4, 4.9); g.stroke(); }
    for (let i = 0; i < 11; i++) { const t = i / 10; leaf(g, 60 + t * 370, 40 + Math.sin(t * 6) * 10, 34, i % 2 ? 0.8 : -0.7, i % 2 ? '#dfe3bd' : PAINT.leaf); }
    for (let i = 0; i < 9; i++) { const t = i / 8; leaf(g, 400 + Math.sin(t * 2.6) * 62, 80 + t * 270, 32, i % 2 ? 2.2 : 0.4, i % 2 ? '#dfe3bd' : PAINT.leaf); }
    bloom(g, 360, 120, 46, PAINT.white, PAINT.gold, 9); bloom(g, 250, 66, 28, '#e9b7a6', PAINT.gold, 7); bloom(g, 440, 240, 32, '#e9b7a6', PAINT.gold, 7); bloom(g, 452, 350, 22, PAINT.white, PAINT.gold, 6); bloom(g, 120, 44, 20, PAINT.white, PAINT.gold, 6);
    g.restore();
  };
  half(1); half(-1);
  bloom(g, 512, 40, 26, PAINT.white, PAINT.gold, 8);
  g.strokeStyle = PAINT.cream; g.lineWidth = 12; g.strokeRect(6, 6, 1012, 520);
  weather(g, 1024, 512, r);
  return tex(c);
}

/** Running band: lotus petals above, flowers on indigo below. Repeats along u */
export function frieze() {
  const [c, g] = mk(512, 128);
  g.fillStyle = PAINT.cream; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#b65f49'; g.fillRect(0, 44, 512, 60);
  for (let i = 0; i < 8; i++) {
    const x = i * 64 + 32;
    g.fillStyle = i % 2 ? PAINT.indigo : PAINT.green; g.beginPath(); g.moveTo(x - 30, 44); g.bezierCurveTo(x - 28, 18, x - 8, 14, x, 4); g.bezierCurveTo(x + 8, 14, x + 28, 18, x + 30, 44); g.fill();
    g.fillStyle = PAINT.white; g.beginPath(); g.moveTo(x - 17, 44); g.bezierCurveTo(x - 15, 28, x - 4, 24, x, 17); g.bezierCurveTo(x + 4, 24, x + 15, 28, x + 17, 44); g.fill();
    bloom(g, x, 74, 22, PAINT.white, PAINT.gold, 8);
    leaf(g, x + 22, 74, 20, 0.5, '#dfe3bd'); leaf(g, x + 42, 74, 20, Math.PI + 0.5, '#dfe3bd');
  }
  g.fillStyle = PAINT.red; g.fillRect(0, 104, 512, 5); g.fillRect(0, 42, 512, 4);
  for (let i = 0; i < 32; i++) { g.fillStyle = PAINT.indigo; g.beginPath(); g.arc(i * 16 + 8, 118, 4, 0, 7); g.fill(); }
  const t = tex(c, true);
  return t;
}

/** Pierced stone screen: eight-pointed stars and crosses, alpha-cut. Repeats both ways */
export function jali() {
  const [c, g] = mk(256, 256);
  g.fillStyle = '#f4e8d2'; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'destination-out';
  const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, k = i % 2 ? r * 0.74 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill(); };
  const dia = (x: number, y: number, r: number) => { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.fill(); };
  for (const x of [0, 128, 256]) for (const y of [0, 128, 256]) { star(x, y, 47); dia(x + 64, y + 64, 30); }
  const t = tex(c, true);
  return t;
}

/** Rangoli on the paving: coloured powder, round, transparent outside. `logo` sits in the middle when given. */
export function rangoli(size = 1024) {
  const [c, g] = mk(size, size), r = rng(5);
  const k = size / 1024; g.scale(k, k); g.translate(512, 512);
  const ring = (n: number, rad: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2); g.translate(0, -rad); f(i); g.restore(); } };
  const petal = (w: number, h: number, col: string, line = '#fff6e2') => { g.fillStyle = col; g.strokeStyle = line; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h * 0.5); g.bezierCurveTo(w, h * 0.2, w * 0.7, -h * 0.5, 0, -h * 0.62); g.bezierCurveTo(-w * 0.7, -h * 0.5, -w, h * 0.2, 0, h * 0.5); g.fill(); g.stroke(); };
  const disc = (rad: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); };
  const loop = (rad: number, w: number, col = '#fff6e2') => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.stroke(); };
  ring(24, 452, (i) => petal(50, 92, i % 2 ? '#d7267a' : '#f0a11c'));
  disc(420, '#7a1f3c'); loop(420, 7);
  ring(16, 350, (i) => petal(62, 130, i % 2 ? '#f0a11c' : '#e8571f'));
  ring(16, 392, () => { g.fillStyle = '#fff6e2'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); });
  disc(292, '#14705a'); loop(292, 7);
  ring(12, 226, (i) => petal(56, 116, i % 2 ? '#d7267a' : '#fff0c8', i % 2 ? '#fff6e2' : '#d7267a'));
  disc(172, '#f0a11c'); loop(172, 6);
  ring(8, 112, () => petal(44, 108, '#b51e42'));
  disc(54, '#fff0c8'); loop(54, 6, '#b51e42'); ring(8, 34, () => { g.fillStyle = '#d7267a'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); });
  ring(48, 496, (i) => { g.fillStyle = i % 2 ? '#fff6e2' : '#f0a11c'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); });
  // powder: grain and soft edges
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 15000; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 512; g.fillStyle = `rgba(0,0,0,${r() * 0.5})`; g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2, 2); }
  return tex(c);
}

/** Enamelled board with a gold-line border and painted corners; raised letters are mounted over it */
export function board(w: number, h: number, base: string, edge = PAINT.gold, corners = true) {
  const W = 1024, H = Math.round((1024 * h) / w), [c, g] = mk(W, H), r = rng(W + H);
  const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, shade(base, 1.22)); q.addColorStop(0.5, base); q.addColorStop(1, shade(base, 0.72));
  g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.strokeStyle = edge; g.lineWidth = H * 0.028; g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14);
  g.lineWidth = H * 0.01; g.strokeRect(H * 0.115, H * 0.115, W - H * 0.23, H - H * 0.23);
  if (corners) for (const sx of [-1, 1]) {
    const x = sx < 0 ? H * 0.42 : W - H * 0.42, y = H * 0.5;
    g.strokeStyle = edge; g.lineWidth = H * 0.014; g.lineCap = 'round';
    for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - sx * H * 0.05, y + sy * H * 0.18, x + sx * H * 0.18, y + sy * H * 0.2, x + sx * H * 0.2, y + sy * H * 0.3); g.stroke(); leaf(g, x + sx * H * 0.02, y + sy * H * 0.13, H * 0.13, sx > 0 ? sy * 0.9 : Math.PI - sy * 0.9, '#c9a24a'); leaf(g, x + sx * H * 0.12, y + sy * H * 0.2, H * 0.1, sx > 0 ? sy * 0.3 : Math.PI - sy * 0.3, '#c9a24a'); }
    bloom(g, x, y, H * 0.13, '#e8c877', '#8a2234', 8);
  }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() > 0.6 ? '255,240,210' : '0,0,0'},${r() * 0.07})`; g.fillRect(r() * W, r() * H, 1 + r() * 14, 1); }
  return tex(c);
}
const shade = (h: string, k: number) => { const c = new THREE.Color(h); c.multiplyScalar(k); return `#${c.getHexString()}`; };

/** Woven dhurrie: stripes, lozenges and a fringe */
export function dhurrie() {
  const [c, g] = mk(512, 320), r = rng(21);
  g.fillStyle = '#7c1f2d'; g.fillRect(0, 0, 512, 320);
  for (const [x, w, col] of [[0, 26, '#e7d9b8'], [26, 14, '#1d3d63'], [44, 8, '#d79a2f'], [486, 26, '#e7d9b8'], [472, 14, '#1d3d63'], [460, 8, '#d79a2f']] as const) { g.fillStyle = col; g.fillRect(x, 0, w, 320); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const x = 100 + i * 78, y = 40 + j * 80;
    for (const [k, col] of [[34, '#e7d9b8'], [26, '#1d3d63'], [17, '#d79a2f'], [8, '#7c1f2d']] as const) { g.fillStyle = col; g.beginPath(); g.moveTo(x - k, y); g.lineTo(x, y - k); g.lineTo(x + k, y); g.lineTo(x, y + k); g.fill(); }
  }
  for (let y = 0; y < 320; y += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`; g.fillRect(0, y, 512, 1); }
  return tex(c);
}
