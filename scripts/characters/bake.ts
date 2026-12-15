// Offline tailor for the two people of CCT. Takes the two rigged source models, keeps their
// skeletons, hands and the realistic head, and builds Rajasthani dress around them:
//   man   : kurta, brocade Nehru jacket, churidar, juttis, panchrangi safa with tail and kalgi
//   woman : sculpted face, parted hair, choli, pleated ghagra, odhni, borla, hasli, chooda
// The result is exported as two small GLBs (public/3d-v3/people/{man,woman}.glb).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ghagraTexture, jacketTexture, kurtaTexture, odhniTexture, safaTexture, choliTexture } from '../../src/scripts/scene/fabric';
import { feminise, hairCap, hairTexture, landmark, paintFace, trimNeck, weldNormals } from './face';

const { smoothstep: smooth, lerp, clamp } = THREE.MathUtils;
const TAU = Math.PI * 2;
type Bones = Record<string, THREE.Bone>;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wp = (b: THREE.Object3D) => b.getWorldPosition(V());
const bn = (n: string) => n.replace(/^mixamorig:?/, '');

function bonesOf(root: THREE.Object3D) { const b: Bones = {}; root.traverse((n) => { if ((n as THREE.Bone).isBone) b[bn(n.name)] = n as THREE.Bone; }); return b; }
function aim(root: THREE.Object3D, b: THREE.Bone, child: THREE.Bone, d: THREE.Vector3) {
  const cur = wp(child).sub(wp(b)).normalize();
  const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(cur, d.normalize()));
  b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  root.updateMatrixWorld(true);
}
function stand(root: THREE.Object3D, B: Bones) {
  for (const sd of [1, -1]) {
    const L = sd > 0 ? 'Left' : 'Right';
    aim(root, B[`${L}Arm`], B[`${L}ForeArm`], V(sd * 0.3, -1, 0.02)); aim(root, B[`${L}ForeArm`], B[`${L}Hand`], V(sd * 0.25, -1, 0.08));
    aim(root, B[`${L}UpLeg`], B[`${L}Leg`], V(sd * 0.05, -1, 0.01)); aim(root, B[`${L}Leg`], B[`${L}Foot`], V(sd * 0.01, -1, -0.02));
  }
}

// ---------- mesh surgery ----------
function islands(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position, idx = geo.index!, n = p.count, first = new Map<string, number>(), id = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(); if (!first.has(k)) first.set(k, i); id[i] = first.get(k)!; }
  const par = Int32Array.from({ length: n }, (_, i) => i), find = (x: number) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i < idx.count; i += 3) { const a = find(id[idx.getX(i)]), b = find(id[idx.getX(i + 1)]); par[b] = a; par[find(id[idx.getX(i + 2)])] = find(a); }
  const out = new Map<number, number[]>();
  for (let i = 0; i < idx.count; i += 3) { const r = find(id[idx.getX(i)]); if (!out.has(r)) out.set(r, []); out.get(r)!.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); }
  return [...out.values()].sort((a, b) => b.length - a.length);
}
const mainBone = (m: THREE.SkinnedMesh, i: number) => { const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; let w = 0, b = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); b = si.getComponent(i, k); } return bn(m.skeleton.bones[b].name); };
/** world position of a vertex in the current pose */
const posed = (m: THREE.SkinnedMesh, i: number) => { const v = V(); m.getVertexPosition(i, v); return v.applyMatrix4(m.matrixWorld); };
const filter = (t: number[], ok: (i: number) => boolean, any = false) => { const o: number[] = []; for (let i = 0; i < t.length; i += 3) { const a = ok(t[i]), b = ok(t[i + 1]), c = ok(t[i + 2]); if (any ? a || b || c : a && b && c) o.push(t[i], t[i + 1], t[i + 2]); } return o; };
/** only the wanted triangles, only the vertices they use, plain floats */
function compact(g: THREE.BufferGeometry, tris: number[], names = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
  const map = new Map<number, number>(), order: number[] = [];
  const idx = tris.map((i) => { let k = map.get(i); if (k === undefined) { k = order.length; map.set(i, k); order.push(i); } return k; });
  const o = new THREE.BufferGeometry();
  for (const n of names) {
    const a = g.attributes[n]; if (!a) continue;
    const arr = n === 'skinIndex' ? new Uint8Array(order.length * 4) : new Float32Array(order.length * a.itemSize);
    order.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) arr[k * a.itemSize + c] = a.getComponent(i, c); });
    o.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize));
  }
  o.setIndex(idx);
  return o;
}
/** cut triangles where f crosses zero (keeps f < 0); returns the new edge as vertex pairs */
function clip(g: THREE.BufferGeometry, f: number[]) {
  const idx = g.index!.array as ArrayLike<number>, names = Object.keys(g.attributes), data: Record<string, number[]> = {}, out: number[] = [], cuts: [number, number, number, number, number, number][] = [];
  for (const n of names) data[n] = Array.from(g.attributes[n].array as ArrayLike<number>);
  let count = g.attributes.position.count; const memo = new Map<string, number>();
  const cutAt = (a: number, b: number) => { // a inside, b outside
    const key = `${a}_${b}`, t = f[a] / (f[a] - f[b]); let k = memo.get(key);
    if (k === undefined) { k = count++; memo.set(key, k); for (const n of names) { const s = g.attributes[n].itemSize, A = g.attributes[n]; for (let c = 0; c < s; c++) data[n].push(/skin/.test(n) ? A.getComponent(a, c) : lerp(A.getComponent(a, c), A.getComponent(b, c), t)); } }
    return [k, t] as const;
  };
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i], idx[i + 1], idx[i + 2]], ins = v.map((q) => f[q] < 0), n = ins.filter(Boolean).length;
    if (n === 3) out.push(...v);
    else if (n === 1) { const k = ins.indexOf(true), a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], [p, t] = cutAt(a, b), [q, t2] = cutAt(a, c); out.push(a, p, q); cuts.push([a, b, t, a, c, t2]); }
    else if (n === 2) { const k = ins.indexOf(false), o = v[k], a = v[(k + 1) % 3], b = v[(k + 2) % 3], [p, t] = cutAt(a, o), [q, t2] = cutAt(b, o); out.push(p, a, b, p, b, q); cuts.push([a, o, t, b, o, t2]); }
  }
  const r = new THREE.BufferGeometry();
  for (const n of names) r.setAttribute(n, new THREE.BufferAttribute(n === 'skinIndex' ? new Uint8Array(data[n]) : new Float32Array(data[n]), g.attributes[n].itemSize));
  r.setIndex(out);
  return { geo: r, cuts };
}
/** join loose edges into polylines */
function chain(seg: [THREE.Vector3, THREE.Vector3][]) {
  const left = seg.slice(), lines: THREE.Vector3[][] = [];
  while (left.length) {
    const [a, b] = left.pop()!, line = [a, b]; let grew = true;
    while (grew) { grew = false; for (let i = 0; i < left.length; i++) { const [p, q] = left[i], e = line[line.length - 1], s = line[0]; const near = (x: THREE.Vector3, y: THREE.Vector3) => x.distanceToSquared(y) < 1e-7; if (near(e, p)) line.push(q); else if (near(e, q)) line.push(p); else if (near(s, p)) line.unshift(q); else if (near(s, q)) line.unshift(p); else continue; left.splice(i, 1); grew = true; break; } }
    lines.push(line);
  }
  return lines;
}
/** a posed copy in world space, without a skeleton */
function freeze(m: THREE.SkinnedMesh, tris: number[]) {
  m.skeleton.update();
  const g = compact(m.geometry, tris, ['position', 'uv']);
  const seen = new Map<number, number>(); tris.forEach((i, k) => { if (!seen.has(i)) seen.set(i, (g.index!.array as ArrayLike<number>)[k]); });
  const p = g.attributes.position as THREE.BufferAttribute;
  for (const [i, k] of seen) { const v = posed(m, i); p.setXYZ(k, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
const reskin = (m: THREE.SkinnedMesh, g: THREE.BufferGeometry, mat: THREE.Material, name: string) => { const s = new THREE.SkinnedMesh(g, mat); s.name = name; s.bind(m.skeleton, m.bindMatrix); s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale); m.parent!.add(s); s.updateMatrixWorld(true); return s; };

// ---------- tailoring ----------
function grid(rows: number, cols: number, f: (k: number, u: number) => [number, number, number, number, number], closed = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const [x, y, z, s, t] = f(j / rows, i / cols); pos.push(x, y, z); uv.push(s, t);
    if (j < rows && i < cols) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  closed ? weldNormals(g) : g.computeVertexNormals();
  return g;
}
/** silhouette of a point cloud: radius per angle at each height, smoothed into a tailored outline */
function outline(pts: THREE.Vector3[], ys: number[], cz: number, o: { band: number; harm?: number; hull?: boolean }) {
  const N = 72, out: ((a: number) => number)[] = [];
  for (const y of ys) {
    const r = new Float32Array(N);
    for (const p of pts) { if (Math.abs(p.y - y) > o.band) continue; const a = (Math.atan2(p.x, p.z - cz) + TAU) % TAU, d = Math.hypot(p.x, p.z - cz), c = Math.round((a / TAU) * N); for (let q = -2; q <= 2; q++) { const i = (c + q + N) % N; if (d > r[i]) r[i] = d; } }
    for (let pass = 0; pass < 12; pass++) { const s = r.slice(); for (let i = 0; i < N; i++) { const l = s[(i + N - 1) % N], q = s[(i + 1) % N]; if (s[i] < 0.01) r[i] = Math.max(l, q); else if (o.hull) r[i] = Math.max(s[i], (l + q) / 2); } }
    // left-right symmetric cosine series: no lumps from pockets or lapels
    const H = o.harm ?? 6, c = new Float32Array(H + 1);
    for (let n = 0; n <= H; n++) { let s = 0; for (let i = 0; i < N; i++) s += r[i] * Math.cos((n * i * TAU) / N); c[n] = (s / N) * (n ? 2 : 1); }
    out.push((a) => { let s = 0; for (let n = 0; n <= H; n++) s += c[n] * Math.cos(n * a); return s; });
  }
  return (k: number, a: number) => { const t = clamp(k, 0, 1) * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)), f = t - i, w = [0, 0, 0, 0], P = (j: number) => out[clamp(j, 0, ys.length - 1)](a); void w; return lerp((P(i - 1) + P(i) * 2 + P(i + 1)) / 4, (P(i) + P(i + 1) * 2 + P(i + 2)) / 4, f); };
}
const ramp = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => lerp(a, b, i / (n - 1)));

function skinTo(root: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, name: string, bones: THREE.Bone[], w: (v: THREE.Vector3) => [number, number, number]) {
  const p = g.attributes.position as THREE.BufferAttribute, si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4), v = V();
  for (let i = 0; i < p.count; i++) { const [a, b, k] = w(v.fromBufferAttribute(p, i)); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - k; sw[i * 4 + 1] = k; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(g, mat); m.name = name;
  root.add(m); m.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  return m;
}
const pin = (bone: THREE.Bone, g: THREE.BufferGeometry, mat: THREE.Material, name: string) => { const m = new THREE.Mesh(g, mat); m.name = name; bone.updateMatrixWorld(true); bone.attach(m); return m; };

const std = (name: string, o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o }); m.name = name; return m; };
const webp = (t: THREE.Texture) => { t.userData.mimeType = 'image/webp'; return t; };
function materials() {
  const D = { side: THREE.DoubleSide };
  return {
    gold: std('gold', { color: 0xe0ad4a, metalness: 0.92, roughness: 0.27 }), hair: std('hair', { map: hairTexture(), roughness: 0.5 }), mo: std('moustache', { color: 0x1c130e, roughness: 0.95 }),
    ivory: std('ivory', { color: 0xe9dfc8, roughness: 0.88, ...D }), leather: std('leather', { color: 0x7a4a22, roughness: 0.5 }), red: std('chooda', { color: 0xb3142c, roughness: 0.3 }), white: std('chooda_white', { color: 0xf4ead6, roughness: 0.35 }),
    safa: std('safa', { map: webp(safaTexture()), ...D }), jacket: std('jacket', { map: webp(jacketTexture()), roughness: 0.75, ...D }), kurta: std('kurta', { map: webp(kurtaTexture()), ...D }),
    ghagra: std('ghagra', { map: webp(ghagraTexture()), ...D }), odhni: std('odhni', { map: webp(odhniTexture()), roughness: 0.6, ...D }), choli: std('choli', { map: webp(choliTexture()), roughness: 0.7, ...D }),
  };
}

function torsoBlend(B: Bones) {
  const t = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'].map((n) => B[n]), y = t.map((b) => wp(b).y);
  return { bones: t, w: (v: THREE.Vector3): [number, number, number] => { for (let i = 0; i < 4; i++) if (v.y < y[i + 1]) return [i, i + 1, smooth(v.y, y[i], y[i + 1])]; return [4, 4, 0]; } };
}
/** cloth over the lap: follows hips -> knees -> shins of the seated pose, carried by the hips */
function lap(hip: THREE.Vector3, H: number, o: { w: number; knee: number; hem: number; thick: number; flare: number; pleats: number }) {
  // path in the hips' frame: seated thigh runs forward 0.245 H, then the cloth falls
  const p0 = V(0, 0.05 * H, 0.0), p1 = V(0, 0.015 * H, 0.1 * H), p2 = V(0, 0.018 * H, 0.235 * H), p3 = V(0, -0.02 * H, 0.275 * H), p4 = V(0, o.hem * 0.5, 0.285 * H), p5 = V(0, o.hem, 0.28 * H);
  const c = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4, p5], false, 'centripetal');
  const g = grid(34, 72, (k, u) => {
    const p = c.getPoint(k), t = c.getTangent(k), a = u * TAU, n = V(0, t.z, -t.y).normalize();
    const wx = lerp(0.1 * H, o.w * H, smooth(k, 0, 0.35)) * (1 + smooth(k, 0.45, 1) * o.flare), th = lerp(0.085 * H, o.thick * H, smooth(k, 0, 0.3)) * (1 + smooth(k, 0.5, 1) * o.flare * 0.5);
    const pl = Math.sin(a * o.pleats) * 0.004 * H * smooth(k, 0.3, 1) + Math.sin(a * 5 + 2) * 0.004 * H * smooth(k, 0.2, 1);
    const sx = Math.sin(a) * (wx + pl), sy = Math.cos(a) * (th + pl);
    return [hip.x + sx, hip.y + p.y + n.y * sy, hip.z + p.z + n.z * sy, u, 1 - k];
  }, true);
  return g;
}

// ============================================================ man
export function bakeMan(src: THREE.Object3D) {
  const root = src, H = 1.76, M = materials();
  root.updateMatrixWorld(true);
  const B = bonesOf(root), me: Record<string, THREE.SkinnedMesh> = {};
  root.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) me[n.name] = n as THREE.SkinnedMesh; });
  root.scale.multiplyScalar((H * 0.91) / wp(B.Head).y); root.updateMatrixWorld(true);
  stand(root, B);
  const hip = wp(B.Hips), neck = wp(B.Neck), headB = wp(B.Head), shY = wp(B.LeftArm).y;
  const all = (m: THREE.SkinnedMesh) => Array.from(m.geometry.index!.array as ArrayLike<number>);
  const TONE: [number, number, number] = [168, 112, 78];

  // ---- head, eyes, moustache ----
  const skin = std('skin', { map: paintFace((me.Wolf3D_Head.material as THREE.MeshStandardMaterial).map!.image as CanvasImageSource, { skin: TONE, woman: false }), roughness: 0.58 });
  const hands = std('skin_plain', { color: new THREE.Color().setRGB(TONE[0] / 255 * 0.98, TONE[1] / 255 * 0.98, TONE[2] / 255 * 0.98, THREE.SRGBColorSpace), roughness: 0.62 });
  const hg = freeze(me.Wolf3D_Head, all(me.Wolf3D_Head));
  trimNeck(hg, V(0, 0, neck.z + 0.008), 0.056, neck.y + 0.05, 0.02); weldNormals(hg);
  const eye = std('eye', { map: (me.EyeLeft.material as THREE.MeshStandardMaterial).map, roughness: 0.12, color: 0xd8d0c8 });
  const eyes = ['EyeLeft', 'EyeRight'].map((n) => freeze(me[n], all(me[n])));
  const mo = freeze(me.Wolf3D_Beard, all(me.Wolf3D_Beard)), mp = mo.attributes.position as THREE.BufferAttribute;
  mo.computeBoundingBox(); const mc = mo.boundingBox!.getCenter(V()), hw = (mo.boundingBox!.max.x - mo.boundingBox!.min.x) / 2;
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i) - mc.x, k = Math.abs(x) / hw, up = smooth(k, 0.5, 1); const thin = 0.74 - 0.4 * smooth(k, 0.35, 1); mp.setXYZ(i, mc.x + x * (1 + up * 0.22), mc.y + 0.002 + (mp.getY(i) - mc.y) * thin + up * up * 0.024, mp.getZ(i) - up * 0.008 - 0.0012); } // turned-up tips
  mo.computeVertexNormals();
  const cap = hairCap(hg, { woman: false });
  // ---- silhouette before cutting ----
  const top = me.Wolf3D_Outfit_Top, bot = me.Wolf3D_Outfit_Bottom, pts: THREE.Vector3[] = [];
  top.skeleton.update(); bot.skeleton.update();
  for (const m of [top, bot]) for (const i of new Set(all(m))) if (!/Arm|Hand/.test(mainBone(m, i))) pts.push(posed(m, i));
  const cz = (neck.z + hip.z) / 2 + 0.004;

  pin(B.Head, hg, skin, 'head'); pin(B.Head, mergeGeometries(eyes)!, eye, 'eyes'); pin(B.Head, mo, M.mo, 'moustache'); pin(B.Head, cap.geo, M.hair, 'hair');
  const isl = islands(top.geometry);
  const sleeve = filter([...isl[0], ...isl.filter((t) => t.length === 129 * 3).flat()], (i) => /Arm|Hand/.test(mainBone(top, i)), true);
  const ivoryN = M.ivory.clone(); ivoryN.name = 'sleeve'; ivoryN.normalMap = (top.material as THREE.MeshStandardMaterial).normalMap; ivoryN.side = THREE.FrontSide;
  if (ivoryN.normalMap) webp(ivoryN.normalMap);
  reskin(top, compact(top.geometry, sleeve), ivoryN, 'sleeves');
  reskin(bot, compact(bot.geometry, filter(islands(bot.geometry)[0], (i) => /Leg|Foot/.test(mainBone(bot, i)))), M.ivory, 'churidar');
  reskin(me.Wolf3D_Outfit_Footwear, compact(me.Wolf3D_Outfit_Footwear.geometry, all(me.Wolf3D_Outfit_Footwear)), M.leather, 'juttis');
  reskin(me.Wolf3D_Body, compact(me.Wolf3D_Body.geometry, filter(all(me.Wolf3D_Body), (i) => /Hand/.test(mainBone(me.Wolf3D_Body, i)))), hands, 'hands');

  // ---- Nehru jacket ----
  const T = torsoBlend(B), y0 = neck.y + 0.018, y1 = hip.y - 0.1 * H;
  const jr = outline(pts, ramp(y0, y1, 16), cz, { band: 0.035, harm: 5 });
  const front = (a: number) => Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.5) ** 2));
  // shoulder line: neck -> point of the shoulder (where the sleeve cap starts), then straight down the body
  const capTop = sleeve.reduce((m, i) => Math.max(m, posed(top, i).y), 0), K1 = 0.2, ksh = (y0 - (shY - 0.012)) / (y0 - y1);
  const ysh = (a: number) => lerp(shY - 0.02, capTop - 0.004, Math.pow(Math.abs(Math.sin(a)), 3)), rsh = (a: number) => jr(ksh + 0.05, a) + 0.011;
  const jack = (k: number, a: number): [number, number] => {
    if (k < K1) { const t = k / K1; return [lerp(0.071, rsh(a), Math.pow(t, 0.9)), lerp(y0, ysh(a), Math.pow(t, 1.5))]; }
    const t = (k - K1) / (1 - K1), y = lerp(ysh(a), y1, t), q = (y0 - y) / (y0 - y1);
    return [lerp(rsh(a), jr(Math.max(q, ksh + 0.05), a) + 0.011, smooth(t, 0, 0.12)) + t * t * 0.012, y];
  };
  skinTo(root, grid(50, 84, (k, u) => { const a = u * TAU, [r, y] = jack(k, a), dip = front(a) * k * 0.012; return [Math.sin(a) * r, y - dip, lerp(neck.z + 0.008, cz, smooth(k, 0, K1)) + Math.cos(a) * r, u + 0.5, 1 - (y0 - y) / (y0 - y1)]; }, true), M.jacket, 'jacket', T.bones, T.w);
  // stand collar, open at the front
  skinTo(root, grid(8, 56, (k, u) => { const a = 0.13 + u * (TAU - 0.26), r = lerp(0.0725, 0.0745, k) + (k > 0.9 ? 0.003 : 0); return [Math.sin(a) * r, y0 + 0.037 - k * 0.048 - front(a) * 0.014, neck.z + 0.008 + Math.cos(a) * r, u, 0.94 - k * 0.07]; }), M.jacket, 'collar', T.bones, () => [4, 4, 0]);
  // kurta collar showing above it
  skinTo(root, grid(3, 40, (k, u) => { const a = 0.26 + u * (TAU - 0.52), r = lerp(0.069, 0.0705, k); return [Math.sin(a) * r, y0 + 0.044 - k * 0.03 - front(a) * 0.012, neck.z + 0.008 + Math.cos(a) * r, u, 0.5]; }), M.ivory, 'kurta_collar', T.bones, () => [4, 4, 0]);

  // ---- kurta below the jacket ----
  const kt = y1 + 0.07, kb = 0.3 * H, hull = outline(pts, ramp(hip.y - 0.02, kb, 10), hip.z, { band: 0.05, harm: 4, hull: true });
  let hipMax: (a: number) => number = (a) => Math.max(hull(0, a), hull(0.15, a));
  skinTo(root, grid(34, 108, (k, u) => {
    const a = u * TAU, y = lerp(kt, kb, k), inJ = jack(0.96, a)[0] - 0.016, f = smooth(k, 0.06, 0.5);
    const body = hipMax(a) * (1.02 + k * 0.1) + 0.012;
    const fold = (Math.sin(a * 8 + Math.sin(a * 3)) * 0.0075 + Math.sin(a * 17 + 1) * 0.0028) * smooth(k, 0.1, 0.9);
    const slit = Math.exp(-(((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - Math.PI / 2) / 0.06) ** 2)) * smooth(k, 0.45, 1) * 0.02;
    const r = lerp(inJ, body, f) + fold - slit;
    return [Math.sin(a) * r, y, lerp(cz, hip.z, f) + Math.cos(a) * r, u + 0.5, 1 - k];
  }, true), M.kurta, 'stand_kurta', [B.Hips, B.LeftUpLeg, B.RightUpLeg], (v) => [0, v.x > 0 ? 1 : 2, smooth(hip.y - v.y, 0.02, 0.45) * 0.35 * smooth(Math.abs(v.x), 0, 0.05)]);
  pin(B.Hips, lap(hip, H, { w: 0.128, knee: 0, hem: -0.07 * H, thick: 0.062, flare: 0.05, pleats: 7 }), M.kurta, 'sit_kurta');

  // ---- safa ----
  const hl = cap.hairline, crown = V(0, cap.centre.y + 0.045, (hl.z + (cap.centre.z * 2 - hl.z)) / 2 - 0.004);
  buildSafa(B.Head, crown, M, 0.094);
  for (const n in me) me[n].removeFromParent();
  void landmark; void headB;
  return root;
}

function buildSafa(head: THREE.Bone, c: THREE.Vector3, M: ReturnType<typeof materials>, R: number) {
  const rows = 40, cols = 128;
  // body: a ring of twisted rope folds that sits on the brow and rises to one side
  const ring = grid(rows, cols, (k, w) => {
    const u = w * TAU, v = k * TAU + Math.PI; // the uv seam is on the inside
    const ph = v * 3 + u * 2, rope = Math.pow(Math.abs(Math.cos(ph / 2)), 0.6);
    const rr = 0.037 + rope * 0.0095 + Math.sin(u * 2 + 0.6) * 0.003, lift = Math.max(0, Math.sin(v));
    const cr = R * 0.9 + Math.cos(v) * rr;
    return [Math.sin(u) * cr * 0.9, Math.sin(v) * rr * (1.28 + 0.34 * lift + 0.14 * Math.sin(u + 0.7) * lift) + Math.cos(u) * 0.007, Math.cos(u) * cr * 1.1, w * 3 + k, k * 2];
  }, true);
  const dome = grid(14, 64, (k, w) => { const u = w * TAU, t = k * 1.5; const r = Math.sin(t) * R * 0.95; return [Math.sin(u) * r * 0.92, 0.036 + Math.cos(t) * 0.052 + Math.sin(u * 6 + t * 5) * 0.0022, Math.cos(u) * r * 1.08, w * 2 + k * 0.6, k]; }, true);
  const tail = grid(34, 14, (k, w) => { const s = w - 0.5, wd = 0.046 + k * 0.05; return [s * 2 * wd * 0.8 + Math.sin(k * 3) * 0.012 + 0.012, 0.012 - k * 0.56, -(R * 1.22 + Math.sin(Math.min(1, k * 2.2) * Math.PI / 2) * 0.052) - Math.cos(s * 15) * 0.008 * (0.35 + k) - k * 0.012, w, k * 2.4]; });
  const g = mergeGeometries([ring, dome, tail])!; g.translate(c.x, c.y, c.z); g.rotateX(0);
  pin(head, g, M.safa, 'safa');
  const turra = grid(10, 18, (k, w) => { const a = (w - 0.5) * 1.5; const r = 0.012 + k * 0.085; return [0.034 + Math.sin(a) * r * 0.8, 0.05 + Math.cos(a) * r, R * 0.62 - k * 0.026 + Math.sin(w * 40) * 0.0035 * k, w * 1.2, k]; }); turra.translate(c.x, c.y, c.z); pin(head, turra, M.safa, 'turra');
  const jewel = new THREE.SphereGeometry(0.0125, 18, 12); jewel.scale(0.85, 1.25, 0.55); jewel.translate(c.x + 0.034, c.y + 0.038, c.z + R * 1.1 + 0.032);
  const drops: THREE.BufferGeometry[] = [jewel]; for (const [dx, dy, r] of [[-0.013, -0.004, 0.0045], [0.013, -0.004, 0.0045], [0, -0.02, 0.005]]) { const s = new THREE.SphereGeometry(r, 10, 8); s.translate(c.x + 0.034 + dx, c.y + 0.038 + dy, c.z + R * 1.1 + 0.033); drops.push(s); }
  pin(head, mergeGeometries(drops)!, M.gold, 'sarpech');
}

// ============================================================ woman
export function bakeWoman(src: THREE.Object3D, donor: THREE.Object3D) {
  const root = src, H = 1.62, M = materials();
  root.updateMatrixWorld(true);
  const B = bonesOf(root); let body!: THREE.SkinnedMesh; root.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) body = n as THREE.SkinnedMesh; });
  root.scale.multiplyScalar((H * 0.885) / wp(B.Head).y); root.updateMatrixWorld(true);
  stand(root, B);
  const hip = wp(B.Hips), neck = wp(B.Neck), elbow = wp(B.LeftForeArm).y, sh = wp(B.LeftArm);

  // ---- the sculpted head, carried by this skeleton's head bone ----
  donor.updateMatrixWorld(true);
  const DB = bonesOf(donor), dm: Record<string, THREE.SkinnedMesh> = {}; donor.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) dm[n.name] = n as THREE.SkinnedMesh; });
  const all = (m: THREE.SkinnedMesh) => Array.from(m.geometry.index!.array as ArrayLike<number>);
  const hg = freeze(dm.Wolf3D_Head, all(dm.Wolf3D_Head)), eyes = ['EyeLeft', 'EyeRight'].map((n) => freeze(dm[n], all(dm[n])));
  const dn = wp(DB.Neck), dh = wp(DB.Head), ks = (H / (dh.y / 0.91)) * 0.965;
  for (const g of [hg, ...eyes]) { g.translate(-dn.x, -dn.y, -dn.z); g.scale(ks, ks, ks); }
  feminise(hg, eyes); trimNeck(hg, V(0, 0, 0.004), 0.04, 0.045, 0.03); weldNormals(hg);
  const cap = hairCap(hg, { woman: true });
  for (const g of [hg, ...eyes, cap.geo]) g.translate(neck.x, neck.y - 0.004, neck.z + 0.004);
  const off = V(neck.x, neck.y - 0.004, neck.z + 0.004), skull = cap.centre.clone().add(off), hl = cap.hairline.clone().add(off), ear = cap.ear.clone().add(off);
  const TONE: [number, number, number] = [186, 129, 93];
  const skin = std('skin', { map: paintFace((dm.Wolf3D_Head.material as THREE.MeshStandardMaterial).map!.image as CanvasImageSource, { skin: TONE, woman: true }), roughness: 0.52 });
  const plain = std('skin_plain', { color: new THREE.Color().setRGB(TONE[0] / 255, TONE[1] / 255, TONE[2] / 255, THREE.SRGBColorSpace), roughness: 0.58 });
  const eye = std('eye', { map: (dm.EyeLeft.material as THREE.MeshStandardMaterial).map, roughness: 0.1, color: 0xe6dfd8 });
  pin(B.Head, hg, skin, 'head'); pin(B.Head, mergeGeometries(eyes)!, eye, 'eyes'); pin(B.Head, cap.geo, M.hair, 'hair');

  // ---- what stays visible of the body: upper chest, arms, hands ----
  body.skeleton.update();
  const main = islands(body.geometry)[0], cache = new Map<number, THREE.Vector3>(), pw = (i: number) => cache.get(i) ?? (cache.set(i, posed(body, i)), cache.get(i)!);
  const neckline = (v: THREE.Vector3) => neck.y - 0.02 * H - Math.max(0, v.z - neck.z) * 0.34 - 0.03 * H * smooth(0.085 - Math.abs(v.x), 0, 0.085) * (v.z > neck.z ? 1 : 0.4);
  const isArm = (b: string) => /^(Left|Right)Arm$/.test(b);
  const visible = filter(main, (i) => { const b = mainBone(body, i), v = pw(i); if (/Head/.test(b)) return false; if (/ForeArm|Hand/.test(b)) return true; if (isArm(b)) return v.y < elbow + (sh.y - elbow) * 0.34; if (/Neck/.test(b)) return v.y < neck.y + 0.02; return /Spine2|Shoulder|Spine1/.test(b) && v.y > neckline(v) - 0.03; });
  reskin(body, compact(body.geometry, visible), plain, 'skin_body');

  // ---- choli: a fitted shell over the torso and upper arms ----
  const cut = elbow + (sh.y - elbow) * 0.2;
  const f0 = (i: number) => { const b = mainBone(body, i), v = pw(i); if (isArm(b)) return cut - v.y; if (/Shoulder|Spine|Hips|Neck/.test(b)) return Math.max(v.y - neckline(v), hip.y + 0.01 - v.y); return 1; };
  const ct = filter(main, (i) => f0(i) < 0 && !/Neck|Head/.test(mainBone(body, i)), true).filter(() => true);
  const cgRaw = compact(body.geometry, ct), cg = cgRaw, cp = cg.attributes.position as THREE.BufferAttribute, cn = cg.attributes.normal, cu = cg.attributes.uv as THREE.BufferAttribute, used: number[] = [];
  { const seen = new Set<number>(); for (const i of ct) if (!seen.has(i)) { seen.add(i); used.push(i); } }
  const armDir = { Left: wp(B.LeftForeArm).sub(wp(B.LeftArm)), Right: wp(B.RightForeArm).sub(wp(B.RightArm)) };
  const n = V();
  for (let i = 0; i < cp.count; i++) {
    n.set(cn.getX(i), cn.getY(i), cn.getZ(i)).normalize().multiplyScalar(0.0085);
    cp.setXYZ(i, cp.getX(i) + n.x, cp.getY(i) + n.y, cp.getZ(i) + n.z);
    const v = pw(used[i]), b = mainBone(body, used[i]);
    if (isArm(b)) { const L = b.startsWith('Left') ? 'Left' : 'Right', o = wp(B[`${L}Arm`]), t = v.clone().sub(o).dot(armDir[L]) / armDir[L].lengthSq(), end = (sh.y - cut) / (sh.y - elbow); cu.setXY(i, (v.z - o.z) * 7 + 0.5, clamp(t / end, 0, 1) * 0.3); /* v 0.3 = sleeve hem */ }
    else cu.setXY(i, Math.atan2(v.x, v.z - neck.z) / TAU * 3 + 0.5, 0.35 + (neck.y - v.y) * 1.5);
  }
  const cc = clip(cg, used.map((i) => f0(i)));
  reskin(body, cc.geo, M.choli, 'choli');
  // gota piping along the cut neckline
  { const edge: THREE.Vector3[][] = chain(cc.cuts.map(([a, b, t, c, d2, t2]) => [pw(used[a]).clone().lerp(pw(used[b]), t), pw(used[c]).clone().lerp(pw(used[d2]), t2)] as [THREE.Vector3, THREE.Vector3]).filter(([p]) => p.y > neck.y - 0.14 * H && Math.abs(p.x) < 0.16));
    const gs = edge.filter((e) => e.length > 14).map((e) => { for (let q = 0; q < 4; q++) for (let i = 1; i < e.length - 1; i++) e[i].lerp(e[i - 1].clone().add(e[i + 1]).multiplyScalar(0.5), 0.5); const c = V(0, 0, neck.z); const out = e.map((p) => { const o = p.clone().sub(c); o.y = 0; o.normalize(); return p.clone().addScaledVector(o, 0.0085); }); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(out), out.length * 2, 0.0034, 7); });
    if (gs.length) skinTo(root, mergeGeometries(gs)!, M.gold, 'neck_trim', torsoBlend(B).bones, torsoBlend(B).w); }
  const trim: THREE.BufferGeometry[] = [];
  for (const L of ['Left', 'Right'] as const) {
    const a = wp(B[`${L}Arm`]), b = wp(B[`${L}ForeArm`]), dir = b.clone().sub(a).normalize(), k = (sh.y - cut) / (sh.y - elbow);
    // measure the sleeve opening so the gold trim sits on it
    const at = a.clone().lerp(b, k), ring = used.filter((i) => isArm(mainBone(body, i)) && bn(mainBone(body, i)).startsWith(L) && Math.abs(pw(i).clone().sub(at).dot(dir)) < 0.02).map((i) => pw(i));
    const c = ring.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / Math.max(1, ring.length)), r = ring.reduce((s, p) => s + p.distanceTo(c), 0) / Math.max(1, ring.length);
    const t = new THREE.TorusGeometry(r + 0.009, 0.0042, 8, 30); t.scale(1, 1, 2.4); t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir)); t.translate(c.x, c.y, c.z);
    pin(B[`${L}Arm`], t, M.gold, `trim_${L}`);
  }
  void trim;

  // ---- ghagra ----
  const waist = hip.y + 0.05 * H, T = torsoBlend(B);
  const bodyPts = [...new Set(main)].filter((i) => /Spine|Hips/.test(mainBone(body, i))).map(pw);
  const wr = outline(bodyPts, ramp(waist + 0.03, waist - 0.06, 4), hip.z, { band: 0.02, harm: 3 });
  const sk = grid(46, 220, (k, u) => {
    const a = u * TAU, w0 = wr(0.4, a) + 0.012, base = w0 + 0.05 * H * smooth(k, 0, 0.22) + Math.pow(k, 1.25) * 0.165 * H;
    const sharp = (x: number) => Math.sign(Math.sin(x)) * Math.pow(Math.abs(Math.sin(x)), 0.75);
    const pl = sharp(a * 26 + Math.sin(a * 3) * 0.8) * (0.0018 + k * 0.0145) + Math.sin(a * 9 + 1.3) * k * 0.012 + Math.sin(a * 4 + 0.4) * k * 0.01;
    const r = base + pl;
    return [hip.x + Math.sin(a) * r, lerp(waist, 0.028 * H, k) + Math.sin(a * 9 + 1.3) * k * 0.004, hip.z + Math.cos(a) * r, u, 1 - k];
  }, true);
  const skWorld = sk.clone(); pin(B.Hips, sk, M.ghagra, 'stand_ghagra');
  pin(B.Hips, lap(hip, H, { w: 0.15, knee: 0, hem: -0.275 * H, thick: 0.062, flare: 0.24, pleats: 22 }), M.ghagra, 'sit_ghagra');
  const belt = grid(6, 64, (k, u) => { const a = u * TAU, r = wr(0.35, a) + 0.0165 + Math.sin(k * Math.PI) * 0.003; return [hip.x + Math.sin(a) * r, waist + 0.013 - k * 0.028, hip.z + Math.cos(a) * r, u * 10, k]; }, true);
  const beltWorld = belt.clone(); pin(B.Hips, belt, M.gold, 'kamarbandh');

  // ---- odhni ----
  const ray = new THREE.Raycaster(), bare = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position.clone()); o.setIndex(g.index!.clone()); return o; },
    choliWorld = new THREE.Mesh(freeze(body, [...ct, ...visible]), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), dressed = new THREE.Mesh(mergeGeometries([bare(choliWorld.geometry), bare(skWorld), bare(beltWorld)])!, choliWorld.material);
  const capMesh = new THREE.Mesh(mergeGeometries([cap.geo.clone().deleteAttribute('normal'), hg.clone().deleteAttribute('normal')].map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; }))!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const hit = (m: THREE.Mesh, o: THREE.Vector3, d: THREE.Vector3) => { ray.set(o, d); const h = ray.intersectObject(m, false); return h.length ? h[h.length - 1].distance : 0; };
  const rows = 56, cols = 64, c0 = V(0, skull.y, skull.z), shoulderY = neck.y - 0.028 * H;
  // how far round the sheet reaches at the head: from the parting back to just behind the ears
  const veil = grid(rows, cols, (v, w) => {
    const u = w * 2 - 1, s = Math.sign(u) || 1, au = Math.abs(u), vh = 0.42;
    let p: THREE.Vector3;
    const headPt = (k: number) => {
      // rows run from the front edge (over the hair, behind the hairline) backwards and down; columns go side to side
      const th = lerp(-0.62, 1.95, k);                                   // front edge -> nape, along the top
      const side = u * 1.66;                                              // ear to ear
      const dir = V(Math.sin(side), Math.cos(side) * Math.cos(th), -Math.cos(side) * Math.sin(th)).normalize();
      const front = V(0, 0, 1);
      dir.addScaledVector(front, -0.1 * au).normalize();
      let r = 0.075; for (const q of [-0.22, -0.1, 0, 0.1, 0.22]) r = Math.max(r, hit(capMesh, c0, dir.clone().applyAxisAngle(V(0, 0, 1), q)) * (1 - Math.abs(q) * 0.12)); r += 0.0055 + 0.004 * au;
      return c0.clone().addScaledVector(dir, r);
    };
    if (v <= vh) p = headPt(v / vh);
    else {
      const k = (v - vh) / (1 - vh), a = headPt(1), hem = waist - (0.2 - 0.04 * au) * H;
      const ang = u * 1.5, R = lerp(0.1, 0.155, smooth(k, 0, 0.35)) + smooth(k, 0.55, 1) * 0.05, zc = neck.z - 0.012;
      const b = V(Math.sin(ang) * R * 1.12, lerp(shoulderY, hem, smooth(k, 0.1, 1)), zc - Math.cos(ang) * R * 0.82 - 0.012 * k);
      p = a.lerp(b, smooth(k, 0, 0.3)); p.y = lerp(headPt(1).y, hem, Math.pow(k, 0.95));
    }
    const fold = Math.sin(u * 19 + v * 2) * 0.0062 * smooth(v, 0.25, 0.75) + Math.sin(u * 43) * 0.002 * smooth(v, 0.3, 0.8);
    p.x += s * Math.abs(Math.sin(u)) * fold * 0.6; p.z -= fold;
    return [p.x, p.y, p.z, w, 1 - v];
  });
  skinTo(root, veil, M.odhni, 'odhni', [B.Spine1, B.Spine2, B.Neck, B.Head], (v) => v.y > neck.y + 0.06 ? [3, 3, 0] : v.y > shoulderY ? [1, 3, smooth(v.y, shoulderY, neck.y + 0.06)] : [0, 1, smooth(v.y, waist, shoulderY)]);
  // both side falls: from beside the face, over each shoulder and down the front; one is tucked across at the waist
  for (const sd of [1, -1]) {
    const path = sd > 0
      ? [V(0.098, shoulderY - 0.03, neck.z - 0.07), V(0.1, shoulderY + 0.012, neck.z - 0.02), V(0.104, shoulderY + 0.004, neck.z + 0.035), V(0.1, neck.y - 0.1 * H, neck.z + 0.1), V(0.055, neck.y - 0.19 * H, neck.z + 0.1), V(-0.02, waist + 0.012, neck.z + 0.1)]
      : [V(-0.11, shoulderY - 0.03, neck.z - 0.07), V(-0.112, shoulderY + 0.012, neck.z - 0.02), V(-0.118, shoulderY + 0.004, neck.z + 0.03), V(-0.122, neck.y - 0.1 * H, neck.z + 0.08), V(-0.122, neck.y - 0.22 * H, neck.z + 0.07), V(-0.13, waist - 0.12 * H, neck.z + 0.09)];
    const c = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const strip = grid(48, 22, (k, w) => {
      const p = c.getPoint(k), e = w - 0.5, wd = lerp(0.07, sd > 0 ? 0.135 : 0.1, smooth(k, 0.1, 0.5)) * (sd > 0 ? 1 - smooth(k, 0.7, 1) * 0.5 : 1);
      const x = p.x + e * wd * lerp(0.7, 1, smooth(k, 0, 0.35)) * sd, y = p.y + e * wd * -0.28 * smooth(k, 0.25, 0.6);
      let z = p.z;
      if (k < 0.34) { ray.set(V(x, neck.y + 0.4, p.z), V(0, -1, 0)); const h = ray.intersectObject(choliWorld, false); const top = h.length ? h[0].point.y : -9; if (top > shoulderY - 0.12) return [x, Math.max(y, top) + 0.02 + Math.sin(w * 22) * 0.003, z, w * 0.3, (1 - k) * 1.35]; }
      { let zz = -9; for (const ox of [-0.022, 0, 0.022]) { ray.set(V(x + ox, y, neck.z + 0.6), V(0, 0, -1)); const h = ray.intersectObject(dressed, false); if (h.length) zz = Math.max(zz, h[0].point.z); } z = Math.max(zz, p.z - 0.07) + (y < waist + 0.03 ? 0.012 : 0.0235); }
      z += Math.sin(w * 22 + k * 3) * 0.0042 * smooth(k, 0.1, 0.5);
      return [x, y, z, w * 0.3, (1 - k) * 1.35];
    });
    skinTo(root, strip, M.odhni, sd > 0 ? 'stand_pallu_l' : 'pallu_r', [B.Spine1, B.Spine2, B.Neck, B.Head], (v) => v.y > neck.y + 0.06 ? [3, 3, 0] : v.y > shoulderY ? [1, 3, smooth(v.y, shoulderY, neck.y + 0.06)] : [0, 1, smooth(v.y, waist, shoulderY)]);
  }

  // ---- jewellery ----
  const hd: THREE.BufferGeometry[] = [], headMesh = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const zAt = (x: number, y: number) => { ray.set(V(x, y, skull.z + 0.5), V(0, 0, -1)); const h = ray.intersectObject(headMesh, false); return h.length ? h[0].point.z : hl.z; };
  const by = hl.y - 0.012; const borla = new THREE.SphereGeometry(0.0098, 20, 14); borla.translate(0, by, zAt(0, by) + 0.007); hd.push(borla);
  for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.36, s = new THREE.SphereGeometry(0.0024, 8, 6); s.translate(Math.cos(a) * 0.0125, by + Math.sin(a) * 0.0125, zAt(0, by) + 0.007); hd.push(s); }
  // chain along the parting
  for (let i = 0; i < 16; i++) { const t = i * 0.045, dir = V(0, Math.cos(0.62 - t * 1.0), Math.sin(0.62 - t)).normalize(), d = V(0, hl.y + 0.004 - skull.y, hl.z - skull.z).normalize().lerp(V(0, 1, 0.1).normalize(), i / 15).normalize(); void dir; const r = hit(capMesh, c0, d) + 0.0015, s = new THREE.SphereGeometry(0.0021, 6, 6); s.translate(0, c0.y + d.y * r, c0.z + d.z * r); hd.push(s); }
  for (const sd of [-1, 1]) {
    const ex = sd * (Math.abs(ear.x) + 0.004), ey = ear.y - 0.02, ez = ear.z + 0.006;
    const st = new THREE.SphereGeometry(0.0062, 12, 10); st.translate(ex, ey, ez); const dome = new THREE.SphereGeometry(0.0125, 18, 10, 0, TAU, 0, Math.PI / 2); dome.translate(ex, ey - 0.026, ez); hd.push(st, dome);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, s = new THREE.SphereGeometry(0.0022, 6, 6); s.translate(ex + Math.cos(a) * 0.0115, ey - 0.029, ez + Math.sin(a) * 0.0115); hd.push(s); }
  }
  // nath: small ring on the left nostril
  { const nl = landmark(hg, 0.553, 0.415), t = new THREE.TorusGeometry(0.0068, 0.0007, 6, 24); t.rotateY(0.9); t.translate(nl.x + 0.0012, nl.y - 0.004, nl.z + 0.003); hd.push(t); }
  const strip = (g: THREE.BufferGeometry) => { const q = g.index ? g : g; return q; };
  pin(B.Head, mergeGeometries(hd.map(strip))!, M.gold, 'borla');
  // hasli and haar resting on the chest
  const nk: THREE.BufferGeometry[] = [];
  for (const [r, drop, t] of [[0.061, 0.0, 0.0042], [0.072, 0.03, 0.0026], [0.085, 0.062, 0.0032]] as const) {
    const ptsN: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * TAU, x = Math.sin(a) * r, f = Math.max(0, Math.cos(a)), y0 = neck.y - 0.012 - drop * Math.pow(f, 0.8) - f * 0.012; let z = neck.z + 0.004 + Math.cos(a) * r * 0.9;
      if (Math.cos(a) > -0.2) { ray.set(V(x, y0, neck.z + 0.5), V(0, 0, -1)); const h = ray.intersectObject(choliWorld, false); if (h.length) z = Math.max(z * 0 + h[0].point.z + t + 0.003, neck.z - 0.02); }
      ptsN.push(V(x, y0, z));
    }
    for (let q = 0; q < 3; q++) for (let i = 0; i < 64; i++) { const A = ptsN[(i + 63) % 64], C = ptsN[(i + 1) % 64]; ptsN[i].lerp(A.clone().add(C).multiplyScalar(0.5), 0.5); }
    nk.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsN.slice(0, 64), true), 96, t, 7, true));
    if (drop > 0.02) for (let i = -8; i <= 8; i++) { const k = ((i / 8) * 11 + 64) % 64, p = ptsN[Math.round(k) % 64], s = new THREE.SphereGeometry(t * 1.6, 8, 6); s.translate(p.x, p.y - t * 2.2, p.z + 0.001); nk.push(s); }
  }
  pin(B.Spine2, mergeGeometries(nk)!, M.gold, 'haar');
  // chooda: red, white and gold bangles
  for (const L of ['Left', 'Right']) {
    const a = wp(B[`${L}ForeArm`]), b = wp(B[`${L}Hand`]), dir = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir);
    const set: Record<string, THREE.BufferGeometry[]> = { gold: [], red: [], white: [] };
    const x1 = V(0, 0, 1).applyQuaternion(q).cross(V(0, 0, 1)).normalize(), x2 = dir.clone().cross(x1).normalize();
    for (let i = 0; i < 13; i++) {
      // measure the arm here: rays from all round towards the bone
      const c = a.clone().lerp(b, 0.5 + i * 0.034), hits: THREE.Vector3[] = [];
      for (let j = 0; j < 16; j++) { const t = (j / 16) * TAU, o = x1.clone().multiplyScalar(Math.cos(t)).addScaledVector(x2, Math.sin(t)); ray.set(c.clone().addScaledVector(o, 0.09), o.clone().negate()); const h = ray.intersectObject(choliWorld, false).filter((k) => k.distance < 0.1); if (h.length) hits.push(h[0].point); }
      if (hits.length < 8) continue;
      const cc = hits.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / hits.length), r = hits.reduce((s, p) => Math.max(s, p.distanceTo(cc)), 0);
      const t = new THREE.TorusGeometry(r + 0.0028, 0.0034, 8, 28); t.applyQuaternion(q); t.translate(cc.x, cc.y, cc.z); set[i % 6 === 0 ? 'gold' : i % 3 === 1 ? 'white' : 'red'].push(t);
    }
    pin(B[`${L}ForeArm`], mergeGeometries(set.gold)!, M.gold, `kada_${L}`); pin(B[`${L}ForeArm`], mergeGeometries(set.red)!, M.red, `chooda_${L}`); pin(B[`${L}ForeArm`], mergeGeometries(set.white)!, M.white, `choodaw_${L}`);
  }
  body.removeFromParent();
  void T;
  return root;
}
