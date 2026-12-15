// Faces: paints an Indian complexion, brows, kajal, lips and bindi onto the realistic head's
// texture, sculpts a woman's face from it, and grows fitted hair. Offline only (see bake.ts).
import * as THREE from 'three';

const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils;
const S = 1024;
type RGB = [number, number, number];

export interface FaceLook { skin: RGB; woman: boolean }

/** repaint the skin atlas. Landmarks are in 0..1 UV space (the atlas is a frontal projection) */
export function paintFace(src: CanvasImageSource, o: FaceLook) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, S, S);

  // 1. erase the painted brows: pull clean forehead skin down over them
  const im = g.getImageData(0, 0, S, S), d = im.data, orig = d.slice();
  const at = (x: number, y: number) => (Math.round(clamp(y, 0, 1023)) * S + Math.round(clamp(x, 0, 1023))) * 4;
  for (const sd of [-1, 1]) {
    for (let y = 0.245; y < 0.318; y += 1 / S) for (let u = 0.02; u < 0.162; u += 1 / S) {
      const x = 0.5 + sd * u, line = lerp(0.302, 0.268, smooth(u, 0.033, 0.145));         // brow centre line
      const m = (1 - smooth(Math.abs(y - line), 0.014, 0.023)) * smooth(u, 0.022, 0.032) * (1 - smooth(u, 0.15, 0.16));
      if (m <= 0) continue;
      const a = at(x * S, y * S), t = at(x * S, (line - 0.027) * S), b = at((0.5 + sd * Math.min(u, 0.15)) * S, (line - 0.03) * S);
      for (let k = 0; k < 3; k++) d[a + k] = lerp(orig[a + k], (orig[t + k] + orig[b + k]) / 2, m);
    }
  }
  // 2. complexion: keep the painted light and shade, change the colour
  const ref = [186, 146, 134];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, u = x / S, v = y / S;
    const l = (d[i] * 0.4 + d[i + 1] * 0.45 + d[i + 2] * 0.15) / (ref[0] * 0.4 + ref[1] * 0.45 + ref[2] * 0.15);
    const q = Math.pow(l, o.woman ? 0.72 : 0.92);
    const red = clamp((d[i] / Math.max(1, d[i + 1]) - 1.27) * 1.6, -0.1, 0.5);   // natural redness stays
    let R = o.skin[0] * q * (1 + red * 0.1), G = o.skin[1] * q * (1 - red * 0.12), B = o.skin[2] * q * (1 - red * 0.1);
    // the mouth interior and everything outside the face front: plain tone
    const q2 = lerp(q, 1, 0.8);
    const face = 1 - smooth(Math.hypot((u - 0.5) / 0.34, (v - 0.4) / 0.36), 0.8, 1.1);
    R = lerp(o.skin[0] * q2, R, face); G = lerp(o.skin[1] * q2, G, face); B = lerp(o.skin[2] * q2, B, face);
    // fine pores so it never looks like plastic
    const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 * 5;
    d[i] = clamp(R + n, 0, 255); d[i + 1] = clamp(G + n, 0, 255); d[i + 2] = clamp(B + n, 0, 255);
  }
  g.putImageData(im, 0, 0);

  const P = (x: number, y: number) => [x * S, y * S] as const;
  const soft = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    g.save(); g.translate(...P(x, y)); g.scale(rx * S, ry * S); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, col.replace('A', String(a))); r.addColorStop(0.55, col.replace('A', String(a * 0.55))); r.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // 3. lips
  g.save();
  g.filter = 'blur(2.2px)';
  const lipPath = () => {
    g.beginPath(); g.moveTo(...P(0.418, 0.489));
    g.bezierCurveTo(...P(0.448, 0.472), ...P(0.472, 0.461), ...P(0.487, 0.4635));
    g.quadraticCurveTo(...P(0.5, 0.4685), ...P(0.513, 0.4635));
    g.bezierCurveTo(...P(0.528, 0.461), ...P(0.552, 0.472), ...P(0.582, 0.489));
    g.bezierCurveTo(...P(0.556, 0.508), ...P(0.53, 0.5155), ...P(0.5, 0.5155));
    g.bezierCurveTo(...P(0.47, 0.5155), ...P(0.444, 0.508), ...P(0.418, 0.489));
  };
  lipPath(); g.fillStyle = o.woman ? 'rgba(150,38,48,.86)' : 'rgba(116,62,50,.42)'; g.fill();
  g.filter = 'blur(3px)'; g.strokeStyle = o.woman ? 'rgba(70,10,20,.7)' : 'rgba(50,22,16,.6)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(...P(0.422, 0.4885)); g.quadraticCurveTo(...P(0.462, 0.4855), ...P(0.5, 0.4885)); g.quadraticCurveTo(...P(0.538, 0.4855), ...P(0.578, 0.4885)); g.stroke();
  g.restore();
  if (o.woman) soft(0.5, 0.503, 0.032, 0.007, 'rgba(255,190,180,A)', 0.4);

  // 4. eyes: kajal for her, darker lash line for him
  for (const sd of [-1, 1]) {
    const X = (u: number) => 0.5 + sd * u;
    soft(X(0.1), 0.303, 0.062, 0.026, o.woman ? 'rgba(96,52,40,A)' : 'rgba(60,32,22,A)', o.woman ? 0.5 : 0.35);
    soft(X(0.1), 0.345, 0.05, 0.014, 'rgba(70,38,30,A)', o.woman ? 0.12 : 0.3);
    g.save(); g.lineCap = 'round'; g.filter = 'blur(0.8px)';
    g.strokeStyle = 'rgba(14,9,8,.96)'; g.lineWidth = o.woman ? 10 : 6.5;
    g.beginPath(); g.moveTo(...P(X(0.0645), 0.324)); g.bezierCurveTo(...P(X(0.078), 0.302), ...P(X(0.102), 0.2955), ...P(X(0.134), 0.307)); g.stroke();
    if (o.woman) {
      g.lineWidth = 6; g.beginPath(); g.moveTo(...P(X(0.128), 0.3055)); g.quadraticCurveTo(...P(X(0.141), 0.306), ...P(X(0.15), 0.298)); g.stroke();   // wing
      g.strokeStyle = 'rgba(16,10,9,.8)'; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(...P(X(0.0645), 0.3245)); g.bezierCurveTo(...P(X(0.08), 0.3395), ...P(X(0.112), 0.34), ...P(X(0.136), 0.31)); g.stroke();
    } else { g.strokeStyle = 'rgba(40,20,14,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(...P(X(0.066), 0.325)); g.bezierCurveTo(...P(X(0.082), 0.339), ...P(X(0.11), 0.339), ...P(X(0.134), 0.311)); g.stroke(); }
    g.restore();
    // 5. brows, hair by hair
    const n = o.woman ? 330 : 420;
    for (let i = 0; i < n; i++) {
      const k = Math.pow(rnd(), 0.9);                           // 0 = nose side, 1 = tail
      const u = lerp(0.036, o.woman ? 0.152 : 0.15, k);
      const arch = o.woman ? lerp(0.2945, 0.272, Math.sin(Math.min(1, k / 0.68) * Math.PI / 2)) + smooth(k, 0.66, 1) * 0.017 : lerp(0.297, 0.273, Math.sin(Math.min(1, k / 0.7) * Math.PI / 2)) + smooth(k, 0.7, 1) * 0.014;
      const th = (o.woman ? 0.0056 : 0.0088) * (1 - smooth(k, 0.5, 1) * 0.72) * smooth(k, -0.12, 0.14);
      const y = arch + (rnd() - 0.5) * 2 * th, len = o.woman ? 0.0115 : 0.014;
      g.strokeStyle = `rgba(${18 + rnd() * 14},${11 + rnd() * 8},${9 + rnd() * 6},${0.28 + rnd() * 0.34})`; g.lineWidth = o.woman ? 1.15 : 1.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(...P(X(u), y + 0.003)); g.lineTo(...P(X(u + len * (0.45 + k * 0.6)), y - 0.0055 * (1 - k * 1.3))); g.stroke();
    }
  }
  if (o.woman) {
    for (const sd of [-1, 1]) soft(0.5 + sd * 0.15, 0.425, 0.07, 0.045, 'rgba(176,62,52,A)', 0.2);   // warmth on the cheeks
    soft(0.5, 0.36, 0.013, 0.05, 'rgba(255,226,196,A)', 0.28);
    soft(0.5, 0.2, 0.09, 0.04, 'rgba(255,226,196,A)', 0.14);
    g.fillStyle = '#a10f1e'; g.beginPath(); g.arc(...P(0.5, 0.2735), 7.4, 0, 7); g.fill();                       // bindi
    g.fillStyle = 'rgba(255,170,160,.35)'; g.beginPath(); g.arc(0.4985 * S, 0.2715 * S, 2.2, 0, 7); g.fill();
  } else {
    // shaved cheeks and chin
    for (let i = 0; i < 15000; i++) {
      const x = 0.5 + (rnd() - 0.5) * 0.46, y = 0.43 + rnd() * 0.22, e = Math.hypot((x - 0.5) / 0.21, (y - 0.46) / 0.15);
      if (e < 0.5 && y < 0.53 && y > 0.45 && Math.abs(x - 0.5) < 0.09) continue;
      if (e > 1.15 || (y < 0.47 && Math.abs(x - 0.5) < 0.13)) continue;
      g.fillStyle = `rgba(26,16,12,${0.1 + rnd() * 0.16})`; g.fillRect(x * S, y * S, 1.2, 2);
    }
    for (const sd of [-1, 1]) for (const [dx, dy] of [[0.152, 0.318], [0.156, 0.328]]) { g.strokeStyle = 'rgba(70,38,26,.3)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...P(0.5 + sd * dx, dy)); g.lineTo(...P(0.5 + sd * (dx + 0.02), dy + 0.005)); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.mimeType = 'image/webp';
  return t;
}

/** vertex of a head geometry closest to a UV landmark */
export function landmark(g: THREE.BufferGeometry, u: number, v: number) {
  const uv = g.attributes.uv, p = g.attributes.position;
  let b = 0, bd = 9;
  for (let i = 0; i < uv.count; i++) { const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v); if (d < bd) { bd = d; b = i; } }
  return new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, b);
}

/** a softer, narrower, younger face from the same topology (metres, origin anywhere, +z forward) */
export function feminise(g: THREE.BufferGeometry, eyes: THREE.BufferGeometry[]) {
  const uv = g.attributes.uv, p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const gs = (u: number, w: number, u0: number, v0: number, su: number, sv: number) => Math.exp(-(((u - u0) / su) ** 2 + ((w - v0) / sv) ** 2));
  const mouth = landmark(g, 0.5, 0.4885), chin = landmark(g, 0.5, 0.6), nose = landmark(g, 0.5, 0.405), jawB = landmark(g, 0.5, 0.63), ear = landmark(g, 0.21, 0.34), top = landmark(g, 0.5, 0.2);
  const eyeC = [landmark(g, 0.401, 0.302), landmark(g, 0.599, 0.302)];
  const neckZ = ear.z - 0.005;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = uv.getX(i), b = uv.getY(i);
    const front = smooth(v.z, ear.z - 0.01, ear.z + 0.05);
    // jaw and chin: tapered, shorter
    const jw = smooth(mouth.y + 0.045 - v.y, 0, 0.075) * (v.y > jawB.y - 0.03 ? 1 : 0.8);
    v.x *= 1 - 0.17 * jw * front - 0.05 * front;
    v.y += 0.0065 * smooth(mouth.y - 0.008 - v.y, 0, 0.04) * front * (v.y > chin.y - 0.02 ? 1 : 0.6);
    v.z -= 0.004 * gs(a, b, 0.5, 0.57, 0.09, 0.05);
    // neck: slender
    const nk = smooth(jawB.y + 0.005 - v.y, 0, 0.04);
    v.x *= 1 - 0.17 * nk; v.z = neckZ + (v.z - neckZ) * (1 - 0.14 * nk);
    // nose
    const n = gs(a, b, 0.5, 0.405, 0.075, 0.05), br = gs(a, b, 0.5, 0.34, 0.05, 0.06);
    v.x *= 1 - 0.25 * Math.max(n, br * 0.55);
    v.z -= 0.0032 * n + 0.001 * br; v.y += 0.0015 * n;
    // lips: fuller, a hint of a smile
    const l = gs(a, b, 0.5, 0.49, 0.1, 0.034);
    v.y = lerp(v.y, mouth.y + (v.y - mouth.y) * 1.26, l); v.z += 0.0022 * l * gs(a, b, 0.5, 0.49, 0.07, 0.03); v.x *= 1 - 0.07 * l;
    const cr = gs(Math.abs(a - 0.5), b, 0.082, 0.487, 0.022, 0.014); v.y += 0.0022 * cr; v.z -= 0.0008 * cr;
    // brow ridge back, cheeks forward
    v.z -= 0.0036 * gs(Math.abs(a - 0.5), b, 0.07, 0.285, 0.09, 0.024) * (b < 0.302 ? 1 : 0.3);
    v.z += 0.0022 * gs(Math.abs(a - 0.5), b, 0.13, 0.4, 0.06, 0.05);
    v.z += 0.003 * gs(a, b, 0.5, 0.2, 0.16, 0.06);
    // larger eyes with a lifted outer corner
    for (const e of eyeC) {
      const s = Math.sign(e.x) === Math.sign(v.x) ? gs(Math.abs(a - 0.5), b, 0.1, 0.318, 0.056, 0.036) : 0;
      if (s > 0.002) { const ey = e.y - 0.005; v.x = lerp(v.x, e.x + (v.x - e.x) * 1.15, s); v.y = lerp(v.y, ey + (v.y - ey) * 1.17, s); v.y += 0.0017 * s * smooth(Math.abs(v.x) - Math.abs(e.x), 0, 0.018); }
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  void nose; void top;
  for (const e of eyes) { e.computeBoundingSphere(); const c = e.boundingSphere!.center.clone(), q = e.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).sub(c).multiplyScalar(1.08).add(c); q.setXYZ(i, v.x * 0.955, v.y, v.z - 0.0012); } }
  p.needsUpdate = true;
  g.computeVertexNormals();
}

/** smooth normals across the UV seam of the head */
export function weldNormals(g: THREE.BufferGeometry) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal as THREE.BufferAttribute, m = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 2e4)).join(); (m.get(k) ?? m.set(k, []).get(k)!).push(i); }
  const s = new THREE.Vector3(), t = new THREE.Vector3();
  for (const l of m.values()) if (l.length > 1) { s.set(0, 0, 0); for (const i of l) s.add(t.fromBufferAttribute(n, i)); s.normalize(); for (const i of l) n.setXYZ(i, s.x, s.y, s.z); }
}

/** hair that follows the skull: cast rays at the head, lift by a thickness that fades to nothing at the hairline */
export function hairCap(head: THREE.BufferGeometry, o: { woman: boolean }) {
  const ear = landmark(head, 0.21, 0.33), earT = landmark(head, 0.2, 0.29), hl = landmark(head, 0.5, o.woman ? 0.172 : 0.165), tp = landmark(head, 0.3, 0.235), side = landmark(head, 0.245, 0.31);
  const c = new THREE.Vector3(0, earT.y + 0.018, ear.z + 0.004);
  const mesh = new THREE.Mesh(head, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const th = (q: THREE.Vector3) => { const d = q.clone().sub(c).normalize(); return { t: Math.acos(d.y), f: Math.atan2(Math.abs(d.x), d.z) }; };
  const A = th(hl), B = th(tp), D = th(side), E = th(new THREE.Vector3(earT.x, o.woman ? earT.y - 0.012 : earT.y + 0.002, earT.z - 0.012));
  // hairline: polar angle as a function of the angle from the front
  const keys = [[0, A.t - (o.woman ? 0.1 : 0)], [B.f * 0.55, A.t + (o.woman ? 0.02 : -0.02)], [B.f, B.t], [D.f, D.t + (o.woman ? 0.08 : 0.28)], [E.f + 0.1, E.t], [2.35, 2.0], [Math.PI, 2.12]];
  const L = (f: number) => { for (let i = 0; i < keys.length - 1; i++) if (f <= keys[i + 1][0]) return lerp(keys[i][1], keys[i + 1][1], smooth(f, keys[i][0], keys[i + 1][0])); return keys[keys.length - 1][1]; };
  const cols = 120, rows = 44, pos: number[] = [], uv: number[] = [], idx: number[] = [], dir = new THREE.Vector3();
  const R: number[][] = [];
  for (let j = 0; j <= rows; j++) { R.push([]); for (let i = 0; i < cols; i++) {
    const f = (i / cols) * Math.PI * 2, fa = f > Math.PI ? Math.PI * 2 - f : f, t = (j / rows) * L(fa);
    dir.set(Math.sin(f) * Math.sin(t), Math.cos(t), Math.cos(f) * Math.sin(t));
    ray.set(c, dir); const h = ray.intersectObject(mesh, false); R[j].push(h.length ? h[h.length - 1].distance : NaN);
  } }
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) if (!(R[j][i] > 0.04)) R[j][i] = R[j][(i + cols - 1) % cols] || R[j - 1]?.[i] || 0.1;
  for (let pass = 0; pass < 5; pass++) { const S0 = R.map((r) => r.slice()); for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) R[j][i] = (S0[j][i] * 2 + S0[j][(i + 1) % cols] + S0[j][(i + cols - 1) % cols] + S0[j - 1][i] + S0[j + 1][i]) / 6; }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const f = (i / cols) * Math.PI * 2, fa = f > Math.PI ? Math.PI * 2 - f : f, k = j / rows, t = k * L(fa);
    const edge = 1 - smooth(k, 0.8, 1);
    let lift = (o.woman ? 0.0125 : 0.008) * Math.pow(edge, 0.5) - (k > 0.985 ? 0.0015 : 0);
    dir.set(Math.sin(f) * Math.sin(t), Math.cos(t), Math.cos(f) * Math.sin(t));
    const r = R[j][i % cols];
    if (o.woman) {
      const px = Math.abs(dir.x * r), part = Math.exp(-((px / 0.0034) ** 2)) * smooth(dir.z, -0.5, 0.1);     // centre parting
      lift = lift * (1 - 0.94 * part) + 0.0035 * Math.exp(-(((px - 0.02) / 0.018) ** 2)) * edge;
      lift += Math.sin(t * 46 + Math.cos(f) * 4) * 0.0005 * edge;
    } else lift += Math.sin(f * 60 + t * 20) * 0.0004 * edge;
    const q = c.clone().addScaledVector(dir, r + lift);
    pos.push(q.x, q.y, q.z); uv.push(o.woman ? t * 1.4 : (i / cols) * 6, o.woman ? (i / cols) * 2 : k);
    if (j < rows && i < cols) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  weldNormals(g);
  return { geo: g, centre: c, hairline: hl, ear };
}
/** combed strands */
export function hairTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#16100d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const y = Math.random() * 256, l = Math.random(); g.strokeStyle = l > 0.8 ? 'rgba(96,66,48,.35)' : l > 0.4 ? 'rgba(50,34,26,.5)' : 'rgba(4,3,3,.6)'; g.lineWidth = 0.6 + Math.random(); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 3, 160, y - 3, 256, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.userData.mimeType = 'image/webp'; return t;
}

/** the neck ends in a wide bib; gather it into a plain column that disappears inside the collar or chest */
export function trimNeck(g: THREE.BufferGeometry, neck: THREE.Vector3, r: number, from: number, drop: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = smooth(from - y, 0, 0.05); if (k <= 0) continue;
    const dx = p.getX(i) - neck.x, dz = p.getZ(i) - neck.z, d = Math.hypot(dx, dz) || 1, t = Math.min(d, r + (1 - k) * 0.012) / d;
    p.setXYZ(i, neck.x + dx * t, y - k * drop, neck.z + dz * t);
  }
}
