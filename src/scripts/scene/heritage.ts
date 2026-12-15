// Everything that dresses the cafe as a Rajasthani courtyard: raised sign boards, marigold torans, embroidered
// umbrellas over the walk, painted matkas, diyas, rangoli, pennants, bougainvillea and grass that move in the breeze.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, Batch, lathe, letters, Solid, windy } from './kit';
import { board, PAINT, rangoli } from './fresco';
import { netaPoint, type HeritageMaterials, type SiteKit } from './neta';
import { LETTERS } from '../../data/letters';
import { LOGO } from '../../data/logo';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BRASS = 0xf2c468;
const MARK = { w: 1214, h: 456, d: LOGO.script + LOGO.word + LOGO.steam.join('') };

/**
 * Tree and shrub material that bends in the wind: the whole plant leans, the leaves flutter.
 * `petal` turns clumps of the leaves into blossom (bougainvillea).
 */
export function foliage(m: THREE.Material, height: number, wind: { value: number }, petal?: THREE.ColorRepresentation, lime = false) {
  const k = m.clone() as THREE.MeshStandardMaterial;
  k.envMapIntensity = 0.25;
  const leafy = !!k.alphaTest, washed = lime && !leafy;
  if (leafy) k.alphaToCoverage = true; // leaf edges share the multisampling instead of being cut to the pixel
  const col = petal !== undefined && leafy ? new THREE.Color(petal) : null;
  k.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.uniforms.uTall = { value: height };
    if (col) s.uniforms.uPetal = { value: col };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uWind, uTall;${col ? '\nvarying float vBloom;' : ''}${washed ? '\nvarying float vUp;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 root = vec3(0.0);
          #ifdef USE_INSTANCING
            root = instanceMatrix[3].xyz;
          #endif
          float up = clamp(position.y / uTall, 0.0, 1.0); up *= up;
          float lean = sin(uWind * 0.9 + root.x * 0.31 + root.z * 0.23) + 0.5 * sin(uWind * 2.1 + root.x * 0.7);
          transformed.x += uTall * 0.011 * up * lean;
          transformed.z += uTall * 0.007 * up * sin(uWind * 1.3 + root.z * 0.5);
          ${leafy ? 'transformed += uTall * 0.0035 * sin(uWind * vec3(3.1, 2.3, 2.7) + position.zxy * (26.0 / uTall) + root.x);' : ''}
          ${washed ? 'vUp = (modelMatrix * INST * vec4(position, 1.0)).y;' : ''}
          ${col ? 'vec3 c = floor(position * (9.0 / uTall)); vBloom = smoothstep(0.28, 0.42, fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453));' : ''} }`);
    if (col) s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPetal; varying float vBloom;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, uPetal * (0.35 + lum * 3.2), vBloom);');
  // Indian park trees: the foot of the trunk is limewashed, closed with a band of red ochre
    if (washed) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\n#define INST instanceMatrix\n#else\n#define INST mat4(1.0)\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), edge = vUp + (l - 0.15) * 0.1;
            vec3 lime = vec3(0.78, 0.73, 0.62) * clamp(0.55 + l * 2.4, 0.5, 1.12), ochre = vec3(0.42, 0.09, 0.045) * clamp(0.6 + l * 2.6, 0.5, 1.3);
            diffuseColor.rgb = mix(diffuseColor.rgb, ochre, smoothstep(1.46, 1.44, edge)); diffuseColor.rgb = mix(diffuseColor.rgb, lime, smoothstep(1.32, 1.3, edge)); }`);
    }
  };
  k.customProgramCacheKey = () => `foliage${leafy ? 1 : 0}${col ? 1 : 0}${washed ? 1 : 0}`;
  return k;
}

/** Enamel disc with the CCT mark, for the gate and the stage */
export function emblem(logo: HTMLImageElement | null, size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!; const k = size / 512; g.scale(k, k);
  const q = g.createRadialGradient(256, 220, 20, 256, 256, 256); q.addColorStop(0, '#1f4a33'); q.addColorStop(1, '#0a1f14');
  g.fillStyle = q; g.beginPath(); g.arc(256, 256, 255, 0, 7); g.fill();
  g.strokeStyle = PAINT.gold; g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 246, 0, 7); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); g.arc(256, 256, 232, 0, 7); g.stroke();
  if (logo) { const w = 408, h = (w * 796) / 1214; g.drawImage(logo, 256 - w / 2, 262 - h / 2, w, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function umbrellaCloth() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; // u round the canopy, v from the edge (0) to the crown (1)
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  const band = (y: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(0, y, 512, h); };
  band(226, 30, '#f3c331'); band(220, 6, '#1d1208'); band(168, 8, '#f3c331'); band(110, 6, '#f6ead3'); band(44, 8, '#f3c331');
  for (let i = 0; i < 16; i++) {
    const x = i * 32 + 16;
    g.fillStyle = '#f6ead3'; g.beginPath(); g.moveTo(x - 12, 218); g.lineTo(x, 186); g.lineTo(x + 12, 218); g.fill();
    g.fillStyle = '#1b6b52'; g.beginPath(); g.arc(x, 208, 4, 0, 7); g.fill();
    // elephants and mirrors: the embroidered ring
    if (i % 2 === 0) { g.fillStyle = '#f3c331'; g.beginPath(); g.ellipse(x, 140, 13, 9, 0, 0, 7); g.fill(); g.fillRect(x - 11, 142, 5, 14); g.fillRect(x + 5, 142, 5, 14); g.beginPath(); g.arc(x + 14, 135, 7, 0, 7); g.fill(); g.fillRect(x + 18, 135, 3, 16); }
    else { g.fillStyle = '#e9f2f6'; g.beginPath(); g.arc(x, 140, 8, 0, 7); g.fill(); g.strokeStyle = '#f3c331'; g.lineWidth = 4; g.stroke(); }
    g.fillStyle = '#f6ead3'; g.beginPath(); g.arc(x, 78, 5, 0, 7); g.fill();
    g.fillStyle = '#1d120855'; g.fillRect(i * 32, 0, 1.6, 256);
  }
  for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? '#b3202a' : '#1b6b52'; g.fillRect(i * 8, 230, 8, 26); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function umbrellaGeo() {
  const seg = 24, rows = 5, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows + 1; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, r = Math.min(j / rows, 1), rib = Math.abs(Math.cos(a * 4));
    const R = r * (1 - 0.07 * (1 - rib) * r), drop = j > rows ? 0.11 + 0.03 * Math.abs(Math.cos(a * 12)) : 0;
    pos.push(Math.cos(a) * R * (drop ? 1.005 : 1), 0.42 * (1 - r ** 1.9) - 0.05 * (1 - rib) * r * r - drop, Math.sin(a) * R);
    uv.push(i / seg, j > rows ? 0.0 : 0.1 + 0.9 * (1 - r));
    if (j && i) { const n = seg + 1, b = j * n + i; idx.push(b - n - 1, b - n, b - 1, b - n, b, b - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function potCloth() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#b5623c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,220,180,.07)' : 'rgba(60,20,8,.08)'; g.fillRect(Math.random() * 256, Math.random() * 256, 8, 1.5); }
  const line = (y: number, h: number, col = '#f7ecd6') => { g.fillStyle = col; g.fillRect(0, y, 256, h); };
  line(70, 4); line(128, 4); line(84, 2, '#2a160d'); line(120, 2, '#2a160d');
  for (let i = 0; i < 16; i++) {
    const x = i * 16; g.fillStyle = '#f7ecd6'; g.beginPath(); g.moveTo(x, 118); g.lineTo(x + 8, 90); g.lineTo(x + 16, 118); g.fill();
    g.fillStyle = '#8a2a1c'; g.beginPath(); g.arc(x + 8, 110, 3, 0, 7); g.fill();
    g.fillStyle = '#f7ecd6'; g.beginPath(); g.arc(x + 8, 60, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(x + 8, 142, 2.6, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}
export function buildDecor(kit: SiteKit, M: HeritageMaterials, at3: { gateZ: number; pavZ: number; deckY: number; kitchen: { x: number; z: number } }) {
  const S = new Solid();
  const box = new THREE.BoxGeometry(1, 1, 1);
  let seed = 4711; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const few = kit.low ? 0.5 : 1;

  // ---------- raised lettering ----------
  const cream = new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.6, vertexColors: true, emissive: 0xffd9a0, emissiveIntensity: 0.26 });
  kit.onDay((t) => { cream.emissiveIntensity = THREE.MathUtils.lerp(0.26, 0.04, t); });
  const enamel = (w: number, h: number, base: string, corners = true) => new THREE.MeshStandardMaterial({ map: board(w, h, base, PAINT.gold, corners), roughness: 0.82, envMapIntensity: 0.4, vertexColors: true, emissive: new THREE.Color(base), emissiveIntensity: 0.5 });
  /** board + frame in its own matrix; returns a placer for what is mounted on it */
  const plate = (m: THREE.Matrix4, w: number, h: number, base: string, corners = true) => {
    const on = (k: THREE.Matrix4) => k.premultiply(m);
    S.add(enamel(w, h, base, corners), new THREE.PlaneGeometry(w, h), on(at(0, 0, 0.036)), 0xffffff);
    S.add(M.wood, box, on(at(0, 0, 0, 0, w + 0.1, h + 0.1, 0.07)), 0x6a3f26, { uv: 1.2 });
    for (const s of [-1, 1]) { S.add(M.gold, box, on(at(0, s * (h / 2 + 0.03), 0.035, 0, w + 0.17, 0.06, 0.1)), BRASS); S.add(M.gold, box, on(at(s * (w / 2 + 0.03), 0, 0.035, 0, 0.06, h + 0.12, 0.1)), BRASS); }
    return on;
  };

  // the library: "वैभवी — Vaibhavi by Publixa", maroon and gold, hung before the terrace rail
  {
    const x = -4.95, y = 3.6, z = 2.78, w = 3.55, h = 1.08;
    const on = plate(new THREE.Matrix4().makeTranslation(x, y, z).multiply(at(0, 0, 0, Math.PI / 2)), w, h, '#5a1324');
    S.add(M.gold, letters(LETTERS.vaibhaviHi, 1.42, 0.05, 0.006), on(at(0, -0.12, 0.04)), 0xffd98c);
    S.add(cream, letters(LETTERS.vaibhavi, 1.12, 0.03, 0.003, 3), on(at(-0.46, -0.4, 0.04)), 0xfff0d6);
    S.add(M.gold, letters(LETTERS.byPublixa, 0.86, 0.025, 0.003, 3), on(at(0.64, -0.455, 0.04)), 0xffd98c);
    for (const s of [-1, 1]) { S.add(M.gold, box, at(x - 0.2, y, z + s * 1.4, 0, 0.4, 0.04, 0.04), BRASS); S.add(M.gold, lathe([[0.02, 0.1], [0.05, 0.08], [0.13, 0], [0.125, 0]], 12), at(x + 0.42, y + h / 2 + 0.2, z + s * 1.1), BRASS); S.add(M.gold, box, at(x + 0.21, y + h / 2 + 0.3, z + s * 1.1, 0, 0.44, 0.022, 0.022), BRASS); kit.glow(x + 0.42, y + h / 2 + 0.17, z + s * 1.1, 0xffdc9c, 0.9, false); }
    kit.lamp(x + 2.6, y + 1.0, z, 0xffd39a, 3.5, 7);
  }
  // the billing counter: the cafe's own board over the glass front, clear of the timber bridge
  // (which lands on the roof at z 2.6 to 4.2 and used to cover half of it)
  {
    const bz = -0.2;
    const on = plate(new THREE.Matrix4().makeTranslation(5.55, 3.62, bz).multiply(at(0, 0, 0, -Math.PI / 2)), 3.3, 1.16, '#0f3b2c', false);
    S.add(cream, letters(MARK, 2.35, 0.04, 0.003, 3), on(at(0, -0.45, 0.04)), 0xffedc8);
    for (const s of [-1, 1]) kit.glow(5.2, 4.36, bz + s * 1.1, 0xffdc9c, 0.3, false);
  }
  // the kitchen beside the dining hall
  {
    const on = plate(new THREE.Matrix4().makeTranslation(at3.kitchen.x + 1.0, 3.2, at3.kitchen.z).multiply(at(0, 0, 0, Math.PI / 2)), 3.5, 0.72, '#0f3b2c');
    S.add(cream, letters(LETTERS.kitchen, 1.8, 0.035, 0.004, 4), on(at(0, -0.15, 0.04)), 0xffedc8);
  }
  // the gate: the CCT mark standing on the ridge, the script along the slope
  {
    const z = at3.gateZ, RB = 5.4, RH = 1.7, RD = 1.1;
    const tilt = Math.atan2(RD, RH), n = V(0, RD, RH).normalize(), mid = V(0, RB + RH / 2, z + RD / 2).addScaledVector(n, 0.02);
    S.add(cream, letters(LETTERS.restro, 5.7, 0.05, 0.006, 4).translate(0, -0.42, 0), at(mid.x, mid.y, mid.z, 0, 1, 1, 1, -tilt), 0xfff2da);
    S.add(M.gold, letters(MARK, 3.5, 0.09, 0.008, 5), at(0, RB + RH + 0.16, z - 0.04), 0xffe3a6);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) S.add(M.gold, box, at(x, RB + RH + 0.14, z, 0, 0.05, 0.3, 0.05), BRASS);
  }

  // ---------- marigold torans ----------
  const petalMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, envMapIntensity: 0.4 });
  const fl = new THREE.IcosahedronGeometry(1, 1);
  { const p = fl.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 9 + p.getY(i) * 13 + p.getZ(i) * 7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } fl.computeVertexNormals(); }
  const flowers = new Batch(fl, petalMat);
  const lg = new THREE.BufferGeometry(); // mango leaf, folded along its rib
  lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.2, -0.45, 0.07, 0, -0.5, 0, 0, -0.5, 0, -0.2, -0.45, 0.07, 0, -1, 0.03, 0, 0, 0, 0, -0.5, 0, 0.2, -0.45, 0.07, 0, -0.5, 0, 0, -1, 0.03, 0.2, -0.45, 0.07], 3)); lg.computeVertexNormals();
  const leaves = new Batch(lg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, envMapIntensity: 0.5 }));
  const ORANGE = [0xff7a0a, 0xff8c12, 0xf56a00], YELLOW = [0xffc21a, 0xffb300];
  const strand = (pts: THREE.Vector3[], r: number, step: number) => {
    const c = new THREE.CatmullRomCurve3(pts), n = Math.max(2, Math.round(c.getLength() / step));
    for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), pal = Math.floor(i / 3) % 4 === 3 ? YELLOW : ORANGE, k = r * (0.9 + rnd() * 0.25); flowers.add(p.x, p.y, p.z, k, k, k, rnd() * 6, pal[Math.floor(rnd() * pal.length)], rnd() * 0.8); }
  };
  /** garland from a to b with strings hanging from it, mango leaves between */
  const toran = (a: THREE.Vector3, b: THREE.Vector3, sag: number, drops: number, len: number, r = 0.045) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
    strand([a, a.clone().lerp(mid, 0.5).add(V(0, -sag * 0.22, 0)), mid, b.clone().lerp(mid, 0.5).add(V(0, -sag * 0.22, 0)), b], r, r * 1.75);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, c = new THREE.CatmullRomCurve3([a, mid, b]);
    for (let i = 0; i <= drops; i++) {
      const p = c.getPoint(i / drops), l = len * (i % 2 ? 0.55 : 1);
      if (i > 0 && i < drops) strand([p, p.clone().add(V(0, -l, 0))], r * 0.9, r * 1.9);
      if (i < drops) { const q = c.getPoint((i + 0.5) / drops); for (const s of [-1, 0, 1]) leaves.add(q.x, q.y - 0.02, q.z, 0.2, 0.19, 0.2, yaw, s ? 0x2f6b2a : 0x3f8033, 0, s * 0.4); }
    }
  };
  toran(netaPoint(-1.15, 2.98, 0.46), netaPoint(1.15, 2.98, 0.46), 0.12, 8, 0.34);
  toran(V(-5.22, 2.48, 4.0), V(-5.22, 2.48, 5.5), 0.08, 6, 0.3);
  for (let i = 0; i < 4; i++) toran(V(5.8, 3.0, -1.7 + i * 2.1), V(5.8, 3.0, 0.4 + i * 2.1), 0.16, 5, 0.24);
  toran(V(-1.85, 3.72, at3.gateZ + 0.36), V(1.85, 3.72, at3.gateZ + 0.36), 0.2, 12, 0.55, 0.055);
  for (const s of [-1, 1]) strand([V(s * 1.86, 3.72, at3.gateZ + 0.36), V(s * 1.9, 2.4, at3.gateZ + 0.37), V(s * 1.86, 1.2, at3.gateZ + 0.36)], 0.055, 0.1);
  for (const gz of [-13, -23]) toran(V(5.5, 2.5, gz - 1.4), V(5.5, 2.5, gz + 1.4), 0.16, 8, 0.28);

  // ---------- umbrellas over the garden walk ----------
  const canopy = new Batch(umbrellaGeo(), new THREE.MeshStandardMaterial({ map: umbrellaCloth(), side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.7 }));
  const shaft = new Batch(lathe([[0.014, 0], [0.014, 1]], 6), new THREE.MeshStandardMaterial({ color: 0x6a4226, roughness: 0.5 }));
  const HUES = [0xe0245e, 0xff9a1f, 0x1fa37a, 0x2a62c9, 0xd9261c, 0x8e2f9e, 0xffc933, 0x17a2b8];
  let hue = 0;
  const umbrellas: { x: number; y: number; z: number }[] = []; // where each one is tied to its cord (see garden.ts)
  for (let z = -3.2; z > -31; z -= 3.4) for (const s of [-1, 1]) {
    const y = 3.98 + Math.sin(z * 1.7 + s) * 0.2, x = s * (0.86 + 0.16 * Math.sin(z * 2.3)), r = 0.62 + rnd() * 0.12, zz = z + s * 0.85, tx = (rnd() - 0.5) * 0.22, tz = (rnd() - 0.5) * 0.22, k = 0.82 * (r / 0.65);
    canopy.add(x, y, zz, r, r, r, rnd() * 6, HUES[hue++ % HUES.length], tx, tz);
    shaft.add(x + tz * 0.3, y - 0.42, zz - tx * 0.3, 1, k, 1, 0, undefined, tx, tz);
    umbrellas.push({ x: x + tz * 0.3 - Math.sin(tz) * k, y: y - 0.42 + k * 0.985, z: zz - tx * 0.3 + Math.sin(tx) * k });
  }

  const strings: [THREE.Vector3, THREE.Vector3, number][] = [];
  // ---------- pennants across the plaza ----------
  {
    const pg = new THREE.PlaneGeometry(0.26, 0.36, 1, 3).translate(0, -0.18, 0), p = pg.attributes.position as THREE.BufferAttribute, sw = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const t = -p.getY(i) / 0.36; p.setX(i, p.getX(i) * (1 - t * 0.98)); sw[i] = 0.12 * t; }
    pg.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
    const flags = new Batch(pg, windy(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), kit.wind));
    const line = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      strings.push([a, b, sag]);
      const n = Math.round(a.distanceTo(b) / 0.36), yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, q = a.clone();
      for (let i = 1; i <= n; i++) {
        const t = i / n, c = a.clone().lerp(b, t); c.y -= Math.sin(t * Math.PI) * sag;
        flags.add((c.x + q.x) / 2, (c.y + q.y) / 2, (c.z + q.z) / 2, 1, 1, 1, yaw, HUES[i % HUES.length]);
        if (i % 3 === 0) kit.glow(c.x, c.y - 0.02, c.z, 0xffcf8a, 0.34, true);
        q.copy(c);
      }
    };
    const n1 = netaPoint(-4.2, 7.1, 0.3), n2 = netaPoint(-4.2, 4.6, 0.3);
    line(V(-4.6, 6.1, 7.6), n1, 0.8); line(V(-4.7, 6.1, 0.6), n2, 0.9); line(V(-4.6, 6.0, 7.6), V(5.6, 4.7, 6.6), 0.7);
    flags.build(kit.root);
  }

  // ---------- painted matkas ----------
  const pots = new Batch(lathe([[0, 0], [0.16, 0.01], [0.34, 0.16], [0.42, 0.36], [0.38, 0.55], [0.22, 0.68], [0.16, 0.72], [0.17, 0.78], [0.24, 0.83], [0.23, 0.85], [0.14, 0.8]], 20), new THREE.MeshStandardMaterial({ map: potCloth(), roughness: 0.85 }));
  const stack = (x: number, z: number, s = 1, n = 3, y = 0) => { let h = y; for (let i = 0; i < n; i++) { const k = s * (1 - i * 0.22); pots.add(x, h, z, k, k, k, rnd() * 6); h += 0.72 * k; } };
  for (const [x, z, s, n] of [[-4.75, 7.75, 0.75, 3], [-4.2, 8.15, 0.6, 1], [-4.5, 0.35, 0.7, 2], [4.9, 7.5, 0.7, 3], [4.45, 7.0, 0.55, 1], [-2.6, -42.9, 0.6, 2], [2.6, -42.9, 0.6, 2], [-2.5, -4.8, 0.6, 1], [2.6, -16.4, 0.6, 2], [-2.7, -23.6, 0.65, 2], [2.6, -27, 0.55, 1], [-3.0, at3.pavZ + 10.9, 0.7, 3], [3.0, at3.pavZ + 10.9, 0.7, 3]] as const) stack(x, z, s, n);
  { const p = netaPoint(-4.9, 0, -0.6), q = netaPoint(4.75, 0, 0.4); stack(p.x, p.z, 0.8, 3); stack(q.x, q.z, 0.8, 3); }

  // ---------- diyas along the path and round the rangoli ----------
  const bowl = new Batch(lathe([[0, 0.012], [0.03, 0], [0.075, 0.025], [0.082, 0.045], [0.07, 0.04], [0, 0.03]], 10), new THREE.MeshStandardMaterial({ color: 0xa4532f, roughness: 0.8 }));
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false });
  kit.onDay((t) => flameMat.color.setRGB(1.6 - t * 0.6, 0.85, 0.3));
  const flames = new Batch(lathe([[0, 0], [0.014, 0.016], [0.011, 0.036], [0, 0.07]], 6), flameMat);
  const diya = (x: number, y: number, z: number) => { bowl.add(x, y, z, 1, 1, 1, rnd() * 6); flames.add(x, y + 0.035, z); kit.glow(x, y + 0.075, z, 0xffa648, 0.34, true); };
  for (let z = -1.5; z > -42; z -= 1.6 / few) for (const s of [-1, 1]) diya(s * 1.47, 0.03, z);
  const R = { x: 0.1, z: 9.6, r: 1.65 };
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; diya(R.x + Math.cos(a) * (R.r + 0.18), 0.025, R.z + Math.sin(a) * (R.r + 0.18)); }
  for (let i = -3; i <= 3; i++) if (i) { const p = netaPoint(i * 0.48, 0.15, 1.86); diya(p.x, p.y, p.z); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) diya(s * 1.2, 0.03, at3.gateZ + 2.6 + i * 0.5);
  // ---------- rangoli ----------
  const rmat = new THREE.MeshStandardMaterial({ map: rangoli(kit.low ? 512 : 1024), transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [x, z, r] of [[R.x, R.z, R.r], [0, at3.gateZ + 4.6, 1.15]] as const) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), rmat); m.position.set(x, 0.034, z); kit.root.add(m); }

  for (const b of [flowers, leaves, canopy, shaft, pots, bowl, flames]) b.build(kit.root);
  S.build(kit.root);
  return { umbrellas, strings };
}
