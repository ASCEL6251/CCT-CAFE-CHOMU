// Paints the cafe's lawn: ~90 000 grass blades laid down one by one with a height buffer, so overlaps,
// shade between blades and the normal map are all consistent. Seamless on both axes.
//   node scripts/textures/bake-lawn.mjs
// writes public/3d-v3/tex/lawn_{diff,nor}.webp (1024) and tex/s/ (512, phones).
import sharp from 'sharp';
const N = 1024, OUT = 'public/3d-v3/tex';
let seed = 90210;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const H = new Float32Array(N * N), C = new Float32Array(N * N * 3);
// soil and thatch under the blades
for (let i = 0; i < N * N; i++) { const k = 0.7 + rnd() * 0.5; C[i * 3] = 0.052 * k; C[i * 3 + 1] = 0.062 * k; C[i * 3 + 2] = 0.022 * k; H[i] = rnd() * 0.04; }
// tileable clump noise: neighbouring blades lean and tint together
const G = 16, gx = Array.from({ length: G * G }, () => [rnd() * 2 - 1, rnd() * 2 - 1, rnd()]);
const clump = (x, y) => {
  const u = (x / N) * G, v = (y / N) * G, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  const at = (a, b) => gx[((b + G) % G) * G + ((a + G) % G)];
  return [0, 1, 2].map((k) => (at(i, j)[k] * (1 - s) + at(i + 1, j)[k] * s) * (1 - t) + (at(i, j + 1)[k] * (1 - s) + at(i + 1, j + 1)[k] * s) * t);
};
// linear-light greens, root -> tip
const KIND = [
  { w: 0.62, a: [0.045, 0.125, 0.018], b: [0.19, 0.42, 0.062] },  // fresh
  { w: 0.24, a: [0.028, 0.09, 0.022], b: [0.105, 0.29, 0.066] },  // deep
  { w: 0.115, a: [0.075, 0.14, 0.02], b: [0.33, 0.5, 0.1] },      // young, yellow-green
  { w: 0.025, a: [0.13, 0.11, 0.035], b: [0.42, 0.36, 0.15] },    // a few dry ones
];
const BLADES = 92000;
for (let n = 0; n < BLADES; n++) {
  const layer = n / BLADES, x0 = rnd() * N, y0 = rnd() * N, cl = clump(x0, y0);
  const ang = Math.atan2(cl[1], cl[0]) + (rnd() - 0.5) * 3.6, len = 15 + rnd() * 25, bend = (rnd() - 0.5) * 1.1, w0 = 1.25 + rnd() * 0.95;
  let r = rnd(), k = 0; while (k < 3 && r > KIND[k].w) { r -= KIND[k].w; k++; }
  const K = KIND[k], tone = (0.72 + rnd() * 0.5) * (0.86 + cl[2] * 0.28), base = layer * 0.55 + rnd() * 0.12, rise = 0.35 + rnd() * 0.3;
  let x = x0, y = y0, a = ang;
  const steps = Math.ceil(len * 1.6);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps; a += bend / steps; x += Math.cos(a) * (len / steps); y += Math.sin(a) * (len / steps);
    const w = w0 * (1 - t * t) + 0.25, h = base + rise * Math.sin(t * 1.9), nx = -Math.sin(a), ny = Math.cos(a), R = Math.ceil(w + 1);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const px = Math.round(x) + i, py = Math.round(y) + j, d = (px - x) * nx + (py - y) * ny, al = (px - x) * Math.cos(a) + (py - y) * Math.sin(a);
      if (Math.abs(al) > 1) continue;
      const cov = Math.min(1, w - Math.abs(d) + 0.5); if (cov <= 0) continue;
      const q = (((py % N) + N) % N) * N + (((px % N) + N) % N), hh = h - Math.abs(d) / w * 0.07;
      if (hh < H[q]) continue;
      const fold = 0.88 + 0.24 * (d / w), lum = tone * fold * (0.8 + 0.2 * h);
      for (let c = 0; c < 3; c++) { const v = (K.a[c] + (K.b[c] - K.a[c]) * Math.pow(t, 0.8)) * lum; C[q * 3 + c] += (v - C[q * 3 + c]) * cov; }
      H[q] += (hh - H[q]) * cov;
    }
  }
}
// shade in the gaps: compare each pixel with the average height round it
const blur = (src, r) => { const t = new Float32Array(N * N), o = new Float32Array(N * N), k = 1 / (2 * r + 1);
  for (let y = 0; y < N; y++) { let s = 0; for (let i = -r; i <= r; i++) s += src[y * N + ((i + N) % N)]; for (let x = 0; x < N; x++) { t[y * N + x] = s * k; s += src[y * N + ((x + r + 1) % N)] - src[y * N + ((x - r + N) % N)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[((i + N) % N) * N + x]; for (let y = 0; y < N; y++) { o[y * N + x] = s * k; s += t[((y + r + 1) % N) * N + x] - t[((y - r + N) % N) * N + x]; } }
  return o; };
const avg = blur(H, 5), diff = Buffer.alloc(N * N * 3), nor = Buffer.alloc(N * N * 3);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055), HS = blur(H, 1);
let mean = [0, 0, 0];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y * N + x, ao = Math.max(0.42, Math.min(1.12, 1 + (H[i] - avg[i]) * 1.7));
  for (let c = 0; c < 3; c++) { const v = Math.min(1, C[i * 3 + c] * ao); mean[c] += v; diff[i * 3 + c] = Math.round(srgb(v) * 255); }
  const dx = HS[y * N + ((x + 1) % N)] - HS[y * N + ((x - 1 + N) % N)], dy = HS[((y + 1) % N) * N + x] - HS[((y - 1 + N) % N) * N + x], s = 2.4, l = Math.hypot(dx * s, dy * s, 1);
  nor[i * 3] = Math.round((-dx * s / l * 0.5 + 0.5) * 255); nor[i * 3 + 1] = Math.round((dy * s / l * 0.5 + 0.5) * 255); nor[i * 3 + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
}
console.log('mean linear colour', mean.map((v) => (v / (N * N)).toFixed(4)));
const raw = { raw: { width: N, height: N, channels: 3 } };
for (const [size, dir, q] of [[1024, OUT, 74], [512, `${OUT}/s`, 74]]) {
  const a = await sharp(diff, raw).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: q }).toFile(`${dir}/lawn_diff.webp`);
  const b = await sharp(nor, raw).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: q + 4 }).toFile(`${dir}/lawn_nor.webp`);
  console.log(size, a.size, b.size);
}
