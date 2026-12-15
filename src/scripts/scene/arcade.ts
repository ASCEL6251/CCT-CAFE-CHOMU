// The haveli look for the cafe's other buildings: cusped arcades for the dining hall, the kitchen and the
// pavilion, painted boundary walls with merlons, a chhatri and charpais on the lawn, gaddi seating on the roof.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { archBand, at, Batch, bracket, column, cusped, dome, folded, hole, kalash, lathe, pointed, rect, slab, Solid } from './kit';
import { dhurrie, flowerPanel, PAINT, spandrel } from './fresco';
import type { HeritageMaterials, SiteKit } from './neta';

const PINK = 0xd07a63, CREAM = 0xf7e8cf, SAND = 0xf2d3b8, EAVE = 0xefc9ac, BRASS = 0xf2c468;
const box = new THREE.BoxGeometry(1, 1, 1);
const frame = (x: number, y: number, z: number, ry: number) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(at(0, 0, 0, ry));
const bandUV = (w: number, h: number, rep: number) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * rep); return g; };

export function buildArcades(kit: SiteKit, M: HeritageMaterials, p: { gateZ: number; pavZ: number; deckY: number }) {
  const low = kit.low;
  const spand = new THREE.MeshStandardMaterial({ map: spandrel(), roughness: 0.92, envMapIntensity: 0.4, vertexColors: true });
  const col = column(low ? 8 : 12), brk = bracket(0.11, 0.34, 0.42), merlon = slab(new THREE.Shape(pointed(0.34, 0.42)), 0.1);

  /** A run of cusped arches in front of a building: local x along it, facing +z, feet at y = 0 */
  const arcade = (m: THREE.Matrix4, o: { bays: { x: number; w: number; h: number }[]; x0: number; x1: number; h: number; parapet?: boolean; sill?: (x: number) => number; eave?: number }) => {
    const S = new Solid(), on = (k: THREE.Matrix4) => k.premultiply(m), L = o.x1 - o.x0, cx = (o.x0 + o.x1) / 2, n = low ? 36 : 60;
    const wall = rect(o.x0, 0, o.x1, o.h);
    for (const b of o.bays) wall.holes.push(hole(cusped(b.w, b.h, 9, 0.1, n), b.x, 0.001));
    S.add(M.plaster, slab(wall, 0.24), on(at()), PINK, { uv: 0.4, ao: 1.2 });
    for (const b of o.bays) {
      S.add(M.plaster, archBand(b.w, b.h, 0.08, 0.07, 9), on(at(b.x, 0, 0.06)), CREAM, { uv: 0.6 });
      const fw = b.w + 0.42, y0 = b.h * 0.5, y1 = b.h + 0.14, a = cusped(b.w + 0.16, b.h + 0.06, 9, 0.05, n).filter((q) => q.y > y0), e = a[a.length - 1].x;
      const g = new THREE.ShapeGeometry(new THREE.Shape([[-fw / 2, y0], [-e, y0], ...a.map((q) => [q.x, q.y]), [e, y0], [fw / 2, y0], [fw / 2, y1], [-fw / 2, y1]].map(([x, y]) => new THREE.Vector2(x, y))));
      const uv = g.attributes.uv as THREE.BufferAttribute, ps = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / fw + 0.5, (ps.getY(i) - y0) / (y1 - y0));
      S.add(spand, g, on(at(b.x, 0, 0.015)), 0xffffff);
      for (const s of [-1, 1]) S.add(M.plaster, col, on(at(b.x + s * (b.w / 2 + 0.14), 0, 0.09, 0, 0.19, b.h * 0.62, 0.19)), CREAM, { uv: 0.6, ao: 0.8 });
      const sill = o.sill?.(b.x) ?? 0;
      if (sill) { // a low painted wall closes the bay
        S.add(M.plaster, box, on(at(b.x, sill / 2, -0.1, 0, b.w, sill, 0.16)), CREAM, { uv: 0.4, ao: 0.6 });
        S.add(M.frieze, bandUV(b.w, 0.24, b.w), on(at(b.x, sill - 0.2, -0.015)), 0xffffff);
        S.add(M.stone, box, on(at(b.x, sill + 0.03, -0.02, 0, b.w, 0.06, 0.36)), SAND, { uv: 0.5 });
      }
    }
    S.add(M.frieze, bandUV(L, 0.24, L), on(at(cx, o.h - 0.14, 0.012)), 0xffffff);
    const d = o.eave ?? 0.7;
    S.add(M.stone, box, on(at(cx, o.h + 0.16, d / 2, 0, L + 0.5, 0.06, d, 0.28)), EAVE, { uv: 0.5 });
    const nb = Math.round(L / 0.75);
    for (let i = 0; i <= nb; i++) S.add(M.plaster, brk, on(at(o.x0 + 0.1 + (i * (L - 0.2)) / nb, o.h + 0.12, 0.01)), CREAM, { uv: 0.6 });
    if (o.parapet !== false) {
      S.add(M.plaster, box, on(at(cx, o.h + 0.36, -0.12, 0, L, 0.4, 0.18)), PINK, { uv: 0.4 });
      S.add(M.stone, box, on(at(cx, o.h + 0.58, -0.12, 0, L + 0.08, 0.05, 0.26)), SAND, { uv: 0.5 });
      const nm = Math.round(L / 0.44);
      for (let i = 0; i < nm; i++) S.add(M.plaster, merlon, on(at(o.x0 + (i + 0.5) * (L / nm), o.h + 0.6, -0.07)), i % 2 ? PINK : CREAM, { uv: 0.6 });
    }
    S.build(kit.root);
  };
  // dining hall: three wide arches toward the walk; the kitchen next to it: pass and door
  arcade(frame(-5.12, 0.02, -18, Math.PI / 2), { x0: -4.75, x1: 4.75, h: 3.5, bays: [-3.05, 0, 3.05].map((x) => ({ x, w: x ? 2.55 : 2.85, h: 3.02 })) });
  arcade(frame(-5.06, 0.02, -9.6, Math.PI / 2), { x0: -2.65, x1: 2.65, h: 3.3, parapet: false, bays: [{ x: -0.62, w: 3.6, h: 2.55 }, { x: 1.95, w: 1.05, h: 2.3 }], sill: (x) => (x < 0 ? 1.08 : 0) });
  // pavilion, ground floor: four arches either side of the white stair
  for (const s of [-1, 1]) arcade(frame(s * 5.95, 0.02, p.pavZ + 4.12, 0), { x0: -4.3, x1: 4.3, h: 2.82, parapet: false, eave: 0.5, bays: [-3.2, -1.07, 1.07, 3.2].map((x) => ({ x, w: 1.72, h: 2.35 })) });

  // ---------- boundary walls: one painted bay, repeated ----------
  {
    const W = 3, H = 2.75, S = new Solid(), g = new THREE.Group();
    S.add(M.plaster, box, at(0, H / 2, -0.06, 0, W, H, 0.12), PINK, { uv: 0.4, ao: 1.5 });
    S.add(M.plaster, archBand(1.7, 2.0, 0.08, 0.06), at(0, 0.28, 0.05), CREAM, { uv: 0.6 });
    S.add(M.plaster, box, at(0, 0.14, 0.02, 0, W, 0.28, 0.08), 0xb05c47, { uv: 0.4 });
    for (const s of [-1, 1]) S.add(M.plaster, box, at(s * (W / 2 - 0.1), H / 2, 0.02, 0, 0.2, H, 0.08), 0xe2a08a, { uv: 0.6, ao: 1.5 });
    S.add(M.frieze, bandUV(W, 0.24, 3), at(0, H - 0.2, 0.065), 0xffffff);
    S.add(M.stone, box, at(0, H + 0.03, 0.02, 0, W, 0.07, 0.34), SAND, { uv: 0.5 });
    for (let i = 0; i < 6; i++) S.add(M.plaster, merlon, at(-W / 2 + 0.25 + i * 0.5, H + 0.06, 0.04), i % 2 ? PINK : CREAM, { uv: 0.6 });
    const bay = S.build(g).map((x) => ({ b: new Batch(x.geometry, x.material as THREE.Material) }));
    const niche = (map: THREE.Texture, k = 1) => {
      const q = new THREE.ShapeGeometry(new THREE.Shape(cusped(1.7, 2.0, 9, 0.1, 40))), uv = q.attributes.uv as THREE.BufferAttribute, ps = q.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) / 1.7) * k + 0.5, ps.getY(i) / 2.0);
      return new Batch(q, new THREE.MeshStandardMaterial({ map, roughness: 0.92, envMapIntensity: 0.4 }));
    };
    const art = [niche(flowerPanel(PAINT.cream, 5), 0.96), niche(flowerPanel('#ead2b0', 12), 0.96)];
    let n = 0;
    const run = (x: number, z: number, ry: number, count: number) => {
      const dx = Math.cos(ry), dz = -Math.sin(ry), sx = Math.sin(ry), sz = Math.cos(ry);
      for (let i = 0; i < count; i++) {
        const px = x + dx * (i + 0.5) * W, pz = z + dz * (i + 0.5) * W;
        for (const b of bay) b.b.add(px, 0, pz, 1, 1, 1, ry);
        art[n++ % 2].add(px + sx * 0.012, 0.28, pz + sz * 0.012, 1, 1, 1, ry);
      }
    };
    run(-13.24, 4, Math.PI / 2, 16);                // garden, left (faces the walk)
    run(12.94, -43.9, -Math.PI / 2, 16);            // garden, right
    run(-13.2, p.gateZ - 0.6, Math.PI / 2, 13);     // lawn, left
    run(12.9, p.gateZ - 39.6, -Math.PI / 2, 13);    // lawn, right
    for (const [z, ry, s] of [[p.gateZ + 0.02, 0, 1], [p.gateZ - 0.42, Math.PI, -1]] as const) { run(s > 0 ? -11.5 : 11.5, z, ry, 3); run(s > 0 ? 2.5 : -2.5, z, ry, 3); }
    for (const b of bay) b.b.build(kit.root);
    for (const a of art) a.build(kit.root);
    // the cafe's own wall paintings, from its photos, on the lawn wall behind the bullock cart
    const loader = new THREE.TextureLoader();
    const mural = (src: string, x: number, z: number, w: number, h: number, ry: number) => {
      const t = loader.load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const S2 = new Solid(), m = frame(x, 0, z, ry), on = (k: THREE.Matrix4) => k.premultiply(m);
      S2.add(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, envMapIntensity: 0.4, vertexColors: true }), new THREE.PlaneGeometry(w, h), on(at(0, 0.42 + h / 2, 0.12)), 0xffffff);
      for (const s of [-1, 1]) { S2.add(M.stone, box, on(at(s * (w / 2 + 0.06), 0.42 + h / 2, 0.1, 0, 0.14, h + 0.26, 0.14)), SAND, { uv: 0.5 }); S2.add(M.stone, box, on(at(0, 0.42 + h / 2 + s * (h / 2 + 0.06), 0.1, 0, w + 0.26, 0.14, 0.14)), SAND, { uv: 0.5 }); }
      S2.build(kit.root);
    };
    mural('/media/cafe/shiva-wall.webp', -13.16, -66.1, 2.9, 2.17, Math.PI / 2);
  }

  // ---------- chhatri on the lawn ----------
  {
    const S = new Solid(), m = frame(8.2, 0, -51.5, 0.3), on = (k: THREE.Matrix4) => k.premultiply(m), r = 1.35;
    S.add(M.stone, lathe([[0, 0.42], [r + 0.42, 0.42], [r + 0.42, 0.3], [r + 0.5, 0.28], [r + 0.5, 0.14], [r + 0.75, 0.13], [r + 0.75, 0]].reverse() as [number, number][], 8), on(at(0, 0, 0, Math.PI / 8)), SAND, { uv: 0.5 });
    const lintel = rect(-0.62, 1.55, 0.62, 2.25), a = cusped(0.98, 2.1, 9, 0.1, 36).filter((q) => q.y > 1.55);
    lintel.holes.push(new THREE.Path([new THREE.Vector2(a[0].x, 1.555), ...a, new THREE.Vector2(a[a.length - 1].x, 1.555)].reverse()));
    const lg = slab(lintel, 0.09);
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2, t2 = t + Math.PI / 8;
      S.add(M.plaster, col, on(at(Math.sin(t2) * r, 0.42, Math.cos(t2) * r, 0, 0.2, 2.2, 0.2)), CREAM, { uv: 0.6 });
      S.add(M.plaster, lg, on(frame(Math.sin(t) * r * 0.94, 0.42, Math.cos(t) * r * 0.94, t)), PINK, { uv: 0.6 });
      S.add(M.gold, kalash(8), on(at(Math.sin(t2) * (r + 0.36), 2.72, Math.cos(t2) * (r + 0.36), 0, 0.34)), BRASS);
    }
    S.add(M.stone, lathe([[0, 0.02], [r + 0.55, -0.16], [r + 0.55, -0.1], [r, 0.1], [0, 0.14]], 8), on(at(0, 2.76, 0, Math.PI / 8)), EAVE, { uv: 0.5 });
    S.add(M.plaster, lathe([[r * 0.86, 0], [r * 0.86, 0.22], [0, 0.22]], 24), on(at(0, 2.86, 0)), CREAM, { uv: 0.6 });
    S.add(M.plaster, dome(low ? 18 : 30), on(at(0, 3.04, 0, 0, 1.12, 1.15, 1.12)), CREAM, { uv: 0.5 });
    S.add(M.gold, kalash(12), on(at(0, 4.46, 0, 0, 1.3)), BRASS);
    S.add(M.plain, box, on(at(0, 0.5, 0, 0.4, 1.3, 0.16, 1.1)), 0xf4efe4);
    for (const s of [-1, 1]) S.add(M.cloth, folded(s > 0 ? 3 : 15, 0.8, 0.22, 0.24), on(at(s * 0.02, 0.69, s * 0.42, 0.4)), 0xffffff);
    S.build(kit.root);
    kit.glow(8.2, 2.35, -51.5, 0xffca84, 2.4);
    kit.lamp(8.2, 2.2, -51.5, 0xffc07a, 12, 8);
  }

  // ---------- charpais: woven cots with bolsters, out on the grass ----------
  {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    g.fillStyle = '#e8d9b5'; g.fillRect(0, 0, 128, 128);
    for (let i = -8; i < 16; i++) { g.strokeStyle = i % 4 === 0 ? '#a82e2c' : i % 4 === 2 ? '#1f4e8c' : '#cdb98c'; g.lineWidth = 5; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i * 16, 128); g.lineTo(i * 16 + 128, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.5);
    const weave = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true });
    const S = new Solid(), leg = lathe([[0.05, 0], [0.035, 0.06], [0.055, 0.14], [0.035, 0.2], [0.06, 0.3], [0.045, 0.42], [0, 0.5]], 10);
    const cot = (x: number, z: number, ry: number, y: number, cell: number) => {
      const m = frame(x, y, z, ry), on = (k: THREE.Matrix4) => k.premultiply(m);
      for (const a of [-1, 1]) for (const b of [-1, 1]) S.add(M.wood, leg, on(at(a * 0.9, 0, b * 0.42)), 0xa5522a, { uv: 2 });
      for (const b of [-1, 1]) S.add(M.wood, box, on(at(0, 0.38, b * 0.42, 0, 1.8, 0.06, 0.06)), 0xa5522a, { uv: 2 });
      for (const a of [-1, 1]) S.add(M.wood, box, on(at(a * 0.9, 0.38, 0, 0, 0.06, 0.06, 0.84)), 0xa5522a, { uv: 2 });
      S.add(weave, new THREE.PlaneGeometry(1.76, 0.8).rotateX(-Math.PI / 2), on(at(0, 0.4, 0)), 0xffffff);
      S.add(M.cloth, folded(cell, 0.74, 0.2, 0.22), on(at(-0.72, 0.5, 0, Math.PI / 2)), 0xffffff);
    };
    cot(-5.2, -52.4, 0.5, 0, 3); cot(-7.6, -50.8, -0.25, 0, 11); cot(5.4, -56.6, -0.5, 0, 1); cot(-4.4, -69.2, 0.2, 0, 14); cot(4.6, -68.6, -0.3, 0, 15);
    const mattress = new RoundedBoxGeometry(2.6, 0.19, 0.68, 3, 0.07).translate(0, 0.1, 0), piping = new RoundedBoxGeometry(2.625, 0.03, 0.705, 2, 0.015).translate(0, 0.1, 0);
    // the tent deck: rugs and low gaddis with bolsters round brass trays
    const rug = new THREE.MeshStandardMaterial({ map: dhurrie(), roughness: 0.96, vertexColors: true }), Y = p.deckY + 0.055;
    rug.polygonOffset = true; rug.polygonOffsetFactor = -2; rug.polygonOffsetUnits = -4;
    // the edge of the deck: a painted lime band with lotus petals instead of a bare black beam
    for (const s of [-1, 1]) {
      S.add(M.plaster, box, at(0, p.deckY - 0.1, p.pavZ + s * 4.24, 0, 21.1, 0.27, 0.05), 0xb4472c);
      for (const y of [0.05, -0.25]) S.add(M.plaster, box, at(0, p.deckY + y, p.pavZ + s * 4.25, 0, 21.14, 0.045, 0.08), 0xf6efdf);
      const leaf = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0.1, 0), new THREE.Vector2(0.085, 0.1), new THREE.Vector2(0, 0.2), new THREE.Vector2(-0.085, 0.1)]));
      for (let x = -10.4; x < 10.5; x += low ? 0.42 : 0.26) S.add(M.plaster, leaf, at(x, p.deckY - 0.22, p.pavZ + s * 4.272, s > 0 ? 0 : Math.PI), 0xf6efdf);
    }
    // pierced brass lamps under the tent
    for (const x of [-7.2, -2.4, 2.4, 7.2]) {
      const y = p.deckY + 2.12;
      S.add(M.gold, lathe([[0, 0], [0.05, 0.02], [0.13, 0.08], [0.17, 0.2], [0.12, 0.32], [0.05, 0.38], [0.07, 0.42], [0.02, 0.48]], 14), at(x, y, p.pavZ), BRASS);
      S.add(M.gold, new THREE.CylinderGeometry(0.008, 0.008, 1.2, 5), at(x, y + 1.05, p.pavZ), BRASS);
      kit.glow(x, y + 0.2, p.pavZ, 0xffcf8a, 0.95, false);
    }
    // marigold strings looped along the fence, front and back
    const bead = new THREE.IcosahedronGeometry(0.036, 0);
    for (const s of [-1, 1]) for (let x = -10; x < 10; x += 2) { if (s > 0 && x >= -2 && x < 2) continue; const n = low ? 14 : 26; for (let k = 0; k <= n; k++) { const t = k / n; S.add(M.plain, bead, at(x + t * 2, p.deckY + 1.0 - Math.sin(t * Math.PI) * 0.3, p.pavZ + s * 4.16, k), k % 5 === 4 ? 0xffc21a : 0xf5780c); } }
    for (const [x, z, ry] of [[-7.3, p.pavZ - 0.1, 0.05], [-2.5, p.pavZ - 0.7, -0.05], [2.3, p.pavZ + 0.5, 0.04], [7.2, p.pavZ - 0.2, -0.05]] as const) {
      const m = frame(x, Y, z, ry), on = (k: THREE.Matrix4) => k.premultiply(m);
      S.add(rug, new THREE.PlaneGeometry(3.6, 2.4).rotateX(-Math.PI / 2), on(at(0, 0.035, 0)), 0xffffff);
      for (const s of [-1, 1]) {
        S.add(M.plain, mattress, on(at(0, 0.035, s * 0.86)), 0xefe6d2);
        S.add(M.plain, piping, on(at(0, 0.035, s * 0.86)), 0xa02c22);
        for (const b of [-0.85, 0, 0.85]) S.add(M.cloth, folded(b ? 3 : 15, 0.72, 0.22, 0.24), on(at(b, 0.31, s * 1.06, s > 0 ? Math.PI : 0)), 0xffffff);
      }
      S.add(M.wood, lathe([[0.36, 0], [0.3, 0.03], [0.1, 0.07], [0.08, 0.2], [0.42, 0.26], [0.42, 0.29], [0, 0.29]], 20), on(at()), 0x8a5a3a, { uv: 2 });
      S.add(M.gold, lathe([[0.3, 0], [0.33, 0.03], [0.31, 0.02], [0, 0.01]], 24), on(at(0, 0.3, 0)), BRASS);
      for (let k = 0; k < 4; k++) S.add(M.plain, lathe([[0.025, 0], [0.035, 0.07], [0.03, 0.07], [0.022, 0.06], [0, 0.06]], 10), on(at(Math.sin(k * 1.6) * 0.17, 0.31, Math.cos(k * 1.6) * 0.17)), k % 2 ? 0xd8cdb8 : 0xb5623c);
    }
    S.build(kit.root);
  }

  // ---------- canopy of bulbs over the lawn ----------
  {
    const S = new Solid(), poles: THREE.Vector3[] = [];
    for (const z of [-50, -59, -68]) for (const x of [-9.4, 9.4]) { const q = new THREE.Vector3(x, 4.6, z); poles.push(q); S.add(M.wood, lathe([[0.07, 0], [0.05, 4.6], [0.03, 4.7]], 8), at(x, 0, z), 0xd39a6c, { uv: 1 }); }
    const line = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => { const n = Math.round(a.distanceTo(b) / (low ? 1.1 : 0.62)); for (let i = 0; i <= n; i++) { const t = i / n; kit.glow(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t, 0xffc877, 0.5, true); } };
    for (let i = 0; i < 3; i++) line(poles[i * 2], poles[i * 2 + 1], 1.0);
    for (let i = 0; i < 2; i++) { line(poles[i * 2], poles[i * 2 + 3], 1.1); line(poles[i * 2 + 1], poles[i * 2 + 2], 1.1); }
    S.build(kit.root);
    kit.lamp(0, 3.6, -55, 0xffcf94, 20, 15);
    kit.lamp(-4.5, 3.4, -65, 0xffcf94, 16, 13);
    for (const s of [-1, 1]) kit.lamp(s * 6, 1.9, p.pavZ + 1.6, 0xffb870, 14, 9);
  }
}
