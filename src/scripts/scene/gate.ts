// The haveli gate the visit begins at. It stands in the same world as the cafe, a few steps in front of the first
// stop, so the loader's picture, the opening doors and the plaza behind them are one continuous shot: the loader
// shows a photograph taken from exactly this camera (public/brand/gate-*.webp, made with __poster in development),
// the live gate takes its place, the leaves swing in and the visitor is carried through. Then it is thrown away.
// Local space: the wall face is z = 0 looking along +z, the doorway is centred on x = 0, the floor is y = 0.
import * as THREE from 'three';
import { archBand, at, Batch, bracket, column, cusped, hole, kalash, lathe, letters, pointed, rect, slab, Solid } from './kit';
import { flowerPanel, rangoli, spandrel } from './fresco';
import { emblem } from './heritage';
import { LOGO } from '../../data/logo';
import type { HeritageMaterials, SiteKit } from './neta';

/** where it stands: behind the visitor's first stop, square to the cafe so its own gate shows through the opening doors */
const N = new THREE.Vector3(0.06, 0, 0.998).normalize();
const SPOT = new THREE.Vector3(-3.4, 0, 21.9).addScaledVector(N, 5.2);
const W = 3.5, H = 5.15, DEPTH = 0.95;
/** the gate is photographed with a longer lens than the walk uses */
export const GATE_FOV = 36;
export const gateView = (aspect: number) => {
  const tall = aspect < 1, see = tall ? 11.4 : Math.min(9.6, (9.6 * 2.4) / aspect), y = tall ? 3.5 : 3.1;
  return { y, dist: see / 2 / Math.tan(THREE.MathUtils.degToRad(GATE_FOV / 2)) };
};
export const gatePoint = (x: number, y: number, z: number) => new THREE.Vector3(SPOT.x + x * N.z + z * N.x, y, SPOT.z - x * N.x + z * N.z);

const PINK = 0xae5640, PINK_D = 0x9a4230, CREAM = 0xf6ead2, EMERALD = 0x1d5a45, BRASS = 0xf2c468, TEAK = 0xb89a82, STONE = 0xe6cfae;
const { smoothstep, clamp } = THREE.MathUtils;
const MARK = { w: 1214, h: 456, d: LOGO.script + LOGO.word + LOGO.steam.join('') };

// ---------- carving ----------
/** height (0..1) of a full lotus of radius `R` at polar position r, a */
function lotus(r: number, a: number, R: number, n = 12) {
  const layer = (r0: number, r1: number, turn: number, lift: number) => {
    const step = (Math.PI * 2) / n, f = ((((a + turn) % step) + step) % step) - step / 2, t = (r / R - r0) / (r1 - r0);
    if (t <= 0 || t >= 1) return 0;
    const half = Math.sin(Math.PI * t ** 0.72) ** 0.8 * (step * 0.5) * ((r0 + r1) / 2) * R * 0.96, d = Math.abs(f) * r;
    if (half <= 0 || d > half) return 0;
    const k = d / half;
    return lift * (0.35 + 0.65 * Math.sqrt(1 - k * k)) * smoothstep(1 - k, 0, 0.16) * (1 - 0.28 * smoothstep(0.1 - k, 0, 0.1)) * (0.72 + 0.28 * t);
  };
  let h = Math.max(layer(0.5, 1, 0, 0.62), layer(0.26, 0.72, Math.PI / n, 0.8), layer(0.1, 0.44, 0, 0.94));
  const c = r / (R * 0.16);
  if (c < 1) h = Math.max(h, 0.72 + 0.28 * Math.sqrt(1 - c * c) - 0.1 * (0.5 + 0.5 * Math.sin(a * 8)) * smoothstep(c, 0.2, 0.6));
  return h;
}
/** a carved panel: lotus in the middle, quarter lotuses in the corners, a beaded border */
function carved(w: number, h: number, depth: number, step: number) {
  const nx = Math.round(w / step), ny = Math.round(h / step), g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position as THREE.BufferAttribute, shade = new Float32Array(p.count);
  const R = Math.min(w, h) * 0.43, Q = Math.min(w, h) * 0.33, bx = w / 2 - 0.055, by = h / 2 - 0.055;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ax = Math.abs(x), ay = Math.abs(y);
    let z = lotus(Math.hypot(x, y), Math.atan2(y, x), R);
    z = Math.max(z, 0.8 * lotus(Math.hypot(bx - 0.02 - ax, by - 0.02 - ay), Math.atan2(by - ay, bx - ax) + Math.PI / 12, Q));
    const e = Math.max(ax - bx, ay - by), bead = 0.5 + 0.5 * Math.cos((ax - bx > ay - by ? y : x) * 70); // border
    z = Math.max(z, smoothstep(0.028 - Math.abs(e), 0, 0.02) * (0.55 + 0.4 * bead));
    if (e > 0.03) z = smoothstep(e, 0.03, 0.055) * 1.1;
    shade[i] = z; p.setZ(i, z * depth);
  }
  g.computeVertexNormals();
  // hollows hold shadow and dark polish, high points are rubbed bright
  const col = new Float32Array(p.count * 3); const tint = new THREE.Color(TEAK).multiplyScalar(1.5);
  for (let i = 0; i < p.count; i++) { const k = 0.34 + 0.76 * smoothstep(shade[i], 0, 0.75); col[i * 3] = tint.r * k; col[i * 3 + 1] = tint.g * k; col[i * 3 + 2] = tint.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getY(i) * 0.5, p.getX(i) * 0.5);
  return g;
}

/** oiled teak: long wavering grain, no plank joints, so it can be carved across */
function teakGrain(size: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#8c5a36'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 0.95; i++) {
    const y = rnd() * size, a = (2 + rnd() * 9) * (size / 1024), b = rnd() * 6.28, d = rnd() * 6.28, dark = rnd();
    g.strokeStyle = dark < 0.6 ? `rgba(${50 + rnd() * 30},${24 + rnd() * 14},${10 + rnd() * 8},${0.05 + rnd() * 0.22})` : `rgba(${196 + rnd() * 30},${140 + rnd() * 24},${84 + rnd() * 20},${0.04 + rnd() * 0.14})`;
    g.lineWidth = (0.6 + rnd() ** 3 * 5) * (size / 1024);
    for (const off of [-size, 0, size]) { g.beginPath(); for (let x = 0; x <= size; x += size / 24) { const t = (x / size) * 6.2832, yy = y + off + Math.sin(t + b) * a + Math.sin(t * 3 + d) * a * 0.3; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildGate(kit: SiteKit, shared: HeritageMaterials, logo: HTMLImageElement | null) {
  // its own copies of the building materials: at night this wall is lit by two lanterns and seven clay lamps and
  // nothing else, so everything takes less of the sky's light and the lamps draw warm pools on it
  const M = { ...shared }, dusk: THREE.MeshStandardMaterial[] = [];
  const own = (m: THREE.MeshStandardMaterial) => { dusk.push(m); return m; };
  for (const k of ['plaster', 'stone', 'gold', 'frieze', 'jali', 'plain'] as const) M[k] = own(shared[k].clone() as THREE.MeshStandardMaterial) as never;
  kit.onDay((t) => dusk.forEach((m) => { m.color.setScalar(THREE.MathUtils.lerp(m.metalness > 0.5 ? 0.6 : 0.46, 1, t) * (m.userData.k ?? 1)); if (m.metalness > 0.5) m.emissiveIntensity = THREE.MathUtils.lerp(0.16, 0.08, t); }));
  const root = new THREE.Group(), S = new Solid(), low = kit.low;
  root.position.copy(SPOT); root.rotation.y = Math.atan2(N.x, N.z);
  const box = new THREE.BoxGeometry(1, 1, 1), B = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, c: number, uv = 0.6) => S.add(m, box, at(x, y, z, 0, w, h, d), c, { uv });
  const ball = new THREE.SphereGeometry(1, low ? 8 : 12, low ? 6 : 9);

  // ---------- the wall ----------
  const face = rect(-13, 0, 13, 9.6);
  face.holes.push(hole(cusped(W, H)));
  const NICHES = [-8.1, -4.75, 4.75, 8.1];
  for (const x of NICHES) face.holes.push(hole(pointed(1.7, 2.75), x, 1.35));
  for (const x of NICHES) face.holes.push(hole(pointed(0.82, 1.02), x, 4.92));
  S.add(M.plaster, slab(face, DEPTH), at(), PINK, { uv: 0.33, ao: 2.2 });
  // skirting of red sandstone, with a lotus-petal course above it
  for (const s of [-1, 1]) {
    B(M.stone, s * 7.5, 0.26, 0.07, 10.6, 0.52, 0.16, STONE); B(M.stone, s * 7.5, 0.56, 0.09, 10.6, 0.08, 0.22, STONE);
    for (let x = 2.35; x < 12; x += 0.27) S.add(M.plaster, slab(new THREE.Shape(pointed(0.23, 0.28)), 0.05, 0.012), at(s * x, 0.6, 0.06), Math.round(x / 0.27) % 2 ? CREAM : EMERALD);
  }

  // ---------- the arch ----------
  S.add(M.stone, archBand(W, H, 0.2, 0.2, 9, 0.1), at(0, 0, 0.17), 0xfff3dc, { uv: 0.8 });
  S.add(M.plaster, archBand(W + 0.4, H + 0.2, 0.12, 0.16, 9, 0.035), at(0, 0, 0.1), EMERALD);
  S.add(M.gold, archBand(W + 0.64, H + 0.32, 0.035, 0.18, 9, 0.02), at(0, 0, 0.14), BRASS);
  S.add(M.stone, archBand(W + 0.71, H + 0.355, 0.14, 0.12, 9, 0.018), at(0, 0, 0.08), 0xfff3dc, { uv: 0.8 });
  { // a string of gilt beads along the emerald band
    const line = new THREE.CatmullRomCurve3(cusped(W + 0.52, H + 0.26, 9, 0.04).map((p) => new THREE.Vector3(p.x, p.y, 0.11))), n = low ? 70 : 116;
    for (let i = 4; i <= n - 4; i++) { const p = line.getPointAt(i / n); S.add(M.gold, ball, at(p.x, p.y, p.z, 0, 0.032), BRASS); }
  }
  // painted spandrels inside a raised frame
  const FX = 2.66, FT = 6.18;
  {
    const sh = new THREE.Shape([new THREE.Vector2(-FX, 2.4), new THREE.Vector2(-W / 2 - 0.42, 2.4)]);
    const arc = cusped(W + 0.84, H + 0.42, 9, 0.018).filter((p) => p.y >= 2.4);
    for (const p of arc) sh.lineTo(p.x, p.y);
    sh.lineTo(FX, 2.4); sh.lineTo(FX, FT); sh.lineTo(-FX, FT); sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 4), uv = g.attributes.uv as THREE.BufferAttribute, q = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (q.getX(i) + FX) / (FX * 2), (q.getY(i) - 2.4) / (FT - 2.4));
    const t = new THREE.MeshStandardMaterial({ map: spandrel('#a8432e'), roughness: 0.9, envMapIntensity: 0.4 }); own(t);
    const m = new THREE.Mesh(g, t); m.position.z = 0.02; root.add(m);
  }
  for (const s of [-1, 1]) {
    B(M.stone, s * (FX + 0.09), FT / 2 + 0.1, 0.08, 0.18, FT - 0.2, 0.2, 0xfff3dc, 0.8);
    B(M.gold, s * (FX - 0.02), FT / 2 + 0.1, 0.07, 0.03, FT - 0.25, 0.14, BRASS);
    // carved lotus bosses in the spandrels
    const disc = new THREE.PlaneGeometry(0.74, 0.74, low ? 40 : 72, low ? 40 : 72), dp = disc.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dp.count; i++) { const r = Math.hypot(dp.getX(i), dp.getY(i)); dp.setZ(i, r > 0.36 ? -0.05 : lotus(r, Math.atan2(dp.getY(i), dp.getX(i)), 0.34, 14) * 0.085 + 0.012); }
    disc.computeVertexNormals();
    S.add(M.stone, disc, at(s * 1.98, 5.42, 0.03), 0xfff3dc, { uv: 1 });
    S.add(M.gold, new THREE.TorusGeometry(0.37, 0.018, 8, 40), at(s * 1.98, 5.42, 0.05), BRASS);
    // engaged columns with lotus feet and capitals
    S.add(M.stone, column(low ? 14 : 24), at(s * (W / 2 + 0.5), 0.62, 0.2, 0, 0.34, 2.5, 0.34), 0xfff3dc, { uv: 1 });
    B(M.stone, s * (W / 2 + 0.5), 0.31, 0.22, 0.5, 0.62, 0.5, 0xf0dfc2, 0.8);
    B(M.stone, s * (W / 2 + 0.5), 3.2, 0.2, 0.48, 0.16, 0.46, 0xfff3dc, 0.8);
    S.add(M.gold, new THREE.TorusGeometry(0.135, 0.02, 8, 24).rotateX(Math.PI / 2), at(s * (W / 2 + 0.5), 2.62, 0.2), BRASS);
  }

  // ---------- frieze, name board, eave ----------
  B(M.stone, 0, FT + 0.13, 0.11, 26, 0.16, 0.28, 0xfff3dc, 0.8);
  S.add(M.frieze, new THREE.PlaneGeometry(26, 0.5).translate(0, 0, 0), at(0, FT + 0.47, 0.03), 0xffffff);
  { const g = new THREE.PlaneGeometry(26, 0.44), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 13); S.add(M.frieze, g, at(0, FT + 0.45, 0.04), 0xffffff); }
  B(M.stone, 0, FT + 0.73, 0.1, 26, 0.1, 0.26, 0xfff3dc, 0.8);
  const SY = FT + 0.36;
  S.add(M.plaster, slab(rect(-1.5, 0, 1.5, 1.02), 0.14, 0.02), at(0, SY, 0.36), 0x123f2e);
  for (const [x, y, w, h] of [[0, 0.03, 2.94, 0.045], [0, 0.99, 2.94, 0.045], [-1.46, 0.51, 0.045, 1], [1.46, 0.51, 0.045, 1]]) B(M.gold, x, SY + y, 0.385, w, h, 0.05, BRASS);
  const lit = M.gold.clone() as THREE.MeshStandardMaterial; lit.emissive.set(0xc98a34); kit.onDay((t) => { lit.emissiveIntensity = THREE.MathUtils.lerp(0.85, 0.06, t); }); // the name is lit after dark
  S.add(lit, letters(MARK, 2.1, 0.05, 0.004, low ? 3 : 6), at(0, SY + 0.13, 0.375), 0xffe3a6);
  const EY = 8.15;
  { // sloping stone eave on carved brackets
    const prof = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.05, -0.3), new THREE.Vector2(1.05, -0.2), new THREE.Vector2(0, 0.16)]);
    const e = new THREE.ExtrudeGeometry(prof, { depth: 26, bevelEnabled: false }); e.rotateY(-Math.PI / 2).translate(13, 0, 0);
    S.add(M.stone, e, at(0, EY, 0), STONE, { uv: 0.7 });
    for (let x = -11.7; x < 12; x += 1.3) if (Math.abs(x) > 0.2) S.add(M.stone, bracket(0.16, 0.72, 0.8), at(x, EY - 0.02, 0), 0xf3dfc0, { uv: 1 });
    for (let x = -12.6; x < 12.7; x += 0.62) S.add(M.plaster, slab(new THREE.Shape(pointed(0.52, 0.72)), 0.2, 0.02), at(x, 9.0, 0.02), Math.round(x / 0.62) % 2 ? CREAM : PINK_D);
    B(M.stone, 0, 8.93, 0.06, 26, 0.14, 0.3, 0xfff3dc, 0.8);
  }

  // ---------- side bays: painted niches below, glowing screens above ----------
  const panels = [flowerPanel('#f4e6cb', 5), flowerPanel('#f4e6cb', 11)].map((map) => own(new THREE.MeshStandardMaterial({ map, roughness: 0.92, envMapIntensity: 0.4 })));
  NICHES.forEach((x, i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 2.78), panels[i % 2]); p.position.set(x, 1.35 + 1.38, -0.2); root.add(p);
    for (const [grow, t, z, c, m] of [[0, 0.12, 0.1, 0xfff3dc, M.stone], [0.24, 0.05, 0.06, EMERALD, M.plaster], [0.34, 0.03, 0.08, BRASS, M.gold]] as const) {
      const inner = pointed(1.7 + grow, 2.75 + grow / 2), outer = pointed(1.7 + grow + t * 2, 2.75 + grow / 2 + t);
      S.add(m, slab(new THREE.Shape([...outer, ...inner.slice().reverse()]), 0.14), at(x, 1.35, z), c, m === M.stone ? { uv: 1 } : {});
    }
    B(M.stone, x, 1.27, 0.12, 2.3, 0.14, 0.34, 0xfff3dc, 0.8);
    for (const s of [-1, 0, 1]) S.add(M.stone, bracket(0.12, 0.3, 0.2), at(x + s * 0.85, 1.2, 0), 0xf3dfc0, { uv: 1 });
    // upper window: pierced stone screen with lamplight behind
    S.add(M.jali, new THREE.PlaneGeometry(0.82, 1.02), at(x, 4.92 + 0.51, -0.12), 0xfff3dc);
    S.add(M.warm, new THREE.PlaneGeometry(0.82, 1.02), at(x, 4.92 + 0.51, -0.4), 0xffffff);
    const wi = pointed(0.82, 1.02), wo = pointed(1, 1.13); S.add(M.stone, slab(new THREE.Shape([...wo, ...wi.slice().reverse()]), 0.14), at(x, 4.92, 0.09), 0xfff3dc, { uv: 1 });
    B(M.stone, x, 4.85, 0.14, 1.5, 0.12, 0.36, 0xfff3dc, 0.8);
  });
  for (const x of [-6.43, 6.43, -3.16, 3.16, -9.8, 9.8]) { // flat pilasters
    B(M.plaster, x, 3.35, 0.06, 0.36, 5.5, 0.12, PINK_D); B(M.stone, x, 0.75, 0.1, 0.46, 0.3, 0.2, 0xfff3dc, 0.8); B(M.stone, x, 6.0, 0.1, 0.46, 0.26, 0.2, 0xfff3dc, 0.8);
    for (let y = 1.3; y < 5.7; y += 0.55) S.add(M.plaster, slab(new THREE.Shape(pointed(0.16, 0.3)), 0.02), at(x, y, 0.135), CREAM);
  }

  // ---------- threshold, floor ----------
  for (const [w, y, z] of [[4.9, 0.1, 0.62], [5.7, 0.03, 1.1]]) S.add(M.stone, slab(rect(-w / 2, -0.12, w / 2, 0), z + 0.5, 0.012), at(0, y + 0.06, z), 0xf0dcbc, { uv: 0.7 });
  for (let i = 0; i < 9; i++) for (let k = 0; k < 26; k++) B(M.stone, -13 + k + (i % 2 ? 0.5 : 0), -0.005, 0.52 + i * 0.86, 0.975, 0.05, 0.84, [0xd9b28c, 0xcfa47e, 0xe2c09a, 0xc99b76][(i * 7 + k * 3) % 4], 0.5);
  // the passage behind the doors runs on to the plaza
  for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) B(M.stone, -3.9 + k + (i % 2 ? 0.5 : 0), 0.035, -0.5 - i * 0.86, 0.975, 0.05, 0.84, [0xd9b28c, 0xcfa47e, 0xe2c09a, 0xc99b76][(i * 5 + k * 3) % 4], 0.5);
  { const r = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), own(new THREE.MeshStandardMaterial({ map: rangoli(low ? 512 : 1024), transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }))); r.position.set(0, 0.03, 2.75); root.add(r); }

  // ---------- brass lanterns, pots of marigold, toran, clay lamps ----------
  const bloom = new THREE.IcosahedronGeometry(1, low ? 1 : 2); { const q = bloom.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const k = 0.86 + 0.16 * Math.sin(q.getX(i) * 9 + q.getY(i) * 7) * Math.cos(q.getZ(i) * 8); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); } bloom.computeVertexNormals(); }
  const flowers = new Batch(bloom, own(new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.4 })));
  const GOLD = [0xff8a12, 0xff9c1a, 0xffb52a, 0xf56a08];
  const marigold = (x: number, y: number, z: number, r: number, i: number) => flowers.add(x, y, z, r, r * 0.86, r, i * 1.7, GOLD[i % 7 === 3 ? 2 : i % 5 === 4 ? 3 : i % 2]);
  const leafG = new THREE.ShapeGeometry(new THREE.Shape([[0, 0], [0.05, -0.1], [0.045, -0.22], [0, -0.34], [-0.045, -0.22], [-0.05, -0.1]].map(([x, y]) => new THREE.Vector2(x, y))));
  const TY = 5.93;
  for (let i = 0; i <= 74; i++) { const t = i / 74; marigold(-2.5 + t * 5, TY - Math.sin(t * Math.PI * 4) ** 2 * 0.13, 0.33, 0.05, i); }
  for (let k = 0; k <= 12; k++) {
    const x = -2.46 + k * 0.41, far = Math.abs(k - 6) / 6, n = Math.round(2 + far ** 3 * 24);
    for (let j = 1; j <= n; j++) marigold(x, TY - 0.06 - j * 0.094, 0.33 + (j % 2) * 0.006, j === n ? 0.068 : 0.046, j * 3 + k);
    if (k < 12) for (const a of [-0.45, 0, 0.45]) S.add(M.plain, leafG, at(x + 0.205, TY - 0.07, 0.34 + a * 0.02, 0, 1, 1, 1, 0.1, a), a ? 0x2c7a3c : 0x3a9450);
  }
  const lampSpots: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    const x = s * 3.16, y = 3.75;
    S.add(M.gold, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.5, 0.1], [0, 0.72, 0.28], [0, 0.66, 0.55], [0, 0.42, 0.55]].map((v) => new THREE.Vector3(...(v as [number, number, number])))), 20, 0.018, 8), at(x, y, 0), BRASS);
    S.add(M.gold, lathe([[0, 0], [0.07, 0.02], [0.13, 0.05], [0.14, 0.08], [0.11, 0.09]], 8), at(x, y - 0.2, 0.55), BRASS);
    S.add(M.gold, lathe([[0.17, 0], [0.18, 0.03], [0.12, 0.12], [0.05, 0.2], [0.03, 0.27], [0, 0.28]], 8), at(x, y + 0.18, 0.55), BRASS);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B(M.gold, x + Math.cos(a) * 0.125, y + 0.04, 0.55 + Math.sin(a) * 0.125, 0.014, 0.3, 0.014, BRASS); }
    S.add(M.warm, lathe([[0.02, 0], [0.085, 0.04], [0.1, 0.14], [0.07, 0.25], [0.02, 0.28]], 12), at(x, y - 0.11, 0.55), 0xffffff);
    lampSpots.push(new THREE.Vector3(x, y + 0.03, 0.55));
    // urn heaped with marigolds
    S.add(M.gold, lathe([[0.2, 0], [0.24, 0.03], [0.2, 0.07], [0.15, 0.1], [0.28, 0.2], [0.37, 0.36], [0.36, 0.5], [0.25, 0.62], [0.2, 0.68], [0.3, 0.76], [0.31, 0.79], [0.18, 0.77]], low ? 20 : 36), at(s * 2.72, 0.02, 1.0), BRASS);
    for (let i = 0; i < (low ? 34 : 64); i++) { const u = i / (low ? 34 : 64), r = Math.sqrt(u) * 0.31, a = i * 2.4; marigold(s * 2.72 + Math.cos(a) * r, 0.8 + (1 - u) * 0.17, 1.0 + Math.sin(a) * r, 0.062, i); }
    S.add(M.gold, kalash(14), at(s * 1.28, SY + 1.06, 0.3, 0, 0.5), BRASS);
  }
  // seven clay lamps on the step; the flames are separate so they can be lit
  const flames = new THREE.Group(), diyas: THREE.Vector3[] = [];
  const bowl = lathe([[0, 0.008], [0.045, 0.004], [0.085, 0.03], [0.1, 0.062], [0.09, 0.062], [0.07, 0.036], [0, 0.026]], 20);
  const flameG = new THREE.SphereGeometry(1, 10, 10), fq = flameG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < fq.count; i++) { const y = fq.getY(i), k = y > 0 ? (1 - y) ** 0.6 : 1; fq.setXYZ(i, fq.getX(i) * k, y > 0 ? y * 2.1 : y * 0.8, fq.getZ(i) * k); }
  const flameM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.35, 0.5) });
  const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(0.25, 'rgba(255,160,60,0.45)'); r.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const haloM = new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  kit.onDay((t) => { haloM.opacity = THREE.MathUtils.lerp(0.5, 0.3, t); });
  const glow = (p: THREE.Vector3, size: number, parent: THREE.Object3D) => { const s = new THREE.Sprite(haloM); s.position.copy(p); s.scale.setScalar(size); parent.add(s); return s; };
  for (let i = 0; i < 7; i++) {
    const x = [-1.95, -1.3, -0.65, 0, 0.65, 1.3, 1.95][i], z = 0.92, p = new THREE.Vector3(x, 0.11, z);
    S.add(M.plain, bowl, at(x, 0.09 - 0.03, z + 0.25, i), 0xb4542e);
    p.set(x, 0.155, z + 0.25); diyas.push(p);
    const f = new THREE.Mesh(flameG, flameM); f.position.copy(p); f.scale.set(0.02, 0.032, 0.02); flames.add(f);
    glow(p.clone().add(new THREE.Vector3(0, 0.03, 0.03)), 0.62, flames);
  }
  root.add(flames);
  lampSpots.forEach((p) => glow(p, 1.5, root));
  flowers.build(root);
  S.build(root);

  // ---------- the doors ----------
  const LW = W / 2 + 0.05, LH = H + 0.04, step = low ? 0.034 : 0.0175;
  const grain = teakGrain(low ? 512 : 1024), teak = new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.6, roughness: 0.5, envMapIntensity: 0.75, vertexColors: true });
  own(teak).userData.k = 1;
  const pw = LW - 0.36, rails = [0.1, 1.32, 2.56, 3.8, LH - 0.09], panelGeo = rails.slice(1).map((y, i) => carved(pw, y - rails[i] - 0.17, 0.05, step));
  const seal = new THREE.MeshStandardMaterial({ map: emblem(logo), roughness: 0.42, metalness: 0.35, envMapIntensity: 0.9 });
  const stud = lathe([[0.046, 0], [0.046, 0.008], [0.036, 0.014], [0.03, 0.03], [0.016, 0.042], [0, 0.046]], low ? 10 : 16).rotateX(Math.PI / 2);
  const leaf = (s: -1 | 1) => { // s = side it hangs on; built in x from the hinge towards the middle
    const g = new THREE.Group(), L = new Solid(), X = (x: number) => -s * x, add = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, c: number, turn = false) => {
      const b = new THREE.BoxGeometry(w, h, d).translate(X(x), y, z), q = b.attributes.position as THREE.BufferAttribute, uv = b.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) turn ? uv.setXY(i, q.getX(i) * 0.5 + 0.2, q.getY(i) * 0.5 + q.getZ(i)) : uv.setXY(i, q.getY(i) * 0.5, q.getX(i) * 0.5 + q.getZ(i));
      L.add(m, b, undefined, c);
    };
    add(teak, LW / 2, LH / 2, -0.05, LW, LH, 0.05, 0x6e5a4c);
    add(teak, 0.09, LH / 2, 0, 0.18, LH, 0.1, TEAK); add(teak, LW - 0.09, LH / 2, 0, 0.18, LH, 0.1, TEAK);
    for (const y of rails) add(teak, LW / 2, y, 0.002, LW - 0.34, 0.18, 0.095, TEAK, true);
    panelGeo.forEach((p, i) => {
      const m = new THREE.Mesh(p, teak); m.position.set(X(LW / 2), (rails[i] + rails[i + 1]) / 2, -0.022); m.castShadow = true; m.receiveShadow = true; g.add(m);
    });
    // brass: straps on the rails, a line of studs on every member, edge plate
    for (const y of rails) { add(M.gold, LW / 2, y + 0.068, 0.052, LW - 0.02, 0.014, 0.012, 0xd9a544); add(M.gold, LW / 2, y - 0.068, 0.052, LW - 0.02, 0.014, 0.012, 0xd9a544); for (let x = 0.09; x < LW; x += (LW - 0.18) / 11) L.add(M.gold, stud, at(X(x), y, 0.048), BRASS); }
    for (let i = 0; i < rails.length - 1; i++) for (let k = 1; k < 7; k++) for (const x of [0.09, LW - 0.09]) L.add(M.gold, stud, at(X(x), rails[i] + ((rails[i + 1] - rails[i]) * k) / 7, 0.048, 0, 0.8), BRASS);
    add(M.gold, LW - 0.004, LH / 2, 0, 0.01, LH, 0.104, 0xb98a35);
    // ring handle on a lotus plate
    L.add(M.gold, lathe([[0.12, 0], [0.12, 0.01], [0.09, 0.022], [0.07, 0.02], [0.045, 0.05], [0, 0.06]], 24).rotateX(Math.PI / 2), at(X(LW - 0.34), 1.95, 0.03), BRASS);
    L.add(M.gold, new THREE.TorusGeometry(0.11, 0.014, 10, 36), at(X(LW - 0.34), 1.85, 0.085, 0, 1, 1, 1, 0.12), BRASS);
    // half of the CCT seal
    const R = 0.46, half = new THREE.CircleGeometry(R, 48, s < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), m = new THREE.Mesh(half, seal); m.position.set(X(LW), 3.18, 0.088); g.add(m);
    L.add(M.gold, new THREE.CylinderGeometry(R + 0.05, R + 0.07, 0.07, 48, 1, false, s < 0 ? Math.PI : 0, Math.PI).rotateX(Math.PI / 2), at(X(LW), 3.18, 0.05), 0xb98a35);
    L.add(M.gold, new THREE.TorusGeometry(R + 0.025, 0.03, 12, 48, Math.PI).rotateZ(s < 0 ? Math.PI / 2 : -Math.PI / 2), at(X(LW), 3.18, 0.085), BRASS);
    L.build(g);
    g.position.set(s * LW, 0.06, -0.36);
    root.add(g);
    return g;
  };
  
  const L = leaf(-1), R = leaf(1);
  // seen past the doors before the world behind is lit: nothing, only a hairline of light between the leaves
  const lamps = [kit.lamp(0, 0, 0, 0xffb060, 0, 1), kit.lamp(0, 0, 0, 0xffb060, 0, 1), kit.lamp(0, 0, 0, 0xff9a48, 0, 1)];
  [gatePoint(-3.75, 3.7, 2.3), gatePoint(3.75, 3.7, 2.3), gatePoint(0, 0.95, 2.6)].forEach((p, i) => Object.assign(lamps[i], { pos: p, base: i === 2 ? 9 : 17, dist: i === 2 ? 8 : 12 }));
  kit.root.add(root);

  return {
    root, flames, N, diyas: diyas.map((p) => gatePoint(p.x, p.y, p.z)),
    /** 0 = shut, 1 = standing open */
    swing(t: number) { L.rotation.y = t * 1.66; R.rotation.y = -t * 1.66; },
    flicker(time: number) { flames.children.forEach((f, i) => { if ((f as THREE.Mesh).isMesh) f.scale.y = 0.032 * (1 + 0.14 * Math.sin(time * 9 + i * 2.1) + 0.08 * Math.sin(time * 23 + i)); }); },
    /** once the visitor is through it is never seen again */
    remove() {
      lamps.forEach((l) => { l.base = 0; l.pos.y = -500; });
      kit.root.remove(root);
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      grain.dispose(); seal.map?.dispose();
    },
  };
}
export type Gate = ReturnType<typeof buildGate>;
