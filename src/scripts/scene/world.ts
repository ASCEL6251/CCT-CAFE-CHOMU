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
import { ModelBatch, surface, seatGeom, thin } from './assets';
import { Batch } from './kit';
import { buildNeta, heritageMaterials, type SiteKit } from './neta';
import { buildDecor, emblem, foliage } from './heritage';
import { buildArcades } from './arcade';
import { buildGarden, type TreeBase } from './garden';
import { createLawn } from './lawn';
import { buildScooter } from './scooter';
import { buildGate } from './gate';
import { Crowd, type Act, type PersonSpec } from './crowd';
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

export interface Stair { o: THREE.Vector3; d: THREE.Vector3; run: number; rise: number; steps: number; half: number }

export function buildWorld(scene: THREE.Scene, opts: { pixelRatio: number; low: boolean; phone?: boolean; gate?: boolean; assets: Assets; lightBudget?: number }) {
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
    glass: new THREE.MeshLambertMaterial({ color: 0xd9e6e2, transparent: true, opacity: 0.085, depthWrite: false }),
    warmPanel: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
    chalk: L({ map: T.chalkboardTexture(), emissive: 0xffffff, emissiveIntensity: 0.0 }),
    pot: L({ color: 0x9fd8c2 }),
    blueBin: L({ color: 0x2f6fd6 }),
    cooler: L({ color: 0xf2f2f2 }),
    tableWood: L({ color: 0x6b4a32 }),
    outer: L({ color: 0xb8735a }),
  };
  /** one clock for everything the wind moves: leaves, cloth, pennants, grass */
  const wind = { value: 0 };
  const turf = createLawn({ map: opts.assets.textures.lawn.map, normal: opts.assets.textures.lawn.normal, wind, tier: opts.low ? 'weak' : opts.phone ? 'phone' : 'full' });
  {
    const X = opts.assets.textures;
    const m = M as Record<string, THREE.Material>;
    m.paver = surface(X.patterned_paving_02, 2, 30);
    m.grass = turf.groundMaterial(1);
    m.gardenGrass = turf.groundMaterial(0.35);
    m.turf = surface(X.lawn, 8.8, 3.5, { color: new THREE.Color(0.82, 0.98, 0.8) });
    m.stone = surface(X.slate_floor, 1, 1);
    m.slatWall = surface(X.corrugated_iron_02, 4, 1, { color: 0xb5bac2, metalness: 0.4, roughness: 0.7 });
    m.darkSlat = surface(X.corrugated_iron_02, 6, 1, { color: 0x3a4250, metalness: 0.3 });
    m.white = surface(X.white_planks_clean, 1, 1);
    m.tableWood = surface(X.old_wood_floor, 1, 1, { color: 0x8a6244, roughness: 0.55 });
  }
  (M.chalk as THREE.MeshLambertMaterial).emissiveMap = (M.chalk as THREE.MeshLambertMaterial).map;
  (M.chalk as THREE.MeshLambertMaterial).emissiveIntensity = 0.26;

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
    whiteFlower: new Batch(sphere, new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 })),
    food: new Batch(sphere, new THREE.MeshStandardMaterial({ roughness: 0.55 })), // pastries, food, garnish (colour per instance)
    stone: new Batch(box, M.stone),
    picket: new Batch(box, surface(opts.assets.textures.white_planks_clean, 0.3, 1)), // per-instance colour
    tableTop: new Batch(box, M.tableWood),
    tableRound: new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 40), M.tableWood),
    tableLeg: new Batch(new THREE.CylinderGeometry(0.5, 0.38, 1, 10), M.tableWood),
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
      cols.push(c.r * 1.5, c.g * 1.05, c.b * 1.6); // dry farmland beyond the walls, quieter than the watered lawn
    }
    tGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(tGeo, surface(opts.assets.textures.lawn, 190, 190, { vertexColors: true }));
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
  plaza.material = surface(opts.assets.textures.square_brick_paving, 10, 7, { color: new THREE.Color(1.5, 1.12, 0.88) });
  // garden beds
  const beds = [-1, 1].map((sx) => {
    const bed = mesh(plane, M.gardenGrass, sx * 7.3, 0.01, -21, 11.6, 46);
    bed.rotation.x = -Math.PI / 2;
    return bed;
  });
  // lawn
  const lawn = mesh(plane, M.grass, 0, 0.01, -64, 27, 40);
  lawn.rotation.x = -Math.PI / 2;

  // ---------- helpers ----------
  // ---------- real CC0 props (Poly Haven) + baked ez-tree trees ----------
  const A = opts.assets;
  const dayHooks: ((t: number) => void)[] = [];
  // the shrub model ships with yellow autumn leaves; a watered garden in Chomu is green all year
  {
    const leafOf = (t: Assets['trees'][keyof Assets['trees']]) => t.parts.map((p) => p.material as THREE.MeshStandardMaterial).find((m) => m.alphaTest)!;
    const bush = leafOf(A.trees.bush_b), green = leafOf(A.trees.broad_a);
    const map = bush.map!.clone();
    map.source = green.map!.source;
    map.needsUpdate = true;
    bush.map = map;
  }
  const leafHook = (tree: { size: THREE.Vector3 }, petal?: number, lime = false) => (m: THREE.Material) => {
    const k = foliage(m, tree.size.y, wind, petal, lime) as THREE.MeshStandardMaterial;
    if (k.alphaTest && petal === undefined) k.color.setRGB(1.35, 1.5, 1.15); // sun through the leaves
    return k;
  };
  /** the one photo-scanned sofa, re-upholstered: keeps its folds and wear, takes a new colour */
  const dye = (hex: number) => (m: THREE.Material) => {
    const k = m.clone() as THREE.MeshStandardMaterial, c = new THREE.Color(hex);
    k.roughness = 1; k.envMapIntensity = 0.5;
    k.onBeforeCompile = (s) => { s.uniforms.uDye = { value: c }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDye;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = uDye * clamp(0.45 + dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 9.0, 0.4, 1.5);'); };
    k.customProgramCacheKey = () => 'dye';
    return k;
  };
  const bases: TreeBase[] = [];
  /** trunk radius at the ground, measured from the model */
  const trunkR = (m: (typeof A.trees)['broad_a']) => {
    const part = m.parts.find((p) => !(p.material as THREE.MeshStandardMaterial).alphaTest)!, q = part.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), low = m.box.min.y + m.size.y * 0.06, d: number[] = [];
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(part.matrix); if (v.y < low) d.push(Math.hypot(v.x, v.z)); }
    d.sort((a, b) => a - b); // the middle value: a low branch or a stray root must not count as trunk
    return Math.min(d[d.length >> 1] ?? 0, m.size.y * 0.028);
  };
  const barkOf = (m: (typeof A.trees)['broad_a']) => m.parts.map((p) => p.material).find((x) => !(x as THREE.MeshStandardMaterial).alphaTest)!;
  const rootBark = { broad: foliage(barkOf(A.trees.broad_a), 1e4, wind, undefined, true), pine: foliage(barkOf(A.trees.pine_a), 1e4, wind) };
  // the same four trees at the detail their distance deserves: what stands in the garden keeps its full crown
  const k = opts.low ? 0.5 : opts.phone ? 0.7 : 1;
  const LOD = {
    pineA: thin(A.trees.pine_a, 0.35 * k, k), pineC: thin(A.trees.pine_c, 0.35 * k, k), pineFar: thin(A.trees.pine_a, 0.06, 0.34 * k),
    broadIn: thin(A.trees.broad_a, 0.4 * k, k), broadFar: thin(A.trees.broad_a, 0.1, 0.34 * k),
    bush: thin(A.trees.bush_b, 0.16, 0.7 * k), bushFar: thin(A.trees.bush_b, 0.05, 0.22),
  };
  const MB = {
    pineA: new ModelBatch(LOD.pineA, { materialHook: leafHook(A.trees.pine_a) }),
    pineC: new ModelBatch(LOD.pineC, { materialHook: leafHook(A.trees.pine_c) }),
    pineFar: new ModelBatch(LOD.pineFar, { materialHook: leafHook(A.trees.pine_a) }),
    broad: new ModelBatch(LOD.broadFar, { materialHook: leafHook(A.trees.broad_a) }),
    broadIn: new ModelBatch(LOD.broadIn, { materialHook: leafHook(A.trees.broad_a, undefined, true) }), // the garden's own trees, limewashed
    bush: new ModelBatch(LOD.bush, { materialHook: leafHook(A.trees.bush_b) }),
    wood: new ModelBatch(LOD.bushFar, { materialHook: (m) => { const k = leafHook(A.trees.bush_b)(m); k.userData.noShadow = true; return k; } }), // the far woodland
    boug: new ModelBatch(LOD.bush, { materialHook: leafHook(A.trees.bush_b, 0xd61f7c) }), // bougainvillea
    bougO: new ModelBatch(LOD.bush, { materialHook: leafHook(A.trees.bush_b, 0xf0762a) }),
    shrub: new ModelBatch(A.models.shrub_03),
    shrubB: new ModelBatch(A.models.shrub_04),
    fern: new ModelBatch(A.models.fern_02),
    sofaNavy: new ModelBatch(A.models.sofa_02, { materialHook: dye(0x1d4a8c) }),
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
  /** staircases, so the host can walk up the treads: tread 1's centre (o), uphill direction (d) */
  const stairs: Stair[] = [];
  // ambient people: every seat that is used in real life gets someone, most of the time
  const crowd = new Crowd(11);
  /** every seat's sitting spot, used or not (journey.ts seats its two guests from here) */
  const seatSpots: PersonSpec[] = [];
  const occupied = (p = 0.5) => rand() < p;
  const seatAct = (opts2: Act[]) => opts2[Math.floor(rand() * opts2.length)];


  /**
   * Place a chair/sofa/bench so it faces `yaw`, then seat people exactly on its measured
   * sitting surface: hips a little behind the seat centre, spaced across its real width.
   */
  const placeSeat = (batch: ModelBatch, m: Parameters<typeof seatGeom>[0], x: number, y: number, z: number, yaw: number, sc: number, n: number | undefined, acts: Act[], p = 0.5) => {
    const g = seatGeom(m);
    const rot = yaw - g.fy;
    batch.add(x, y, z, rot, sc);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const cx = x + (g.cx * cr + g.cz * sr) * sc, cz = z + (-g.cx * sr + g.cz * cr) * sc;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const usable = Math.max(0, g.width * sc - 0.3);
    const seats = n ?? Math.max(1, Math.min(3, Math.floor(usable / 0.6)));
    for (let k = 0; k < seats; k++) {
      const off = seats === 1 ? 0 : (k / (seats - 1) - 0.5) * (usable - 0.5);
      const back = g.depth * sc * 0.14;
      const spot = { x: cx - fx * back + lx * off, y: y + g.seatH * sc, z: cz - fz * back + lz * off, yaw, pose: 'sit' as const, floor: y };
      seatSpots.push({ ...spot, act: 'idle' });
      if (occupied(p)) crowd.add({ ...spot, act: seatAct(acts) });
    }
  };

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
    const inside = plotDist(x, z) === 0;
    if (inside) (useC ? MB.pineC : MB.pineA).add(x, terrainH(x, z), z, rand() * 6, sc);
    else MB.pineFar.add(x, terrainH(x, z), z, rand() * 6, (4.6 * s) / A.trees.pine_a.size.y);
    if (inside) bases.push({ x, z, r: trunkR(m) * sc, seat: false, bark: rootBark.pine });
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
    const sc = (6.2 * s) / sz(A.trees.broad_a).y * (0.9 + rand() * 0.2);
    MB.broadIn.add(x, 0.02, z, rand() * 6, sc);
    bases.push({ x, z, r: trunkR(A.trees.broad_a) * sc, seat: true, bark: rootBark.broad });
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

  /** small garden lamp post: slim iron pole with a lantern head, about knee-to-shoulder height */
  const lampPost = (x: number, z: number, _h = 1.2, col = 0xffd9a0) => {
    B.dark.add(x, 0.05, z, 0.16, 0.1, 0.16);                          // base plate
    B.metalCyl.add(x, 0.6, z, 0.05, 1.1, 0.05, 0, 0x222222);          // pole
    MB.lantern.add(x, 1.12, z, 0, 0.55);                              // lantern head
    glows.add(x, 1.12 + sz(A.models.wooden_lantern_01).y * 0.55 * 0.45, z, col, 0.9, false);
    glows.add(x, 0.08, z, col, 1.3, false);                           // pool of light on the ground
  };
  /** white-flowering shrub (jasmine / mogra feel) */
  const whiteFlowers = (x: number, z: number, s = 1) => {
    MB.bush.add(x, 0, z, rand() * 6, (1.0 * s) / sz(A.trees.bush_b).y);
    const n = opts.low ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, r = rand() * 0.45 * s;
      B.whiteFlower.add(x + Math.cos(a) * r, (0.35 + rand() * 0.6) * s, z + Math.sin(a) * r, 0.07, 0.06, 0.07);
    }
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
    const sc = Math.min(w / Math.max(m.size.x, 0.01), 1.3);
    // `ry` is the direction the sitter faces; correct for how the model was authored
    placeSeat(frame === 'wood' ? MB.sofaWood : MB.sofaNavy, m, x, y, z, ry, sc, undefined, frame === 'wood' ? ['chai', 'talk', 'talk'] : ['talk', 'eat', 'chai']);
  };

  const TABLE_H = 0.76;
  /** rectangular dining table: worn wood top, four turned legs, apron rails */
  const rectTable = (x: number, y: number, z: number, len: number, wid: number, ry = 0) => {
    const c = Math.cos(ry), sn = Math.sin(ry);
    B.tableTop.add(x, y + TABLE_H - 0.025, z, len, 0.05, wid, ry);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ox = lx * (len / 2 - 0.08), oz = lz * (wid / 2 - 0.08);
      B.tableLeg.add(x + ox * c + oz * sn, y + (TABLE_H - 0.05) / 2, z - ox * sn + oz * c, 0.07, TABLE_H - 0.05, 0.07);
    }
    B.tableTop.add(x, y + TABLE_H - 0.1, z, len - 0.2, 0.08, wid - 0.2, ry); // apron
  };
  /** round cafe table on a turned pedestal */
  const roundTable = (x: number, y: number, z: number, d = 0.9) => {
    B.tableRound.add(x, y + TABLE_H - 0.025, z, d, 0.05, d);
    B.tableLeg.add(x, y + 0.38, z, 0.1, 0.7, 0.1);
    B.tableRound.add(x, y + 0.02, z, 0.5, 0.04, 0.5);
  };
  const table = (x: number, z: number, w = 1.2, d = 0.7, _h = 0.75, top: 'wood' | 'white' = 'wood', ry = 0) => {
    if (top === 'white') roundTable(x, 0, z, Math.min(1.0, Math.max(0.7, d)));
    else rectTable(x, 0, z, w, Math.max(0.7, d), ry);
  };

  const chair = (x: number, z: number, ry: number, plastic = false, y = 0, acts: Act[] = ['eat', 'eat', 'talk', 'chai'], p = 0.5) => {
    const m = plastic ? A.models.plastic_monobloc_chair_01 : A.models.painted_wooden_chair_02;
    placeSeat(plastic ? MB.chairP : MB.chair, m, x, y, z, ry, 1, 1, acts, p);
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

  // Lamps are recorded here and turned into real lights at the end (see "light pool" below):
  // a phone lights only the few that matter for the current view, instead of all of them per pixel.
  const lampData: { pos: THREE.Vector3; color: number; base: number; dist: number }[] = [];
  const pointLight = (x: number, y: number, z: number, col: number, intensity: number, dist: number) => {
    const d = { pos: new THREE.Vector3(x, y, z), color: col, base: intensity, dist };
    lampData.push(d);
    return d;
  };

  // ======================================================================
  // 1. ARRIVAL PLAZA
  // ======================================================================
  // Vintage two-storey library (left of the plaza), replacing the old lookout kiosk.
  //   ground floor: full-height glass doors in timber frames, glass-front bookcases, reading table
  //   upper floor : terracotta tiles, turned-wood railing, wooden tables + benches, oil lamps,
  //                 jali screen, grandfather clock, under a clay-tile hip roof with exposed rafters
  {
    const X = opts.assets.textures;
    const LX = -8.4, LZ = 4.0;          // centre of the footprint
    const W = 6.0, D = 6.4;             // x width, z depth
    const x0 = LX - W / 2, x1 = LX + W / 2; // x1 is the glass front, facing the walkway
    const z0 = LZ - D / 2, z1 = LZ + D / 2;
    const G = 3.1;                      // ground-floor height
    const FY = G + 0.28;                // upper floor level

    const woodDark = surface(X.old_wood_floor, 1, 1, { color: 0x5e4130, roughness: 0.8 });
    const woodWarm = surface(X.old_wood_floor, 1, 1, { color: 0x8a6244, roughness: 0.75 });
    const panel = surface(X.old_wood_floor, 3, 1.6, { color: 0x6f4f38 });
    const parquet = surface(X.herringbone_parquet, 3, 3, { color: 0xd8c2a8 });
    const terracotta = surface(X.terracotta_floor_tiles, 2.5, 2.5);
    const clay = surface(X.clay_roof_tiles, 7, 2.4, { side: THREE.DoubleSide, roughness: 0.85 });
    const plaster = new THREE.MeshStandardMaterial({ color: 0xe9dcc4, roughness: 0.95 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xd8ebf0, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.08, envMapIntensity: 0.9, depthWrite: false });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc39a4a, metalness: 1, roughness: 0.32 });
    const stoneMat = surface(X.slate_floor, 2, 1, { color: 0xb7ad9c });

    const LB = {
      woodDark: new Batch(box, woodDark),
      woodWarm: new Batch(box, woodWarm),
      glass: new Batch(box, glass),
      brass: new Batch(box, brass),
      books: new Batch(box, new THREE.MeshStandardMaterial({ roughness: 0.75 })),
      cyl: new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), woodWarm),
      baluster: new Batch(new THREE.CylinderGeometry(0.5, 0.42, 1, 8), woodWarm),
    };
    const quad = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sz: number) => {
      const m = mesh(plane, mat, x, y, z, sx, sz);
      m.rotation.x = -Math.PI / 2;
      return m;
    };

    // ---------- ground floor ----------
    mesh(box, stoneMat, LX, 0.15, LZ, W + 0.4, 0.3, D + 0.4);       // stone plinth
    quad(parquet, LX, 0.31, LZ, W - 0.2, D - 0.2);                   // herringbone floor
    mesh(box, panel, x0 + 0.1, G / 2 + 0.3, LZ, 0.2, G, D);           // back wall (panelled)
    mesh(box, panel, LX, G / 2 + 0.3, z0 + 0.1, W, G, 0.2);           // side walls
    mesh(box, panel, LX, G / 2 + 0.3, z1 - 0.1, W, G, 0.2);
    mesh(box, plaster, LX, G + 0.22, LZ, W - 0.3, 0.04, D - 0.3);    // ceiling

    // glass front: 4 bays of double doors in heavy timber frames, transom above
    const bays = 4, bw = (D - 0.4) / bays;
    const fx = x1 - 0.05;
    for (let i = 0; i <= bays; i++) LB.woodDark.add(fx, G / 2 + 0.3, z0 + 0.2 + i * bw, 0.16, G, 0.16);
    for (const y of [0.36, 2.45, G + 0.24]) LB.woodDark.add(fx, y, LZ, 0.18, 0.14, D - 0.2);
    const OPEN_BAY = 2; // the visitor walks in through this pair of doors
    for (let i = 0; i < bays; i++) {
      const zc = z0 + 0.2 + (i + 0.5) * bw;
      if (i === OPEN_BAY) {
        // both leaves swung ~75 degrees inward on their hinges, handles still on
        const leaf = bw * 0.46;
        for (const s of [-1, 1]) {
          const hz = zc + s * (bw / 2 - 0.04);               // hinge line at the bay edge
          const a = 1.3;                                     // opening angle (rad)
          const cx = fx - Math.sin(a) * leaf / 2, cz = hz - s * Math.cos(a) * leaf / 2;
          LB.glass.add(cx, 1.4, cz, 0.02, 1.9, leaf, -s * a);
          for (const ry of [0.5, 2.32]) LB.woodDark.add(cx, ry, cz, 0.045, 0.1, leaf, -s * a); // top + bottom rails of the leaf
          LB.brass.add(fx - Math.sin(a) * leaf * 0.9, 1.25, hz - s * Math.cos(a) * leaf * 0.9, 0.03, 0.22, 0.03);
        }
        LB.glass.add(fx, 2.82, zc, 0.02, 0.6, bw - 0.12);
        for (const dz of [-bw / 6, bw / 6]) LB.woodDark.add(fx, 2.82, zc + dz, 0.05, 0.6, 0.03);
        // a jute doormat at the threshold
        LB.woodWarm.add(fx + 0.45, 0.32, zc, 0.7, 0.02, 1.1, 0, 0xb59a6a);
        continue;
      }
      LB.woodDark.add(fx, 1.4, zc, 0.1, 2.0, 0.06);                    // meeting stiles of the double door
      for (const s of [-1, 1]) {
        LB.glass.add(fx, 1.4, zc + s * bw * 0.25, 0.02, 1.9, bw * 0.46);   // door leaves
        LB.woodDark.add(fx + 0.02, 0.9, zc + s * bw * 0.25, 0.04, 0.07, bw * 0.44); // lock rail
        LB.brass.add(fx + 0.07, 1.25, zc + s * 0.08, 0.03, 0.22, 0.03);     // pull handles
      }
      LB.glass.add(fx, 2.82, zc, 0.02, 0.6, bw - 0.12);                    // transom glass
      for (const dz of [-bw / 6, bw / 6]) LB.woodDark.add(fx, 2.82, zc + dz, 0.05, 0.6, 0.03); // transom glazing bars
    }

    // glass-front bookcases filled with books (back wall + both side walls)
    const spine = [0x5a1f1b, 0x7a2b22, 0x2f4a33, 0x1f3550, 0x6b4a1e, 0x8a6a2a, 0x3b2a22, 0x47243a, 0x2a3c3c, 0x9b7b4b, 0x5d3a1a];
    const bookcase = (cx: number, cz: number, ry: number, w: number) => {
      const H = 2.5, dep = 0.42, shelves = 6;
      const c = Math.cos(ry), s = Math.sin(ry);
      const at = (lx: number, lz: number): [number, number] => [cx + lx * c + lz * s, cz - lx * s + lz * c];
      // carcass
      const back = at(0, -dep / 2);
      LB.woodDark.add(back[0], 0.3 + H / 2, back[1], w, H, 0.04, ry);
      for (const sx of [-1, 1]) { const p = at(sx * w / 2, 0); LB.woodDark.add(p[0], 0.3 + H / 2, p[1], 0.06, H, dep, ry); }
      const top = at(0, 0.02); LB.woodDark.add(top[0], 0.3 + H + 0.06, top[1], w + 0.12, 0.12, dep + 0.08, ry);
      for (let k = 0; k <= shelves; k++) {
        const y = 0.36 + k * ((H - 0.1) / shelves);
        const p = at(0, 0);
        LB.woodDark.add(p[0], y, p[1], w - 0.04, 0.03, dep - 0.02, ry);
        if (k === shelves) break;
        // books along the shelf, varied size, a few leaning
        let lx = -w / 2 + 0.05;
        while (lx < w / 2 - 0.08) {
          const bwid = 0.028 + rand() * 0.05, bh = (H / shelves) * (0.62 + rand() * 0.28);
          if (rand() < 0.06) { lx += 0.08; continue; } // small gaps feel real
          const q = at(lx + bwid / 2, -0.02 - rand() * 0.04);
          const lean = rand() < 0.07 ? (rand() - 0.5) * 0.35 : 0;
          LB.books.add(q[0], y + 0.015 + bh / 2, q[1], bwid, bh, 0.24 + rand() * 0.06, ry, spine[Math.floor(rand() * spine.length)], 0, lean);
          lx += bwid + 0.004;
        }
      }
      // glazed doors on the case
      for (const sx of [-1, 1]) {
        const p = at(sx * w / 4, dep / 2 + 0.01);
        LB.glass.add(p[0], 0.3 + H / 2, p[1], w / 2 - 0.04, H - 0.1, 0.015, ry);
        const k = at(sx * 0.04, dep / 2 + 0.03);
        LB.brass.add(k[0], 1.45, k[1], 0.02, 0.1, 0.02, ry);
      }
    };
    for (let i = 0; i < 5; i++) bookcase(x0 + 0.42, z0 + 0.75 + i * 1.22, Math.PI / 2, 1.18);
    for (let i = 0; i < 3; i++) {
      bookcase(x0 + 1.15 + i * 1.22, z0 + 0.42, 0, 1.18);
      bookcase(x0 + 1.15 + i * 1.22, z1 - 0.42, Math.PI, 1.18);
    }
    // reading table with benches and an oil lamp
    const libBench = new ModelBatch(A.models.painted_wooden_bench, { tint: 0x9a7a5a });
    const oilLamp = new ModelBatch(A.models.vintage_oil_lamp);
    const clock = new ModelBatch(A.models.vintage_grandfather_clock_01);
    const cabinet = new ModelBatch(A.models.GothicCabinet_01);
    rectTable(LX + 0.6, 0.31, LZ, 1.6, 0.8, Math.PI / 2);
    const bench = (x: number, y: number, z: number, yaw: number, acts: Act[]) => {
      placeSeat(libBench, A.models.painted_wooden_bench, x, y, z, yaw, 1, 2, acts, 0.55);
    };
    bench(LX + 0.6 - 0.75, 0.31, LZ, Math.PI / 2, ['read']);
    bench(LX + 0.6 + 0.75, 0.31, LZ, -Math.PI / 2, ['read', 'read', 'chai']);
    const tableTop = TABLE_H + 0.31;
    // books on the tables: a small stack and an open book, for that reading-room feel
    const leather = [0x5a1f1b, 0x7a2b22, 0x2f4a33, 0x1f3550, 0x6b4a1e, 0x47243a];
    const tableBooks = (x: number, y: number, z: number, ry: number) => {
      const c = Math.cos(ry), sn = Math.sin(ry);
      const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * sn, z - lx * sn + lz * c];
      // stack of 3 closed books, slightly askew
      let h = y;
      for (let k = 0; k < 3; k++) {
        const th = 0.03 + rand() * 0.02;
        const p = at(-0.42 + rand() * 0.02, 0.05);
        LB.books.add(p[0], h + th / 2, p[1], 0.2 - k * 0.015, th, 0.15 - k * 0.01, ry + (rand() - 0.5) * 0.3, leather[Math.floor(rand() * leather.length)]);
        h += th;
      }
      // an open book: two pages on a spine, gently raised
      const o = at(0.05, -0.05);
      for (const sd of [-1, 1]) {
        const pg = at(0.05 + sd * 0.085, -0.05);
        LB.books.add(pg[0], y + 0.018, pg[1], 0.16, 0.012, 0.22, ry, 0xb8ab90, 0, sd * 0.08);
      }
      LB.books.add(o[0], y + 0.008, o[1], 0.34, 0.01, 0.235, ry, 0x5a1f1b); // cover underneath
    };
    tableBooks(LX + 0.6, tableTop, LZ + 0.25, Math.PI / 2);
    oilLamp.add(LX + 0.6, tableTop, LZ - 0.35, 0, 1);
    glows.add(LX + 0.6, tableTop + 0.32, LZ - 0.35, 0xffb45a, 0.9, false);
    hangingLamp(LX + 0.6, G - 0.1, LZ, 0xffc27a);
    pointLight(LX + 0.4, 2.4, LZ, 0xffb877, 22, 9);

    // ---------- floor slab with carved fascia ----------
    LB.woodDark.add(LX, G + 0.4, LZ, W + 0.5, 0.32, D + 0.5);
    for (let z = z0 - 0.2; z <= z1 + 0.2; z += 0.28) LB.woodWarm.add(x1 + 0.27, G + 0.2, z, 0.06, 0.1, 0.14);   // dentil row
    for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.28) { LB.woodWarm.add(x, G + 0.2, z1 + 0.27, 0.14, 0.1, 0.06); LB.woodWarm.add(x, G + 0.2, z0 - 0.27, 0.14, 0.1, 0.06); }

    // ---------- upper floor: terracotta tiles, turned-wood railing ----------
    quad(terracotta, LX, FY + 0.29, LZ, W + 0.4, D + 0.4);
    const UP = FY + 0.3;
    const railRun = (ax: number, az: number, bx: number, bz: number, skip?: (x: number, z: number) => boolean) => {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.16);
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
        if (skip?.(x, z)) continue;
        LB.baluster.add(x, UP + 0.42, z, 0.07, 0.78, 0.07);
      }
      const ang = Math.atan2(bx - ax, bz - az);
      LB.woodWarm.add((ax + bx) / 2, UP + 0.86, (az + bz) / 2, 0.1, 0.08, len + 0.1, ang);
      LB.woodWarm.add((ax + bx) / 2, UP + 0.04, (az + bz) / 2, 0.08, 0.06, len, ang);
    };
    const ex0 = x0 - 0.15, ex1 = x1 + 0.15, ez0 = z0 - 0.15, ez1 = z1 + 0.15;
    railRun(ex1, ez0, ex1, 4.85);                                         // front (split: bridge opening)
    railRun(ex1, 6.35, ex1, ez1);
    railRun(ex0, ez0, ex1, ez0);                                          // street-far side
    railRun(x0 + 1.4, ez1, ex1, ez1);                                     // stair side; the top of the stairs stays open (no rail across it)
    // round timber columns with capitals
    for (const x of [ex0 + 0.1, LX, ex1 - 0.1]) for (const z of [ez0 + 0.1, ez1 - 0.1]) {
      LB.cyl.add(x, UP + 1.25, z, 0.22, 2.5, 0.22);
      LB.woodDark.add(x, UP + 2.55, z, 0.38, 0.14, 0.38);
      LB.woodDark.add(x, UP + 0.05, z, 0.34, 0.1, 0.34);
    }
    for (const z of [LZ]) for (const x of [ex0 + 0.1, ex1 - 0.1]) LB.cyl.add(x, UP + 1.25, z, 0.22, 2.5, 0.22);
    // beams carrying the roof
    for (const x of [ex0 + 0.1, ex1 - 0.1]) LB.woodDark.add(x, UP + 2.68, LZ, 0.24, 0.18, D + 0.4);
    for (const z of [ez0 + 0.1, ez1 - 0.1]) LB.woodDark.add(LX, UP + 2.68, z, W + 0.4, 0.18, 0.24);
    // jali (lattice) screen along the back, a traditional touch
    for (let i = 0; i <= 26; i++) {
      const z = ez0 + 0.3 + (i / 26) * (D - 0.3);
      LB.woodWarm.add(ex0 + 0.05, UP + 1.3, z, 0.04, 2.4, 0.035);
    }
    for (let k = 0; k <= 10; k++) LB.woodWarm.add(ex0 + 0.05, UP + 0.15 + k * 0.23, LZ, 0.04, 0.035, D);

    // furniture: two long tables with benches, oil lamps, clock and a glazed cabinet
    for (const dz of [-1.35, 1.35]) {
      const tx = LX + 0.7, tz = LZ + dz;
      rectTable(tx, UP, tz, 1.5, 0.75, 0);
      bench(tx, UP, tz - 0.7, 0, ['read', 'chai', 'talk']);
      bench(tx, UP, tz + 0.7, Math.PI, ['read', 'chai']);
      const top = UP + TABLE_H;
      tableBooks(tx - 0.1, top, tz, 0);
      oilLamp.add(tx + 0.5, top, tz, 0, 1);
      glows.add(tx + 0.5, top + 0.32, tz, 0xffb45a, 1.1, false);
    }
    clock.add(ex0 + 0.45, UP, ez0 + 0.55, Math.PI / 2, 1);
    cabinet.add(ex0 + 0.6, UP, LZ + 0.2, Math.PI / 2, 0.85);
    for (const [x, z] of [[LX - 1.2, LZ - 1.4], [LX + 1.6, LZ + 1.4], [LX + 1.6, LZ - 1.4]]) hangingLamp(x, UP + 2.4, z, 0xffcf8a);
    pointLight(LX + 0.5, UP + 2.2, LZ, 0xffcf8f, 16, 10);

    // ---------- clay-tile hip roof with exposed rafter ends ----------
    const RB = UP + 2.78, RH = 1.9, hx = W / 2 + 0.95, hz = D / 2 + 0.95;
    const roofGeo = new THREE.ConeGeometry(1, RH, 4, 1, true);
    const roofMesh = new THREE.Mesh(roofGeo, clay);
    roofMesh.rotation.y = Math.PI / 4;
    const roofG = new THREE.Group();
    roofG.position.set(LX, RB + RH / 2, LZ);
    roofG.scale.set(hx / 0.7071, 1, hz / 0.7071);
    roofG.add(roofMesh);
    root.add(roofG);
    // underside board so the roof reads solid from below
    const soffit = quad(woodDark, LX, RB + 0.01, LZ, hx * 2, hz * 2);
    soffit.rotation.x = Math.PI / 2;
    // fascia + rafter tails all round
    LB.woodDark.add(LX, RB - 0.05, LZ + hz, hx * 2, 0.16, 0.08);
    LB.woodDark.add(LX, RB - 0.05, LZ - hz, hx * 2, 0.16, 0.08);
    LB.woodDark.add(LX + hx, RB - 0.05, LZ, 0.08, 0.16, hz * 2);
    LB.woodDark.add(LX - hx, RB - 0.05, LZ, 0.08, 0.16, hz * 2);
    for (let z = LZ - hz + 0.3; z < LZ + hz; z += 0.45) { LB.woodWarm.add(LX + hx - 0.45, RB - 0.12, z, 0.9, 0.08, 0.08); LB.woodWarm.add(LX - hx + 0.45, RB - 0.12, z, 0.9, 0.08, 0.08); }
    for (let x = LX - hx + 0.3; x < LX + hx; x += 0.45) { LB.woodWarm.add(x, RB - 0.12, LZ + hz - 0.45, 0.08, 0.08, 0.9); LB.woodWarm.add(x, RB - 0.12, LZ - hz + 0.45, 0.08, 0.08, 0.9); }
    // ridge finial
    LB.brass.add(LX, RB + RH + 0.18, LZ, 0.06, 0.4, 0.06);

    // ---------- exterior wooden stair on the +z side, rising toward the back ----------
    const steps = 14, run = 0.3, rise = UP / steps;
    const sz0 = z1 + 0.85;
    for (let i = 0; i < steps; i++) {
      const sx = x1 - 0.4 - i * run;
      LB.woodWarm.add(sx, (i + 1) * rise - 0.04, sz0, run + 0.02, 0.07, 1.1);
    }
    stairs.push({ o: new THREE.Vector3(x1 - 0.4, 0, sz0), d: new THREE.Vector3(-1, 0, 0), run, rise, steps, half: 0.55 });
    // stringers + handrails follow the treads: they climb toward -x (the back), so the slope is negative about z
    const span = (steps - 1) * run;
    const sLen = Math.hypot(span, UP - rise) + 0.5;
    const sAng = -Math.atan2(UP - rise, span);
    const midX = x1 - 0.4 - span / 2, midY = (rise + UP) / 2;
    for (const dz of [-0.58, 0.58]) {
      const st = mesh(box, woodDark, midX, midY - 0.14, sz0 + dz, sLen, 0.28, 0.07);
      st.rotation.z = sAng;
      const hr = mesh(box, woodWarm, midX, midY + 0.86, sz0 + dz, sLen - 0.3, 0.07, 0.08);
      hr.rotation.z = sAng;
      // newel posts at the foot and the head of the stair, balusters on every second tread
      LB.woodDark.add(x1 - 0.25, 0.55, sz0 + dz, 0.1, 1.1, 0.1);
      LB.woodDark.add(x1 - 0.4 - span - 0.15, UP + 0.55, sz0 + dz, 0.1, 1.1, 0.1);
      for (let i = 1; i < steps; i += 2) {
        const bx = x1 - 0.4 - i * run;
        LB.baluster.add(bx, (i + 1) * rise + 0.43, sz0 + dz, 0.045, 0.86, 0.045);
      }
    }
    LB.woodDark.add(x0 + 0.9, UP - 0.1, sz0 - 0.1, 1.6, 0.12, 1.3); // landing at the top

    // signage + planting
    for (let i = 0; i < 5; i++) MB.bush.add(x1 + 0.8 + rand() * 0.4, 0, z0 + 0.4 + i * 1.3, rand() * 6, 0.32);

    Object.values(LB).forEach((b) => b.build(root));
    [libBench, oilLamp, clock, cabinet].forEach((b) => b.build(root));
  }

  // ======================================================================
  // Rooftop lounge on the billing counter + curved timber bridge from the library terrace
  // ======================================================================
  {
    const X = opts.assets.textures;
    const DECK = 3.1 + 0.28 + 0.3;                       // same level as the library terrace
    const RX = 7.6, RZ = 2.5, RW = 3.6, RD = 9.0;        // container footprint (+ a small overhang)
    const rx0 = RX - RW / 2, rx1 = RX + RW / 2, rz0 = RZ - RD / 2, rz1 = RZ + RD / 2;
    const woodDark = surface(X.old_wood_floor, 1, 1, { color: 0x5e4130, roughness: 0.8 });
    const woodWarm = surface(X.old_wood_floor, 1, 1, { color: 0x8a6244, roughness: 0.75 });
    const terracotta = surface(X.terracotta_floor_tiles, 1.5, 3.5);
    const clay = surface(X.clay_roof_tiles, 5, 2.2, { side: THREE.DoubleSide, roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x1c1a18, metalness: 0.6, roughness: 0.45 });
    const RB2 = {
      dark: new Batch(box, woodDark),
      warm: new Batch(box, woodWarm),
      bal: new Batch(new THREE.CylinderGeometry(0.5, 0.42, 1, 8), woodWarm),
      col: new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), woodWarm),
      iron: new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), iron),
      books: new Batch(box, new THREE.MeshStandardMaterial({ roughness: 0.75 })),
    };

    // deck slab sitting on the container roof, carved fascia, terracotta floor
    RB2.dark.add(RX, (3.25 + DECK) / 2, RZ, RW, DECK - 3.25, RD);
    for (let z = rz0; z <= rz1; z += 0.28) RB2.warm.add(rx0 - 0.03, 3.45, z, 0.06, 0.1, 0.14);
    const fl = mesh(plane, terracotta, RX, DECK + 0.005, RZ, RW - 0.05, RD - 0.05);
    fl.rotation.x = -Math.PI / 2;

    // turned-wood railing all round, with the bridge opening on the walkway side
    const rail = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.16);
      for (let i = 0; i <= n; i++) RB2.bal.add(ax + ((bx - ax) * i) / n, DECK + 0.42, az + ((bz - az) * i) / n, 0.07, 0.78, 0.07);
      const ang = Math.atan2(bx - ax, bz - az);
      RB2.warm.add((ax + bx) / 2, DECK + 0.86, (az + bz) / 2, 0.1, 0.08, len + 0.1, ang);
    };
    const BZ0 = 2.6, BZ1 = 4.2;                          // where the bridge lands on the west edge
    rail(rx0, rz0, rx0, BZ0); rail(rx0, BZ1, rx0, rz1);
    const SX = RX - 0.6;                                 // stair centre line (x)
    rail(rx1, rz0, rx1, rz1); rail(rx0, rz1, rx1, rz1);
    rail(rx0, rz0, SX - 0.62, rz0); rail(SX + 0.62, rz0, rx1, rz0);   // opening at the head of the stair

    // posts + clay-tile hip roof with rafter tails
    for (const [px, pz] of [[rx0 + 0.1, rz0 + 0.1], [rx1 - 0.1, rz0 + 0.1], [rx0 + 0.1, rz1 - 0.1], [rx1 - 0.1, rz1 - 0.1], [rx0 + 0.1, 1.2], [rx1 - 0.1, RZ], [rx0 + 0.1, 5.6]]) {
      RB2.col.add(px, DECK + 1.25, pz, 0.2, 2.5, 0.2);
      RB2.dark.add(px, DECK + 2.55, pz, 0.34, 0.12, 0.34);
    }
    for (const x of [rx0 + 0.1, rx1 - 0.1]) RB2.dark.add(x, DECK + 2.66, RZ, 0.22, 0.16, RD);
    for (const z of [rz0 + 0.1, rz1 - 0.1]) RB2.dark.add(RX, DECK + 2.66, z, RW, 0.16, 0.22);
    const rB = DECK + 2.75, rH = 1.35, hx = RW / 2 + 0.7, hz = RD / 2 + 0.7;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, rH, 4, 1, true), clay);
    roof.rotation.y = Math.PI / 4;
    const rg = new THREE.Group();
    rg.position.set(RX, rB + rH / 2, RZ);
    rg.scale.set(hx / 0.7071, 1, hz / 0.7071);
    rg.add(roof);
    root.add(rg);
    const sof = mesh(plane, woodDark, RX, rB + 0.01, RZ, hx * 2, hz * 2);
    sof.rotation.x = Math.PI / 2;
    for (let z = RZ - hz + 0.3; z < RZ + hz; z += 0.45) { RB2.warm.add(RX + hx - 0.4, rB - 0.1, z, 0.8, 0.07, 0.07); RB2.warm.add(RX - hx + 0.4, rB - 0.1, z, 0.8, 0.07, 0.07); }
    for (const z of [RZ - hz, RZ + hz]) RB2.dark.add(RX, rB - 0.04, z, hx * 2, 0.14, 0.08);
    for (const x of [RX - hx, RX + hx]) RB2.dark.add(x, rB - 0.04, RZ, 0.08, 0.14, hz * 2);

    // seating: two long tables with benches, books and oil lamps (same language as the library)
    const benchB = new ModelBatch(A.models.painted_wooden_bench);
    const lampB = new ModelBatch(A.models.vintage_oil_lamp);
    const leather = [0x5a1f1b, 0x7a2b22, 0x2f4a33, 0x1f3550, 0x6b4a1e];
    // the first set sits well back from the stair head (under the first lamp) so the landing stays clear
    for (const tz of [RZ - 2, rz1 - 1.3]) {
      rectTable(RX + 0.2, DECK, tz, 1.5, 0.75, Math.PI / 2);
      placeSeat(benchB, A.models.painted_wooden_bench, RX + 0.2 - 0.72, DECK, tz, Math.PI / 2, 1, 2, ['chai', 'talk', 'eat'], 0.55);
      placeSeat(benchB, A.models.painted_wooden_bench, RX + 0.2 + 0.72, DECK, tz, -Math.PI / 2, 1, 2, ['chai', 'read', 'talk'], 0.55);
      lampB.add(RX + 0.2, DECK + TABLE_H, tz + 0.45, 0, 1);
      glows.add(RX + 0.2, DECK + TABLE_H + 0.32, tz + 0.45, 0xffb45a, 1.0, false);
      let h = DECK + TABLE_H;
      for (let k = 0; k < 2; k++) { const th = 0.035; RB2.books.add(RX + 0.15, h + th / 2, tz - 0.35, 0.15, th, 0.2, rand() * 0.4, leather[Math.floor(rand() * leather.length)]); h += th; }
    }
    hangingLamp(RX, DECK + 2.45, RZ - 2, 0xffcf8a);
    hangingLamp(RX, DECK + 2.45, RZ + 2, 0xffcf8a);
    pointLight(RX, DECK + 2.2, RZ, 0xffcf8f, 8, 9);

    // ---------- curved timber bridge: library terrace -> counter roof, arching over the walk ----------
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.3, DECK, 5.6),
      new THREE.Vector3(-2.0, DECK + 0.55, 6.3),
      new THREE.Vector3(2.2, DECK + 0.55, 5.3),
      new THREE.Vector3(rx0 + 0.02, DECK, (BZ0 + BZ1) / 2),
    ], false, 'centripetal');
    const N = 44, HW = 0.75;                              // segments, half width
    // painted white so it reads as one clean, light span against the dark timber buildings
    const whitePaint = surface(X.white_planks_clean, 0.3, 0.12, { color: 0xf4f1ea, roughness: 0.6 });
    const whiteIron = new THREE.MeshStandardMaterial({ color: 0xf0ede6, metalness: 0.2, roughness: 0.45 });
    const bridgeBal = new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), whiteIron);
    const bridgePost = new Batch(box, whitePaint);
    const up = new THREE.Vector3(0, 1, 0);
    const pts = curve.getSpacedPoints(N);
    const segMats: THREE.Matrix4[] = [], railMats: THREE.Matrix4[] = [], beamMats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const along = (a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, out: THREE.Matrix4[], extra = 0.02) => {
      dummy.position.copy(a).add(b).multiplyScalar(0.5);
      dummy.lookAt(b);
      dummy.scale.set(w, h, a.distanceTo(b) + extra);
      dummy.updateMatrix();
      out.push(dummy.matrix.clone());
    };
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1];
      const t = b.clone().sub(a).normalize();
      const side = new THREE.Vector3().crossVectors(t, up).normalize();
      along(a, b, HW * 2, 0.07, segMats);                                   // deck boards
      for (const sd of [-1, 1]) {
        const off = side.clone().multiplyScalar(sd * (HW - 0.04));
        along(a.clone().add(off).setY(a.y + 0.98), b.clone().add(off).setY(b.y + 0.98), 0.07, 0.06, railMats); // handrail
        along(a.clone().add(off).setY(a.y - 0.16), b.clone().add(off).setY(b.y - 0.16), 0.1, 0.24, beamMats);  // edge beam
        // wrought-iron balusters, a post + lantern every few segments
        const mid = a.clone().add(b).multiplyScalar(0.5).add(off);
        bridgeBal.add(mid.x, mid.y + 0.5, mid.z, 0.025, 0.95, 0.025);
        if (i % 6 === 0) {
          bridgePost.add(mid.x, mid.y + 0.55, mid.z, 0.1, 1.1, 0.1);
          if (i % 12 === 0) glows.add(mid.x, mid.y + 1.15, mid.z, 0xffcf8a, 0.36, false);
        }
      }
    }
    const inst = (mats: THREE.Matrix4[], mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(box, mat, mats.length);
      mats.forEach((mx, k) => m.setMatrixAt(k, mx));
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    };
    inst(segMats, whitePaint);
    inst(railMats, whitePaint);
    inst(beamMats, whitePaint);
    bridgeBal.build(root);
    bridgePost.build(root);
    // timber stair with railings, from the roof lounge down toward the garden walk: closed risers,
    // nosed treads, deep stringers, a turned baluster on every step, capped newels with lanterns,
    // mid-span posts under it and a brick landing pad at the foot
    {
      const steps = 14, run = 0.3, rise = DECK / steps;
      const span = (steps - 1) * run;
      const footZ = rz0 - steps * run;                     // front edge of the first tread
      const treadZ = (k: number) => rz0 - (steps - k + 0.5) * run;
      for (let k = 1; k <= steps; k++) {
        const z = treadZ(k);
        RB2.warm.add(SX, k * rise - 0.025, z - 0.02, 1.12, 0.05, run + 0.04);            // tread with nosing
        RB2.dark.add(SX, (k - 0.5) * rise - 0.02, z - run / 2 + 0.02, 1.06, rise - 0.04, 0.03); // riser
      }
      stairs.push({ o: new THREE.Vector3(SX, 0, rz0 - (steps - 0.5) * run), d: new THREE.Vector3(0, 0, 1), run, rise, steps, half: 0.55 });
      const ang = Math.atan2(DECK - rise, span);           // rises toward +z (the roof)
      const midZ = rz0 - run / 2 - span / 2, midY = (rise + DECK) / 2;
      const sLen = Math.hypot(span, DECK - rise) + 0.5;
      for (const dx of [-0.6, 0.6]) {
        const st = mesh(box, woodDark, SX + dx, midY - 0.16, midZ, 0.09, 0.36, sLen);       // stringer
        st.rotation.x = -ang;
        const hr = mesh(box, woodWarm, SX + dx, midY + 0.9, midZ, 0.09, 0.08, sLen - 0.3);  // handrail
        hr.rotation.x = -ang;
        const sub = mesh(box, woodDark, SX + dx, midY + 0.84, midZ, 0.05, 0.05, sLen - 0.3); // sub-rail
        sub.rotation.x = -ang;
        // newels: foot and head, square with a cap
        for (const [ny, nz] of [[0, footZ - 0.08], [DECK, rz0 - 0.05]] as const) {
          RB2.dark.add(SX + dx, ny + 0.6, nz, 0.14, 1.2, 0.14);
          RB2.warm.add(SX + dx, ny + 1.22, nz, 0.19, 0.05, 0.19);
          glows.add(SX + dx, ny + 1.32, nz, 0xffcf8a, 0.6, false);
        }
        for (let k = 1; k <= steps; k++) RB2.bal.add(SX + dx, k * rise + 0.42, treadZ(k), 0.045, 0.84, 0.045);
        // posts under the middle of the flight
        const pk = Math.round(steps / 2);
        RB2.dark.add(SX + dx * 0.85, (pk * rise - 0.3) / 2, treadZ(pk), 0.12, pk * rise - 0.3, 0.12);
      }
      // brick landing pad at the foot
      const pad = mesh(box, surface(X.square_brick_paving, 0.8, 0.5, { roughness: 0.9 }), SX, 0.03, footZ - 0.55, 1.7, 0.06, 1.1);
      pad.receiveShadow = true;
    }

    Object.values(RB2).forEach((b) => b.build(root));
    benchB.build(root);
    lampB.build(root);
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
    mesh(plane, new THREE.MeshBasicMaterial({ map: T.counterWallTexture(), color: 0xc9bda8 }), cx + 1.53, 2.22, cz, 8.4, 1.64, 1, -Math.PI / 2);
    // counter: painted front, brass rail, pale stone top
    B.white.add(cx + 0.6, 0.5, cz, 1.0, 1.0, 7.6, 0, 0xb5563c);
    B.white.add(cx + 0.09, 0.5, cz, 0.02, 0.62, 7.3, 0, 0xf3e2c4);
    for (let i = 0; i < 9; i++) B.white.add(cx + 0.075, 0.5, cz - 3.28 + i * 0.82, 0.02, 0.46, 0.62, 0, i % 2 ? 0x1d5a45 : 0x8c2f22);
    B.white.add(cx + 0.56, 1.03, cz, 1.16, 0.06, 7.7, 0, 0xfff2dc);
    // a long shelf of jars under the boards, coffee machine, stacked cups, trays of snacks
    B.woodLight.add(cx + 1.4, 1.44, cz, 0.26, 0.05, 8.0, 0, 0xb87a48);
    for (let i = 0; i < (opts.low ? 18 : 34); i++) {
      const z = cz - 3.8 + (i * 7.6) / (opts.low ? 17 : 33), h = 0.16 + ((i * 7) % 5) * 0.022, tone = [0xe0a83a, 0xb5482c, 0x6f8f3c, 0xf1dfba, 0x8a4a2a, 0xd9762a][(i * 5) % 6];
      B.whiteCyl.add(cx + 1.4, 1.465 + h / 2, z, 0.13, h, 0.13, 0, tone);
      B.whiteCyl.add(cx + 1.4, 1.475 + h, z, 0.1, 0.03, 0.1, 0, 0xd8a13a);
    }
    B.metal.add(cx + 0.85, 1.28, cz - 0.1, 0.46, 0.44, 0.9, 0, 0xffffff);
    B.white.add(cx + 0.61, 1.36, cz - 0.1, 0.02, 0.1, 0.7, 0, 0xc8962e);
    for (let i = 0; i < 12; i++) B.whiteCyl.add(cx + 0.8, 1.11 + (i % 4) * 0.07, cz + 0.62 + Math.floor(i / 4) * 0.13, 0.09, 0.07, 0.09, 0, i % 2 ? 0xfff6e6 : 0xb5623c);
    for (const [dz, tone] of [[-1.3, 0xd98a2c], [-1.95, 0xb5562a], [-2.6, 0xe6bd6a]] as const) {
      B.metal.add(cx + 0.55, 1.08, cz + dz, 0.5, 0.03, 0.5, 0, 0xffffff);
      for (let k = 0; k < 9; k++) B.whiteCyl.add(cx + 0.41 + (k % 3) * 0.14, 1.12, cz + dz - 0.14 + Math.floor(k / 3) * 0.14, 0.12, 0.06, 0.12, 0, tone);
    }
    // billing desk at the street end: monitor, till, cashier on a stool, a short queue
    const bz = cz + 3.2;
    B.wood.add(cx - 0.55, 0.5, bz, 0.7, 1.0, 1.5);
    B.white.add(cx - 0.55, 1.02, bz, 0.78, 0.04, 1.58, 0, 0xe9e4da);
    B.dark.add(cx - 0.45, 1.3, bz + 0.2, 0.05, 0.36, 0.55);               // monitor
    mesh(plane, new THREE.MeshBasicMaterial({ color: 0x9fd0ff, toneMapped: false }), cx - 0.48, 1.3, bz + 0.2, 0.5, 0.3, 1, -Math.PI / 2);
    B.dark.add(cx - 0.6, 1.1, bz - 0.35, 0.35, 0.12, 0.4);               // till
    B.metalCyl.add(cx + 0.1, 0.32, bz, 0.4, 0.64, 0.4);                   // stool
    crowd.add({ x: cx + 0.1, y: 0.66, z: bz, yaw: -Math.PI / 2, pose: 'sit', act: 'type', look: { shirt: 0x2e5a88, apron: 0x7a2b22 } });
    crowd.add({ x: cx - 1.25, y: 0, z: bz + 0.25, yaw: Math.PI / 2, pose: 'stand', act: 'talk' });
    crowd.add({ x: cx - 1.3, y: 0, z: bz - 0.55, yaw: Math.PI / 2 - 0.3, pose: 'stand', act: 'idle' });
    // cook behind the open counter
    crowd.add({ x: cx + 1.15, y: 0, z: cz - 0.4, yaw: -Math.PI / 2, pose: 'stand', act: 'chop', look: { shirt: 0xf4f4f0, pants: 0x2a2a2a, apron: 0xf4f4f0, chefCap: true, sleeves: true } });
    for (let i = -3; i <= 3; i += 2) glows.add(cx, 2.95, cz + i, 0xffe2b8, 0.4, false);
    pointLight(cx - 0.5, 2.5, cz, 0xffe0b0, 10, 12);
    // promo standees
    const p1 = new THREE.MeshBasicMaterial({ map: T.posterTexture('Thick shakes', 'made to order', '/media/cafe/shakes-s.webp'), color: 0xb8b0a4 });
    const p2 = new THREE.MeshBasicMaterial({ map: T.posterTexture('Paneer tikka', 'hot off the coals', '/media/cafe/paneer-tikka-s.webp'), color: 0xb8b0a4 });
    mesh(plane, p1, cx - 2.6, 0.9, cz - 3.6, 0.8, 1.2, 1, -Math.PI / 2 + 0.3);
    mesh(plane, p2, cx - 2.6, 0.9, cz + 3.4, 0.8, 1.2, 1, -Math.PI / 2 - 0.2);
    for (const [dz, yaw] of [[-3.6, -Math.PI / 2 + 0.3], [3.4, -Math.PI / 2 - 0.2]] as const) { // carved easel behind each board
      const bx = cx - 2.6 - Math.sin(yaw) * 0.035, bz2 = cz + dz - Math.cos(yaw) * 0.035;
      B.wood.add(bx, 0.9, bz2, 0.9, 1.3, 0.05, yaw);
      for (const s of [-0.38, 0.38]) B.wood.add(bx + Math.cos(yaw) * s, 0.14, bz2 - Math.sin(yaw) * s, 0.06, 0.28, 0.3, yaw);
    }
  }
  // plaza dressing
  for (let i = 0; i < 7; i++) MB.bush.add(-3 + rand() * 0.6, Math.max(0, (0.5 + rand() * 0.4) - 0.5), 2 - i * 0.6, rand() * 6, 0.35);
  for (let i = 0; i < 7; i++) MB.bush.add(3 + rand() * 0.6, Math.max(0, (0.5 + rand() * 0.4) - 0.5), 1 - i * 0.6, rand() * 6, 0.35);

  // ======================================================================
  // 2. GARDEN WALK  (z 0 .. -42)
  // ======================================================================
  // (clipped hedges, marigolds, river stones and the umbrella cables: see garden.ts)
  for (let z = -3; z > -42; z -= 7) {
    // keep sight-lines open toward the chalk hall (left) and gazebos (right)
    if (z > -9 || z < -23) pineTree(-3.75, z, 0.95);
    if (z - 3.5 > -9 || z - 3.5 < -17) pineTree(3.75, z - 3.5, 0.9);
    bollard(-1.65, z - 1.5);
    bollard(1.65, z - 5);
  }
  for (let z = -6; z > -42; z -= 9) {
    if (z > -4 || z < -24) broadTree(-5.6, z, 1.1); // keep the kitchen and hall in view
    broadTree(5.4, z - 4, 1.05);
  }
  // string lights along the walk
  // small lamp posts on both sides, white-flowering shrubs between them
  for (let z = 2; z > -41; z -= 4) { // starts past the bridge trestles
    const skipL = z < -7.5 && z > -21; // kitchen pass + dining hall entrance stay open
    const skipR = (z < -10.5 && z > -14.5) || (z < -21.5 && z > -25.5); // gazebo paths
    if (!skipL) lampPost(-2.48, z);
    if (!skipR) lampPost(2.48, z - 2);
  }
  // the plaza entrance: flower beds and lamps framing the start of the walk
  for (const sx of [-1, 1]) {
    whiteFlowers(sx * 2.6, 3.0, 1.2);
    whiteFlowers(sx * 3.4, 9.5, 1.1);
    whiteFlowers(sx * 2.2, 12.5, 1.0);
    lampPost(sx * 2.0, 11.0);
  }
  pointLight(-2.4, 2.6, -5.5, 0x6dff9a, 4, 6);
  pointLight(2.8, 2.6, -24, 0x6dff9a, 4, 7);
  pointLight(0, 3.2, -14, 0xffd49a, 14, 14);
  pointLight(0, 3.2, -34, 0xffd49a, 14, 14);
  // boundary walls of the garden
  mesh(box, M.outer, -13.5, 1.4, -20.1, 0.4, 2.8, 48.2);
  mesh(box, M.outer, 13.2, 1.4, -20.1, 0.4, 2.8, 48.2);
  for (let z = 2; z > -42; z -= 1.2) glows.add(-13.2, 3.05, z, 0xffb85c, 0.7, false);

  // Gazebos with navy sofas (right side)
  const gazebo = (gx: number, gz: number) => {
    for (const [px, pz] of [[-1.7, -1.4], [1.7, -1.4], [-1.7, 1.4], [1.7, 1.4]]) { B.wood.add(gx + px, 1.3, gz + pz, 0.11, 2.6, 0.11, 0, 0xc98a5a); B.wood.add(gx + px, 0.2, gz + pz, 0.18, 0.24, 0.18, 0, 0xc98a5a); B.wood.add(gx + px, 2.5, gz + pz, 0.18, 0.12, 0.18, 0, 0xc98a5a); }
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
  sofa(4.8, -31, Math.PI / 2, 1.6);
  table(5.9, -31, 0.6, 1.2, 0.55, 'white');
  pointLight(7.2, 2.2, -18, 0xbfd4ff, 14, 12);

  // Dining hall, reorganised as an English-style cafe (left side, open toward the walk).
  //   - centre aisle kept clear from the walk to an aquarium set into the chalk wall
  //   - two columns of round tables (4 chairs each) either side of the aisle
  //   - a service counter with a lit pastry case along the north wall
  const fish: { m: THREE.InstancedMesh; data: { cx: number; cy: number; cz: number; rx: number; rz: number; sp: number; ph: number }[] } = { m: null as unknown as THREE.InstancedMesh, data: [] };
  {
    const X = opts.assets.textures;
    const hx = -8.2, hz = -18;
    const HX0 = hx - 3, HX1 = hx + 3, HZ0 = hz - 4.5, HZ1 = hz + 4.5;
    const FL = 0.16;
    B.woodLight.add(hx, 0.08, hz, 6, 0.16, 9);
    const fl = mesh(plane, surface(X.herringbone_parquet, 3, 4.5, { color: 0xcdb397 }), hx, FL + 0.005, hz, 5.9, 8.9);
    fl.rotation.x = -Math.PI / 2;
    // back wall: chalk art (kept) with the aquarium framed in the middle
    mesh(plane, M.chalk, HX0 + 0.1, 1.85, hz, 9, 3.4, 1, Math.PI / 2);
    // side walls: cream plaster above dark wood wainscot
    const plaster = new THREE.MeshStandardMaterial({ color: 0xeadfc8, roughness: 0.95 });
    const wains = surface(X.old_wood_floor, 3, 0.6, { color: 0x5a3c2a });
    for (const z of [HZ0, HZ1]) {
      mesh(box, plaster, hx, 1.9, z, 6, 3.5, 0.15);
      mesh(box, wains, hx, FL + 0.55, z + (z < hz ? 0.09 : -0.09), 5.9, 1.1, 0.04);
      B.wood.add(hx, FL + 1.12, z + (z < hz ? 0.1 : -0.1), 5.9, 0.06, 0.06);
    }
    // coffered timber ceiling
    const ceil = mesh(plane, surface(X.old_wood_floor, 3, 4, { color: 0x6a4a34 }), hx, 3.5, hz, 6, 9);
    ceil.rotation.x = Math.PI / 2;
    B.dark.add(hx, 3.6, hz, 6.3, 0.15, 9.3);
    for (let z = HZ0 + 1.5; z < HZ1; z += 1.5) B.wood.add(hx, 3.42, z, 6, 0.14, 0.14);
    B.dark.add(HX1 - 0.05, 1.8, HZ0, 0.14, 3.5, 0.14);
    B.dark.add(HX1 - 0.05, 1.8, HZ1, 0.14, 3.5, 0.14);

    // --- aquarium (back wall, centre of the aisle) ---
    const ax = HX0 + 0.45, ay = FL + 1.0;
    const cab = surface(X.old_wood_floor, 1, 1, { color: 0x3e2a1e });
    mesh(box, cab, ax, FL + 0.45, hz, 0.62, 0.9, 2.9);                   // cabinet base
    mesh(box, cab, ax, ay + 1.33, hz, 0.66, 0.16, 2.96);                  // hood
    const water = new THREE.MeshStandardMaterial({ color: 0x1f6f95, emissive: 0x06324a, emissiveIntensity: 0.6, transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false });
    const tankGlass = new THREE.MeshStandardMaterial({ color: 0xdff3fa, transparent: true, opacity: 0.12, roughness: 0.02, metalness: 0.1, envMapIntensity: 1.5, depthWrite: false });
    mesh(box, new THREE.MeshStandardMaterial({ color: 0xd8c08a, roughness: 1 }), ax, ay + 0.06, hz, 0.5, 0.12, 2.6); // sand
    for (let k = 0; k < 7; k++) B.stone.add(ax + (rand() - 0.5) * 0.3, ay + 0.15, hz + (rand() - 0.5) * 2.2, 0.12 + rand() * 0.12, 0.08 + rand() * 0.1, 0.14, rand() * 3);
    const weed = new THREE.MeshStandardMaterial({ color: 0x3f9a4a, emissive: 0x0b2a10 });
    for (let k = 0; k < 9; k++) {
      const w = mesh(new THREE.ConeGeometry(0.05, 0.6 + rand() * 0.4, 5), weed, ax + (rand() - 0.5) * 0.3, ay + 0.45, hz - 1.15 + k * 0.29 + rand() * 0.1);
      w.rotation.z = (rand() - 0.5) * 0.3;
    }
    mesh(box, water, ax, ay + 0.6, hz, 0.5, 1.12, 2.6);
    mesh(box, tankGlass, ax, ay + 0.6, hz, 0.54, 1.2, 2.66);
    pointLight(ax + 0.35, ay + 0.7, hz, 0x5ab8e6, 4, 3.5);
    // fish: small instanced bodies that swim lazy loops inside the tank
    const fishGeo = new THREE.ConeGeometry(0.05, 0.19, 6).rotateX(Math.PI / 2);
    fish.m = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0x111111 }), 16);
    const fc = [0xff8a1f, 0xffd23f, 0xff5a5f, 0x4fc3f7, 0xf2f2f2, 0xff8a1f];
    for (let k = 0; k < 16; k++) {
      fish.m.setColorAt(k, new THREE.Color(fc[k % fc.length]));
      fish.data.push({ cx: ax, cy: ay + 0.3 + rand() * 0.7, cz: hz + (rand() - 0.5) * 1.2, rx: 0.08 + rand() * 0.08, rz: 0.4 + rand() * 0.7, sp: 0.3 + rand() * 0.5, ph: rand() * 6 });
    }
    fish.m.frustumCulled = false;
    root.add(fish.m);

    // --- service counter + pastry case along the north wall ---
    const cz = HZ1 - 0.55;
    const counterWood = surface(X.old_wood_floor, 2, 0.6, { color: 0x4a3020 });
    mesh(box, counterWood, hx - 0.6, FL + 0.52, cz, 3.8, 1.04, 0.62);
    mesh(box, new THREE.MeshStandardMaterial({ color: 0xece7de, roughness: 0.25 }), hx - 0.6, FL + 1.06, cz, 3.9, 0.05, 0.7); // marble top
    mesh(box, new THREE.MeshStandardMaterial({ color: 0xeaf4f6, transparent: true, opacity: 0.18, roughness: 0.02, depthWrite: false }), hx - 1.4, FL + 1.32, cz + 0.02, 1.6, 0.48, 0.55);
    for (let k = 0; k < 10; k++) { // pastries + cakes in the case
      const px = hx - 2.1 + (k % 5) * 0.32, pz = cz - 0.1 + Math.floor(k / 5) * 0.22;
      B.food.add(px, FL + 1.16 + Math.floor(k / 5) * 0.16, pz, 0.16, 0.08, 0.16, 0, [0xe8b86a, 0x8a4b2a, 0xf3d9b1, 0xd45d6a, 0xc98a3c][k % 5]);
    }
    glows.add(hx - 1.4, FL + 1.5, cz, 0xfff0d0, 1.2, false);
    B.metal.add(hx + 0.6, FL + 1.32, cz + 0.05, 0.55, 0.45, 0.42);      // espresso machine
    B.dark.add(hx + 0.6, FL + 1.38, cz - 0.17, 0.5, 0.12, 0.02);
    for (const k of [0, 1, 2]) B.white.add(hx + 1.1 + k * 0.16, FL + 1.13, cz - 0.1, 0.07, 0.08, 0.07, 0, 0xf2ede4); // cups
    // menu board above the counter
    mesh(plane, M.chalk, hx - 0.6, 2.55, HZ1 - 0.1, 3.2, 1.1, 1, Math.PI);
    // baristas behind the counter, facing the room
    crowd.add({ x: hx - 1.3, y: FL, z: HZ1 - 0.25, yaw: Math.PI, pose: 'stand', act: 'chop', look: { shirt: 0x1d1d1f, pants: 0x1d1d1f, apron: 0x6b3a26 } });
    crowd.add({ x: hx + 0.6, y: FL, z: HZ1 - 0.25, yaw: Math.PI, pose: 'stand', act: 'stir', look: { shirt: 0xf2efe8, pants: 0x1d1d1f, apron: 0x6b3a26 } });

    // --- tables: two columns either side of the clear centre aisle ---
    const tableAt = (tx: number, tz: number) => {
      roundTable(tx, FL, tz, 0.95);
      const r = 0.72;
      for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const cxp = tx + Math.sin(ang) * r, czp = tz + Math.cos(ang) * r;
        chair(cxp, czp, Math.atan2(tx - cxp, tz - czp), false, FL, ['eat', 'eat', 'talk', 'chai'], 0.55);
      }
      // plates + glasses on the table
      const top = FL + TABLE_H + 0.01;
      for (const ang of [0.3, 1.9, 3.4, 5.0]) B.white.add(tx + Math.sin(ang) * 0.27, top, tz + Math.cos(ang) * 0.27, 0.22, 0.015, 0.22, 0, 0xf4f1ea);
      B.food.add(tx, top + 0.04, tz, 0.14, 0.07, 0.14, 0, 0xe0a040);
      hangingLamp(tx, 2.75, tz, 0xffc27a);
    };
    for (const tx of [hx + 1.7, hx, hx - 1.7]) {
      tableAt(tx, hz + 2.25);
      tableAt(tx, hz - 2.25);
    }
    pointLight(hx, 2.8, hz, 0xffb06a, 24, 11);
    pointLight(hx - 1.5, 2.6, hz - 2.4, 0xffc890, 10, 7);
  }

  // CCT kitchen, next to the dining hall (on its left as seen from the walk). Waiters come and go from here.
  const KX = -8.2, KZ = -9.6;
  {
    const X = opts.assets.textures;
    const kw = 6.0, kd = 5.0;
    const kx0 = KX - kw / 2, kx1 = KX + kw / 2, kz0 = KZ - kd / 2, kz1 = KZ + kd / 2;
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.85, roughness: 0.32 });
    const tile = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.7 });
    mesh(box, surface(X.slate_floor, 3, 2, { color: 0x9a948a }), KX, 0.06, KZ, kw, 0.12, kd);
    mesh(box, tile, kx0 + 0.08, 1.6, KZ, 0.16, 3.2, kd);                 // back wall (white tiles)
    const washed = new THREE.MeshStandardMaterial({ color: 0xb4614c, roughness: 0.95, envMapIntensity: 0.4 });
    mesh(box, washed, KX, 1.6, kz0 + 0.08, kw, 3.2, 0.16);           // side walls
    mesh(box, washed, KX, 1.6, kz1 - 0.08, kw, 3.2, 0.16);
    mesh(box, M.slatWall, KX, 3.25, KZ, kw + 0.5, 0.12, kd + 0.5);       // roof
    // front: low wall + steel pass counter (service hatch), doorway at the road end
    mesh(box, M.darkSlat, kx1 - 0.08, 0.55, KZ + 0.55, 0.16, 1.1, kd - 1.2);
    mesh(box, steel, kx1 - 0.08, 1.12, KZ + 0.55, 0.5, 0.05, kd - 1.2);
    B.dark.add(kx1 - 0.08, 2.9, KZ, 0.16, 0.6, kd);                       // header beam
    for (let k = 0; k < 6; k++) B.white.add(kx1 - 0.08, 1.18, KZ - 0.9 + k * 0.6, 0.24, 0.015, 0.24, 0, 0xf4f1ea); // plates on the pass
    glows.add(kx1 - 0.3, 2.4, KZ + 0.6, 0xffb56b, 0.5, false);           // heat lamp over the pass
    // cooking line along the back wall
    mesh(box, steel, kx0 + 0.6, 0.48, KZ, 0.9, 0.95, kd - 0.6);
    mesh(box, steel, kx0 + 0.45, 2.5, KZ, 0.9, 0.5, kd - 0.8);            // extractor hood
    for (let k = 0; k < 4; k++) {
      const pz = kz0 + 0.9 + k * 1.05;
      B.metalCyl.add(kx0 + 0.6, 1.05, pz, 0.32, 0.2, 0.32, 0, 0x333333);  // pots / kadhai
      glows.add(kx0 + 0.6, 0.98, pz, 0xff7a1a, 0.35);                      // flames (flicker)
    }
    mesh(box, steel, KX + 0.6, 0.48, KZ + 0.2, 1.0, 0.95, 2.2);           // prep island
    for (let k = 0; k < 5; k++) B.food.add(KX + 0.6 + (rand() - 0.5) * 0.6, 1.0, KZ - 0.6 + k * 0.4, 0.13, 0.1, 0.13, 0, [0xd94a2a, 0x6aa84f, 0xf2c14e][k % 3]);
    for (const y of [1.5, 1.95]) B.wood.add(kx0 + 0.25, y, KZ, 0.3, 0.04, kd - 0.8); // shelves
    pointLight(KX, 2.6, KZ, 0xffe6c8, 6, 8);
    // the "CCT Kitchen" board is raised lettering, built in heritage.ts
    // chefs on the line + one at the island + one calling orders at the pass
    const chef = { shirt: 0xf4f4f0, pants: 0x2a2a2a, apron: 0xf4f4f0, chefCap: true, sleeves: true };
    crowd.add({ x: kx0 + 1.3, y: 0.12, z: kz0 + 1.4, yaw: -Math.PI / 2, pose: 'stand', act: 'stir', look: chef });
    crowd.add({ x: kx0 + 1.3, y: 0.12, z: kz0 + 3.5, yaw: -Math.PI / 2, pose: 'stand', act: 'stir', look: chef });
    crowd.add({ x: KX + 1.35, y: 0.12, z: KZ + 0.5, yaw: -Math.PI / 2, pose: 'stand', act: 'chop', look: chef });
    crowd.add({ x: kx1 - 0.6, y: 0.12, z: KZ + 1.0, yaw: Math.PI / 2, pose: 'stand', act: 'chop', look: { ...chef, chefCap: false } });
  }

  // waiters: out of the kitchen door, down the walk, to the tables, and back again
  {
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const door = P(KX + 3.4, 0.02, KZ - 2.0);         // kitchen doorway, facing the hall
    const waiter = { shirt: 0xf2efe8, pants: 0x1d1d1f, apron: 0x7a2b22, sleeves: true };
    const out = P(-4.0, 0.02, -9.8), walk = P(-0.6, 0.02, -9.8);
    const routes: THREE.Vector3[][] = [
      [door, P(-4.2, 0.02, -13.2), P(-4.2, 0.02, -18.0), P(-7.3, 0.16, -18.0)],                 // dining hall, aisle (near tables)
      [door, P(-4.4, 0.02, -13.0), P(-4.4, 0.02, -18.4), P(-9.0, 0.16, -18.4)],                 // dining hall, far tables
      [door, out, walk, P(0.8, 0.02, -12.3), P(5.0, 0.1, -12.6)],                                // gazebo 1
      [door, out, walk, P(0.8, 0.02, -23.4), P(5.0, 0.1, -23.4)],                                // gazebo 2
      [door, out, walk, P(-0.7, 0.02, 2.0), P(-3.8, 0.02, 4.75), P(-6.6, 0.31, 4.75)],           // library reading table
    ];
    routes.forEach((path, k) => crowd.add({ x: path[0].x, y: 0, z: path[0].z, yaw: 0, pose: 'walk', act: 'serve', path, pause: 2.5 + k * 0.7, look: waiter }));
    // a waiter working the pavilion ground floor
    crowd.add({ x: -8, y: 0.1, z: -77.6, yaw: 0, pose: 'walk', act: 'serve', path: [P(-8.5, 0.1, -77.6), P(0, 0.1, -77.4), P(8.5, 0.1, -77.6)], pause: 3, look: waiter });
  }

  // ======================================================================
  // 3. THE GATEWAY (z = -44)
  // ======================================================================
  const GZ = -44;
  const emblemMap = emblem(opts.assets.logo, opts.low ? 256 : 512);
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

    // the script on the slope and the CCT mark on the ridge are raised lettering, built in heritage.ts
    // soft halo BEHIND the letters (backlit look) instead of a flare in front of them
    glows.add(0, RB + RH + 0.8, GZ - 0.35, 0xffe2b0, 2.2, false);
    // emblem
    mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshBasicMaterial({ map: emblemMap, color: 0xd8d2c6, toneMapped: false }), 0, 4.6, GZ + 0.06);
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
    mesh(box, M.outer, -8.03, 1.4, GZ - 0.2, 11.36, 2.8, 0.3); // x -13.71 .. -2.35
    mesh(box, M.outer, 8.03, 1.4, GZ - 0.2, 11.36, 2.8, 0.3);   // x 2.35 .. 13.71
    // corner posts where the gate walls meet the garden and lawn walls
    for (const sx of [-1, 1]) mesh(box, M.outer, sx * 13.55, 1.9, GZ - 0.2, 0.36, 3.8, 0.36);
    // flowering bushes framing the gate
    flowerBush(-3.3, GZ + 1.2, 1.15);
    flowerBush(3.4, GZ + 1.2, 1.2);
    flowerBush(-5, GZ + 1.4, 0.9);
    flowerBush(5.2, GZ + 1.2, 0.95);
    for (const sx of [-1, 1]) glows.add(sx * 1.2, 0.15, GZ + 2.4, 0xffcc80, 1.6, false);
  }

  // ======================================================================
  // 4. THE LAWN (z -46 .. -72)
  // ======================================================================
  // (the pale slabs across it are laid in garden.ts)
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
  mesh(box, M.outer, -13.5, 1.4, -65.1, 0.3, 2.8, 42.2);
  mesh(box, M.brick, 13.2, 2.2, -65.1, 0.5, 4.4, 42.2);
  // back boundary wall behind the pavilion closes the plot
  mesh(box, M.outer, -0.15, 1.4, -86.1, 27.3, 2.8, 0.3);
  // corner posts at the back
  mesh(box, M.outer, -13.5, 1.9, -86.1, 0.36, 3.8, 0.36);
  mesh(box, M.outer, 13.2, 1.9, -86.1, 0.5, 4.5, 0.5);
  // fill the strips between the pavilion and the side walls
  for (const sx of [-1, 1]) mesh(box, M.outer, sx * 12.0, 1.65, -84.1, 3.2, 3.3, 0.25);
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
    mesh(box, M.outer, 0, 1.65, PZ - 4.1, 21, 3.3, 0.3);
    B.white.add(0, 0.05, PZ, 20, 0.1, 8);
    // deck slab + edge beam
    B.dark.add(0, DECK_Y - 0.1, PZ, 21, 0.25, 8.4);
    // supports
    for (let x = -10; x <= 10; x += 4) B.dark.add(x, DECK_Y / 2, PZ + 4, 0.18, DECK_Y, 0.18);
    // artificial turf on the deck
    const turf = mesh(plane, M.turf, 0, DECK_Y + 0.055, PZ, 20.6, 8.2);
    turf.rotation.x = -Math.PI / 2;
    // colourful picket fence at ground level
    fence(-10, PZ + 5.2, 10, PZ + 5.2, 0.95, [0xa8412a, 0xf3ead6, 0x1d5a45, 0xf3ead6], [-1.3, 1.3], 0.22);
    // ground-floor dining
    for (const x of [-7, -3.5, 3.5, 7]) {
      table(x, PZ + 0.5, 1.4, 0.8, 0.76, 'wood');
      chair(x - 0.5, PZ - 0.2, 0, true);
      chair(x + 0.5, PZ - 0.2, 0, true);
      chair(x, PZ + 1.25, Math.PI, true);
    }
    for (const x of [-6, 0, 6]) hangingLamp(x, 2.05, PZ - 1, 0xffc070);
    pointLight(0, 2.6, PZ + 1, 0xffb870, 26, 13);
    for (const sx of [-6, 6]) glows.add(sx, 0.15, PZ + 5.8, 0xffcc80, 2, false);

    // white staircase (centre)
    const steps = 14;
    const run = 0.42;
    const rise = DECK_Y / steps;
    const z0 = PZ + 4 + steps * run; // bottom of stairs
    stairs.push({ o: new THREE.Vector3(0, 0, z0 - 0.5 * run), d: new THREE.Vector3(0, 0, -1), run, rise, steps, half: 1.0 });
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
    const logoM = new THREE.MeshBasicMaterial({ map: emblemMap });
    for (const sx of [-5.5, 5.5]) mesh(new THREE.CircleGeometry(0.42, 32), logoM, sx, fy + 0.55, PZ + 4.2);

    // tent: poles + hip roof + scalloped valance
    for (const x of [-10, -5, 0, 5, 10]) {
      for (const dz of [-3.9, 3.9]) B.whiteCyl.add(x, DECK_Y + 1.45, PZ + dz, 0.07, 2.9, 0.07);
    }
    const roofGeo = new THREE.CylinderGeometry(0.5, 1, 1.4, 4, 1, false);
    const tentRoof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ map: T.shamianaTexture(), side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.5 }));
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
    // (the baithak seating and the hanging brass lamps: see arcade.ts)
    pointLight(0, DECK_Y + 2.0, PZ + 1.2, 0xffcf94, 4.5, 14);
  }

  // ---------- landscape around the plot: trees, undergrowth, rocks ----------
  {
    const placeOK = (x: number, z: number, min: number) => plotDist(x, z) > min && Math.abs(z - 28.5) > 6 && !(z > 20 && z < 52 && x > -10 && x < 15); // the last part is where the opening shot stands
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
      MB.wood.add(x, terrainH(x, z) - 0.2, z, rand() * 6, (5.5 + rand() * 4) / sz(A.trees.bush_b).y);
    });
    // undergrowth along the walls and in the near fields
    scatter(Math.round(90 * L), 1.5, 40, (x, z) => MB.wood.add(x, terrainH(x, z), z, rand() * 6, (0.7 + rand() * 0.9) / sz(A.trees.bush_b).y));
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
  for (let z = -3; z > -41; z -= opts.low ? 7 : 4) { if (z < -24) MB.fern.add(-4.6 - rand() * 0.8, 0, z, rand() * 6, 1.1); if (z < -26) MB.fern.add(4.1 + rand() * 0.5, 0, z - 2.2, rand() * 6, 1.1); }
  for (let i = 0; i < 6; i++) MB.shrubB.add(-12 + rand() * 1.5, 0, -50 - i * 5, rand() * 6, 1.4);
  for (let i = 0; i < 5; i++) {
    const z = -48 - i * 5;
    MB.lantern.add(1.5, 0, z, 0, 0.9);
    glows.add(1.5, sz(A.models.wooden_lantern_01).y * 0.45, z, 0xffc070, 1.1, false);
  }
  for (const [x, z] of [[-6.5, PZ - 2.6], [6.5, PZ - 2.6], [9.4, PZ + 3.4], [-9.4, PZ + 3.4]]) MB.potted.add(x, DECK_Y, z, rand() * 6, 0.9);

  // bougainvillea over the walls and round the buildings
  {
    const H = sz(A.trees.bush_b).y;
    const put = (x: number, z: number, h: number, orange = false, y = 0) => (orange ? MB.bougO : MB.boug).add(x, y, z, (x * 7 + z * 3) % 6, h / H);
    for (const [x, z, h, o] of [[-5.0, 7.9, 1.7, 0], [-11.9, 7.9, 2.6, 0], [4.7, 8.6, 1.5, 0], [12.6, 8.4, 2.8, 1], [-12.4, -5.6, 3.0, 0], [-12.5, -13.2, 3.0, 1], [-12.5, -24.6, 3.2, 0], [-12.4, -33, 3.1, 0], [12.2, -6.5, 3.0, 0], [12.2, -17.6, 3.0, 1], [12.3, -28, 3.2, 0], [12.2, -37, 3.0, 0], [-3.7, GZ + 0.9, 3.1, 0], [3.8, GZ + 0.9, 3.1, 0], [-6.4, GZ + 0.8, 2.4, 1], [6.5, GZ + 0.8, 2.4, 1], [-3.6, GZ - 1.4, 2.6, 0], [3.6, GZ - 1.4, 2.6, 0], [-12.2, -52, 3.2, 0], [12, -55, 3.2, 1], [-12.2, -71, 3.0, 1], [11.8, -70, 3.0, 0]] as const) put(x, z, h, !!o);
  }
  const kit: SiteKit = {
    root, assets: A, low: opts.low, wind,
    glow: (x, y, z, c, size, tw) => glows.add(x, y, z, c, size, tw ?? false),
    lamp: pointLight,
    onDay: (f) => { dayHooks.push(f); },
  };
  const HM = heritageMaterials(kit);
  buildNeta(kit, HM);
  buildArcades(kit, HM, { gateZ: GZ, pavZ: PZ, deckY: DECK_Y });
  const { umbrellas, strings } = buildDecor(kit, HM, { gateZ: GZ, pavZ: PZ, deckY: DECK_Y, kitchen: { x: KX + 2.75, z: KZ } });
  const garden = buildGarden(kit, HM, { trees: bases, umbrellas });
  for (const [a, b, sag] of strings) { const pts = Array.from({ length: 25 }, (_, i) => { const p = a.clone().lerp(b, i / 24); p.y -= Math.sin((i / 24) * Math.PI) * sag; return p; }); garden.wires.add(pts, 0.006, 0x4a4038); }
  garden.wires.build(kit);
  buildScooter(kit, 4.75, -8.5, 2.2);
  const gate = opts.gate === false ? null : buildGate(kit, HM, A.logo);
  root.add(turf.group);

  Object.values(B).forEach((b) => b.build(root));
  Object.values(MB).forEach((b) => b.build(root));
  // people are rendered by people.ts from crowd.list (see journey.ts)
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
    if (m.userData.noShadow || mat.userData.noShadow || (mat.transparent && !mat.alphaTest)) return;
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
    hemi.intensity = L(2.7, 1.9, t);
    moon.intensity = 1.5 * (1 - t);
    ambient.intensity = L(1.3, 0.3, t);
    sun.intensity = 8.6 * t;
    lampDim = L(1, 0.12, t);
    applyLamps();
    glowMat.uniforms.uBright.value = L(1, 0.12, t);
    for (const f of dayHooks) f(t);
  };
  const followSun = (cam: THREE.Vector3) => {
    sun.position.set(cam.x + SUN_DIR.x * 45, cam.y + SUN_DIR.y * 45, cam.z + SUN_DIR.z * 45);
    sun.target.position.set(cam.x, 0, cam.z - 8);
  };

  // ---------- hotspots (HTML pins projected from 3D) ----------
  const pins: Pin[] = [
    { id: 'kitchen', label: 'Open glass kitchen', caption: 'A glass-front kitchen: every momo, pizza and shake is made in plain view.', img: '/media/v-container-kiosk.webp', pos: new THREE.Vector3(6.2, 2.4, 2.5) },
    { id: 'gazebo', label: 'Sofa gazebos', caption: 'Private gazebos with navy sofas, set back in the garden.', img: '/media/v-gazebo-sofa.webp', pos: new THREE.Vector3(7.2, 2.2, -13) },
    { id: 'hall', label: 'Chalk-art dining hall', caption: 'Hand-drawn chalk walls, warm lamps and wooden tables for families.', img: '/media/v-chalk-dining.webp', pos: new THREE.Vector3(-9.6, 2.4, -18) },
    { id: 'gate', label: 'The CCT gateway', caption: 'The signature gate. Step through it and the garden opens up.', img: '/media/entrance.webp', pos: new THREE.Vector3(0, 3.2, -43.6) },
    { id: 'cart', label: 'Heritage bullock cart', caption: 'Restored village bullock carts, a nod to rural Rajasthan.', img: '/media/bullock-cart.webp', pos: new THREE.Vector3(-6.5, 1.6, -63) },
    { id: 'umbrella', label: 'Umbrella planters', caption: 'Spiral iron planters shaped like umbrellas, a favourite photo spot.', img: '/media/umbrella-planter.webp', pos: new THREE.Vector3(9.4, 2.9, -58.5) },
    { id: 'deck', label: 'Rooftop tent deck', caption: 'An open-air lounge under a scalloped tent, with turf underfoot and the sky above.', img: '/media/v-tent-deck.webp', pos: new THREE.Vector3(0, DECK_Y + 1.6, PZ) },
  ];

  // ---------- light pool ----------
  // Every point light costs every lit pixel, whether that lamp is near or 60 m away. On desktop all
  // of them are real lights. A phone gets a fixed number of light "slots" (a fixed count, so no
  // shader ever recompiles) that are handed to the lamps that matter for the current view: near the
  // camera, or with their pool of light inside the frame. A slot fades out before it moves to
  // another lamp and fades in there, so nothing pops.
  const budget = Math.min(opts.lightBudget ?? lampData.length, lampData.length);
  const pooled = budget < lampData.length;
  let lampDim = 1;
  const slots = Array.from({ length: budget }, (_, i) => {
    const d = lampData[i];
    const light = new THREE.PointLight(d.color, d.base, d.dist, 1.6);
    light.position.copy(d.pos);
    root.add(light);
    return { light, lamp: i, fade: 1 };
  });
  const applyLamps = () => {
    for (const s of slots) s.light.intensity = lampData[s.lamp].base * lampDim * s.fade;
  };
  // by day the lamps hardly show, yet each one is paid for on every pixel: keep only the nearest few burning
  let full = true;
  const setLampsFull = (on: boolean) => { full = on; slots.forEach((s, k) => { s.light.visible = on || k < 3; }); };
  const assign = (s: (typeof slots)[number], i: number) => {
    const d = lampData[i];
    s.lamp = i;
    s.light.position.copy(d.pos);
    s.light.color.setHex(d.color);
    s.light.distance = d.dist;
  };
  const lampScore = new Float32Array(lampData.length);
  const ball = new THREE.Sphere();
  const wanted = new Set<number>();
  /** Hand the light slots to the lamps that matter for this view. `snap` skips the fades (first frame). */
  const updateLights = (cam: THREE.Vector3, frustum: THREE.Frustum, dt: number, snap = false) => {
    if (!pooled) return;
    for (let i = 0; i < lampData.length; i++) {
      const d = lampData[i];
      ball.set(d.pos, d.dist);
      const reach = Math.max(0, cam.distanceTo(d.pos) - d.dist); // camera to the edge of its light
      const seen = frustum.intersectsSphere(ball) ? 1 : 0.1;
      const held = slots.some((s) => s.lamp === i && s.fade > 0) ? 1.3 : 1; // hysteresis: no flip-flop
      lampScore[i] = (d.base * seen * held) / (1 + reach * reach * 0.03);
    }
    const order = Array.from(lampScore.keys()).sort((a, b) => lampScore[b] - lampScore[a]);
    wanted.clear();
    const use = full ? slots : slots.slice(0, 3);
    for (let k = 0; k < use.length; k++) wanted.add(order[k]);
    if (snap) {
      let k = 0;
      for (const i of wanted) { assign(use[k], i); use[k].fade = 1; k++; }
    } else {
      const step = Math.min(1, dt / 0.35);
      const free = [...wanted].filter((i) => !use.some((s) => s.lamp === i));
      for (const s of use) {
        if (wanted.has(s.lamp)) s.fade = Math.min(1, s.fade + step);
        else if (s.fade > 0) s.fade = Math.max(0, s.fade - step);
        else if (free.length) assign(s, free.shift()!);
      }
    }
    applyLamps();
  };

  let lastT = 0;
  return {
    lawn: turf,
    gate,
    /** photograph what stands on the grass; call once, when everything is built (see lawn.ts) */
    bakeGround: (renderer: THREE.WebGLRenderer) => turf.bake(renderer, scene, [ground, lawn, ...beds]),
    updateLights,
    setLampsFull,
    lampsFull: () => full,
    stairs,
    crowdSpecs: crowd.list,
    seatSpots,
    pins,
    updateSkyLife,
    physSky,
    update(time: number) {
      glowMat.uniforms.uTime.value = time;
      wind.value = time;
      const dt = Math.min(0.05, Math.max(0, time - lastT));
      lastT = time;
      if (fish.m) {
        const o = new THREE.Object3D();
        fish.data.forEach((f, k) => {
          const a = time * f.sp + f.ph;
          o.position.set(f.cx + Math.sin(a * 1.3) * f.rx, f.cy + Math.sin(a * 0.7) * 0.06, f.cz + Math.cos(a) * f.rz);
          o.rotation.set(0, Math.atan2(Math.cos(a * 1.3) * 1.3 * f.rx, -Math.sin(a) * f.rz) + Math.sin(time * 9 + k) * 0.12, 0);
          o.updateMatrix();
          fish.m.setMatrixAt(k, o.matrix);
        });
        fish.m.instanceMatrix.needsUpdate = true;
      }
    },
    sun,
    setDaylight,
    followSun,
    setPixelRatio(pr: number) {
      glowMat.uniforms.uScale.value = 420 * pr;
    },
  };
}
