// CCT Family Restro & Cafe — procedural night-time reconstruction of the venue.
// Layout follows the client's walkthrough video, front (street) to back (rooftop deck):
//   z  +12 .. 0   arrival plaza: tented lookout kiosk (purple), glass open kitchen
//   z    0 ..-42  fairy-lit garden walk, blue-sofa gazebos (right), chalk-art hall (left)
//   z  -44        the CCT gateway (slatted gate, script sign, glowing letters)
//   z  -46 ..-72  lawn: stepping stones, bullock carts, spiral umbrella planters
//   z  -72 ..-84  two-storey pavilion: colourful fence, white staircase, tent deck
import * as THREE from 'three';
import * as T from './textures';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { ModelBatch, surface } from './assets';
import type { loadAssets } from './assets';

type Assets = Awaited<ReturnType<typeof loadAssets>>;

const rand = T.rand;

export interface Pin {
  id: string;
  label: string;
  caption: string;
  img: string;
  pos: THREE.Vector3;
}

/** Collects instances of one geometry+material and emits a single InstancedMesh (one draw call). */
class Batch {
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
    if (!this.mats.length) return;
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.mats.length);
    this.mats.forEach((mx, i) => {
      m.setMatrixAt(i, mx);
      m.setColorAt(i, this.cols[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    parent.add(m);
  }
}

/** All point-like light sources (fairy lights, bulbs, lamps) rendered in ONE additive draw call. */
class Glows {
  pos: number[] = [];
  col: number[] = [];
  size: number[] = [];
  phase: number[] = [];
  add(x: number, y: number, z: number, color: THREE.ColorRepresentation, size = 1, twinkle = true) {
    const c = new THREE.Color(color);
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.size.push(size);
    this.phase.push(twinkle ? rand() : -1);
  }
  build(parent: THREE.Object3D, tex: THREE.Texture, pixelRatio: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.size, 1));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(this.phase, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTex: { value: tex }, uScale: { value: 420 * pixelRatio }, uBright: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float size; attribute float phase; attribute vec3 color;
        uniform float uTime; uniform float uScale;
        varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          float tw = phase < 0.0 ? 1.0 : 0.6 + 0.4 * sin(uTime * (1.4 + phase) + phase * 40.0);
          vColor = color; vAlpha = tw;
          gl_PointSize = size * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform float uBright; varying vec3 vColor; varying float vAlpha;
        void main(){
          float a = texture2D(uTex, gl_PointCoord).a;
          gl_FragColor = vec4(vColor * a * vAlpha * 1.6 * uBright, a * vAlpha * uBright);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    parent.add(pts);
    return mat;
  }
}

export function buildWorld(scene: THREE.Scene, opts: { pixelRatio: number; low: boolean; assets: Assets }) {
  const root = new THREE.Group();
  scene.add(root);
  const glows = new Glows();
  const glowTex = T.glowTexture();

  // ---------- materials (Lambert = cheap & soft, good for a night scene) ----------
  const L = (p: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(p);
  const M = {
    ground: L({ color: 0x1b1a16 }),
    paver: L({ map: T.paverTexture([2, 26]) }),
    grass: L({ map: T.grassTexture([10, 10], true) }),
    gardenGrass: L({ map: T.grassTexture([6, 30]) }),
    turf: L({ map: T.grassTexture([6, 3]), color: 0x6f9f6a }),
    stone: L({ map: T.stoneTexture() }),
    wood: L({ map: T.woodTexture([1, 1], 28) }),
    woodLight: L({ map: T.woodTexture([1, 1], 34), color: 0xd8c3a0 }),
    white: L({ color: 0xeeeae2 }),
    whiteEm: L({ color: 0xeeeae2, emissive: 0x2a2a28 }),
    metal: L({ color: 0x5c636b }),
    dark: L({ color: 0x121416 }),
    navySofa: L({ color: 0x23408f }),
    cushion: L({ color: 0xdedbd2 }),
    hedge: L({ color: 0x3f7a38, emissive: 0x0b1a0a }),
    pine: L({ color: 0x2c7a45, emissive: 0x06240f, flatShading: true }),
    leaf: L({ color: 0x4d8a3a, emissive: 0x0a1a08, flatShading: true }),
    trunk: L({ color: 0x4b3a2a }),
    flower: L({ color: 0xd8203a, emissive: 0x300008 }),
    slatWall: L({ map: T.slatTexture([4, 2]) }),
    darkSlat: L({ map: T.slatTexture([6, 2], '#2b3038') }),
    brick: L({ map: T.brickTexture([8, 2]) }),
    stripes: L({ color: 0xc9ccd3 }),
    tent: L({ color: 0x8f978c, side: THREE.DoubleSide }),
    glass: new THREE.MeshLambertMaterial({ color: 0x9fc7d8, transparent: true, opacity: 0.18, depthWrite: false }),
    warmPanel: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
    chalk: L({ map: T.chalkboardTexture(), emissive: 0xffffff, emissiveIntensity: 0.0 }),
    pot: L({ color: 0x9fd8c2 }),
    blueBin: L({ color: 0x2f6fd6 }),
    cooler: L({ color: 0xf2f2f2 }),
  };
  {
    const X = opts.assets.textures;
    const m = M as Record<string, THREE.Material>;
    m.paver = surface(X.patterned_paving_02, 2, 30);
    m.grass = surface(X.sparse_grass, 12, 16, { color: 0xb8c49a });
    m.gardenGrass = surface(X.sparse_grass, 5, 20, { color: 0x9fbf7f });
    m.turf = surface(X.sparse_grass, 8, 3, { color: 0x8fd07a });
    m.stone = surface(X.slate_floor, 1, 1);
    m.slatWall = surface(X.corrugated_iron_02, 4, 1, { color: 0xb5bac2, metalness: 0.4, roughness: 0.7 });
    m.darkSlat = surface(X.corrugated_iron_02, 6, 1, { color: 0x3a4250, metalness: 0.3 });
    m.white = surface(X.white_planks_clean, 1, 1);
    m.ground = surface(X.sparse_grass, 40, 50, { color: 0x8a8a70 });
  }
  (M.chalk as THREE.MeshLambertMaterial).emissiveMap = (M.chalk as THREE.MeshLambertMaterial).map;
  (M.chalk as THREE.MeshLambertMaterial).emissiveIntensity = 0.42;

  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const cone = new THREE.ConeGeometry(0.5, 1, 7);
  const blob = new THREE.IcosahedronGeometry(0.5, 1);
  const sphere = new THREE.SphereGeometry(0.5, 10, 8);

  const B = {
    wood: new Batch(box, M.wood),
    woodLight: new Batch(box, M.woodLight),
    white: new Batch(box, M.white),
    metal: new Batch(box, M.metal),
    metalCyl: new Batch(cyl, M.metal),
    dark: new Batch(box, M.dark),
    sofa: new Batch(box, M.navySofa),
    cushion: new Batch(box, M.cushion),
    hedge: new Batch(box, M.hedge),
    hedgeBlob: new Batch(blob, M.hedge),
    pine: new Batch(cone, M.pine),
    leaf: new Batch(blob, M.leaf),
    trunk: new Batch(cyl, M.trunk),
    flower: new Batch(sphere, M.flower),
    stone: new Batch(box, M.stone),
    picket: new Batch(box, surface(opts.assets.textures.white_planks_clean, 0.3, 1)), // per-instance colour
    pot: new Batch(cyl, M.pot),
    whiteCyl: new Batch(cyl, M.white),
    cooler: new Batch(box, M.cooler),
  };

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = ry;
    root.add(m);
    return m;
  };
  const plane = new THREE.PlaneGeometry(1, 1);

  // ---------- ground ----------
  // ---------- surrounding terrain: large, gently rolling, flat under the cafe ----------
  // footprint of the cafe plot (+ road in front) stays perfectly flat
  const FP = { x0: -17, x1: 18, z0: -92, z1: 34 };
  const vhash = (x: number, z: number) => {
    const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const vnoise = (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = vhash(ix, iz), b = vhash(ix + 1, iz), c = vhash(ix, iz + 1), d = vhash(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  const fbm2 = (x: number, z: number) => vnoise(x, z) * 0.5 + vnoise(x * 2.1, z * 2.1) * 0.25 + vnoise(x * 4.3, z * 4.3) * 0.125;
  const plotDist = (x: number, z: number) => {
    const dx = Math.max(FP.x0 - x, 0, x - FP.x1);
    const dz = Math.max(FP.z0 - z, 0, z - FP.z1);
    return Math.hypot(dx, dz);
  };
  const terrainH = (x: number, z: number) => {
    const m = THREE.MathUtils.smoothstep(plotDist(x, z), 3, 40);
    return m * (fbm2(x * 0.018, z * 0.018) * 9 - 2.2) - 0.04;
  };
  const TS = 820, TSEG = opts.low ? 110 : 170;
  const tGeo = new THREE.PlaneGeometry(TS, TS, TSEG, TSEG).rotateX(-Math.PI / 2);
  tGeo.translate(0, 0, -36);
  {
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    const cols: number[] = [];
    const grassA = new THREE.Color(0x8fae5c), grassB = new THREE.Color(0x5f8f3e), soil = new THREE.Color(0xb08c5e), dry = new THREE.Color(0xbcae78);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, terrainH(x, z));
      const n1 = fbm2(x * 0.05, z * 0.05), n2 = fbm2(x * 0.013 + 9, z * 0.013 + 3);
      c.copy(grassA).lerp(grassB, THREE.MathUtils.smoothstep(n1, 0.35, 0.7));
      c.lerp(dry, THREE.MathUtils.smoothstep(n2, 0.45, 0.7) * 0.7);
      c.lerp(soil, THREE.MathUtils.smoothstep(fbm2(x * 0.09 + 4, z * 0.09), 0.58, 0.72) * 0.85);
      cols.push(c.r * 1.85, c.g * 1.85, c.b * 1.85); // texture is dark; lift it to sunlit grass/soil
    }
    tGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(tGeo, surface(opts.assets.textures.sparse_grass, 140, 140, { vertexColors: true }));
  root.add(ground);

  // road in front of the plot
  {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#3b3c3e'; x.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(${rand() > 0.5 ? 255 : 0},${rand() > 0.5 ? 255 : 0},255,0.05)`; x.fillRect(rand() * 256, rand() * 64, 1.5, 1.5); }
    x.fillStyle = '#d9d2b8'; x.fillRect(0, 30, 120, 4);
    x.fillStyle = '#c9c2a8'; x.fillRect(0, 2, 256, 2); x.fillRect(0, 60, 256, 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(60, 1);
    const road = mesh(plane, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), 0, 0.012, 28.5, 820, 7.5);
    road.rotation.x = -Math.PI / 2;
  }
  // walkway pavers (arrival + garden walk)
  const walk = mesh(plane, M.paver, 0, 0.02, -15, 3.2, 62);
  walk.rotation.x = -Math.PI / 2;
  // arrival plaza pavers
  const plaza = mesh(plane, M.paver, 0, 0.015, 12, 30, 22);
  plaza.rotation.x = -Math.PI / 2;
  plaza.material = surface(opts.assets.textures.square_brick_paving, 10, 7);
  // garden beds
  for (const sx of [-1, 1]) {
    const bed = mesh(plane, M.gardenGrass, sx * 7, 0.01, -21, 11, 46);
    bed.rotation.x = -Math.PI / 2;
  }
  // lawn
  const lawn = mesh(plane, M.grass, 0, 0.01, -64, 27, 40);
  lawn.rotation.x = -Math.PI / 2;

  // ---------- helpers ----------
  // ---------- real CC0 props (Poly Haven) + baked ez-tree trees ----------
  const A = opts.assets;
  const leafHook = (m: THREE.Material) => {
    const k = m.clone() as THREE.MeshStandardMaterial;
    k.envMapIntensity = 0.25;
    return k;
  };
  const MB = {
    pineA: new ModelBatch(A.trees.pine_a, { materialHook: leafHook }),
    pineC: new ModelBatch(A.trees.pine_c, { materialHook: leafHook }),
    broad: new ModelBatch(A.trees.broad_a, { materialHook: leafHook }),
    bush: new ModelBatch(A.trees.bush_b, { materialHook: leafHook }),
    shrub: new ModelBatch(A.models.shrub_03),
    shrubB: new ModelBatch(A.models.shrub_04),
    fern: new ModelBatch(A.models.fern_02),
    sofaNavy: new ModelBatch(A.models.sofa_02, { tint: 0x5a78d8 }),
    sofaWood: new ModelBatch(A.models.painted_wooden_sofa),
    table: new ModelBatch(A.models.WoodenTable_02),
    roundTable: new ModelBatch(A.models.round_wooden_table_01),
    chair: new ModelBatch(A.models.painted_wooden_chair_02),
    chairP: new ModelBatch(A.models.plastic_monobloc_chair_01),
    lamp: new ModelBatch(A.models.street_lamp_02),
    hang: new ModelBatch(A.models.hanging_industrial_lamp),
    sec: new ModelBatch(A.models.security_light),
    lantern: new ModelBatch(A.models.wooden_lantern_01),
    potted: new ModelBatch(A.models.potted_plant_04),
    planter: new ModelBatch(A.models.planter_box_01),
    ceramic: new ModelBatch(A.models.ceramic_pot),
  };
  const sz = (m: { size: THREE.Vector3 }) => m.size;

  const hedgeRow = (x0: number, z0: number, x1: number, z1: number, h = 0.7, _w = 0.7) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const step = (opts.low ? 2.2 : 1.5) * Math.max(1, h / 1.2);
    const n = Math.max(1, Math.round(len / step));
    const base = sz(A.trees.bush_b).y;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      MB.bush.add(x0 + (x1 - x0) * t + (rand() - 0.5) * 0.2, 0, z0 + (z1 - z0) * t, rand() * 6, (h * 1.25 / base) * (0.85 + rand() * 0.3));
    }
  };

  const pineTree = (x: number, z: number, s = 1, lights = true) => {
    const useC = rand() > 0.5;
    const m = useC ? A.trees.pine_c : A.trees.pine_a;
    const sc = (4.6 * s) / m.size.y;
    (useC ? MB.pineC : MB.pineA).add(x, terrainH(x, z), z, rand() * 6, sc);
    if (lights) {
      const H = m.size.y * sc, R = (Math.max(m.size.x, m.size.z) / 2) * sc * 0.82;
      const n = opts.low ? 22 : 40;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const y = H * (0.18 + t * 0.78);
        const r = R * (1 - t) * 0.95 + 0.08;
        const a = t * Math.PI * 11 + x;
        glows.add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0x3dff7a, 0.34);
      }
    }
  };

  const broadTree = (x: number, z: number, s = 1) => {
    MB.broad.add(x, terrainH(x, z), z, rand() * 6, (6.2 * s) / sz(A.trees.broad_a).y * (0.9 + rand() * 0.2));
  };

  const flowerBush = (x: number, z: number, s = 1) => {
    MB.bush.add(x, 0, z, rand() * 6, (2.4 * s) / sz(A.trees.bush_b).y);
    const n = opts.low ? 12 : 26;
    for (let i = 0; i < n; i++) {
      B.flower.add(x + (rand() - 0.5) * 1.8 * s, (0.6 + rand() * 1.8) * s, z + (rand() - 0.5) * 1.6 * s, 0.1, 0.1, 0.1);
    }
  };

  const bollard = (x: number, z: number) => {
    MB.lantern.add(x, 0, z, rand() * 6, 0.7);
    const ly = sz(A.models.wooden_lantern_01).y * 0.7 * 0.5;
    glows.add(x, ly, z, 0xffc070, 0.9, false);
    glows.add(x, 0.1, z, 0xffb060, 2.0, false);
  };

  const lampPost = (x: number, z: number, h = 3.4, col = 0xffe0a8) => {
    const m = A.models.street_lamp_02;
    const sc = (h + 0.6) / m.size.y;
    MB.lamp.add(x, 0, z, x > 0 ? Math.PI : 0, sc);
    const c = m.box.getCenter(new THREE.Vector3());
    glows.add(x + (x > 0 ? -c.x : c.x) * sc, m.box.max.y * sc - 0.25, z + c.z * sc, col, 2.0, false);
  };

  const floodLight = (x: number, y: number, z: number) => {
    MB.sec.add(x, y - 0.2, z, x > 0 ? -Math.PI / 2 : Math.PI / 2, 1);
    glows.add(x, y, z, 0xeef4ff, 4.5, false);
    glows.add(x, y, z, 0xffffff, 1.4, false);
  };

  const fence = (x0: number, z0: number, x1: number, z1: number, h: number, colors: number[], gap?: [number, number], spacing = 0.2, baseY = 0) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / spacing);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (gap && (Math.abs(x1 - x0) > 0.01 ? x : z) > gap[0] && (Math.abs(x1 - x0) > 0.01 ? x : z) < gap[1]) continue;
      const hh = h * (0.92 + rand() * 0.12);
      B.picket.add(x, baseY + hh / 2, z, 0.04, hh, 0.11, ang + Math.PI / 2, colors[Math.floor(rand() * colors.length)]);
    }
  };

  const sofa = (x: number, z: number, ry: number, w = 1.8, frame: 'metal' | 'wood' = 'metal', _seat: 'navy' | 'white' = 'navy', y = 0) => {
    const m = frame === 'wood' ? A.models.painted_wooden_sofa : A.models.sofa_02;
    const sc = w / Math.max(m.size.x, 0.01);
    (frame === 'wood' ? MB.sofaWood : MB.sofaNavy).add(x, y, z, ry, Math.min(sc, 1.3));
  };

  const table = (x: number, z: number, w = 1.2, _d = 0.7, _h = 0.75, top: 'wood' | 'white' = 'wood', ry = 0) => {
    if (top === 'white') MB.roundTable.add(x, 0, z, ry, 1);
    else MB.table.add(x, 0, z, ry, Math.min(1.25, w / sz(A.models.WoodenTable_02).x));
  };

  const chair = (x: number, z: number, ry: number, plastic = false) => {
    (plastic ? MB.chairP : MB.chair).add(x, 0, z, ry, 1);
  };

  const hangingLamp = (x: number, y: number, z: number, col = 0xffc46b) => {
    const m = A.models.hanging_industrial_lamp;
    MB.hang.add(x, y - m.size.y * 0.3, z, 0, 1);
    B.metalCyl.add(x, y + 0.6, z, 0.012, 1.2, 0.012);
    glows.add(x, y - m.size.y * 0.3 + 0.05, z, col, 1.5, false);
  };


  const stringLights = (a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number, col = 0xffd08a, size = 0.35) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      glows.add(p.x, p.y, p.z, col, size);
    }
  };

  const lamps: { light: THREE.PointLight; base: number }[] = [];
  const pointLight = (x: number, y: number, z: number, col: number, intensity: number, dist: number) => {
    const l = new THREE.PointLight(col, intensity, dist, 1.6);
    l.position.set(x, y, z);
    root.add(l);
    lamps.push({ light: l, base: intensity });
    return l;
  };

  // ======================================================================
  // 1. ARRIVAL PLAZA
  // ======================================================================
  // Tented lookout kiosk (left) — raised wooden deck with purple uplight
  {
    const kx = -7.5, kz = 4.5;
    B.wood.add(kx, 0.9, kz, 4.4, 1.8, 4.4);
    B.woodLight.add(kx, 1.85, kz, 4.6, 0.1, 4.6);
    for (const [px, pz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) B.wood.add(kx + px, 3.1, kz + pz, 0.14, 2.4, 0.14);
    // railing slats
    for (let i = 0; i < 22; i++) {
      const t = -2.1 + (i / 21) * 4.2;
      B.woodLight.add(kx + t, 2.35, kz + 2.2, 0.12, 0.9, 0.05);
      B.woodLight.add(kx + 2.2, 2.35, kz + t, 0.05, 0.9, 0.12);
    }
    // pyramid roof
    const roof = mesh(new THREE.ConeGeometry(3.5, 1.6, 4, 1), M.tent, kx, 5.1, kz, 1, 1, 1, Math.PI / 4);
    roof.material = new THREE.MeshLambertMaterial({ color: 0xcfc3a8, emissive: 0x2a1450 });
    const val = T.valanceTexture();
    val.repeat.set(6, 1);
    const valM = new THREE.MeshLambertMaterial({ map: val, transparent: true, side: THREE.DoubleSide, alphaTest: 0.4, emissive: 0x3a1a66, emissiveMap: val });
    for (let k = 0; k < 4; k++) {
      const v = mesh(plane, valM, kx + [0, 2.45, 0, -2.45][k], 4.12, kz + [2.45, 0, -2.45, 0][k], 4.9, 0.5, 1, (k * Math.PI) / 2);
      v.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][k];
    }
    pointLight(kx, 3.8, kz, 0x8a4dff, 30, 14);
    glows.add(kx, 4.0, kz, 0xa070ff, 6, false);
    hangingLamp(kx, 3.6, kz, 0xffc070);
    // logo discs on the railing
    const logoM = new THREE.MeshBasicMaterial({ map: T.logoTexture(), transparent: true });
    mesh(new THREE.CircleGeometry(0.45, 32), logoM, kx, 2.5, kz + 2.26);
    const l2 = mesh(new THREE.CircleGeometry(0.45, 32), logoM, kx + 2.26, 2.5, kz, 1, 1, 1, Math.PI / 2);
    void l2;
    // palms/plants around the base
    for (let i = 0; i < 6; i++) MB.bush.add(kx + 2.6 + rand() * 0.8, Math.max(0, (0.6 + rand() * 0.6) - 0.5), kz - 2 + i * 0.8, rand() * 6, 0.35);
  }

  // Glass-front open kitchen container (right)
  {
    const cx = 7.6, cz = 2.5;
    B.white.add(cx + 0.2, 1.6, cz, 3.2, 0.12, 8.6); // floor slab hint
    B.white.add(cx, 3.15, cz, 3.4, 0.2, 8.8); // roof
    B.white.add(cx + 1.6, 1.6, cz, 0.1, 3.1, 8.6); // back wall
    B.metal.add(cx - 1.65, 1.6, cz - 4.3, 0.1, 3.1, 0.1);
    B.metal.add(cx - 1.65, 1.6, cz + 4.3, 0.1, 3.1, 0.1);
    for (let i = -3; i <= 3; i++) B.metal.add(cx - 1.68, 1.6, cz + i * 1.25, 0.05, 3.0, 0.05);
    mesh(box, M.glass, cx - 1.65, 1.6, cz, 0.04, 3.0, 8.6);
    // warm interior
    const panel = mesh(plane, M.warmPanel, cx + 1.53, 1.9, cz, 8.2, 1.6, 1, -Math.PI / 2);
    (panel.material as THREE.MeshBasicMaterial).color.set(0x8a7458);
    B.wood.add(cx + 0.6, 0.5, cz, 1.0, 1.0, 7.6); // counter
    B.metal.add(cx + 1.1, 1.3, cz - 2, 0.6, 0.6, 1.2); // kitchen equipment
    B.metal.add(cx + 1.1, 1.3, cz + 1.5, 0.6, 0.6, 1.6);
    for (let i = -3; i <= 3; i += 2) glows.add(cx, 2.95, cz + i, 0xffe2b8, 0.7, false);
    pointLight(cx - 0.5, 2.5, cz, 0xffe0b0, 10, 12);
    // promo standees
    const p1 = new THREE.MeshBasicMaterial({ map: T.posterTexture('Momos', 'steamed · fried', '#d6336c') });
    const p2 = new THREE.MeshBasicMaterial({ map: T.posterTexture('Shakes', 'thick & cold', '#e8590c') });
    mesh(plane, p1, cx - 2.6, 0.9, cz - 3.6, 0.8, 1.2, 1, -Math.PI / 2 + 0.3);
    mesh(plane, p2, cx - 2.6, 0.9, cz + 3.4, 0.8, 1.2, 1, -Math.PI / 2 - 0.2);
    B.dark.add(cx - 2.62, 0.15, cz - 3.6, 0.5, 0.3, 0.3);
    B.dark.add(cx - 2.62, 0.15, cz + 3.4, 0.5, 0.3, 0.3);
  }
  // plaza dressing
  lampPost(-6.4, -1.2, 5.6);
  lampPost(3.4, -0.5, 5.6);
  for (let i = 0; i < 7; i++) MB.bush.add(-3 + rand() * 0.6, Math.max(0, (0.5 + rand() * 0.4) - 0.5), 2 - i * 0.6, rand() * 6, 0.35);
  for (let i = 0; i < 7; i++) MB.bush.add(3 + rand() * 0.6, Math.max(0, (0.5 + rand() * 0.4) - 0.5), 1 - i * 0.6, rand() * 6, 0.35);

  // ======================================================================
  // 2. GARDEN WALK  (z 0 .. -42)
  // ======================================================================
  hedgeRow(-1.9, -1, -1.9, -42, 0.6, 0.5);
  hedgeRow(1.9, -1, 1.9, -42, 0.6, 0.5);
  for (let z = -3; z > -42; z -= 7) {
    // keep sight-lines open toward the chalk hall (left) and gazebos (right)
    if (z > -13 || z < -23) pineTree(-3.1, z, 0.95);
    if (z - 3.5 > -9 || z - 3.5 < -17) pineTree(3.1, z - 3.5, 0.9);
    bollard(-1.65, z - 1.5);
    bollard(1.65, z - 5);
  }
  for (let z = -6; z > -42; z -= 9) {
    if (z > -12 || z < -24) broadTree(-5.6, z, 1.1);
    broadTree(5.4, z - 4, 1.05);
  }
  // pebble edging
  for (let z = -1; z > -42; z -= 0.35) {
    B.white.add(-1.62 + rand() * 0.04, 0.04, z, 0.14, 0.08, 0.18, rand());
    B.white.add(1.62 + rand() * 0.04, 0.04, z, 0.14, 0.08, 0.18, rand());
  }
  // string lights along the walk
  for (let z = 4; z > -40; z -= 8) {
    if (z > -10 || z < -24) lampPost(-2.6, z, 3.6);
    if (z - 4 > -8 || z - 4 < -27) lampPost(2.6, z - 4, 3.6);
    stringLights(new THREE.Vector3(-2.6, 3.5, z), new THREE.Vector3(2.6, 3.5, z - 4), 0.5, 12);
    stringLights(new THREE.Vector3(2.6, 3.5, z - 4), new THREE.Vector3(-2.6, 3.5, z - 8), 0.5, 12);
  }
  pointLight(-2.6, 2.6, -8, 0x3dff7a, 10, 9);
  pointLight(2.8, 2.6, -24, 0x3dff7a, 10, 9);
  pointLight(0, 3.2, -14, 0xffd49a, 14, 14);
  pointLight(0, 3.2, -34, 0xffd49a, 14, 14);
  // boundary walls of the garden
  mesh(box, M.brick, -13.5, 1.6, -20.1, 0.4, 3.2, 48.2);
  mesh(box, M.darkSlat, 13.2, 1.6, -20.1, 0.4, 3.2, 48.2);
  for (let z = 2; z > -42; z -= 1.2) glows.add(-13.2, 3.05, z, 0xffb85c, 0.7, false);

  // Gazebos with navy sofas (right side)
  const gazebo = (gx: number, gz: number) => {
    for (const [px, pz] of [[-1.7, -1.4], [1.7, -1.4], [-1.7, 1.4], [1.7, 1.4]]) B.dark.add(gx + px, 1.3, gz + pz, 0.08, 2.6, 0.08);
    const r1 = mesh(box, M.white, gx, 2.85, gz - 0.8, 3.8, 0.05, 1.8);
    r1.rotation.x = -0.32;
    const r2 = mesh(box, M.white, gx, 2.85, gz + 0.8, 3.8, 0.05, 1.8);
    r2.rotation.x = 0.32;
    B.metal.add(gx, 3.13, gz, 3.85, 0.06, 0.06);
    sofa(gx, gz - 0.95, 0, 2.2);
    sofa(gx, gz + 0.95, Math.PI, 2.2);
    table(gx, gz, 1.8, 0.5, 0.6, 'white');
    B.wood.add(gx, 0.05, gz, 3.6, 0.1, 3);
    hangingLamp(gx, 2.4, gz, 0xffd9a0);
  };
  gazebo(7.2, -13);
  gazebo(7.2, -23);
  sofa(4.8, -31, -Math.PI / 2, 1.6);
  table(5.9, -31, 0.6, 1.2, 0.55, 'white');
  pointLight(7.2, 2.2, -18, 0xbfd4ff, 14, 12);

  // Chalk-art dining hall (left side), open toward the walk
  {
    const hx = -8.2, hz = -18;
    B.woodLight.add(hx, 0.08, hz, 6, 0.16, 9);
    const wall = mesh(plane, M.chalk, hx - 2.9, 1.75, hz, 9, 3.4, 1, Math.PI / 2);
    void wall;
    mesh(box, M.darkSlat, hx, 1.75, hz - 4.5, 6, 3.5, 0.15);
    mesh(box, M.darkSlat, hx, 1.75, hz + 4.5, 6, 3.5, 0.15);
    B.dark.add(hx, 3.55, hz, 6.2, 0.15, 9.2);
    for (let i = -1; i <= 1; i++) {
      const tz = hz + i * 2.7;
      table(hx - 1, tz, 1.5, 0.8, 0.76, 'wood');
      chair(hx - 1, tz - 0.75, 0);
      chair(hx - 1, tz + 0.75, Math.PI);
      hangingLamp(hx - 1, 2.6, tz, 0xffb75e);
    }
    B.dark.add(hx + 2.95, 1.75, hz - 4.5, 0.12, 3.5, 0.12);
    B.dark.add(hx + 2.95, 1.75, hz + 4.5, 0.12, 3.5, 0.12);
    pointLight(hx, 2.8, hz, 0xffb06a, 28, 11);
    // neon strip
    for (let i = 0; i < 24; i++) glows.add(hx - 2.8, 3.3, hz - 4.3 + i * 0.37, 0x5b6cff, 0.5, false);
  }

  // ======================================================================
  // 3. THE GATEWAY (z = -44)
  // ======================================================================
  const GZ = -44;
  {
    // --- posts: concrete plinth, four vertical timber slats, horizontal battens behind ---
    for (const sx of [-1, 1]) {
      B.white.add(sx * 2.2, 0.12, GZ, 0.75, 0.24, 0.7, 0, 0x9a9a94);
      for (let i = 0; i < 4; i++) B.woodLight.add(sx * (1.98 + i * 0.15), 2.0, GZ, 0.09, 3.76, 0.5);
      for (let y = 0.45; y < 3.8; y += 0.22) B.woodLight.add(sx * 2.2, y, GZ - 0.29, 0.66, 0.09, 0.04);
    }
    // --- header: beams + vertical slat panel carrying the emblem ---
    B.wood.add(0, 3.86, GZ, 5.0, 0.18, 0.56);
    B.wood.add(0, 5.32, GZ, 5.0, 0.14, 0.56);
    for (let x = -2.25; x <= 2.26; x += 0.19) B.woodLight.add(x, 4.6, GZ + 0.02, 0.13, 1.32, 0.05);
    // small hanging ornaments under the header, like the real gate
    for (const x of [-1.6, -0.9, 0.9, 1.6]) {
      B.metalCyl.add(x, 3.55, GZ + 0.2, 0.01, 0.5, 0.01);
      glows.add(x, 3.28, GZ + 0.2, 0xffcf8a, 0.45, false);
    }

    // --- gable roof: one extruded triangular section, ridge along x ---
    const RB = 5.4;        // eave height
    const RH = 1.7;        // ridge rise (steep, like the real gate)
    const RD = 1.1;        // half depth (eave to ridge)
    const RW = 6.6;        // width incl. overhang
    const prof = new THREE.Shape();
    prof.moveTo(-RD, 0);
    prof.lineTo(RD, 0);
    prof.lineTo(0, RH);
    prof.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(prof, { depth: RW, bevelEnabled: false });
    roofGeo.translate(0, 0, -RW / 2);
    roofGeo.rotateY(Math.PI / 2); // profile now in the z/y plane, extruded along x
    const roofMat = surface(opts.assets.textures.white_planks_clean, 3, 1.4, { color: 0x6e4528, roughness: 0.85 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, RB, GZ);
    root.add(roof);
    // thin eave + ridge boards give the roof real thickness
    B.wood.add(0, RB - 0.05, GZ + RD + 0.02, RW + 0.1, 0.12, 0.08);
    B.wood.add(0, RB - 0.05, GZ - RD - 0.02, RW + 0.1, 0.12, 0.08);
    B.wood.add(0, RB + RH + 0.02, GZ, RW + 0.1, 0.08, 0.14);

    // --- script sign laid flat on the front slope (offset along the slope normal, never intersects) ---
    const slopeLen = Math.hypot(RD, RH);
    const tilt = Math.atan2(RD, RH); // angle between slope normal and +z
    const nrm = new THREE.Vector3(0, RD, RH).normalize();
    const mid = new THREE.Vector3(0, RB + RH / 2, GZ + RD / 2).addScaledVector(nrm, 0.03);
    const sign = mesh(plane, new THREE.MeshBasicMaterial({ map: T.signTexture(), transparent: true, depthWrite: false, toneMapped: false, color: 0xcfc6b8 }), mid.x, mid.y, mid.z, 6.3, Math.min(1.5, slopeLen * 0.75));
    sign.rotation.x = -tilt;

    // --- CCT letters standing on the ridge ---
    for (const x of [-0.9, 0, 0.9]) B.metal.add(x, RB + RH + 0.12, GZ, 0.05, 0.2, 0.05);
    mesh(plane, new THREE.MeshBasicMaterial({ map: T.lettersTexture(), transparent: true, depthWrite: false, color: 0xd8d0c2, toneMapped: false }), 0, RB + RH + 0.82, GZ, 3.6, 1.35);
    // soft halo BEHIND the letters (backlit look) instead of a flare in front of them
    glows.add(0, RB + RH + 0.8, GZ - 0.35, 0xffe2b0, 2.2, false);
    // emblem
    mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshBasicMaterial({ map: T.logoTexture(), color: 0xbfc3cc, toneMapped: false }), 0, 4.6, GZ + 0.06);
    // thin lit ring around the emblem; the face itself stays readable
    {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.6, 48), new THREE.MeshBasicMaterial({ color: 0xfff1d6, toneMapped: false }));
      ring.position.set(0, 4.6, GZ + 0.065);
      root.add(ring);
    }
    // hanging bell lamp in the opening
    hangingLamp(0, 3.3, GZ, 0xffe2a0);
    pointLight(0, 4.2, GZ + 3, 0xffd8a0, 16, 12);
    // corrugated side walls, the gate is the only way through
    mesh(box, M.slatWall, -8.03, 1.8, GZ - 0.2, 11.36, 3.6, 0.3); // x -13.71 .. -2.35
    mesh(box, M.slatWall, 8.03, 1.8, GZ - 0.2, 11.36, 3.6, 0.3);   // x 2.35 .. 13.71
    // corner posts where the gate walls meet the garden and lawn walls
    for (const sx of [-1, 1]) B.dark.add(sx * 13.55, 1.9, GZ - 0.2, 0.36, 3.8, 0.36);
    // flowering bushes framing the gate
    flowerBush(-3.3, GZ + 1.2, 1.15);
    flowerBush(3.4, GZ + 1.2, 1.2);
    flowerBush(-5, GZ + 1.4, 0.9);
    flowerBush(5.2, GZ + 1.2, 0.95);
    // tower speakers (no sound on the site — just set dressing)
    for (const sx of [-4.6, -3.7]) {
      B.dark.add(sx, 0.75, GZ + 3.2, 0.8, 1.5, 0.6);
      B.metalCyl.add(sx, 0.55, GZ + 3.51, 0.5, 0.02, 0.5, 0, 0x222222, Math.PI / 2);
      B.metalCyl.add(sx, 1.2, GZ + 3.51, 0.28, 0.02, 0.28, 0, 0x222222, Math.PI / 2);
    }
    for (const sx of [-1, 1]) glows.add(sx * 1.2, 0.15, GZ + 2.4, 0xffcc80, 1.6, false);
  }

  // ======================================================================
  // 4. THE LAWN (z -46 .. -72)
  // ======================================================================
  // stepping stone path (two staggered columns)
  for (let i = 0; i < 26; i++) {
    const z = -45.5 - i * 1.0;
    const off = i % 2 ? 0.28 : -0.28;
    B.stone.add(-0.42 + off * 0.3, 0.03, z, 0.75, 0.06, 0.82, (rand() - 0.5) * 0.08);
    B.stone.add(0.42 + off * 0.3, 0.03, z - 0.3, 0.75, 0.06, 0.7, (rand() - 0.5) * 0.08);
  }
  // side path to the left (like the video)
  for (let i = 0; i < 9; i++) B.stone.add(-1.4 - i * 0.9, 0.03, -70.5 + i * 0.12, 0.75, 0.06, 0.6, 0.2);

  // spiral umbrella planters
  const umbrellaPlanter = (x: number, z: number, s = 1) => {
    const blue = 0x9fb2ff;
    B.metalCyl.add(x, 1.6 * s, z, 0.06, 3.2 * s, 0.06, 0, blue);
    // umbrella canopy ribs
    const ribs = 8;
    const ribGeo = new THREE.TorusGeometry(0.75 * s, 0.018, 4, 16, Math.PI / 2);
    const ribMat = new THREE.MeshLambertMaterial({ color: blue, emissive: 0x1a2250 });
    for (let i = 0; i < ribs; i++) {
      const r = new THREE.Mesh(ribGeo, ribMat);
      r.position.set(x, 2.55 * s, z);
      r.rotation.set(0, (i / ribs) * Math.PI * 2, 0);
      r.rotateZ(0);
      root.add(r);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.75 * s, 0.015, 4, 24), ribMat);
    rim.position.set(x, 2.55 * s, z);
    rim.rotation.x = Math.PI / 2;
    root.add(rim);
    // helix of pots
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * Math.PI * 4;
      pts.push(new THREE.Vector3(x + Math.cos(a) * 0.45 * s, (0.2 + t * 2.0) * s, z + Math.sin(a) * 0.45 * s));
    }
    const helix = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.025, 4), ribMat);
    root.add(helix);
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const a = t * Math.PI * 4;
      const px = x + Math.cos(a) * 0.45 * s, py = (0.2 + t * 2.0) * s, pz = z + Math.sin(a) * 0.45 * s;
      B.pot.add(px, py, pz, 0.36 * s, 0.26 * s, 0.36 * s);
      MB.bush.add(px, Math.max(0, (py + 0.2 * s) - 0.5), pz, rand() * 6, 0.35);
    }
  };
  umbrellaPlanter(-9.2, -56, 1);
  umbrellaPlanter(9.4, -58.5, 1);
  umbrellaPlanter(-10.5, -47.6, 0.95);

  // heritage bullock carts
  const cart = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);
    const wheelGeo = new THREE.TorusGeometry(0.62, 0.07, 6, 18);
    const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.3, 8);
    for (const sx of [-0.75, 0.75]) {
      const w = new THREE.Mesh(wheelGeo, M.wood);
      w.position.set(sx, 0.64, 0);
      w.rotation.y = Math.PI / 2;
      g.add(w);
      const hub = new THREE.Mesh(hubGeo, M.wood);
      hub.position.set(sx, 0.64, 0);
      hub.rotation.z = Math.PI / 2;
      g.add(hub);
      for (let k = 0; k < 8; k++) {
        const sp = new THREE.Mesh(box, M.wood);
        sp.scale.set(0.04, 1.2, 0.05);
        sp.position.set(sx, 0.64, 0);
        sp.rotation.x = (k / 8) * Math.PI;
        g.add(sp);
      }
    }
    const axle = new THREE.Mesh(box, M.wood);
    axle.scale.set(1.7, 0.1, 0.1);
    axle.position.y = 0.64;
    g.add(axle);
    // bed of slats
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(box, M.woodLight);
      s.scale.set(1.2, 0.05, 0.12);
      s.position.set(0, 1.0, -0.6 + i * 0.16);
      g.add(s);
    }
    // long shafts resting on the ground
    for (const sx of [-0.4, 0.4]) {
      const sh = new THREE.Mesh(box, M.wood);
      sh.scale.set(0.1, 0.1, 3.4);
      sh.position.set(sx * 0.7, 0.55, 1.7);
      sh.rotation.x = 0.28;
      g.add(sh);
    }
    const yoke = new THREE.Mesh(box, M.wood);
    yoke.scale.set(1.2, 0.08, 0.08);
    yoke.position.set(0, 0.12, 3.2);
    g.add(yoke);
  };
  cart(-6.5, -63, 1.25);
  cart(6.8, -64, -1.9);

  // lawn boundary: concrete panel wall (left), brick wall + LED strip + warehouse (right)
  mesh(box, M.slatWall, -13.5, 1.8, -65.1, 0.3, 3.6, 42.2);
  mesh(box, M.brick, 13.2, 2.2, -65.1, 0.5, 4.4, 42.2);
  // back boundary wall behind the pavilion closes the plot
  mesh(box, M.slatWall, -0.15, 1.8, -86.1, 27.3, 3.6, 0.3);
  // corner posts at the back
  B.dark.add(-13.5, 1.9, -86.1, 0.36, 3.8, 0.36);
  B.dark.add(13.2, 1.9, -86.1, 0.5, 4.5, 0.5);
  // fill the strips between the pavilion and the side walls
  for (const sx of [-1, 1]) mesh(box, M.darkSlat, sx * 12.0, 1.65, -84.1, 3.2, 3.3, 0.25);
  const ware = mesh(box, M.stripes, 15, 7, -64, 0.4, 6, 40);
  const stripeTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    const x = c.getContext('2d')!;
    x.fillStyle = '#d9dce2'; x.fillRect(0, 0, 64, 8);
    x.fillStyle = '#8f949c';
    for (let i = 0; i < 64; i += 8) x.fillRect(i, 0, 3, 8);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(12, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  ware.material = new THREE.MeshLambertMaterial({ map: stripeTex, color: 0x9aa0aa });
  // wavy warm LED strip along the brick wall
  for (let i = 0; i <= 140; i++) {
    const z = -44.5 - i * 0.28;
    const y = 3.7 + Math.sin(i * 0.09) * 0.25;
    glows.add(12.9, y, z, 0xffb347, 0.55, false);
  }
  for (let z = -46; z > -84; z -= 6) glows.add(12.85, 2.4, z, 0xffcf8a, 1.4, false);
  hedgeRow(-12.6, -46, -12.6, -82, 1.7, 1.0);
  hedgeRow(12.2, -46, 12.2, -74, 1.9, 1.1);
  floodLight(-12.4, 5.5, -46.5);
  floodLight(12.4, 5.8, -47);
  pointLight(0, 6, -58, 0xdfe8ff, 26, 30);

  // ======================================================================
  // 5. PAVILION — ground-floor dining + white staircase + rooftop tent deck
  // ======================================================================
  const PZ = -80; // centre of pavilion
  const DECK_Y = 3.3;
  {
    // ground floor
    mesh(box, M.darkSlat, 0, 1.65, PZ - 4.1, 21, 3.3, 0.3);
    B.white.add(0, 0.05, PZ, 20, 0.1, 8);
    // deck slab + edge beam
    B.dark.add(0, DECK_Y - 0.1, PZ, 21, 0.25, 8.4);
    // supports
    for (let x = -10; x <= 10; x += 4) B.dark.add(x, DECK_Y / 2, PZ + 4, 0.18, DECK_Y, 0.18);
    // artificial turf on the deck
    const turf = mesh(plane, M.turf, 0, DECK_Y + 0.04, PZ, 20.6, 8.2);
    turf.rotation.x = -Math.PI / 2;
    // colourful picket fence at ground level
    fence(-10, PZ + 5.2, 10, PZ + 5.2, 0.95, [0xe03131, 0xf59f00, 0x2f9e44, 0x1c7ed6, 0x7048e8, 0xf06595, 0xfcc419, 0x12b886], [-1.3, 1.3], 0.22);
    // ground-floor dining
    for (const x of [-7, -3.5, 3.5, 7]) {
      table(x, PZ + 0.5, 1.4, 0.8, 0.76, 'wood');
      chair(x - 0.5, PZ - 0.2, 0, true);
      chair(x + 0.5, PZ - 0.2, 0, true);
      chair(x, PZ + 1.25, Math.PI, true);
    }
    // air coolers
    B.cooler.add(-9.2, 0.9, PZ - 3.3, 0.8, 1.8, 0.6);
    B.cooler.add(9.2, 0.9, PZ - 3.3, 0.8, 1.8, 0.6);
    B.dark.add(-9.2, 1.4, PZ - 2.99, 0.6, 0.5, 0.02);
    B.dark.add(9.2, 1.4, PZ - 2.99, 0.6, 0.5, 0.02);
    // blue bin
    mesh(cyl, M.blueBin, -10.6, 0.45, PZ + 5.6, 0.6, 0.9, 0.6);
    for (const x of [-6, 0, 6]) hangingLamp(x, 2.7, PZ - 1, 0xffc070);
    pointLight(0, 2.6, PZ + 1, 0xffb870, 26, 13);
    for (const sx of [-6, 6]) glows.add(sx, 0.15, PZ + 5.8, 0xffcc80, 2, false);

    // white staircase (centre)
    const steps = 14;
    const run = 0.42;
    const rise = DECK_Y / steps;
    const z0 = PZ + 4 + steps * run; // bottom of stairs
    for (let i = 0; i < steps; i++) {
      const z = z0 - (i + 0.5) * run;
      B.white.add(0, (i + 1) * rise - 0.05, z, 2.0, 0.08, run + 0.02);
      B.white.add(0, (i + 0.5) * rise, z + run / 2 - 0.01, 2.0, rise, 0.03);
    }
    // side stringers + balusters + handrail
    const len = Math.hypot(steps * run, DECK_Y);
    const ang = Math.atan2(DECK_Y, steps * run);
    for (const sx of [-1.05, 1.05]) {
      const st = mesh(box, M.white, sx, DECK_Y / 2, z0 - (steps * run) / 2, 0.1, 0.35, len);
      st.rotation.x = ang;
      const hr = mesh(box, M.whiteEm, sx, DECK_Y / 2 + 1.0, z0 - (steps * run) / 2, 0.1, 0.08, len);
      hr.rotation.x = ang;
      for (let i = 0; i < steps; i += 1) {
        const z = z0 - (i + 0.5) * run;
        const y = (i + 1) * rise;
        B.white.add(sx, y + 0.5, z, 0.05, 1.0, 0.07);
      }
    }
    // pines flanking the stairs
    pineTree(-2.9, z0 - 1.2, 1.15, true);
    pineTree(2.9, z0 - 1.6, 1.1, true);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) MB.bush.add(sx * (1.6 + i * 0.5), Math.max(0, (0.4) - 0.5), z0 + 0.4 - i * 0.3, rand() * 6, 0.35);

    // rooftop: white picket fence around the deck
    const fy = DECK_Y + 0.02;
    fence(-10.3, PZ + 4.1, 10.3, PZ + 4.1, 1.05, [0xf3f1ea], [-1.15, 1.15], 0.19, fy);
    fence(-10.3, PZ - 4.1, -10.3, PZ + 4.1, 1.05, [0xf3f1ea], undefined, 0.19, fy);
    fence(10.3, PZ - 4.1, 10.3, PZ + 4.1, 1.05, [0xf3f1ea], undefined, 0.19, fy);
    fence(-10.3, PZ - 4.1, 10.3, PZ - 4.1, 1.05, [0xf3f1ea], undefined, 0.19, fy);
    B.white.add(0, fy + 0.85, PZ - 4.1, 20.6, 0.06, 0.06);
    B.white.add(0, fy + 0.3, PZ - 4.1, 20.6, 0.06, 0.06);
    // corner posts tie the fences together
    for (const [cx, cz] of [[-10.3, PZ - 4.1], [10.3, PZ - 4.1], [-10.3, PZ + 4.1], [10.3, PZ + 4.1]]) B.white.add(cx, fy + 0.6, cz, 0.12, 1.2, 0.12);
    B.white.add(-5.7, fy + 0.85, PZ + 4.1, 9.2, 0.06, 0.06);
    B.white.add(5.7, fy + 0.85, PZ + 4.1, 9.2, 0.06, 0.06);
    // logo discs on the deck fence
    const logoM = new THREE.MeshBasicMaterial({ map: T.logoTexture(), transparent: true });
    for (const sx of [-5.5, 5.5]) mesh(new THREE.CircleGeometry(0.42, 32), logoM, sx, fy + 0.55, PZ + 4.2);

    // tent: poles + hip roof + scalloped valance
    for (const x of [-10, -5, 0, 5, 10]) {
      for (const dz of [-3.9, 3.9]) B.whiteCyl.add(x, DECK_Y + 1.45, PZ + dz, 0.07, 2.9, 0.07);
    }
    const roofGeo = new THREE.CylinderGeometry(0.5, 1, 1.4, 4, 1, false);
    const tentRoof = new THREE.Mesh(roofGeo, M.tent);
    tentRoof.position.set(0, DECK_Y + 3.55, PZ);
    tentRoof.rotation.y = Math.PI / 4;
    tentRoof.scale.set(15.6, 1, 6.3);
    // scaling a rotated cylinder: wrap in group so scale applies in world axes
    const roofG = new THREE.Group();
    roofG.position.set(0, DECK_Y + 3.55, PZ);
    roofG.scale.set(15.2, 1, 6.2);
    tentRoof.position.set(0, 0, 0);
    tentRoof.scale.set(1, 1, 1);
    roofG.add(tentRoof);
    root.add(roofG);
    const val = T.valanceTexture();
    val.repeat.set(24, 1);
    const valM = new THREE.MeshLambertMaterial({ map: val, transparent: true, side: THREE.DoubleSide, alphaTest: 0.4, emissive: 0x6b5a3a, emissiveMap: val });
    const vy = DECK_Y + 2.62;
    mesh(plane, valM, 0, vy, PZ + 4.25, 21.4, 0.62);
    mesh(plane, valM, 0, vy, PZ - 4.25, 21.4, 0.62);
    mesh(plane, valM, -10.7, vy, PZ, 8.5, 0.62, 1, Math.PI / 2);
    mesh(plane, valM, 10.7, vy, PZ, 8.5, 0.62, 1, Math.PI / 2);
    // warm bulbs along the valance
    stringLights(new THREE.Vector3(-10.4, vy + 0.25, PZ + 4.15), new THREE.Vector3(10.4, vy + 0.25, PZ + 4.15), 0.0, 48, 0xffd59a, 0.3);
    // deck lounge furniture: wooden sofas with white cushions, pallet tables
    sofa(-6.5, PZ - 1.2, 0, 2, 'wood', 'white', DECK_Y);
    sofa(-6.5, PZ + 1.4, Math.PI, 2, 'wood', 'white', DECK_Y);
    sofa(6.5, PZ - 1.2, 0, 2, 'wood', 'white', DECK_Y);
    sofa(6.5, PZ + 1.4, Math.PI, 2, 'wood', 'white', DECK_Y);
    sofa(-3.2, PZ - 2.8, 0.2, 1.4, 'wood', 'white', DECK_Y);
    for (const x of [-6.5, 6.5]) {
      B.woodLight.add(x, DECK_Y + 0.28, PZ + 0.1, 1.4, 0.08, 0.8);
      B.woodLight.add(x, DECK_Y + 0.13, PZ + 0.1, 1.3, 0.24, 0.7);
    }
    for (const x of [2.5, 4]) {
      B.woodLight.add(x, DECK_Y + 0.75, PZ - 2.8, 1.2, 0.06, 0.8);
      B.metal.add(x, DECK_Y + 0.37, PZ - 2.8, 0.06, 0.74, 0.06);
    }
    B.cooler.add(-1.5, DECK_Y + 0.8, PZ - 3.6, 0.7, 1.6, 0.5);
    for (const x of [-7, -2, 3, 8]) { B.dark.add(x, DECK_Y + 2.45, PZ, 0.3, 0.12, 0.3); glows.add(x, DECK_Y + 2.3, PZ, 0xffd28f, 0.9, false); }
    pointLight(0, DECK_Y + 2.2, PZ, 0xffd7a0, 18, 16);
  }

  // ---------- landscape around the plot: trees, undergrowth, rocks ----------
  {
    const placeOK = (x: number, z: number, min: number) => plotDist(x, z) > min && Math.abs(z - 28.5) > 6;
    const scatter = (n: number, rMin: number, rMax: number, cb: (x: number, z: number) => void) => {
      let placed = 0, guard = 0;
      while (placed < n && guard++ < n * 30) {
        const x = (rand() - 0.5) * 2 * (rMax + 20), z = -36 + (rand() - 0.5) * 2 * (rMax + 40);
        const d = plotDist(x, z);
        if (d < rMin || d > rMax || !placeOK(x, z, rMin)) continue;
        // clump: skip some spots in noise "clearings" so it reads like real land, not a grid
        if (fbm2(x * 0.04, z * 0.04) < 0.28) continue;
        cb(x, z);
        placed++;
      }
    };
    const L = opts.low ? 0.5 : 1;
    // near ring: full-detail trees just outside the walls
    scatter(Math.round(64 * L), 3, 60, (x, z) => {
      if (rand() > 0.35) MB.broad.add(x, terrainH(x, z), z, rand() * 6, ((5.5 + rand() * 3.5) / sz(A.trees.broad_a).y));
      else pineTree(x, z, 1 + rand() * 0.5, false);
    });
    // planted belts hugging the outside of the boundary walls (left, right and behind the pavilion)
    const belt = (x0: number, z0: number, x1: number, z1: number, step: number, jitter: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (let t = 0; t <= len; t += step * (0.75 + rand() * 0.5)) {
        const x = x0 + ((x1 - x0) * t) / len + (rand() - 0.5) * jitter;
        const z = z0 + ((z1 - z0) * t) / len + (rand() - 0.5) * jitter;
        const r = rand();
        if (r < 0.55) MB.broad.add(x, terrainH(x, z), z, rand() * 6, (6 + rand() * 4) / sz(A.trees.broad_a).y);
        else if (r < 0.8) pineTree(x, z, 1.1 + rand() * 0.5, false);
        else MB.bush.add(x, terrainH(x, z), z, rand() * 6, (2.5 + rand() * 2) / sz(A.trees.bush_b).y);
      }
    };
    belt(-21, 18, -21, -96, opts.low ? 9 : 5.5, 4);
    belt(-29, 10, -29, -100, opts.low ? 12 : 7, 5);
    belt(21, 18, 21, -96, opts.low ? 9 : 5.5, 4);
    belt(-24, -98, 24, -98, opts.low ? 9 : 5.5, 4);
    belt(-30, -107, 30, -107, opts.low ? 12 : 7, 5);
    // far woodland: lighter canopies that read as trees from the aerial view
    scatter(Math.round(320 * L), 35, 280, (x, z) => {
      MB.bush.add(x, terrainH(x, z) - 0.2, z, rand() * 6, (5.5 + rand() * 4) / sz(A.trees.bush_b).y);
    });
    // undergrowth along the walls and in the near fields
    scatter(Math.round(90 * L), 1.5, 40, (x, z) => MB.bush.add(x, terrainH(x, z), z, rand() * 6, (0.7 + rand() * 0.9) / sz(A.trees.bush_b).y));
    scatter(Math.round(50 * L), 1.5, 30, (x, z) => MB.fern.add(x, terrainH(x, z), z, rand() * 6, 1.2 + rand() * 0.8));

    // rocks: jittered icosahedra, partly buried, in small clusters
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    {
      const p = rockGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const k = 0.75 + vhash(p.getX(i) * 7.1, p.getY(i) * 3.3 + p.getZ(i) * 5.7) * 0.45;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
      }
      rockGeo.computeVertexNormals();
    }
    const rockMat = surface(opts.assets.textures.slate_floor, 1, 1, { color: 0xffffff, flatShading: true, emissive: 0x1a1814 });
    const rocks = new Batch(rockGeo, rockMat);
    const rockAt = (x: number, z: number, s: number) =>
      rocks.add(x, terrainH(x, z) + s * 0.15, z, s * (0.8 + rand() * 0.5), s, s * (0.8 + rand() * 0.5), rand() * 6, new THREE.Color().setHSL(0.09, 0.12, 0.78 + rand() * 0.18).multiplyScalar(1.6), (rand() - 0.5) * 0.4);
    scatter(Math.round(70 * L), 2, 90, (x, z) => {
      const n = 1 + Math.floor(rand() * 4);
      for (let i = 0; i < n; i++) rockAt(x + (rand() - 0.5) * 3, z + (rand() - 0.5) * 3, 0.25 + rand() * (i === 0 ? 1.1 : 0.5));
    });
    // pebbles and boulders along the road verges
    for (let x = -120; x < 120; x += 2.5 + rand() * 4) {
      if (Math.abs(x) < 14) continue;
      rockAt(x, 23.6 + rand() * 0.8, 0.15 + rand() * 0.35);
      rockAt(x + 1, 33.4 + rand() * 0.8, 0.15 + rand() * 0.35);
    }
    rocks.build(root);
  }

  // ---------- build all batches ----------
  const PZ_STAIRS = PZ + 4 + 14 * 0.42;
  // ---------- decor: potted plants, planters, ferns, lanterns ----------
  for (const [x, z, r] of [[-3.2, 9, 0], [3.4, 9.5, 1], [-2.6, 1.2, 2], [2.6, 0.6, 3]] as const) MB.potted.add(x, 0, z, r, 1.1);
  for (const [x, z] of [[-2.4, -42.6], [2.4, -42.6], [-1.6, PZ_STAIRS + 0.8], [1.6, PZ_STAIRS + 0.8]]) MB.planter.add(x, 0, z, 0, 1);
  for (const [x, z] of [[-6.4, -40], [6.4, -40], [-11.5, -50], [11, -70]]) MB.ceramic.add(x, 0, z, rand() * 6, 1.4);
  for (let z = -2; z > -41; z -= opts.low ? 6 : 3.2) {
    MB.fern.add(-2.4 - rand() * 1.5, 0, z, rand() * 6, 1.3);
    MB.fern.add(2.4 + rand() * 1.5, 0, z - 1.5, rand() * 6, 1.3);
  }
  for (let i = 0; i < 6; i++) MB.shrubB.add(-12 + rand() * 1.5, 0, -50 - i * 5, rand() * 6, 1.4);
  for (let i = 0; i < 5; i++) {
    const z = -48 - i * 5;
    MB.lantern.add(1.5, 0, z, 0, 0.9);
    glows.add(1.5, sz(A.models.wooden_lantern_01).y * 0.45, z, 0xffc070, 1.1, false);
  }
  for (const [x, z] of [[-6.5, PZ - 2.6], [6.5, PZ - 2.6], [9.4, PZ + 3.4], [-9.4, PZ + 3.4]]) MB.potted.add(x, DECK_Y, z, rand() * 6, 0.9);

  Object.values(B).forEach((b) => b.build(root));
  Object.values(MB).forEach((b) => b.build(root));
  const glowMat = glows.build(root, glowTex, opts.pixelRatio);

  // ---------- sky & stars ----------
  const nightSky = T.skyTexture();
  const skyMat = new THREE.MeshBasicMaterial({ map: nightSky, side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 12), skyMat);
  sky.position.z = -40;
  scene.add(sky);
  const starPos: number[] = [];
  for (let i = 0; i < (opts.low ? 300 : 700); i++) {
    const th = rand() * Math.PI * 2, ph = rand() * Math.PI * 0.42;
    const r = 200;
    starPos.push(Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.9 + 10, Math.sin(th) * Math.sin(ph) * r - 40);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.7, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.7 });
  scene.add(new THREE.Points(sg, starMat));

  // ---------- global lighting ----------
  const hemi = new THREE.HemisphereLight(0x5a6a9a, 0x2a2014, 2.0);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9bcff, 0.9);
  moon.position.set(-20, 30, 10);
  scene.add(moon);
  const ambient = new THREE.AmbientLight(0x2a3044, 1.0);
  scene.add(ambient);
  // sun for day mode (shadow-casting; follows the camera so shadows stay crisp nearby)
  const sun = new THREE.DirectionalLight(0xfff1dc, 0);
  sun.castShadow = false;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // all solid meshes cast/receive; foliage uses an alpha-tested depth material so leaves cast leaf-shaped shadows
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.transparent && !mat.alphaTest) return;
    m.castShadow = true;
    m.receiveShadow = true;
    if (mat.alphaTest && mat.map) m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: mat.alphaTest });
  });
  ground.castShadow = false;

  // ---------- day sky life: drifting cumulus + bird flocks ----------
  const skyLife = new THREE.Group();
  skyLife.visible = false;
  scene.add(skyLife);
  // photographic-style day sky: vivid blue gradient + fbm cumulus that thicken toward the horizon
  const daySkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, transparent: true, fog: false, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uDay: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uDay; varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 6; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        // sky gradient: saturated zenith blue, bright hazy horizon
        vec3 zenith = vec3(0.10, 0.42, 0.86);
        vec3 mid = vec3(0.22, 0.58, 0.94);
        vec3 horizon = vec3(0.78, 0.88, 0.97);
        float e = clamp(h, 0.0, 1.0);
        vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.25, e));
        sky = mix(sky, zenith, smoothstep(0.25, 0.9, e));
        // project onto a cloud layer
        vec2 uv = d.xz / (max(h, 0.0) + 0.12) * 1.45;
        vec2 wind = vec2(uTime * 0.012, uTime * 0.004);
        vec2 q = vec2(fbm(uv * 1.3 + wind), fbm(uv * 1.3 + vec2(5.2, 1.3) - wind));
        float n = fbm(uv * 1.6 + q * 0.9 + wind * 1.5);
        float coverage = mix(0.55, 0.38, smoothstep(0.55, 0.05, h)); // denser near the horizon
        float cloud = smoothstep(coverage, coverage + 0.22, n);
        // wispy cirrus streaks higher up
        float streak = fbm(vec2(uv.x * 0.35 + uv.y * 0.6, uv.y * 3.2) + wind * 0.6);
        float cirrus = smoothstep(0.55, 0.85, streak) * 0.35 * smoothstep(0.08, 0.45, h);
        // simple lighting: brighter tops, soft grey bellies
        float shade = fbm(uv * 1.6 + q * 0.9 + wind * 1.5 + vec2(0.06, 0.09));
        vec3 cloudCol = mix(vec3(0.80, 0.84, 0.90), vec3(1.0), smoothstep(0.35, 0.75, n - shade * 0.35 + 0.3));
        vec3 col = mix(sky, vec3(1.0), cirrus);
        col = mix(col, cloudCol, cloud * 0.96);
        // haze into the horizon and below it
        col = mix(col, horizon, smoothstep(0.08, -0.02, h));
        gl_FragColor = vec4(pow(col, vec3(2.2)), uDay); // authored in sRGB, output linear
      }`,
  });
  void daySkyMat;
  // physically based atmosphere (Preetham scattering) with sun-lit volumetric-style clouds
  // sun direction taken from the photographed sky (u=0.59, v=0.24 in the equirect), so shadows match it
  const SUN_DIR = (() => {
    const el = (0.5 - 0.24) * Math.PI, az = (0.59 - 0.5) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
  })();
  // photo sky dome: same lookup three.js uses for equirect backgrounds, drawn untoned so the photo stays true
  const photoSky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { uMap: { value: opts.assets.daySky } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
          gl_FragColor = texture2D(uMap, uv);
          #include <colorspace_fragment>
        }`,
    }),
  );
  photoSky.renderOrder = -2;
  photoSky.frustumCulled = false;
  photoSky.visible = false;
  scene.add(photoSky);
  const physSky = new Sky();
  physSky.scale.setScalar(400);
  physSky.position.set(0, 0, -36);
  {
    const u = physSky.material.uniforms;
    u.turbidity.value = 2.6;
    u.rayleigh.value = 1.25;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    u.cloudCoverage.value = 0.42;
    u.cloudDensity.value = 0.55;
    u.cloudElevation.value = 0.6;
    u.sunPosition.value.copy(SUN_DIR);
  }
  physSky.visible = false;
  scene.add(physSky);

  // birds: two flat wings hinged at the body, flapped every frame
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1d2228, side: THREE.DoubleSide, fog: true });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.16, 0.62, 0.02, -0.02], 3));
  wingGeo.computeVertexNormals();
  const bodyGeo = new THREE.ConeGeometry(0.06, 0.42, 4).rotateX(Math.PI / 2);
  type Bird = { g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; phase: number; rate: number; off: THREE.Vector3 };
  const flocks: { birds: Bird[]; pos: THREE.Vector3; vel: THREE.Vector3; active: boolean; wait: number }[] = [];
  for (let f = 0; f < 3; f++) {
    const birds: Bird[] = [];
    const n = 3 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bodyGeo, birdMat));
      const l = new THREE.Mesh(wingGeo, birdMat);
      const r = new THREE.Mesh(wingGeo, birdMat);
      r.scale.x = -1;
      g.add(l, r);
      const sc = 0.9 + rand() * 0.5;
      g.scale.setScalar(sc * 1.6);
      // loose V formation
      const side = i % 2 ? 1 : -1;
      const row = Math.ceil(i / 2);
      birds.push({ g, l, r, phase: rand() * 6, rate: 9 + rand() * 4, off: new THREE.Vector3(side * row * 1.6 + (rand() - 0.5), (rand() - 0.5) * 0.8, row * 1.4 + (rand() - 0.5)) });
      skyLife.add(g);
      g.visible = false;
    }
    flocks.push({ birds, pos: new THREE.Vector3(), vel: new THREE.Vector3(), active: false, wait: 1 + f * 4 + rand() * 4 });
  }
  const launchFlock = (fl: (typeof flocks)[number], cam: THREE.Vector3) => {
    // cross the sky ahead of the viewer, left-to-right or right-to-left, at varied heights
    const dir = rand() > 0.5 ? 1 : -1;
    const ahead = 22 + rand() * 30;
    fl.pos.set(cam.x - dir * (45 + rand() * 15), cam.y + 9 + rand() * 14, cam.z - ahead);
    fl.vel.set(dir * (7 + rand() * 4), (rand() - 0.5) * 0.6, (rand() - 0.5) * 3);
    fl.active = true;
    fl.birds.forEach((b) => (b.g.visible = true));
  };
  let dayT = 0;
  const updateSkyLife = (time: number, dt: number, cam: THREE.Vector3) => {
    photoSky.position.copy(cam); // no parallax: the sky is infinitely far
    if (dayT < 0.02) return;
    physSky.material.uniforms.time.value = time;
    for (const fl of flocks) {
      if (!fl.active) {
        fl.wait -= dt;
        if (fl.wait <= 0) launchFlock(fl, cam);
        continue;
      }
      fl.pos.addScaledVector(fl.vel, dt);
      const heading = Math.atan2(fl.vel.x, fl.vel.z);
      for (const b of fl.birds) {
        const flap = Math.sin(time * b.rate + b.phase);
        const glide = Math.sin(time * 0.7 + b.phase) > 0.55; // occasional glide
        const ang = glide ? 0.12 : flap * 0.75;
        b.l.rotation.z = ang;
        b.r.rotation.z = -ang;
        b.g.position.set(fl.pos.x - Math.sin(heading) * b.off.z + Math.cos(heading) * b.off.x, fl.pos.y + b.off.y + Math.sin(time * 1.3 + b.phase) * 0.2, fl.pos.z - Math.cos(heading) * b.off.z - Math.sin(heading) * b.off.x);
        b.g.rotation.set(0, heading, Math.sin(time + b.phase) * 0.08);
      }
      if (Math.abs(fl.pos.x - cam.x) > 70) {
        fl.active = false;
        fl.wait = 4 + rand() * 9;
        fl.birds.forEach((b) => (b.g.visible = false));
      }
    }
  };

  /** 0 = night, 1 = day */
  const setDaylight = (t: number) => {
    dayT = t;
    skyLife.visible = t > 0.02;
    physSky.visible = false;
    photoSky.visible = t > 0.5;
    sky.visible = t <= 0.5;
    const L = THREE.MathUtils.lerp;
    skyMat.map = nightSky;
    starMat.opacity = 0.7 * (1 - t);
    hemi.color.setRGB(L(0.35, 0.78, t), L(0.42, 0.86, t), L(0.6, 1.0, t));
    hemi.groundColor.setRGB(L(0.16, 0.42, t), L(0.12, 0.36, t), L(0.08, 0.26, t));
    hemi.intensity = L(2.0, 2.4, t);
    moon.intensity = 0.9 * (1 - t);
    ambient.intensity = L(1.0, 0.35, t);
    sun.intensity = 7 * t;
    lamps.forEach((l) => (l.light.intensity = l.base * L(1, 0.12, t)));
    glowMat.uniforms.uBright.value = L(1, 0.12, t);
  };
  const followSun = (cam: THREE.Vector3) => {
    sun.position.set(cam.x + SUN_DIR.x * 45, cam.y + SUN_DIR.y * 45, cam.z + SUN_DIR.z * 45);
    sun.target.position.set(cam.x, 0, cam.z - 8);
  };

  // ---------- hotspots (HTML pins projected from 3D) ----------
  const pins: Pin[] = [
    { id: 'kiosk', label: 'Lookout kiosk', caption: 'A raised, tented wooden kiosk glowing violet. The first thing you see from the road.', img: '/media/v-arrival.webp', pos: new THREE.Vector3(-7.5, 4.4, 4.5) },
    { id: 'kitchen', label: 'Open glass kitchen', caption: 'A glass-front kitchen: every momo, pizza and shake is made in plain view.', img: '/media/v-container-kiosk.webp', pos: new THREE.Vector3(6.2, 2.4, 2.5) },
    { id: 'gazebo', label: 'Sofa gazebos', caption: 'Private gazebos with navy sofas, set back in the garden.', img: '/media/v-gazebo-sofa.webp', pos: new THREE.Vector3(7.2, 2.2, -13) },
    { id: 'hall', label: 'Chalk-art dining hall', caption: 'Hand-drawn chalk walls, warm lamps and wooden tables for families.', img: '/media/v-chalk-dining.webp', pos: new THREE.Vector3(-9.6, 2.4, -18) },
    { id: 'gate', label: 'The CCT gateway', caption: 'The signature gate. Step through it and the garden opens up.', img: '/media/entrance.webp', pos: new THREE.Vector3(0, 3.2, -43.6) },
    { id: 'cart', label: 'Heritage bullock cart', caption: 'Restored village bullock carts, a nod to rural Rajasthan.', img: '/media/bullock-cart.webp', pos: new THREE.Vector3(-6.5, 1.6, -63) },
    { id: 'umbrella', label: 'Umbrella planters', caption: 'Spiral iron planters shaped like umbrellas, a favourite photo spot.', img: '/media/umbrella-planter.webp', pos: new THREE.Vector3(9.4, 2.9, -58.5) },
    { id: 'deck', label: 'Rooftop tent deck', caption: 'An open-air lounge under a scalloped tent, with turf underfoot and the sky above.', img: '/media/v-tent-deck.webp', pos: new THREE.Vector3(0, DECK_Y + 1.6, PZ) },
  ];

  return {
    pins,
    updateSkyLife,
    physSky,
    update(time: number) {
      glowMat.uniforms.uTime.value = time;
    },
    sun,
    setDaylight,
    followSun,
    setPixelRatio(pr: number) {
      glowMat.uniforms.uScale.value = 420 * pr;
    },
  };
}
