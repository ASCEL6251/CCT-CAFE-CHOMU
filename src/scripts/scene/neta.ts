// "Neta": the garment house on the arrival plaza. A two-storey Jaipur haveli front in gulabi lime plaster:
// three cusped arches, carved brackets under a stone chhajja, a jharokha with pierced screens, merlons and
// chhatris, with kurtas, lehengas and leheriya dupattas hung inside and out.
// Local space: the facade is the z = 0 plane facing +z, x runs along it, the shop is behind (z < 0).
import * as THREE from 'three';
import { surface, type loadAssets } from './assets';
import { Solid, archBand, at, bracket, column, cusped, dome, drape, folded, hole, kalash, kurta, lathe, lehenga, letters, pointed, rect, slab, swag, turban, windy } from './kit';
import { board, dhurrie, flowerPanel, frieze, jali, PAINT, plaster, sandstone, spandrel } from './fresco';
import { clothAtlas } from './fabric';
import { LETTERS } from '../../data/letters';

export interface SiteKit {
  root: THREE.Object3D;
  assets: Awaited<ReturnType<typeof loadAssets>>;
  low: boolean;
  /** seconds, shared by everything that moves in the wind */
  wind: { value: number };
  glow(x: number, y: number, z: number, color: number, size: number, twinkle?: boolean): void;
  lamp(x: number, y: number, z: number, color: number, intensity: number, dist: number): { pos: THREE.Vector3; base: number; dist: number };
  /** called with 0 (night) … 1 (day) */
  onDay(f: (t: number) => void): void;
}

/** where the shop stands on the plaza, turned toward the visitor coming in from the street */
export const NETA = { x: 7.7, z: 15.2, ry: -1.12 };
const cosR = Math.cos(NETA.ry), sinR = Math.sin(NETA.ry);
export const netaPoint = (x: number, y: number, z: number) => new THREE.Vector3(NETA.x + x * cosR + z * sinR, y, NETA.z - x * sinR + z * cosR);
export const NETA_FLOOR = 0.32;

/** Materials shared by all the Rajasthani buildings and props */
export function heritageMaterials(kit: SiteKit) {
  const X = kit.assets.textures;
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.45, vertexColors: true, ...p });
  const gold = std({ color: 0xffffff, metalness: 0.72, roughness: 0.34, envMapIntensity: 1.1, emissive: 0x7a4a12, emissiveIntensity: 0.5 });
  const atlas = clothAtlas(kit.low ? 768 : 1024);
  const glassGlow = new THREE.MeshBasicMaterial({ color: 0xffc277, toneMapped: true, vertexColors: true });
  const m = {
    plaster: std({ map: plaster(), roughness: 0.94 }),
    stone: std({ map: sandstone(), roughness: 0.9 }),
    wood: surface(X.old_wood_floor, 1, 1, { vertexColors: true, roughness: 0.72 }),
    gold,
    cloth: windy(std({ map: atlas, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.5 }), kit.wind),
    plain: std({ roughness: 0.8, side: THREE.DoubleSide }),
    jali: std({ map: jali(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }),
    frieze: std({ map: frieze(), roughness: 0.9 }),
    /** warm light seen through screens and upper windows: bright at night, dim by day */
    warm: glassGlow,
  };
  const night = new THREE.Color(1.15, 0.72, 0.36), dim = new THREE.Color(0.16, 0.1, 0.07);
  kit.onDay((t) => { gold.emissiveIntensity = THREE.MathUtils.lerp(0.62, 0.1, t); glassGlow.color.copy(night).lerp(dim, t); });
  return m;
}
export type HeritageMaterials = ReturnType<typeof heritageMaterials>;

const PINK = 0xd07a63, PINK_D = 0xb05c47, CREAM = 0xf7e8cf, EMERALD = 0x1d5a45, WOOD = 0x8a5a3a, BRASS = 0xf2c468;

export function buildNeta(kit: SiteKit, M: HeritageMaterials) {
  const g = new THREE.Group();
  g.position.set(NETA.x, 0, NETA.z);
  g.rotation.y = NETA.ry;
  kit.root.add(g);
  const S = new Solid();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const P = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, col: number, uv = 0.45, ry = 0, rx = 0, rz = 0) => S.add(mat, box, at(x, y, z, ry, sx, sy, sz, rx, rz), col, { uv });
  const glow = (x: number, y: number, z: number, c: number, s: number, tw = false) => { const p = netaPoint(x, y, z); kit.glow(p.x, p.y, p.z, c, s, tw); };
  const lamp = (x: number, y: number, z: number, c: number, i: number, d: number) => { const p = netaPoint(x, y, z); kit.lamp(p.x, p.y, p.z, c, i, d); };

  const F = NETA_FLOOR, HW = 4.3, D = 5.0;         // floor level, half width, depth
  const G1 = 3.42, U0 = 4.78, U1 = 7.0, TOP = 7.25; // storey heights
  const seg = kit.low ? 12 : 18;

  // ---------- plinth: a stone otla to stand on, two steps the width of the door ----------
  P(M.stone, 0, F / 2, -D / 2 + 0.72, HW * 2 + 0.5, F, D + 1.45, 0xe6b59a, 0.5);
  P(M.stone, 0, F - 0.03, 1.42, HW * 2 + 0.62, 0.07, 0.12, 0xf2d3b8, 0.5);
  P(M.stone, 0, 0.075, 1.75, 3.0, 0.15, 0.5, 0xe9bea2, 0.5);

  // ---------- ground storey: one slab of wall with three cusped openings ----------
  const door = { w: 1.9, h: 2.66 }, win = { w: 2.05, h: 2.2, x: 2.72, sill: F + 0.46 };
  const ground = rect(-HW, F, HW, G1);
  ground.holes.push(hole(cusped(door.w, door.h), 0, F), hole(cusped(win.w, win.h), -win.x, win.sill), hole(cusped(win.w, win.h), win.x, win.sill));
  S.add(M.plaster, slab(ground, 0.38), undefined, PINK, { uv: 0.4, ao: 1.3 });
  // painted field above each arch, in its own cream frame
  const spand = new THREE.MeshStandardMaterial({ map: spandrel(), roughness: 0.92, envMapIntensity: 0.4, vertexColors: true });
  const field = (cx: number, base: number, w: number, h: number) => {
    const fw = w + 0.5, y0 = h * 0.5, y1 = h + 0.16;
    const s = rect(-fw / 2, y0, fw / 2, y1);
    // the opening bites into the bottom edge of the field
    const arch = cusped(w + 0.16, h + 0.06, 9, 0.05).filter((p) => p.y > y0);
    const sh = new THREE.Shape([new THREE.Vector2(-fw / 2, y0), new THREE.Vector2(-arch[arch.length - 1].x, y0), ...arch, new THREE.Vector2(arch[arch.length - 1].x, y0), new THREE.Vector2(fw / 2, y0), new THREE.Vector2(fw / 2, y1), new THREE.Vector2(-fw / 2, y1)]);
    void s;
    const q = new THREE.ShapeGeometry(sh);
    const uv = q.attributes.uv as THREE.BufferAttribute, p = q.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / fw + 0.5, (p.getY(i) - y0) / (y1 - y0));
    S.add(spand, q, at(cx, base, 0.022), 0xffffff);
    S.add(M.plaster, archBand(w, h, 0.085, 0.09), at(cx, base, 0.075), CREAM, { uv: 0.6 });
    for (const sx of [-1, 1]) P(M.plaster, cx + sx * (fw / 2 + 0.03), base + y1 / 2, 0.03, 0.07, y1, 0.07, CREAM, 0.6);
    P(M.plaster, cx, base + y1 + 0.03, 0.035, fw + 0.14, 0.07, 0.08, CREAM, 0.6);
  };
  field(0, F, door.w, door.h);
  for (const s of [-1, 1]) field(s * win.x, win.sill, win.w, win.h);
  // below the windows: painted peacock dado and a projecting sill
  const panels = [flowerPanel(PAINT.cream, 3), flowerPanel('#ead2b0', 8)].map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.4, vertexColors: true }));
  for (const s of [-1, 1]) {
    P(M.stone, s * win.x, win.sill - 0.04, 0.08, win.w + 0.42, 0.08, 0.3, 0xf2d3b8, 0.5);
    P(M.plaster, s * win.x, F + 0.2, 0.02, win.w + 0.3, 0.3, 0.05, PINK_D, 0.6);
  }
  // attached baluster columns beside every opening
  const col = column(seg - 4);
  for (const x of [-HW + 0.16, -1.26, 1.26, HW - 0.16]) S.add(M.plaster, col, at(x, F, 0.1, 0, 0.23, G1 - F - 0.14, 0.23), CREAM, { uv: 0.6, ao: 0.9 });

  // ---------- chhajja: sloping stone eave on carved brackets ----------
  const frz = new THREE.PlaneGeometry(HW * 2 + 0.1, 0.26);
  { const uv = frz.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8); }
  S.add(M.frieze, frz, at(0, G1 - 0.02, 0.012), 0xffffff);
  const eave = (y: number, w: number, depth: number, z = 0, slope = 0.3) => {
    P(M.stone, 0, y, z + depth / 2, w, 0.07, depth / Math.cos(slope), 0xefc9ac, 0.5, 0, slope);
    P(M.stone, 0, y - Math.sin(slope) * depth * 0.5 - 0.02, z + depth, w, 0.1, 0.05, 0xf7dcc2, 0.5);
  };
  eave(G1 + 0.34, HW * 2 + 0.7, 0.95, 0.02);
  const brk = bracket(0.13, 0.5, 0.62);
  for (let i = 0; i <= 12; i++) S.add(M.plaster, brk, at(-HW + 0.12 + (i * (HW * 2 - 0.24)) / 12, G1 + 0.24, 0.02), i % 2 ? CREAM : 0xeed6b6, { uv: 0.6 });

  // ---------- upper storey ----------
  const up = rect(-HW, G1, HW, U1);
  const niche = { w: 0.86, h: 1.55, y: U0 + 0.28 };
  const nx = [-3.45, -2.2, 2.2, 3.45];
  for (const x of nx) up.holes.push(hole(cusped(niche.w, niche.h, 7, 0.1, 42), x, niche.y));
  S.add(M.plaster, slab(up, 0.34), undefined, PINK, { uv: 0.4 });
  for (const x of nx) {
    S.add(M.plaster, archBand(niche.w, niche.h, 0.07, 0.08, 7), at(x, niche.y, 0.06), CREAM, { uv: 0.6 });
    const scr = new THREE.PlaneGeometry(niche.w, niche.h * 0.5); // jali in the lower half, light behind
    const uv = scr.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.2, uv.getY(i) * 2.9);
    S.add(M.jali, scr, at(x, niche.y + niche.h * 0.25, -0.1), 0xffffff);
    S.add(M.warm, new THREE.PlaneGeometry(niche.w + 0.1, niche.h + 0.1), at(x, niche.y + niche.h / 2, -0.33), 0xffffff);
    P(M.stone, x, niche.y - 0.05, 0.07, niche.w + 0.3, 0.07, 0.22, 0xf2d3b8, 0.5);
    for (const s of [-1, 1]) P(M.wood, x + s * (niche.w / 2 + 0.2), niche.y + niche.h * 0.4, 0.06, 0.36, niche.h * 0.78, 0.04, EMERALD, 1.2, s * 0.24); // shutters, thrown open
  }
  // ledge between the storeys, cornice, frieze
  P(M.stone, 0, U0 - 0.02, 0.06, HW * 2 + 0.2, 0.1, 0.26, 0xf2d3b8, 0.5);
  const frz2 = frz.clone();
  S.add(M.frieze, frz2, at(0, U1 - 0.18, 0.014), 0xffffff);
  eave(U1 + 0.12, HW * 2 + 0.5, 0.55, 0.0, 0.26);
  const brk2 = bracket(0.1, 0.3, 0.36);
  for (let i = 0; i <= 14; i++) S.add(M.plaster, brk2, at(-HW + 0.1 + (i * (HW * 2 - 0.2)) / 14, U1 + 0.04, 0.02), CREAM, { uv: 0.6 });

  // ---------- jharokha over the door ----------
  {
    const w = 2.5, d = 0.85, y = U0 + 0.04, h = 1.75, cx = 0;
    for (let k = 0; k < 4; k++) P(M.stone, cx, y - 0.06 - k * 0.13, d / 2 - k * 0.075, w + 0.16 - k * 0.5, 0.13, d + 0.1 - k * 0.17, k % 2 ? 0xe9bea2 : 0xf5d8be, 0.6);
    // pierced railing on three sides, capped
    const rail = (len: number, m: THREE.Matrix4) => { const q = new THREE.PlaneGeometry(len, 0.5); const uv = q.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 3.6, uv.getY(i) * 1.8); S.add(M.jali, q, m, 0xffffff); };
    rail(w - 0.1, at(cx, y + 0.28, d - 0.02)); rail(d, at(cx - w / 2 + 0.06, y + 0.28, d / 2, Math.PI / 2)); rail(d, at(cx + w / 2 - 0.06, y + 0.28, d / 2, Math.PI / 2));
    P(M.stone, cx, y + 0.56, d, w + 0.06, 0.07, 0.12, 0xf7dcc2, 0.6); for (const s of [-1, 1]) P(M.stone, cx + s * (w / 2 - 0.04), y + 0.56, d / 2, 0.12, 0.07, d, 0xf7dcc2, 0.6);
    for (const x of [-w / 2 + 0.08, -w / 6, w / 6, w / 2 - 0.08]) S.add(M.plaster, col, at(cx + x, y + 0.02, d - 0.04, 0, 0.13, h - 0.02, 0.13), CREAM, { uv: 0.6 });
    // three small arches in front, one each side
    const aw = w / 3, top = rect(-w / 2, 0.98, w / 2, h);
    for (const k of [-1, 0, 1]) {
      const a = cusped(aw - 0.1, h - 0.16, 7, 0.1, 36).filter((p) => p.y > 0.98);
      const pts = [new THREE.Vector2(a[0].x, 0.98), ...a, new THREE.Vector2(a[a.length - 1].x, 0.98)];
      top.holes.push(new THREE.Path(pts.map((p) => new THREE.Vector2(p.x + k * aw, Math.max(p.y, 0.985))).reverse()));
    }
    S.add(M.plaster, slab(top, 0.07), at(cx, y, d), PINK, { uv: 0.5 });
    for (const s of [-1, 1]) P(M.plaster, cx + s * (w / 2 - 0.04), y + h - 0.16, d / 2, 0.07, 0.32, d, PINK, 0.5);
    S.add(M.warm, new THREE.PlaneGeometry(w - 0.1, h), at(cx, y + h / 2, 0.03), 0xffffff);
    P(M.stone, cx, y + h + 0.05, d / 2 + 0.1, w + 0.5, 0.06, d + 0.5, 0xefc9ac, 0.5, 0, 0.12);
    S.add(M.plaster, dome(seg + 4), at(cx, y + h + 0.1, d / 2 - 0.06, 0, 1.12, 0.72, 0.56), CREAM, { uv: 0.6 });
    for (const x of [-0.78, 0, 0.78]) S.add(M.gold, kalash(), at(cx + x, y + h + (x ? 0.66 : 1.0), d / 2 - 0.06, 0, x ? 0.5 : 0.72), BRASS);
    glow(cx, y + 1.25, d * 0.6, 0xffc27a, 1.5);
  }

  // ---------- roof line: merlons, corner chhatris ----------
  const merlon = slab(new THREE.Shape(pointed(0.36, 0.46)), 0.12);
  const merlonIn = slab(new THREE.Shape(pointed(0.2, 0.28)), 0.02);
  P(M.plaster, 0, TOP + 0.02, -0.1, HW * 2 + 0.1, 0.34, 0.2, PINK, 0.4);
  P(M.stone, 0, TOP + 0.2, -0.1, HW * 2 + 0.2, 0.06, 0.28, 0xf2d3b8, 0.5);
  for (let i = 0; i < 20; i++) {
    const x = -HW + 0.23 + i * ((HW * 2 - 0.46) / 19);
    if (Math.abs(x) < 0.8) continue;
    S.add(M.plaster, merlon, at(x, TOP + 0.22, -0.04), PINK, { uv: 0.6 });
    S.add(M.plaster, merlonIn, at(x, TOP + 0.28, -0.02), CREAM, { uv: 0.6 });
  }
  for (const sx of [-1, 1]) {
    P(M.plaster, sx * (HW - 0.1), TOP + 0.02, -D / 2, 0.2, 0.34, D, PINK, 0.4);
    for (let i = 0; i < 11; i++) S.add(M.plaster, merlon, at(sx * (HW + (sx > 0 ? 0 : 0)), TOP + 0.18, -0.4 - i * 0.43, (sx * Math.PI) / 2), PINK, { uv: 0.6 });
    // chhatri: four columns, flat eave, ribbed dome, kalash
    const cx = sx * (HW - 0.72), cz = -0.78, y = TOP + 0.2, r = 0.5;
    P(M.stone, cx, y + 0.04, cz, 1.36, 0.12, 1.36, 0xf2d3b8, 0.5);
    for (const a of [-1, 1]) for (const b of [-1, 1]) S.add(M.plaster, col, at(cx + a * r, y + 0.1, cz + b * r, 0, 0.13, 0.98, 0.13), CREAM, { uv: 0.6 });
    const lintel = rect(-0.56, 0.62, 0.56, 1.0);
    { const a = cusped(0.92, 0.94, 7, 0.1, 30).filter((p) => p.y > 0.62); lintel.holes.push(new THREE.Path([new THREE.Vector2(a[0].x, 0.625), ...a, new THREE.Vector2(a[a.length - 1].x, 0.625)].reverse())); }
    const lg = slab(lintel, 0.06);
    for (let k = 0; k < 4; k++) S.add(M.plaster, lg, at(0, 0, 0).premultiply(new THREE.Matrix4().makeTranslation(cx, y + 0.1, cz).multiply(at(0, 0, 0, (k * Math.PI) / 2)).multiply(at(0, 0, r + 0.03))), PINK, { uv: 0.6 });
    S.add(M.stone, lathe([[0, 0], [1.02, -0.1], [1.02, -0.05], [0.6, 0.08], [0, 0.1]], 8), at(cx, y + 1.14, cz, Math.PI / 8), 0xefc9ac, { uv: 0.6 });
    S.add(M.plaster, dome(seg), at(cx, y + 1.2, cz, 0, 0.62, 0.62, 0.62), CREAM, { uv: 0.6 });
    S.add(M.gold, kalash(), at(cx, y + 1.97, cz, 0, 0.72), BRASS);
    glow(cx, y + 0.8, cz, 0xffc27a, 1.1);
  }

  // ---------- side and back walls, with blind arches and painted panels on the sides ----------
  for (const sx of [-1, 1]) {
    P(M.plaster, sx * (HW - 0.1), (F + U1) / 2, -D / 2 - 0.1, 0.2, U1 - F, D - 0.2, PINK, 0.4);
    const face = new THREE.Matrix4().makeTranslation(sx * HW, 0, -D / 2 - 0.1).multiply(at(0, 0, 0, (sx * Math.PI) / 2));
    const on = (m: THREE.Matrix4) => m.premultiply(face);
    for (const x of [-1.45, 0, 1.45]) {
      S.add(M.plaster, archBand(1.0, 2.2, 0.08, 0.07), on(at(x, F + 0.45, 0.06)), CREAM, { uv: 0.6 });
      const fp = cusped(1.0, 2.2, 9, 0.1), q = new THREE.ShapeGeometry(new THREE.Shape(fp));
      const uv = q.attributes.uv as THREE.BufferAttribute, p = q.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.46 + 0.5, p.getY(i) / 2.2);
      S.add(panels[x === 0 ? 0 : 1], q, on(at(x, F + 0.45, 0.012)), 0xffffff);
      S.add(M.plaster, archBand(0.8, 1.4, 0.06, 0.06, 7), on(at(x, U0 + 0.3, 0.05)), CREAM, { uv: 0.6 });
      const scr = new THREE.ShapeGeometry(new THREE.Shape(cusped(0.8, 1.4, 7, 0.1, 30)));
      const su = scr.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * 3.4, su.getY(i) * 3.4);
      S.add(M.warm, scr.clone(), on(at(x, U0 + 0.3, 0.006)), 0xc8a894);
      S.add(M.jali, scr, on(at(x, U0 + 0.3, 0.02)), 0xffffff);
    }
    const sf = new THREE.PlaneGeometry(D - 0.1, 0.26), fu = sf.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < fu.count; i++) fu.setX(i, fu.getX(i) * 5);
    S.add(M.frieze, sf, on(at(0, G1 - 0.02, 0.012)), 0xffffff); S.add(M.frieze, sf.clone(), on(at(0, U1 - 0.18, 0.012)), 0xffffff);
    S.add(M.stone, box, on(at(0, U0 - 0.02, 0.05, 0, D, 0.1, 0.16)), 0xf2d3b8, { uv: 0.5 });
    S.add(M.stone, box, on(at(0, G1 + 0.3, 0.16, 0, D + 0.1, 0.07, 0.46, 0.3)), 0xefc9ac, { uv: 0.5 });
  }
  P(M.plaster, 0, (F + U1) / 2, -D - 0.1, HW * 2, U1 - F, 0.2, PINK_D, 0.4);
  P(M.plaster, 0, U1 + 0.05, -D / 2, HW * 2 - 0.1, 0.1, D, 0xd9b89c, 0.4);   // roof terrace
  P(M.plaster, 0, G1 + 0.02, -D / 2, HW * 2 - 0.3, 0.12, D - 0.4, 0xf1dfc4, 0.4); // ceiling
  for (let i = 0; i < 9; i++) P(M.wood, -3.8 + i * 0.95, G1 - 0.1, -D / 2, 0.12, 0.14, D - 0.4, 0x7a4c30, 0.8);

  // ---------- name board: dark green enamel in a carved frame, raised brass letters ----------
  {
    const w = 5.1, h = 0.98, y = G1 + 0.36 + h / 2, z = 1.06, tilt = 0.07;
    const B = new THREE.Matrix4().makeTranslation(0, y, z).multiply(at(0, 0, 0, 0, 1, 1, 1, tilt));
    const on = (m: THREE.Matrix4) => m.premultiply(B);
    const enamel = new THREE.MeshStandardMaterial({ map: board(w, h, '#0f3b2c'), roughness: 0.82, envMapIntensity: 0.4, vertexColors: true, emissive: 0x0d2a1e, emissiveIntensity: 0.5 });
    S.add(enamel, new THREE.PlaneGeometry(w, h), on(at(0, 0, 0.031)), 0xffffff);
    S.add(M.wood, box, on(at(0, 0, 0, 0, w + 0.1, h + 0.1, 0.06)), 0x6a3f26, { uv: 1.2 });
    for (const s of [-1, 1]) { S.add(M.gold, box, on(at(0, s * (h / 2 + 0.035), 0.03, 0, w + 0.2, 0.07, 0.1)), BRASS); S.add(M.gold, box, on(at(s * (w / 2 + 0.035), 0, 0.03, 0, 0.07, h + 0.14, 0.1)), BRASS); }
    // crest over the board
    S.add(M.gold, slab(new THREE.Shape(cusped(1.3, 0.26, 7, 0.1, 30)), 0.05), on(at(0, h / 2 + 0.06, 0.05)), BRASS);
    S.add(M.gold, letters(LETTERS.neta, 1.72, 0.05, 0.007), on(at(0.62, -0.14, 0.035)), 0xffd98c);
    S.add(M.gold, letters(LETTERS.netaHi, 1.02, 0.05, 0.006), on(at(-1.16, -0.14, 0.035)), 0xffd98c);
    S.add(M.gold, letters(LETTERS.garments, 1.5, 0.025, 0.002, 3), on(at(0, -0.37, 0.035)), 0xfff0cf);
    for (const x of [-2.1, 0, 2.1]) P(M.gold, x, y - 0.1, z - 0.4, 0.03, 0.03, 0.8, BRASS, 1);
    for (const s of [-1, 1]) {                                        // gooseneck lamps over the board
      S.add(M.gold, box, at(s * 1.5, y + h / 2 + 0.28, z + 0.25, 0, 0.025, 0.025, 0.6), BRASS);
      S.add(M.gold, lathe([[0.02, 0.1], [0.05, 0.08], [0.13, 0], [0.125, 0]], 12), at(s * 1.5, y + h / 2 + 0.18, z + 0.55), BRASS);
      glow(s * 1.5, y + h / 2 + 0.14, z + 0.56, 0xffdc9c, 0.32);
    }
    lamp(0, y + 1.1, z + 2.3, 0xffd39a, 2, 6);
  }

  // ---------- doors: emerald leaves with brass studs, folded back into the shop ----------
  for (const s of [-1, 1]) {
    const hx = s * (door.w / 2 - 0.02), a = s * 1.42;
    const leaf = new THREE.Matrix4().makeTranslation(hx, F, -0.36).multiply(at(0, 0, 0, a));
    const on = (m: THREE.Matrix4) => m.premultiply(leaf);
    S.add(M.wood, box, on(at(-s * 0.44, 1.15, 0, 0, 0.88, 2.3, 0.05)), EMERALD, { uv: 1.1 });
    for (const y of [0.18, 0.82, 1.46, 2.14]) S.add(M.gold, box, on(at(-s * 0.44, y, s * 0.032, 0, 0.84, 0.05, 0.012)), BRASS);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) S.add(M.gold, box, on(at(-s * (0.12 + i * 0.21), 0.34 + j * 0.5 + (j > 2 ? 0.12 : 0), s * 0.036, 0.78, 0.035, 0.035, 0.02)), BRASS);
  }

  // ---------- inside: shelves of folded cloth, a white gaddi, rails of kurtas and lehengas ----------
  P(M.wood, 0, F + 0.012, -D / 2, HW * 2 - 0.4, 0.025, D - 0.4, 0xa8754e, 0.35);
  P(M.plaster, 0, (F + G1) / 2, -D + 0.02, HW * 2 - 0.4, G1 - F, 0.04, 0xf3dfbf, 0.4);
  for (const s of [-1, 1]) P(M.plaster, s * (HW - 0.22), (F + G1) / 2, -D / 2 - 0.1, 0.04, G1 - F, D - 0.4, 0xf3dfbf, 0.4);
  const rug = new THREE.MeshStandardMaterial({ map: dhurrie(), roughness: 0.96, vertexColors: true });
  S.add(rug, new THREE.PlaneGeometry(2.9, 1.8).rotateX(-Math.PI / 2), at(0, F + 0.03, -1.6), 0xffffff);
  let pick = 0;
  const ORDER = [0, 11, 4, 7, 2, 1, 13, 8, 3, 6, 9, 10, 15, 5, 14, 12, 1, 4, 2, 10, 7, 0, 8, 13, 9];
  const next = () => ORDER[(pick++ * 4 + Math.floor(pick / 9)) % ORDER.length];
  {
    const z = -D + 0.28, w = 7.4, y0 = F + 0.32, rows = 5, rh = 0.47;
    for (let i = 0; i <= 6; i++) P(M.wood, -w / 2 + (i * w) / 6, y0 + (rows * rh) / 2, z, 0.05, rows * rh + 0.04, 0.42, WOOD, 0.9);
    P(M.wood, 0, F + 0.16, z, w, 0.32, 0.44, 0x6d4429, 0.9);
    P(M.wood, 0, y0 + rows * rh + 0.06, z + 0.02, w + 0.14, 0.12, 0.5, 0x6d4429, 0.9);
    for (let r = 0; r < rows; r++) {
      const y = y0 + r * rh;
      P(M.wood, 0, y, z, w, 0.03, 0.42, WOOD, 0.9);
      for (let b = 0; b < 6; b++) for (const dx of [-0.29, 0.29]) {
        const n = 4 + ((r * 5 + b * 3 + (dx > 0 ? 1 : 0)) % 3), h = 0.36 / 5.2;
        for (let k = 0; k < n; k++) S.add(M.cloth, folded(next(), 0.5 - (k % 2) * 0.02, h * 0.94, 0.34), at(-w / 2 + (b + 0.5) * (w / 6) + dx, y + 0.02 + (k + 0.5) * h, z + 0.02 + (k % 3) * 0.008), k % 2 ? 0xffffff : 0xf0ece4);
      }
    }
    // gaddi: white mattress, bolsters, cloth thrown open for a customer
    P(M.plain, -0.2, F + 0.14, z + 1.05, 4.6, 0.24, 1.3, 0xf4efe4);
    for (const x of [-1.75, -0.2, 1.35]) S.add(M.cloth, folded(x < 0 ? 3 : 15, 0.95, 0.26, 0.28), at(x, F + 0.4, z + 0.58), 0xffffff);
    const open = drape(0, 1.0, 1.15, 3, 0.006, 0); open.rotateX(-Math.PI / 2 + 0.004);
    S.add(M.cloth, open, at(-0.9, F + 0.285, z + 0.62, 0.2), 0xffffff);
    const open2 = drape(6, 0.9, 1.1, 3, 0.006, 0); open2.rotateX(-Math.PI / 2 + 0.004);
    S.add(M.cloth, open2, at(0.55, F + 0.29, z + 0.66, -0.25), 0xffffff);
    for (let k = 0; k < 5; k++) S.add(M.cloth, folded(next(), 0.46, 0.06, 0.34), at(1.5, F + 0.3 + k * 0.062, z + 1.15, 0.1), 0xffffff);
  }
  const rod = lathe([[0.016, 0], [0.016, 1]], 8);
  const hanger = (m: THREE.Matrix4) => { S.add(M.gold, box, m.clone().multiply(at(0, 0.09, 0, 0, 0.012, 0.16, 0.012)), BRASS); };
  for (const s of [-1, 1]) {
    S.add(M.gold, rod, at(s * 3.5, 2.42, -0.75, 0, 1, 3.2, 1, -Math.PI / 2), BRASS);
    for (let i = 0; i < 13; i++) {
      const m = at(s * 3.5 + ((i * 37) % 5) * 0.012, 2.25, -0.9 - i * 0.235, ((i * 53) % 7) * 0.05 - 0.15);
      if (s > 0 && i % 4 === 2) S.add(M.cloth, lehenga(next(), 1.0, 0.34, 0.01, 30), m, 0xffffff);
      else S.add(M.cloth, kurta(next(), 1.0 + (i % 3) * 0.08, 0.28, 0.012), m, 0xffffff);
      hanger(m);
    }
  }

  // ---------- window displays: a bridal lehenga and a brocade achkan on dress forms ----------
  const form = (x: number, z: number, lady: boolean) => {
    P(M.wood, x, win.sill + 0.0, z, 1.5, 0.12, 0.8, 0x6d4429, 0.9);
    const y = win.sill + 0.06;
    S.add(M.gold, lathe([[0.2, 0], [0.2, 0.02], [0.03, 0.05], [0.02, 0.06], [0.02, 1.0]], 14), at(x, y, z), BRASS);
    const bust = lathe(lady ? [[0.0, 0], [0.12, 0], [0.105, 0.08], [0.135, 0.22], [0.15, 0.3], [0.13, 0.4], [0.06, 0.47], [0.045, 0.53], [0.045, 0.56], [0, 0.57]] : [[0, 0], [0.14, 0], [0.13, 0.1], [0.17, 0.3], [0.18, 0.38], [0.12, 0.47], [0.055, 0.52], [0.05, 0.6], [0, 0.61]], 18);
    S.add(M.plain, bust, at(x, y + 0.86, z, 0, 1, 1, 0.74), 0xe9d8bd);
    S.add(M.gold, lathe([[0, 0.05], [0.03, 0.04], [0.05, 0]], 12), at(x, y + (lady ? 1.43 : 1.47), z), BRASS);
    if (lady) {
      S.add(M.cloth, lehenga(0, 0.9, 0.52, 0.006, 66), at(x, y + 0.94, z), 0xffffff);
      S.add(M.cloth, kurta(3, 0.34, 0.15, 0).scale(0.78, 1, 0.95), at(x, y + 1.33, z), 0xffffff);
      const od = drape(4, 0.5, 1.15, 5, 0.03, 0.01);
      S.add(M.cloth, od, at(x - 0.17, y + 1.36, z + 0.1, 0.5, 1, 1, 1, 0.1, 0.13), 0xffffff);
    } else {
      S.add(M.cloth, kurta(3, 1.02, 0.25, 0), at(x, y + 1.33, z), 0xffffff);
      S.add(M.cloth, drape(1, 0.2, 1.1, 2, 0.03, 0.006), at(x + 0.17, y + 1.36, z + 0.11, 0, 1, 1, 1, 0.04), 0xffffff);
      S.add(M.cloth, turban(1, 0.12), at(x, y + 1.6, z), 0xffffff);
      for (let b = 0; b < 6; b++) S.add(M.gold, box, at(x, y + 1.22 - b * 0.08, z + 0.1, 0.78, 0.016, 0.016, 0.016), BRASS);
    }
  };
  form(-win.x, -0.95, true);
  form(win.x, -0.95, false);
  for (const s of [-1, 1]) {                                          // turbans and folded saris at the foot of the window
    for (let k = 0; k < 2; k++) S.add(M.cloth, turban([4, 6, 13, 14][k + (s > 0 ? 2 : 0)], 0.125), at(s * win.x - 0.62 + k * 1.24, win.sill + 0.1, -0.58), 0xffffff);
  }

  // ---------- cloth on the facade ----------
  // saris let down from the parapet either side of the jharokha, swags between them
  const hang = (x: number, y: number, z: number, cell: number, w: number, len: number, pleats = 4, sway = 0.16) => {
    S.add(M.gold, rod, at(x - w / 2 - 0.06, y, z, 0, 1, w + 0.12, 1, 0, -Math.PI / 2), BRASS);
    S.add(M.cloth, drape(cell, w, len, pleats, 0.035, sway), at(x, y, z), 0xffffff);
  };
  hang(-1.62, U1 - 0.34, 0.28, 0, 0.42, 1.7); hang(1.62, U1 - 0.34, 0.28, 4, 0.42, 1.7);
  hang(-HW + 0.28, U1 - 0.34, 0.28, 6, 0.44, 1.85); hang(HW - 0.28, U1 - 0.34, 0.28, 1, 0.44, 1.85);
  // dupattas on the piers under the chhajja
  hang(-HW + 0.22, G1 - 0.28, 0.3, 14, 0.4, 2.1, 4, 0.12); hang(HW - 0.22, G1 - 0.28, 0.3, 13, 0.4, 2.1, 4, 0.12);
  for (const [x, cell] of [[-1.3, 1], [1.3, 7]] as const) {           // a kurta on a brass hook each side of the door
    const m = at(x, 2.5, 0.36, x < 0 ? 0.12 : -0.12);
    S.add(M.cloth, kurta(cell, 1.12, 0.29, 0.05), m, 0xffffff); hanger(m);
    S.add(M.gold, box, at(x, 2.66, 0.2, 0, 0.02, 0.02, 0.34), BRASS);
  }
  S.add(M.cloth, swag(4, 2.6, 0.46, 0.3), at(0, G1 + 0.1, 0.9), 0xffffff);
  for (const s of [-1, 1]) S.add(M.cloth, swag(s < 0 ? 1 : 0, 2.5, 0.44, 0.28), at(s * 2.72, G1 + 0.1, 0.9), 0xffffff);
  // a brass rail of lehengas and kurtas out on the paving, at the cafe end
  {
    const R = new THREE.Matrix4().makeTranslation(-HW - 1.25, 0, 0.75).multiply(at(0, 0, 0, 0.5));
    const on = (m: THREE.Matrix4) => m.premultiply(R);
    for (const s of [-1, 1]) { S.add(M.gold, rod, on(at(s * 0.95, 0.04, 0, 0, 1.4, 1.74, 1.4)), BRASS); S.add(M.gold, box, on(at(s * 0.95, 0.03, 0, 0, 0.05, 0.04, 0.6)), BRASS); }
    S.add(M.gold, rod, on(at(-1.0, 1.78, 0, 0, 1.2, 2.0, 1.2, 0, -Math.PI / 2)), BRASS);
    [2, 6, 10, 9, 5, 12, 8].forEach((cell, i) => {
      const m = on(at(-0.78 + i * 0.26, 1.6, 0, 1.15 + (i % 3) * 0.14));
      S.add(M.cloth, i % 3 === 1 ? lehenga(cell, 1.15, 0.4, 0.05, 34) : kurta(cell, 1.12, 0.3, 0.05), m, 0xffffff);
      hanger(m);
    });
  }

  // ---------- brass on the otla: urns, lamps in the arches ----------
  const urn = lathe([[0, 0], [0.13, 0], [0.14, 0.03], [0.09, 0.07], [0.2, 0.2], [0.23, 0.32], [0.19, 0.43], [0.1, 0.5], [0.09, 0.56], [0.15, 0.61], [0.14, 0.62]], 20);
  for (const s of [-1, 1]) S.add(M.gold, urn, at(s * (HW - 0.3), F, 1.0), 0xd79a4a);
  const lantern = lathe([[0.01, 0.42], [0.05, 0.38], [0.13, 0.32], [0.15, 0.29], [0.12, 0.27], [0.12, 0.06], [0.15, 0.04], [0.06, 0], [0.02, -0.06]], 8);
  for (const [x, y, z] of [[0, 2.3, 0.35], [-2.72, 2.62, -0.7], [2.72, 2.62, -0.7], [-1.5, 2.6, -2.6], [1.5, 2.6, -2.6]] as const) {
    S.add(M.gold, lantern, at(x, y, z), BRASS);
    S.add(M.gold, box, at(x, (y + 0.42 + G1) / 2, z, 0, 0.012, G1 - y - 0.42, 0.012), BRASS);
    S.add(M.warm, lathe([[0.085, 0.07], [0.085, 0.26]], 8), at(x, y, z), 0xffffff);
    glow(x, y + 0.16, z, 0xffca84, 1.35);
  }
  lamp(0, 2.5, -2.2, 0xffc98c, 13, 8);
  lamp(0, 2.3, 3.3, 0xffcf9a, 9, 8);

  const meshes = S.build(g);
  for (const m of meshes) if (m.material === M.warm) m.renderOrder = -1;
  return { group: g };
}
