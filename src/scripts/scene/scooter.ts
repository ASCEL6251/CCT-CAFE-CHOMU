// The cafe's old white scooter, modelled from the photo of the one that stands in its yard: an Indian
// seventies two-stroke with a steel leg shield, bulging side cowls, two sprung saddles and the spare wheel
// bolted on behind. Built once from curved sheets and merged, so the whole thing is five draw calls.
import * as THREE from 'three';
import { at, lathe, Solid } from './kit';
import type { SiteKit } from './neta';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp, smoothstep } = THREE.MathUtils;
/** read a table of evenly spaced values as a smooth curve */
const table = (a: number[]) => (t: number) => {
  const x = Math.min(0.99999, Math.max(0, t)) * (a.length - 1), i = Math.floor(x), f = x - i, p = (k: number) => a[Math.min(a.length - 1, Math.max(0, k))];
  const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
  return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
};
const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** curved sheet from a function of two parameters, smooth-shaded */
function sheet(f: (u: number, v: number) => THREE.Vector3, nu: number, nv: number, flip = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; flip ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const pipe = (pts: THREE.Vector3[], r: number, n = 24, seg = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, seg);
const ball = (a: number, b: number, c: number, w = 18, h = 12) => new THREE.SphereGeometry(1, w, h).scale(a, b, c);

export function buildScooter(kit: SiteKit, x: number, z: number, yaw: number) {
  const S = new Solid(), root = new THREE.Group();
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...p });
  const paint = std({ roughness: 0.36, envMapIntensity: 0.9 });
  // fifty summers in the open: dust low down, rust where the paint has chipped at the edges
  paint.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vO; float wear;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float a = n3(vO * 9.0), b = n3(vO * 34.0), c = n3(vO * 110.0), low = smoothstep(0.52, 0.16, vO.y);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.83, 0.76, 0.62), (0.25 + 0.75 * low) * smoothstep(0.3, 0.8, a * 0.6 + b * 0.4));
          wear = smoothstep(0.735 - 0.13 * low, 0.79 - 0.13 * low, a * 0.45 + b * 0.35 + c * 0.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.1, 0.045) * (0.6 + 0.9 * c), wear); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.12 * n3(vO * 22.0), 0.95, wear);');
  };
  const chrome = std({ metalness: 0.92, roughness: 0.26, envMapIntensity: 1.5 });
  const matt = std({ roughness: 0.78, envMapIntensity: 0.4 });
  const lamp = std({ roughness: 0.2, emissive: 0xffd9a0, emissiveIntensity: 1 });
  const tail = std({ roughness: 0.3, emissive: 0xff1a08, emissiveIntensity: 0.6 });
  kit.onDay((t) => { lamp.emissiveIntensity = lerp(1.6, 0.08, t); tail.emissiveIntensity = lerp(0.9, 0.1, t); });
  const WHITE = 0xf4efe2, CHROME = 0xe9e6df, RUBBER = 0x17150f, LEATHER = 0x5b3320;

  // ---------- wheels ----------
  const wheel = (m: THREE.Matrix4) => {
    S.add(matt, new THREE.TorusGeometry(0.183, 0.052, 12, 34), m, RUBBER);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; S.add(matt, new THREE.BoxGeometry(0.008, 0.017, 0.085), at(Math.cos(a) * 0.234, Math.sin(a) * 0.234, 0, 0, 1, 1, 1, 0, a).premultiply(m), 0x0d0c09); }
    for (const s of [-1, 1]) S.add(paint, lathe([[0.152, 0.014], [0.14, 0.03], [0.1, 0.024], [0.06, 0.04], [0, 0.042]], 26).rotateX(s * Math.PI / 2), m, WHITE);
    for (const s of [-1, 1]) { S.add(chrome, lathe([[0.036, 0.04], [0.032, 0.062], [0, 0.066]], 14).rotateX(s * Math.PI / 2), m, CHROME); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; S.add(chrome, ball(0.009, 0.009, 0.008, 6, 5), at(Math.cos(a) * 0.066, Math.sin(a) * 0.066, s * 0.04).premultiply(m), CHROME); } }
  };
  const R = 0.235;
  wheel(at(0.62, R, 0, 0.12)); // the bars rest turned a little to the left
  wheel(at(-0.6, R, 0));
  wheel(at(-0.985, 0.66, 0, Math.PI / 2, 0.92, 0.92, 0.92, 0, 0));

  // ---------- front mudguard: one deep pressing over the wheel ----------
  const guard = at(0.62, 0.262, 0, 0.12);
  const gr = (a: number) => 0.292 * (1 + 0.05 * Math.cos(a - 0.3));
  S.add(paint, sheet((u, v) => { const a = lerp(-0.28, Math.PI + 0.42, u), s = lerp(-1, 1, v) * Math.PI * 0.5, r = gr(a) * (0.72 + 0.28 * Math.cos(s) ** 0.8); return V(Math.cos(a) * r, Math.sin(a) * r, Math.sin(s) * 0.1); }, 34, 16), guard, WHITE);
  for (const s of [-1, 1]) S.add(chrome, pipe(Array.from({ length: 14 }, (_, i) => { const a = lerp(-0.28, Math.PI + 0.42, i / 13), r = gr(a) * 0.72; return V(Math.cos(a) * r, Math.sin(a) * r, s * 0.1); }), 0.005, 40, 6), guard, CHROME);
  S.add(chrome, ball(0.03, 0.012, 0.01), at(0.62 + 0.1, 0.262 + 0.287, 0, 0, 1, 1, 1, 0, -0.32), CHROME); // crest on the mudguard

  // ---------- leg shield ----------
  const hw = table([0.165, 0.235, 0.283, 0.292, 0.262, 0.19, 0.075]);
  const shield = (s: number, v: number) => V(0.445 - 0.165 * v - 0.085 * s * s * (hw(v) / 0.29), 0.232 + 0.655 * v, s * hw(v));
  S.add(paint, sheet((u, v) => shield(u * 2 - 1, v), 22, 22), undefined, WHITE);
  S.add(paint, sheet((u, v) => shield(u * 2 - 1, v).add(V(-0.012, 0, 0)), 22, 22, true), undefined, 0xe9e2d0);
  const rim = [...Array.from({ length: 18 }, (_, i) => shield(-1, i / 17)), ...Array.from({ length: 18 }, (_, i) => shield(1, 1 - i / 17))];
  S.add(chrome, pipe(rim, 0.0085, 90, 8), undefined, CHROME);
  // steering column and the horn casting in front of the shield
  S.add(paint, sheet((u, v) => { const a = u * Math.PI * 2, r = lerp(0.07, 0.05, v); return V(lerp(0.545, 0.315, v) + Math.cos(a) * r * 0.9, lerp(0.47, 0.955, v) + Math.cos(a) * r * 0.35, Math.sin(a) * r); }, 18, 8), undefined, WHITE);
  S.add(paint, ball(0.045, 0.11, 0.052), at(0.465, 0.71, 0, 0, 1, 1, 1, 0, 0.42), WHITE);
  for (let i = 0; i < 5; i++) S.add(matt, new THREE.BoxGeometry(0.006, 0.006, 0.05), at(0.507 - i * 0.0065, 0.675 + i * 0.016, 0), 0x2a2620);
  S.add(chrome, new THREE.BoxGeometry(0.004, 0.02, 0.17), at(0.392, 0.565, 0.16, 0.35, 1, 1, 1, 0, 0.25), CHROME); // the maker's script, only a bright line at this age

  // ---------- handlebar and headlamp ----------
  const bar = at(0.275, 0.99, 0, 0.12);
  S.add(paint, ball(0.115, 0.066, 0.078, 22, 14), bar, WHITE);
  S.add(chrome, lathe([[0.056, 0], [0.068, 0.012], [0.066, 0.034], [0.058, 0.04]], 24).rotateZ(-Math.PI / 2), at(0.082, 0.004, 0).premultiply(bar), CHROME);
  S.add(lamp, ball(0.016, 0.056, 0.056, 18, 10), at(0.114, 0.004, 0).premultiply(bar), 0xfff3dc);
  S.add(matt, lathe([[0.036, 0], [0.036, 0.008], [0, 0.009]], 18), at(-0.03, 0.06, 0, 0, 1, 1, 1, 0, 0.22).premultiply(bar), 0x24211b);
  S.add(chrome, new THREE.TorusGeometry(0.036, 0.004, 6, 20).rotateX(Math.PI / 2), at(-0.03, 0.068, 0, 0, 1, 1, 1, 0, 0.22).premultiply(bar), CHROME);
  for (const s of [-1, 1]) {
    S.add(paint, pipe([V(-0.02, 0.012, s * 0.05), V(-0.045, 0.03, s * 0.16), V(-0.075, 0.03, s * 0.25)], 0.021, 12, 10), bar, WHITE);
    S.add(matt, pipe([V(-0.074, 0.03, s * 0.247), V(-0.102, 0.024, s * 0.345)], 0.0225, 4, 10), bar, RUBBER);
    S.add(chrome, pipe([V(-0.035, 0.026, s * 0.2), V(-0.02, 0.022, s * 0.26), V(-0.05, 0.012, s * 0.35)], 0.006, 10, 6), bar, CHROME);
    S.add(chrome, pipe([V(-0.06, 0.045, s * 0.215), V(-0.065, 0.14, s * 0.25), V(-0.06, 0.2, s * 0.285)], 0.005, 8, 6), bar, CHROME);
    S.add(chrome, ball(0.012, 0.045, 0.045, 14, 8), at(-0.055, 0.222, s * 0.292).premultiply(bar), CHROME);
  }

  // ---------- floorboard ----------
  S.add(paint, sheet((u, v) => { const s = u * 2 - 1, xx = lerp(0.452, -0.1, v); return V(xx, 0.236 + 0.028 * smoothstep(0.16 - Math.abs(s) * 0.175, 0.06, 0.13) - 0.03 * smoothstep(Math.abs(s), 0.86, 1), s * 0.178); }, 18, 8, true), undefined, WHITE);
  S.add(paint, new THREE.BoxGeometry(0.55, 0.02, 0.33), at(0.175, 0.205, 0), 0xcfc7b4);
  for (const s of [-1, 1]) for (const d of [0.075, 0.11, 0.145]) S.add(matt, new THREE.BoxGeometry(0.5, 0.008, 0.013), at(0.17, 0.266, s * d), RUBBER);
  for (const s of [-1, 1]) S.add(chrome, pipe([V(0.45, 0.222, s * 0.182), V(0.1, 0.222, s * 0.184), V(-0.1, 0.23, s * 0.17)], 0.007, 14, 6), undefined, CHROME);

  // ---------- frame under the saddles ----------
  const tw = table([0.085, 0.118, 0.14, 0.142, 0.126, 0.096, 0.062]), top = table([0.69, 0.73, 0.735, 0.725, 0.7, 0.655, 0.585]), bot = table([0.22, 0.24, 0.31, 0.38, 0.42, 0.45, 0.48]);
  S.add(paint, sheet((u, v) => {
    const a = u * Math.PI * 2, e = v < 0.07 ? Math.sqrt(Math.max(0, 1 - (1 - v / 0.07) ** 2)) : v > 0.95 ? Math.sqrt(Math.max(0, 1 - ((v - 0.95) / 0.05) ** 2)) : 1, cy = (top(v) + bot(v)) / 2, h = (top(v) - bot(v)) / 2;
    return V(lerp(-0.07, -0.885, v), cy + spow(Math.sin(a), 0.75) * h * e, spow(Math.cos(a), 0.75) * tw(v) * e);
  }, 26, 34, true), undefined, WHITE);

  // ---------- side cowls: the shape everybody knows this scooter by ----------
  for (const s of [-1, 1]) {
    const cowl = (th: number, ph: number) => {
      const r = Math.cos(ph) ** 0.62, px = spow(Math.cos(th), 0.72) * r, py = spow(Math.sin(th), 0.8) * r, back = smoothstep(-px, -0.1, 1);
      return V(-0.49 + px * 0.345, 0.452 + py * 0.182 * (1 - 0.3 * back) - 0.02 * back, s * (0.118 + 0.112 * Math.sin(ph) ** 0.8 * (1 - 0.25 * back)));
    };
    S.add(paint, sheet((u, v) => cowl(u * Math.PI * 2, v * Math.PI * 0.5), 40, 14, s > 0), undefined, WHITE);
    S.add(chrome, pipe(Array.from({ length: 40 }, (_, i) => cowl((i / 39) * Math.PI * 2, 0.03)), 0.0055, 90, 6), undefined, CHROME);
    for (const dy of [0.035, 0.06]) S.add(chrome, pipe(Array.from({ length: 9 }, (_, i) => { const q = lerp(-0.72, -0.27, i / 8), b = smoothstep((-q - 0.49) / 0.345, -0.1, 1); return V(q, 0.452 + dy - 0.02 * b, s * (0.118 + 0.115 * (1 - ((q + 0.49) / 0.345) ** 2 * 0.62) ** 0.5 * (1 - 0.22 * b))); }), 0.0036, 20, 5), undefined, CHROME);
    if (s > 0) for (let i = 0; i < 6; i++) S.add(matt, new THREE.BoxGeometry(0.01, 0.07, 0.006), at(-0.37 - i * 0.022, 0.385, s * 0.222, 0, 1, 1, 1, 0, -0.18), 0x1d1a14); // cooling slots on the engine side
  }

  // ---------- two sprung saddles ----------
  const saddle = (cx: number, cy: number, k: number) => {
    S.add(matt, sheet((u, v) => { const a = u * Math.PI * 2, ph = lerp(-0.5, 0.5, v) * Math.PI, r = Math.cos(ph) ** 0.5, px = Math.cos(a) * r, nose = 1 - 0.42 * smoothstep(px, -0.1, 1); return V(cx + px * 0.172 * k, cy + Math.sin(ph) * 0.043 + (px < 0 ? 0.03 * px * px : -0.008 * px), Math.sin(a) * r * 0.142 * k * nose); }, 30, 12, true), undefined, LEATHER);
    S.add(chrome, pipe(Array.from({ length: 26 }, (_, i) => { const a = (i / 25) * Math.PI * 2, px = Math.cos(a), nose = 1 - 0.42 * smoothstep(px, -0.1, 1); return V(cx + px * 0.166 * k, cy - 0.02 + (px < 0 ? 0.03 : 0), Math.sin(a) * 0.137 * k * nose); }), 0.005, 50, 5), undefined, CHROME);
    for (const s of [-1, 1]) S.add(chrome, pipe(Array.from({ length: 40 }, (_, i) => V(cx - 0.085 + Math.cos(i * 0.9) * 0.017, cy - 0.085 + (i / 39) * 0.07, s * 0.062 + Math.sin(i * 0.9) * 0.017)), 0.0036, 80, 5), undefined, CHROME);
  };
  saddle(-0.2, 0.822, 1);
  saddle(-0.57, 0.83, 0.94);
  S.add(chrome, pipe([V(-0.385, 0.75, -0.11), V(-0.385, 0.855, -0.09), V(-0.385, 0.87, 0), V(-0.385, 0.855, 0.09), V(-0.385, 0.75, 0.11)], 0.008, 24, 7), undefined, CHROME);

  // ---------- engine, exhaust, stand, tail ----------
  S.add(matt, new THREE.CylinderGeometry(0.1, 0.11, 0.13, 18).rotateX(Math.PI / 2), at(-0.56, 0.25, 0.1), 0x6d6a62);
  S.add(matt, new THREE.BoxGeometry(0.22, 0.12, 0.12), at(-0.4, 0.25, 0.08), 0x57544d);
  S.add(chrome, pipe([V(-0.22, 0.19, 0.05), V(-0.34, 0.16, -0.07), V(-0.5, 0.155, -0.1), V(-0.78, 0.17, -0.11)], 0.033, 26, 10), undefined, 0x9a948a);
  for (const s of [-1, 1]) S.add(chrome, pipe([V(-0.09, 0.22, s * 0.07), V(-0.14, 0.1, s * 0.13), V(-0.17, 0.008, s * 0.185)], 0.011, 12, 7), undefined, 0xb9b2a4);
  S.add(chrome, pipe([V(-0.8, 0.62, -0.07), V(-0.93, 0.64, -0.05), V(-0.945, 0.66, 0), V(-0.93, 0.64, 0.05), V(-0.8, 0.62, 0.07)], 0.01, 20, 7), undefined, CHROME);
  S.add(tail, ball(0.022, 0.034, 0.042, 12, 8), at(-0.885, 0.5, 0), 0xb01408);
  const plate = document.createElement('canvas'); plate.width = 256; plate.height = 148;
  { const g = plate.getContext('2d')!; g.fillStyle = '#16140f'; g.fillRect(0, 0, 256, 148); g.strokeStyle = '#efe9da'; g.lineWidth = 5; g.strokeRect(6, 6, 244, 136); g.fillStyle = '#efe9da'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 74px "Manrope Variable", Arial, sans-serif'; g.fillText('CCT', 128, 56); g.font = '700 32px "Manrope Variable", Arial, sans-serif'; g.fillText('CHOMU', 128, 112); }
  const pt = new THREE.CanvasTexture(plate); pt.colorSpace = THREE.SRGBColorSpace;
  S.add(std({ map: pt, roughness: 0.6 }), new THREE.PlaneGeometry(0.2, 0.116), at(-0.905, 0.405, 0, -Math.PI / 2, 1, 1, 1, -0.15), 0xffffff);

  // a marigold string round the headlamp, as on any scooter that is loved
  const fl = new THREE.IcosahedronGeometry(1, 1), str: THREE.Vector3[] = [V(0.02, 0.03, -0.16), V(0.1, -0.06, -0.1), V(0.125, -0.135, 0), V(0.1, -0.06, 0.1), V(0.02, 0.03, 0.16)], cv = new THREE.CatmullRomCurve3(str);
  for (let i = 0; i <= 22; i++) { const p = cv.getPoint(i / 22); S.add(matt, fl, at(p.x, p.y, p.z, i, 0.0195, 0.0165, 0.0195).premultiply(bar), i % 4 === 3 ? 0xffc21a : 0xff7d0a); }

  const made = S.build(root);
  // half a century outdoors: dust and road dirt low down, the odd worn patch
  const p = made[0].parent && (made.find((m) => m.material === paint)!.geometry.attributes as Record<string, THREE.BufferAttribute>);
  if (p) for (let i = 0; i < p.position.count; i++) {
    const px = p.position.getX(i), py = p.position.getY(i), pz = p.position.getZ(i), n = 0.5 + 0.5 * Math.sin(px * 23 + pz * 31) * Math.sin(py * 29 + px * 11), d = Math.max(0, 1 - py / 0.5) * (0.12 + 0.2 * n), w = 1 - d;
    p.color.setXYZ(i, p.color.getX(i) * w, p.color.getY(i) * (w - d * 0.18), p.color.getZ(i) * (w - d * 0.45));
  }
  root.position.set(x, 0, z); root.rotation.set(0, yaw, 0);
  kit.root.add(root);
  return root;
}
