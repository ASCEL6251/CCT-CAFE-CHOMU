// Rajasthani textiles, drawn on canvas: leheriya (diagonal waves), bandhani (tie-dye dots),
// block print (buti repeats), brocade and gota-patti borders. Used by the clothes in the Neta
// store and by the two people who work there, so nothing has to be downloaded.
import * as THREE from 'three';

type Ctx = CanvasRenderingContext2D;
export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const shade = (c: number, k: number) => {
  const col = new THREE.Color(c);
  return `#${col.multiplyScalar(k).getHexString()}`;
};
function rng(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

export type Print = 'leheriya' | 'bandhani' | 'block' | 'brocade' | 'plain' | 'mothra';
export interface Cloth { print: Print; base: number; ink: number; ink2?: number; border?: number }

/** paint one cloth into a rectangle */
export function paintCloth(g: Ctx, x: number, y: number, w: number, h: number, c: Cloth, seed = 5, k = 1) {
  const rnd = rng(seed * 7919 + 13);
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x, y);
  g.fillStyle = hex(c.base); g.fillRect(0, 0, w, h);
  const ink = hex(c.ink), ink2 = hex(c.ink2 ?? c.ink);
  if (c.print === 'leheriya' || c.print === 'mothra') {
    const step = 26 * k;
    g.lineCap = 'round';
    const wave = (dir: number) => {
      for (let i = -h; i < w + h; i += step) {
        const n = Math.round(i / step);
        g.strokeStyle = n % 3 === 0 ? ink2 : ink; g.lineWidth = (n % 3 === 0 ? 3 : 8) * k;
        g.beginPath();
        for (let t = 0; t <= h; t += 8) { const px = dir > 0 ? i + t * 0.8 : i + (h - t) * 0.8; const q = px + Math.sin(t * 0.05 / k) * 5 * k; t ? g.lineTo(q, t) : g.moveTo(q, t); }
        g.stroke();
      }
    };
    wave(1);
    if (c.print === 'mothra') { g.globalAlpha = 0.55; wave(-1); g.globalAlpha = 1; }
  } else if (c.print === 'bandhani') {
    const s = 34 * k;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s;
      g.fillStyle = (i + j) % 4 === 0 ? ink2 : ink;
      for (const [dx, dy] of [[0, -7], [7, 0], [0, 7], [-7, 0]]) { g.beginPath(); g.arc(cx + dx * k + (rnd() - 0.5), cy + dy * k + (rnd() - 0.5), 2.3 * k, 0, 7); g.fill(); }
      g.fillStyle = hex(c.base); g.beginPath(); g.arc(cx, cy, 1.2 * k, 0, 7); g.fill();
    }
  } else if (c.print === 'block') {
    const s = 46 * k;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s + s * 0.3;
      g.save(); g.translate(cx, cy); g.scale(k, k);
      g.strokeStyle = ink2; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, 0); g.stroke();
      g.fillStyle = ink;
      for (let p = 0; p < 5; p++) { g.save(); g.rotate((p - 2) * 0.62); g.beginPath(); g.ellipse(0, -8, 3, 7, 0, 0, 7); g.fill(); g.restore(); }
      g.fillStyle = ink2; g.beginPath(); g.ellipse(-5, 8, 4, 1.8, 0.6, 0, 7); g.ellipse(5, 8, 4, 1.8, -0.6, 0, 7); g.fill();
      g.restore();
    }
  } else if (c.print === 'brocade') {
    const s = 40 * k;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s;
      g.save(); g.translate(cx, cy); g.scale(k, k);
      g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -17); g.quadraticCurveTo(14, 0, 0, 17); g.quadraticCurveTo(-14, 0, 0, -17); g.stroke();
      g.fillStyle = ink2; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
      g.restore();
    }
  }
  // weave: fine light and dark threads so it never reads as flat paint
  g.globalAlpha = 0.032;
  for (let i = 0; i < w; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1, h); }
  for (let j = 0; j < h; j += 3) { g.fillStyle = j % 2 ? '#000' : '#fff'; g.fillRect(0, j, w, 1); }
  g.globalAlpha = 1;
  g.restore();
}

/** gota-patti border: gold band with a row of temple triangles and mirror dots */
export function paintBorder(g: Ctx, x: number, y: number, w: number, h: number, base: number, gold = 0xd9b45a) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = hex(base); g.fillRect(x, y, w, h);
  const s = h * 0.5;
  g.fillStyle = hex(gold);
  g.fillRect(x, y, w, h * 0.08); g.fillRect(x, y + h * 0.82, w, h * 0.18);
  for (let i = 0; i < w + s; i += s) { g.beginPath(); g.moveTo(x + i, y + h * 0.82); g.lineTo(x + i + s / 2, y + h * 0.24); g.lineTo(x + i + s, y + h * 0.82); g.fill(); }
  g.fillStyle = '#f7efd8';
  for (let i = 0; i < w + s; i += s) { g.beginPath(); g.arc(x + i, y + h * 0.36, h * 0.07, 0, 7); g.fill(); g.beginPath(); g.arc(x + i + s / 2, y + h * 0.62, h * 0.08, 0, 7); g.fill(); }
  g.fillStyle = shade(gold, 0.6);
  for (let i = 0; i < w; i += 6) g.fillRect(x + i, y + h * 0.9, 2, h * 0.1);
  g.restore();
}

export const COLORS = {
  rani: 0xc2185b, haldi: 0xe8a317, neel: 0x1f4e8c, hara: 0x1f7a4d, laal: 0xb3202a, firozi: 0x1e9aa0, kesar: 0xe8702a, jamuni: 0x5b2a6e, ivory: 0xf1e8d6, maroon: 0x6d1626, pista: 0xb9cf8c, gulabi: 0xeba0b4,
};
const C = COLORS;
export const CLOTHS: Cloth[] = [
  { print: 'leheriya', base: C.rani, ink: 0xf3c331, ink2: 0xffffff, border: C.haldi },
  { print: 'bandhani', base: C.laal, ink: 0xffe9b0, ink2: 0xf3c331, border: C.hara },
  { print: 'block', base: C.ivory, ink: C.neel, ink2: 0x2e6b48, border: C.neel },
  { print: 'brocade', base: C.maroon, ink: 0xd9b45a, ink2: 0xe9cf86, border: 0x3a0d16 },
  { print: 'leheriya', base: C.haldi, ink: C.kesar, ink2: C.laal, border: C.laal },
  { print: 'block', base: C.neel, ink: 0xf1e8d6, ink2: 0xd9b45a, border: C.ivory },
  { print: 'bandhani', base: C.hara, ink: 0xfff1c9, ink2: 0xf3c331, border: C.rani },
  { print: 'mothra', base: C.firozi, ink: 0xf1e8d6, ink2: C.rani, border: C.rani },
  { print: 'block', base: C.gulabi, ink: C.laal, ink2: C.hara, border: C.laal },
  { print: 'leheriya', base: C.ivory, ink: C.kesar, ink2: C.hara, border: C.kesar },
  { print: 'bandhani', base: C.jamuni, ink: 0xf7d6e4, ink2: 0xf3c331, border: C.haldi },
  { print: 'brocade', base: 0x1d3a2a, ink: 0xc9a54d, ink2: 0xe9cf86, border: 0x10241a },
  { print: 'block', base: C.pista, ink: C.maroon, ink2: C.hara, border: C.maroon },
  { print: 'leheriya', base: C.neel, ink: 0x8fc6e8, ink2: 0xffffff, border: C.haldi },
  { print: 'bandhani', base: C.kesar, ink: 0xfff1c9, ink2: C.maroon, border: C.maroon },
  { print: 'brocade', base: 0xe6d9ba, ink: 0xb98d3a, ink2: C.maroon, border: C.maroon },
];

const tex = (c: HTMLCanvasElement, wrap = false) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (wrap) t.wrapS = THREE.RepeatWrapping;
  return t;
};
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };

/** 4 × 4 atlas: every cell is one cloth with its border along the bottom edge (one material for every garment) */
export function clothAtlas(size = 1024) {
  const [c, g] = mk(size, size);
  const s = size / 4;
  CLOTHS.forEach((cl, i) => {
    const x = (i % 4) * s, y = Math.floor(i / 4) * s;
    paintCloth(g, x, y, s, s, cl, i + 1, (size / 1024) * 0.62);
    paintBorder(g, x, y + s * 0.87, s, s * 0.13, cl.border ?? cl.base);
  });
  return tex(c);
}
/** map 0..1 garment UVs into atlas cell i (inset so mips never bleed) */
export function cellUV(geo: THREE.BufferGeometry, i: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 4, m = 0.006;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + m + uv.getX(k) * (0.25 - 2 * m), cy + m + uv.getY(k) * (0.25 - 2 * m));
  return geo;
}

/** skirt panel texture: kalis (panels) with bandhani, zari lines and a deep gota border at the hem */
export function ghagraTexture() {
  const [c, g] = mk(1024, 512);
  const n = 16, w = 1024 / n;
  for (let i = 0; i < n; i++) {
    const cl: Cloth = i % 2 ? { print: 'bandhani', base: 0xb3124f, ink: 0xffe9b0, ink2: 0xf3c331 } : { print: 'leheriya', base: 0xd8851c, ink: 0xe9b23a, ink2: 0xb3202a };
    paintCloth(g, i * w, 0, w, 380, cl, i + 3, 0.6);
    g.fillStyle = '#d9b45a'; g.fillRect(i * w - 2, 0, 4, 380);
  }
  paintBorder(g, 0, 372, 1024, 54, 0x1f5a3c);
  paintCloth(g, 0, 426, 1024, 34, { print: 'block', base: 0x7a1230, ink: 0xf3c331, ink2: 0xffe9b0 }, 9, 0.5);
  paintBorder(g, 0, 460, 1024, 52, 0x8c1538);
  return tex(c, true);
}
/** odhni: light bandhani with gota edge on both long sides */
export function odhniTexture() {
  const [c, g] = mk(512, 512);
  paintCloth(g, 0, 0, 512, 512, { print: 'bandhani', base: 0xdb8412, ink: 0xfff0c4, ink2: 0xa31427 }, 21, 0.8);
  g.fillStyle = '#b3202a'; g.fillRect(0, 0, 26, 512); g.fillRect(486, 0, 26, 512); g.fillRect(0, 474, 512, 38);
  g.fillStyle = '#e4c36b';
  for (const x of [22, 486]) g.fillRect(x, 0, 5, 512);
  for (let i = 0; i < 512; i += 16) for (const [x, y] of [[11, i + 8], [501, i + 8], [i + 8, 494]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  g.fillRect(0, 470, 512, 5);
  const t = tex(c); t.wrapT = THREE.RepeatWrapping; return t;
}
/** safa cloth: five-colour panchrangi leheriya */
export function safaTexture() {
  const [c, g] = mk(480, 256); // 4 colour repeats across, one full repeat of slant: tiles both ways
  const cols = ['#c2185b', '#e8a317', '#e8702a', '#f3e6c8', '#1f7a4d'];
  for (let i = -10; i < 30; i++) {
    g.fillStyle = cols[((i % 5) + 5) % 5];
    g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24 + 24, 0); g.lineTo(i * 24 + 24 + 120, 256); g.lineTo(i * 24 + 120, 256); g.fill();
  }
  g.globalAlpha = 0.1; for (let j = 0; j < 256; j += 4) { g.fillStyle = j % 8 ? '#000' : '#fff'; g.fillRect(0, j, 512, 1); }
  const t = tex(c, true); t.wrapT = THREE.RepeatWrapping; return t;
}
/** choli: v 0–0.3 is the sleeve (gota hem at 0.3), the rest is the bodice */
export function choliTexture() {
  const [c, g] = mk(512, 512);
  paintCloth(g, 0, 0, 512, 512, { print: 'brocade', base: 0x8c1538, ink: 0xc9973e, ink2: 0xe9cf86 }, 8, 0.6);
  paintBorder(g, 0, 512 - 0.3 * 512, 512, 34, 0x1f5a3c);
  const t = tex(c, true); t.wrapT = THREE.RepeatWrapping; return t;
}
/** Nehru jacket / bandhgala: brocade with a centre placket and brass buttons (u = 0.5 is the front) */
export function jacketTexture(base = 0x5d1524) {
  const [c, g] = mk(1024, 512);
  paintCloth(g, 0, 0, 1024, 512, { print: 'brocade', base, ink: 0x8c5a2e, ink2: 0xa9793a }, 4, 0.62);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(511, 0, 3, 512);
  g.fillStyle = 'rgba(255,220,150,.1)'; g.fillRect(496, 0, 14, 512);
  for (let i = 0; i < 6; i++) { const y = 70 + i * 74; const r = g.createRadialGradient(505, y - 2, 1, 506, y, 8); r.addColorStop(0, '#fff0bd'); r.addColorStop(0.6, '#c9973e'); r.addColorStop(1, '#6d4a17'); g.fillStyle = r; g.beginPath(); g.arc(506, y, 7.5, 0, 7); g.fill(); }
  // welt pocket with a folded square
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(590, 150, 62, 4);
  g.fillStyle = '#f1e8d6'; g.beginPath(); g.moveTo(596, 150); g.lineTo(612, 126); g.lineTo(622, 142); g.lineTo(636, 128); g.lineTo(646, 150); g.fill();
  return tex(c, true);
}
/** kurta: ivory with a chikan placket down the front */
export function kurtaTexture() {
  const [c, g] = mk(1024, 512);
  paintCloth(g, 0, 0, 1024, 512, { print: 'brocade', base: 0xe9dfc8, ink: 0xdccfb0, ink2: 0xd5c59f }, 6, 0.7);
  g.fillStyle = 'rgba(120,90,40,.3)'; g.fillRect(508, 0, 2, 512);
  g.fillStyle = '#c9a65b'; g.fillRect(0, 500, 1024, 5);
  return tex(c, true);
}
