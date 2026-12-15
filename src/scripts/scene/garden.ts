// What grows and stands along the walk, after the photos of the real garden: clipped hedges, a strip of marigolds,
// river stones along the paving, pale stone slabs sunk in the lawn, tree seats (chabutra) round the big trees,
// and the painted poles and steel cables that carry the umbrellas.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, Batch, kalash, lathe, Solid } from './kit';
import type { HeritageMaterials, SiteKit } from './neta';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** small things whose shadow nobody would miss */
const quiet = <T extends THREE.Material>(m: T) => { m.userData.noShadow = true; return m; };
const GERU = 0xb4472c, LIME = 0xf6efdf, BRASS = 0xf2c468;

// ---------- painted leaves ----------
/** A spray of small glossy leaves, dark at the back and fresh at the tips */
function leafSpray(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!;
  let seed = 31; const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  g.translate(size / 2, size / 2);
  const leaf = (x: number, y: number, a: number, l: number, tone: number) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const hue = 96 + r() * 22, grad = g.createLinearGradient(0, 0, l, 0);
    grad.addColorStop(0, `hsl(${hue},52%,${13 + tone * 12}%)`); grad.addColorStop(1, `hsl(${hue - 10},56%,${24 + tone * 25}%)`);
    g.fillStyle = grad; g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(l * 0.28, -l * 0.34, l * 0.74, -l * 0.3, l, 0); g.bezierCurveTo(l * 0.74, l * 0.3, l * 0.28, l * 0.34, 0, 0); g.fill();
    g.strokeStyle = `hsla(${hue - 14},50%,${40 + tone * 22}%,0.75)`; g.lineWidth = size / 190; g.beginPath(); g.moveTo(l * 0.06, 0); g.lineTo(l * 0.9, 0); g.stroke();
    g.restore();
  };
  const S = size / 256;
  for (let i = 0; i < 92; i++) {
    const t = i / 92, a = r() * Math.PI * 2, d = (1 - t * 0.55) * 92 * Math.sqrt(r()) * S;
    leaf(Math.cos(a) * d, Math.sin(a) * d, a + (r() - 0.5) * 1.9, (22 + r() * 12) * S, t);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** The inside of a hedge: the same spray laid over itself until no gap is left */
function leafMass(spray: THREE.CanvasTexture) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, src = spray.image as HTMLCanvasElement;
  let seed = 77; const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  g.fillStyle = '#12240d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) { const x = r() * 256, y = r() * 256, a = r() * 6.3; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.drawImage(src, -52, -52, 104, 104); g.restore(); } }
  g.fillStyle = 'rgba(6,16,4,0.3)'; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Petals of a full marigold seen from above */
function marigoldTexture(size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, m = size / 2;
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, size, size);
  let seed = 5; const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let ring = 9; ring >= 0; ring--) {
    const R = (ring / 9) * m * 0.92, n = 6 + ring * 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.5 + r() * 0.2, w = size * 0.085, v = 150 + (9 - ring) * 6 + r() * 60;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(m + Math.cos(a) * R, m + Math.sin(a) * R, w, w * 0.62, a, 0, 7); g.fill();
      g.strokeStyle = 'rgba(60,60,60,0.5)'; g.lineWidth = 1; g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Cables and cords: thin ribbons that always face the camera and never fall below about one pixel */
export class Wires {
  private pos: number[] = []; private nxt: number[] = []; private side: number[] = []; private col: number[] = []; private idx: number[] = [];
  /** points from one end to the other; `r` is the radius in metres */
  add(points: THREE.Vector3[], r: number, color: THREE.ColorRepresentation) {
    const c = new THREE.Color(color), k0 = this.pos.length / 3;
    points.forEach((p, i) => {
      const d = (i < points.length - 1 ? points[i + 1].clone().sub(p) : p.clone().sub(points[i - 1])).normalize();
      for (const s of [-1, 1]) { this.pos.push(p.x, p.y, p.z); this.nxt.push(d.x, d.y, d.z); this.side.push(s * r); this.col.push(c.r, c.g, c.b); }
      if (i) { const k = k0 + i * 2; this.idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
  }
  /** a cord that hangs between two fixings */
  hang(a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number, color: THREE.ColorRepresentation, n = 12) {
    const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = a.clone().lerp(b, t); p.y -= 4 * sag * t * (1 - t); return p; });
    this.add(pts, r, color);
    return (t: number) => { const p = a.clone().lerp(b, t); p.y -= 4 * sag * t * (1 - t); return p; };
  }
  build(kit: SiteKit) {
    if (!this.pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('along', new THREE.Float32BufferAttribute(this.nxt, 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute(this.side, 1));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    const light = { value: 1 };
    kit.onDay((t) => { light.value = THREE.MathUtils.lerp(0.35, 1.5, t); });
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uPx: { value: 0.0016 } }]),
      vertexShader: /* glsl */ `attribute vec3 along, tint; attribute float side; uniform float uPx; varying vec3 vC; varying float vA;
        #include <fog_pars_vertex>
        void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec3 d = normalize(mat3(modelViewMatrix) * along);
          vec3 n = normalize(cross(d, normalize(mvPosition.xyz))); float r = abs(side), least = -mvPosition.z * uPx;
          vA = min(1.0, r / least + 0.12); mvPosition.xyz += n * sign(side) * max(r, least); vC = tint;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `uniform float uLight; varying vec3 vC; varying float vA;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(vC * uLight, vA);
          #include <fog_fragment>
        }`,
    });
    m.uniforms.uLight = light;
    const mesh = new THREE.Mesh(g, m);
    mesh.userData.noShadow = true;
    mesh.onBeforeRender = (renderer, _s, cam) => {
      const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
      m.uniforms.uPx.value = Math.tan(THREE.MathUtils.degToRad((cam as THREE.PerspectiveCamera).fov ?? 60) / 2) * 1.2 / Math.max(1, h);
    };
    kit.root.add(mesh);
  }
}

/** Where the paving is joined by a side path, so nothing is planted across it: [side, z from, z to] */
const GAPS: [number, number, number][] = [[-1, -11, -8.4], [-1, -20.6, -15.4], [1, -13.6, -11], [1, -24.8, -22]];
const planted = (s: number, z: number, pad = 0) => !GAPS.some(([g, a, b]) => g === s && z > a - pad && z < b + pad);

export interface TreeBase { x: number; z: number; r: number; seat: boolean; bark: THREE.Material }

export function buildGarden(kit: SiteKit, M: HeritageMaterials, p: { trees: TreeBase[]; umbrellas: { x: number; y: number; z: number }[] }) {
  const S = new Solid(), wires = new Wires();
  let seed = 1009; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const low = kit.low;

  // ---------- river stones ----------
  const pebble = mergeVertices(new THREE.IcosahedronGeometry(1, low ? 1 : 2).deleteAttribute('uv').deleteAttribute('normal'));
  { const q = pebble.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const k = 0.9 + 0.1 * Math.sin(q.getX(i) * 2.3 + 1) + 0.07 * Math.sin(q.getZ(i) * 3.1 + q.getY(i) * 2); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k * 0.62, q.getZ(i) * k * 0.82); } pebble.computeVertexNormals(); }
  const stones = new Batch(pebble, quiet(new THREE.MeshStandardMaterial({ roughness: 0.72, envMapIntensity: 0.5 })));
  const STONE = [0xdcd5c6, 0xc7bfae, 0xb3a891, 0xe6e0d3, 0x9c9282, 0xd0c4ac];
  const stone = (x: number, z: number, r: number) => stones.add(x, r * 0.3, z, r * (0.9 + rnd() * 0.5), r * (0.8 + rnd() * 0.4), r * (0.9 + rnd() * 0.3), rnd() * 6.3, STONE[Math.floor(rnd() * STONE.length)], (rnd() - 0.5) * 0.3);
  for (const s of [-1, 1]) for (let z = -0.9; z > -42.2;) { const r = 0.06 + rnd() * 0.06; stone(s * (1.67 + rnd() * 0.05), z, r); if (rnd() > 0.55) stone(s * (1.81 + rnd() * 0.05), z - 0.06, 0.035 + rnd() * 0.03); z -= r * 2.15; }

  // ---------- clipped hedge ----------
  const spray = leafSpray(low ? 128 : 256);
  const leafMat = quiet(new THREE.MeshStandardMaterial({ map: spray, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.45 }));
  const hedgeGeo = (cards: number) => {
    const L = 1.08, w = 0.46, h = 0.6, parts: THREE.BufferGeometry[] = [];
    const n = new THREE.Vector3(), q = new THREE.Quaternion(), up = V(0, 0, 1), m = new THREE.Matrix4();
    for (let i = 0; i < cards; i++) {
      const f = rnd(), u = (rnd() - 0.5) * L, end = i < cards * 0.16;
      let pos: THREE.Vector3;
      if (end) { const s = f < 0.5 ? -1 : 1; pos = V((rnd() - 0.5) * w, 0.05 + rnd() * (h - 0.06), s * L * 0.47); n.set(0, 0.2, s); }
      else if (f < 0.4) { pos = V((rnd() - 0.5) * w, h, u); n.set(pos.x / w * 0.9, 1, 0); }
      else { const s = f < 0.7 ? -1 : 1, y = 0.04 + rnd() * (h - 0.06); pos = V((s * w) / 2, y, u); n.set(s, 0.15 + Math.max(0, y - h * 0.72) * 3, 0); }
      n.normalize();
      const c = new THREE.PlaneGeometry(1, 1), k = 0.19 + rnd() * 0.08;
      q.setFromUnitVectors(up, n.clone().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.95)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.3));
      c.applyMatrix4(m.compose(pos.addScaledVector(n, -0.015 + rnd() * 0.03), q, V(k, k, k)));
      const nn = c.attributes.normal as THREE.BufferAttribute; for (let j = 0; j < nn.count; j++) nn.setXYZ(j, n.x, n.y + 0.25, n.z);
      parts.push(c);
    }
    return mergeGeometries(parts)!;
  };
  const hedge = new Batch(hedgeGeo(low ? 80 : 160), leafMat);
  const core = new Batch(new THREE.BoxGeometry(0.36, 0.53, 0.94), new THREE.MeshStandardMaterial({ map: leafMass(spray), roughness: 0.9, envMapIntensity: 0.4 }));
  for (const s of [-1, 1]) for (let z = -1.6; z > -41.6; z -= 1.0) {
    if (!planted(s, z, 0.5)) continue;
    hedge.add(s * 2.48, 0, z, 1, 0.96 + rnd() * 0.08, 1, rnd() > 0.5 ? Math.PI : 0, new THREE.Color().setHSL(0.27 + rnd() * 0.02, 0.3, 0.86).multiplyScalar(1.25));
    core.add(s * 2.48, 0.265, z);
  }

  // ---------- marigolds along the stones ----------
  const head = lathe([[0.3, -0.42], [0.8, -0.22], [1, 0.06], [0.94, 0.36], [0.62, 0.62], [0, 0.7]], low ? 7 : 10);
  { const q = head.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), k = 1 + (i % 2 ? 0.09 : -0.09) + 0.05 * Math.sin(a * 5); q.setXYZ(i, q.getX(i) * k, q.getY(i) + (i % 3) * 0.05, q.getZ(i) * k); } head.computeVertexNormals(); }
  { const uv = head.attributes.uv as THREE.BufferAttribute, q = head.attributes.position as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) { const r = Math.hypot(q.getX(i), q.getZ(i)), a = Math.atan2(q.getZ(i), q.getX(i)), k = 0.5 * Math.min(1, r * 0.55 + (0.8 - q.getY(i)) * 0.55); uv.setXY(i, 0.5 + Math.cos(a) * k, 0.5 + Math.sin(a) * k); } }
  const heads = new Batch(head, quiet(new THREE.MeshStandardMaterial({ map: marigoldTexture(), roughness: 0.8, envMapIntensity: 0.35 })));
  const plantGeo = mergeGeometries(Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; const g = new THREE.PlaneGeometry(0.3, 0.3).rotateX(-0.55 - (i % 3) * 0.25).translate(0, 0.13, 0.07).rotateY(a); const n = g.attributes.normal as THREE.BufferAttribute; for (let j = 0; j < n.count; j++) n.setXYZ(j, Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5); return g; }))!;
  const plants = new Batch(plantGeo, leafMat);
  const BLOOM = [0xff8a12, 0xff7407, 0xffb31a, 0xffc62e, 0xff9a1f, 0xf05c06];
  const marigold = (x: number, z: number, s = 1, n = 5) => {
    plants.add(x, 0, z, s, s * (0.9 + rnd() * 0.3), s, rnd() * 6.3, new THREE.Color(1.15, 1.25, 1));
    for (let i = 0; i < n; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 0.13 * s, k = (0.032 + rnd() * 0.016) * s; heads.add(x + Math.cos(a) * d, (0.185 + rnd() * 0.07) * s - d * 0.35, z + Math.sin(a) * d, k, k, k, rnd() * 6.3, BLOOM[Math.floor(rnd() * BLOOM.length)], (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7); }
  };
  for (const s of [-1, 1]) for (let z = -1.2; z > -41.8; z -= low ? 0.4 : 0.25) if (planted(s, z, 0.2)) marigold(s * (2.02 + (rnd() - 0.5) * 0.1), z, 0.95 + rnd() * 0.25, low ? 3 : 5);

  // ---------- tree seats and roots ----------
  const soil = new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 });
  const petal = new THREE.Shape([new THREE.Vector2(-0.07, 0), new THREE.Vector2(0.07, 0), new THREE.Vector2(0.058, 0.07), new THREE.Vector2(0, 0.14), new THREE.Vector2(-0.058, 0.07)]);
  const petalGeo = new THREE.ShapeGeometry(petal);
  /** the trunk spreading into roots before it meets the ground */
  const roots = ({ x, z, r, bark }: TreeBase, y: number) => {
    const lobes = 6, phase = x * 3 + z, seg = 30, rows = 7, g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true), q = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) {
      const t = q.getY(i) + 0.5, a = Math.atan2(q.getZ(i), q.getX(i)), f = (1 - t) ** 2.4;
      const R = r * (1.0 + f * 1.15 + f * 0.75 * Math.max(0, Math.sin(a * lobes * 0.5 + phase)) ** 2);
      q.setXYZ(i, Math.cos(a) * R, t * r * 2.3, Math.sin(a) * R);
    }
    const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 0.5);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, bark); m.position.set(x, y - 0.03, z); kit.root.add(m);
  };
  for (const t of p.trees) {
    if (t.seat) { // chabutra: the plastered, painted seat that goes round a big tree
      const m = at(t.x, 0, t.z);
      S.add(M.plaster, lathe([[0.98, 0.3], [1.03, 0.315], [1.03, 0.35], [1.0, 0.375], [0.7, 0.375], [0.66, 0.36], [0.66, 0.31]], 36), m, LIME);
      S.add(M.plaster, lathe([[0.94, 0.09], [0.945, 0.285], [0.98, 0.3]], 36), m, GERU);
      S.add(M.plaster, lathe([[1.02, -0.02], [1.02, 0.05], [1.0, 0.08], [0.94, 0.09]], 36), m, LIME);
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; S.add(M.plaster, petalGeo, at(t.x + Math.sin(a) * 0.95, 0.1, t.z + Math.cos(a) * 0.95, a), LIME); }
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.67, 28).rotateX(-Math.PI / 2), soil); d.position.set(t.x, 0.325, t.z); kit.root.add(d);
      for (let i = 0; i < (low ? 6 : 11); i++) { const a = (i / (low ? 6 : 11)) * 6.283 + rnd() * 0.3; marigoldUp(t.x + Math.cos(a) * 0.55, t.z + Math.sin(a) * 0.55, 0.32); }
      roots(t, 0.32);
    } else { // a ring of stones holding a bed of earth
      const R = Math.max(0.3, t.r * 3.2), n = Math.round((R * 6.283) / 0.17);
      const d = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 5, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.16, 1), soil); d.position.set(t.x, 0.004, t.z); kit.root.add(d);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; stone(t.x + Math.cos(a) * R, t.z + Math.sin(a) * R, 0.07 + rnd() * 0.035); }
      roots(t, 0.03);
    }
  }
  function marigoldUp(x: number, z: number, y: number) {
    plants.add(x, y, z, 0.75, 0.75, 0.75, rnd() * 6.3, new THREE.Color(1.15, 1.25, 1));
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.3, d = rnd() * 0.08, k = 0.03 + rnd() * 0.012; heads.add(x + Math.cos(a) * d, y + 0.12 + rnd() * 0.04, z + Math.sin(a) * d, k, k, k, rnd() * 6, BLOOM[Math.floor(rnd() * BLOOM.length)], (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6); }
  }

  // ---------- pale slabs sunk into the lawn ----------
  const slabAt = (x: number, z: number, w: number, d: number) => {
    const k = 22, pts: THREE.Vector2[] = [], a0 = rnd() * 9;
    for (let i = 0; i < k; i++) { // a squared stone whose edges were broken by hand, not sawn
      const a = (i / k) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.28, q = 1 + 0.035 * Math.sin(a * 3 + a0) + 0.028 * Math.sin(a * 7 + a0 * 2);
      pts.push(new THREE.Vector2(Math.sign(c) * Math.abs(c) ** e * (w / 2) * q, Math.sign(s) * Math.abs(s) ** e * (d / 2) * q));
    }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.07, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.012, bevelSegments: 2 }).rotateX(-Math.PI / 2);
    S.add(M.stone, g, at(x, -0.052, z, (rnd() - 0.5) * 0.07), new THREE.Color(0xe8dfcc).multiplyScalar(0.9 + rnd() * 0.2), { uv: 0.8 });
  };
  for (let z = -45.6; z > -70.9; z -= 1.02) for (const s of [-1, 1]) slabAt(s * (0.47 + (rnd() - 0.5) * 0.05), z + (rnd() - 0.5) * 0.06, 0.74 + rnd() * 0.07, 0.82 + rnd() * 0.08);
  for (let i = 0; i < 9; i++) slabAt(-1.55 - i * 0.92, -70.4 + i * 0.11, 0.72, 0.6);

  // ---------- poles, cables and the umbrellas' cords ----------
  const POLES = [-1, -7, -15, -21, -27, -33.6], PX = 2.82, TOP = 5.05;
  const seg = lathe([[1, 0], [1, 1]], 12);
  for (const s of [-1, 1]) for (const z of POLES) {
    const bands: [number, number, number][] = [[0, 0.5, GERU], [0.5, 0.56, LIME], [0.56, 0.62, 0x1d5a45], [0.62, 0.68, LIME], [0.68, 1.5, GERU], [1.5, 1.56, LIME], [1.56, 1.62, 0x1d5a45], [1.62, 1.68, LIME], [1.68, TOP, 0x8a5a3a]];
    for (const [a, b, c] of bands) S.add(M.plaster, seg, at(s * PX, a, z, 0, 0.055, b - a, 0.055), c);
    S.add(M.plaster, lathe([[0.15, 0], [0.15, 0.1], [0.11, 0.13], [0.06, 0.2]], 14), at(s * PX, 0, z), LIME);
    S.add(M.gold, kalash(10), at(s * PX, TOP - 0.02, z, 0, 0.55), BRASS);
    S.add(M.gold, seg, at(s * PX, TOP - 0.14, z, 0, 0.066, 0.09, 0.066), BRASS);
  }
  const CABLE = 0x4a4038;
  const sagAt = (z: number) => { // height of the long cable above any point of the walk
    for (let i = 1; i < POLES.length; i++) if (z <= POLES[i - 1] && z >= POLES[i]) { const t = (z - POLES[i - 1]) / (POLES[i] - POLES[i - 1]); return TOP - 0.1 - 4 * 0.2 * t * (1 - t); }
    return TOP - 0.1;
  };
  for (const s of [-1, 1]) for (let i = 1; i < POLES.length; i++) {
    const on = wires.hang(V(s * PX, TOP - 0.1, POLES[i - 1]), V(s * PX, TOP - 0.1, POLES[i]), 0.2, 0.011, CABLE, 14);
    for (let k = 1; k < 9; k++) { const q = on(k / 9); kit.glow(q.x, q.y - 0.05, q.z, 0xffcf8a, 0.42, true); }
  }
  // the end poles are stayed to the ground, like any pole that holds a cable
  for (const s of [-1, 1]) { wires.add([V(s * PX, TOP - 0.1, POLES[0]), V(s * PX, 0.05, POLES[0] + 1.7)], 0.008, CABLE); wires.add([V(s * PX, TOP - 0.1, POLES[POLES.length - 1]), V(s * PX, 0.05, POLES[POLES.length - 1] - 1.7)], 0.008, CABLE); }
  for (const u of p.umbrellas) {
    const y = sagAt(u.z), tie = V(u.x, u.y, u.z);
    for (const s of [-1, 1]) wires.hang(V(s * PX, y, u.z), tie, 0.03, 0.0075, CABLE, 6);
    for (const s of [-1, 1]) S.add(M.gold, new THREE.SphereGeometry(0.022, 6, 5), at(s * PX, y, u.z), BRASS); // clamp on the cable
  }

  for (const b of [stones, hedge, core, plants, heads]) b.build(kit.root);
  S.build(kit.root);
  return { wires, marigold, leafMat, sagAt };
}
