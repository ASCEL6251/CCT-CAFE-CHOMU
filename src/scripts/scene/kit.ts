// Building kit for the Rajasthani architecture: static geometry merged per material (one draw call each),
// cusped arches, chhajjas, domes, jharokha parts, raised sign letters and cloth that moves in the wind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { buildInstances } from './assets';

const v2 = (x: number, y: number) => new THREE.Vector2(x, y);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** position / rotation / scale -> matrix, in the order the kit uses everywhere */
export const at = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));

/** texture coordinates from world size, so plaster, stone and wood keep one scale whatever the part */
export function boxUV(geo: THREE.BufferGeometry, perMetre: number) {
  const p = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    uv[i * 2] = u * perMetre; uv[i * 2 + 1] = v * perMetre;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Collects instances of one geometry+material and emits them as instanced meshes (chunked when heavy). */
export class Batch {
  private mats: THREE.Matrix4[] = [];
  private cols: THREE.Color[] = [];
  private dummy = new THREE.Object3D();
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material) {}
  add(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, color?: THREE.ColorRepresentation, rx = 0, rz = 0) {
    const d = this.dummy;
    d.position.set(x, y, z);
    d.rotation.set(rx, ry, rz);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    this.mats.push(d.matrix.clone());
    this.cols.push(new THREE.Color(color ?? 0xffffff));
    return this;
  }
  build(parent: THREE.Object3D) {
    buildInstances(parent, this.geo, this.mat, this.mats, this.cols);
  }
}

type PartOpts = { uv?: number; ao?: number; sway?: (x: number, y: number, z: number, u: number, v: number) => number };

/** Merges everything added for a material into one mesh. Colours go into the vertices. */
export class Solid {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(mat: THREE.Material, geo: THREE.BufferGeometry, m?: THREE.Matrix4, color: THREE.ColorRepresentation = 0xffffff, o: PartOpts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const sway = g.getAttribute('sway');
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'sway'].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    if (m) {
      g.applyMatrix4(m);
      if (m.determinant() < 0) flip(g); // mirrored parts keep their faces outward
    }
    if (o.uv) g = boxUV(g, o.uv);
    const p = g.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Color(color), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // dust and shade gather at the foot of a wall: darken toward `ao` metres above the base
      const k = o.ao ? 0.7 + 0.3 * THREE.MathUtils.smoothstep(p.getY(i), 0, o.ao) : 1;
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if ((mat as any).userData.sways && !sway) g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(p.count), 1));
    if (!(mat as any).userData.sways && sway) g.deleteAttribute('sway');
    (this.parts.get(mat) ?? this.parts.set(mat, []).get(mat)!).push(g);
    return this;
  }
  build(parent: THREE.Object3D) {
    const out: THREE.Mesh[] = [];
    for (const [mat, list] of this.parts) {
      const g = mergeGeometries(list, false);
      if (!g) continue;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      parent.add(mesh);
      out.push(mesh);
    }
    this.parts.clear();
    return out;
  }
}
function flip(g: THREE.BufferGeometry) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const s = a.itemSize, d = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) {
      const x = (i + 1) * s + k, y = (i + 2) * s + k, t = d[x];
      d[x] = d[y]; d[y] = t;
    }
  }
}

// ---------- arches ----------
/** Multifoil ("cusped") Rajput arch, from the left foot over the top to the right foot. Feet at y = 0. */
export function cusped(w: number, h: number, lobes = 9, depth = 0.1, n = 72): THREE.Vector2[] {
  const rx = w / 2, ry = Math.min(h * 0.46, w * 0.56), s = h - ry;
  const pts = [v2(-rx, 0)];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = Math.PI * (1 - t);
    const r = 1 - depth + depth * Math.sqrt(Math.abs(Math.sin(lobes * Math.PI * t)));
    const x = Math.cos(a) * rx * r, peak = Math.max(0, 1 - Math.abs(x) / (w * 0.13));
    pts.push(v2(x, s + Math.sin(a) * ry * r * 0.94 + peak * peak * ry * 0.1));
  }
  pts.push(v2(rx, 0));
  return pts;
}
/** Plain pointed arch, for parapets and small niches */
export function pointed(w: number, h: number, n = 14): THREE.Vector2[] {
  const pts = [v2(-w / 2, 0), v2(-w / 2, h * 0.45)];
  for (let i = 1; i < n; i++) {
    const t = i / n, x = -w / 2 + w * t, k = 1 - Math.abs(2 * t - 1);
    pts.push(v2(x, h * 0.45 + h * 0.55 * Math.sin((k * Math.PI) / 2) ** 0.9));
  }
  pts.push(v2(w / 2, h * 0.45), v2(w / 2, 0));
  return pts;
}
export const rect = (x0: number, y0: number, x1: number, y1: number) => new THREE.Shape([v2(x0, y0), v2(x1, y0), v2(x1, y1), v2(x0, y1)]);
export const hole = (pts: THREE.Vector2[], dx = 0, dy = 0) => new THREE.Path(pts.map((p) => v2(p.x + dx, p.y + dy)).reverse());
/** Extrude toward -z from the z = 0 face */
export function slab(shape: THREE.Shape | THREE.Shape[], depth: number, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 5, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  g.translate(0, 0, -depth);
  return g;
}
/** Raised band that follows an arch: the same curve twice, the outer one grown by `t` */
export function archBand(w: number, h: number, t: number, depth: number, lobes = 9, cusp = 0.1) {
  const inner = cusped(w, h, lobes, cusp);
  const outer = cusped(w + t * 2, h + t, lobes, cusp * 0.35);
  // open at the feet: walk the outer curve, then back along the inner one
  return slab(new THREE.Shape([...outer, ...inner.slice().reverse()]), depth);
}

// ---------- turned and domed parts ----------
export const lathe = (pts: [number, number][], seg = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => v2(r, y)), seg);
/** Rajput onion dome on a lotus ring, radius 1, about 1.35 high */
export const dome = (seg = 20) => lathe([
  [0, 0], [1.08, 0], [1.1, 0.05], [1.02, 0.1], [0.94, 0.13], [0.97, 0.2], [1, 0.34], [0.97, 0.5], [0.87, 0.68], [0.7, 0.85], [0.48, 0.99], [0.27, 1.09], [0.13, 1.18], [0.07, 1.26], [0, 1.28],
].slice(1) as [number, number][], seg);
/** Brass pot-and-spike that crowns a dome, about 0.6 high */
export const kalash = (seg = 10) => lathe([[0.05, 0], [0.12, 0.03], [0.05, 0.08], [0.13, 0.16], [0.14, 0.22], [0.05, 0.3], [0.08, 0.35], [0.03, 0.4], [0.015, 0.5], [0, 0.6]], seg);
/** Tapered, lotus-footed baluster column, height 1, radius ~0.5 */
export const column = (seg = 12) => lathe([
  [0.62, 0], [0.62, 0.05], [0.5, 0.07], [0.56, 0.11], [0.5, 0.17], [0.36, 0.2], [0.4, 0.23], [0.4, 0.3], [0.37, 0.6], [0.31, 0.8], [0.36, 0.82], [0.31, 0.845], [0.44, 0.89], [0.52, 0.93], [0.6, 0.95], [0.6, 1],
], seg);
/** Carved stone bracket (todi) that carries a chhajja: projects +z by d, drops h, width w */
export function bracket(w: number, h: number, d: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(d, 0); s.lineTo(d, -h * 0.16);
  s.bezierCurveTo(d * 0.98, -h * 0.42, d * 0.62, -h * 0.28, d * 0.6, -h * 0.5);
  s.bezierCurveTo(d * 0.58, -h * 0.74, d * 0.24, -h * 0.62, d * 0.22, -h * 0.82);
  s.lineTo(d * 0.14, -h); s.lineTo(0, -h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 5 });
  g.translate(0, 0, -w / 2);
  g.rotateY(-Math.PI / 2); // profile x -> +z
  return g;
}

// ---------- sign lettering ----------
type Outline = { w: number; h: number; d: string };
/** Raised letters from a vector outline, centred on x, sitting on y = 0, `width` metres wide, facing +z */
export function letters(o: Outline, width: number, depth: number, grow = 0.004, segments = 4) {
  const k = width / o.w;
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${o.d}"/></svg>`);
  const shapes = data.paths.flatMap((p) => p.toShapes());
  const g = new THREE.ExtrudeGeometry(shapes, { depth: depth / k, curveSegments: segments, bevelEnabled: true, bevelSize: grow / k, bevelThickness: grow / k, bevelSegments: 1 });
  g.rotateX(Math.PI); // SVG y runs down: turning about x rights the text and keeps the faces outward
  g.scale(k, k, k);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -b.min.z);
  return g;
}

// ---------- cloth ----------
/** Standard material whose vertices drift in the breeze by their `sway` attribute (metres of travel) */
export function windy(mat: THREE.MeshStandardMaterial, uTime: { value: number }) {
  mat.userData.sways = true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWind = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 wq = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wq = instanceMatrix * wq;
          #endif
          vec3 wp = (modelMatrix * wq).xyz;
          float g = sin(uWind * 1.15 + wp.x * 0.9 + wp.z * 0.7) * 0.6 + sin(uWind * 2.3 + wp.z * 2.1 + wp.y * 1.4) * 0.28 + sin(uWind * 0.37 + wp.x * 0.2) * 0.5;
          transformed.z += sway * (g + 0.25);
          transformed.x += sway * 0.45 * sin(uWind * 1.7 + wp.y * 1.9 + wp.x * 1.3); }`);
  };
  mat.customProgramCacheKey = () => 'windy';
  return mat;
}

type Row = { y: number; rx: number; rz: number; z?: number };
/** Closed cloth tube through elliptical rows (top to bottom); u runs round it, v from hem (0) to top (1) */
export function tube(rows: Row[], seg = 18, pleat = (_t: number, _a: number) => 0, sway = 0) {
  const pos: number[] = [], uv: number[] = [], sw: number[] = [], idx: number[] = [];
  const y0 = rows[0].y, y1 = rows[rows.length - 1].y;
  rows.forEach((r, j) => {
    const t = (y0 - r.y) / (y0 - y1);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 - Math.PI, k = 1 + pleat(t, a);
      pos.push(Math.sin(a) * r.rx * k, r.y, Math.cos(a) * r.rz * k + (r.z ?? 0));
      uv.push(i / seg, 1 - t);
      sw.push(sway * t * t);
      if (j && i) {
        const n = seg + 1, b = j * n + i;
        idx.push(b - n - 1, b - 1, b - n, b - n, b - 1, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const withCell = (g: THREE.BufferGeometry, i: number) => {
  const uv = g.attributes.uv as THREE.BufferAttribute, m = 0.006;
  const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 4;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + m + THREE.MathUtils.clamp(uv.getX(k), 0, 1) * (0.25 - 2 * m), cy + m + THREE.MathUtils.clamp(uv.getY(k), 0, 1) * (0.25 - 2 * m));
  return g;
};
/** A kurta on its hanger: neck at y = 0, hem at -len. `cell` picks the cloth from the atlas. */
export function kurta(cell: number, len = 1.08, flare = 0.3, sway = 0.05) {
  const body = tube([
    { y: 0.015, rx: 0.075, rz: 0.06 }, { y: -0.02, rx: 0.13, rz: 0.066 }, { y: -0.07, rx: 0.205, rz: 0.076 }, { y: -0.2, rx: 0.222, rz: 0.1 },
    { y: -0.34, rx: 0.216, rz: 0.1 }, { y: -0.5, rx: 0.208, rz: 0.09 }, { y: -0.5 - (len - 0.5) * 0.4, rx: 0.232, rz: 0.1 }, { y: -0.5 - (len - 0.5) * 0.75, rx: flare * 0.94, rz: 0.11 }, { y: -len, rx: flare, rz: 0.115 },
  ], 20, (t, a) => Math.max(0, t - 0.35) * 0.16 * Math.sin(a * 5 + 0.6), sway);
  const parts = [withCell(body, cell)];
  for (const s of [-1, 1]) {
    const arm = tube([{ y: 0, rx: 0.07, rz: 0.07 }, { y: -0.12, rx: 0.074, rz: 0.066 }, { y: -0.3, rx: 0.064, rz: 0.056 }, { y: -0.54, rx: 0.07, rz: 0.052 }], 9, undefined, sway * 0.6);
    arm.applyMatrix4(at(s * 0.185, -0.075, 0, 0, 1, 1, 1, 0, s * 0.2));
    parts.push(withCell(arm, cell));
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}
/** Gathered skirt: waist at y = 0 */
export function lehenga(cell: number, len = 0.98, r = 0.46, sway = 0.03, seg = 44) {
  const rows: Row[] = [];
  for (let j = 0; j <= 7; j++) { const t = j / 7; const k = 0.13 + (r - 0.13) * (t ** 0.82); rows.push({ y: -len * t, rx: k, rz: k }); }
  return withCell(tube(rows, seg, (t, a) => 0.1 * t * Math.sin(a * 11) + 0.03 * t * Math.sin(a * 5 + 1), sway), cell);
}
/** Length of cloth hung from a rod at y = 0: pleated, hem loose */
export function drape(cell: number, w: number, len: number, pleats = 4, depth = 0.035, sway = 0.16, cols = 22, rows = 9) {
  const g = new THREE.PlaneGeometry(w, len, cols, rows);
  g.translate(0, -len / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute, sw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w, t = -p.getY(i) / len;
    const gather = 0.82 + 0.18 * t + 0.05 * Math.sin(t * 5);
    p.setX(i, x * w * gather + Math.sin(t * 3 + x * 2) * 0.012);
    p.setZ(i, Math.sin(x * Math.PI * 2 * pleats + Math.sin(t * 2.4) * 0.8) * depth * (0.7 + 0.6 * t));
    sw[i] = sway * t * t;
  }
  g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  g.computeVertexNormals();
  return withCell(g, cell);
}
/** Cloth swagged between two points on a wall: straight top edge fixed, belly hanging */
export function swag(cell: number, w: number, drop: number, belly: number, cols = 26, rows = 7) {
  const g = new THREE.PlaneGeometry(w, 1, cols, rows);
  const p = g.attributes.position as THREE.BufferAttribute, sw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w, t = 0.5 - p.getY(i);
    const sag = Math.cos(x * Math.PI); // 1 in the middle, 0 at the ends
    p.setY(i, -t * drop * (0.35 + 0.65 * sag) - belly * sag * 0.45);
    p.setZ(i, Math.sin(t * Math.PI * 3.2) * 0.04 * (0.4 + sag) + 0.05 * sag);
    sw[i] = 0.05 * sag * t;
  }
  g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  g.computeVertexNormals();
  return withCell(g, cell);
}
/** Folded cloth: a soft-edged block whose front shows the fold */
export function folded(cell: number, w: number, h: number, d: number) {
  const s = new THREE.Shape();
  const r = h * 0.48;
  s.moveTo(-d / 2, -h / 2); s.lineTo(d / 2 - r, -h / 2); s.absarc(d / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-d / 2, h / 2); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -w / 2);
  g.rotateY(-Math.PI / 2);
  boxUV(g, 1.6);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((uv.getX(i) % 1) + 1) % 1, 0.25 + Math.abs(uv.getY(i)) % 0.7);
  return withCell(g, cell);
}
/** Wound turban (safa) on a stand or a head form, centred on y = 0 */
export function turban(cell: number, r = 0.14) {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const t = new THREE.TorusGeometry(r * (1 - k * 0.12), r * 0.33, 7, 20);
    t.rotateX(Math.PI / 2 + (k % 2 ? 0.16 : -0.14));
    t.translate(0, k * r * 0.3, 0);
    parts.push(withCell(t, cell).toNonIndexed());
  }
  const cap = new THREE.SphereGeometry(r * 0.82, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, r * 0.95, 0).scale(1, 0.9, 1);
  parts.push(withCell(cap, cell).toNonIndexed());
  return mergeGeometries(parts)!;
}
