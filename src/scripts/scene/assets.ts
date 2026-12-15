// Loads the optimised CC0 assets (Poly Haven) and places them as GPU instances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const BASE = '/3d-v3'; // bump the folder when assets change, so week-long caches never mix old and new files

export type ModelName =
  | 'WoodenTable_02' | 'painted_wooden_chair_02' | 'plastic_monobloc_chair_01' | 'sofa_02'
  | 'painted_wooden_sofa' | 'round_wooden_table_01' | 'street_lamp_02' | 'hanging_industrial_lamp'
  | 'security_light' | 'wooden_lantern_01' | 'potted_plant_04' | 'planter_box_01'
  | 'shrub_03' | 'shrub_04' | 'fern_02' | 'ceramic_pot'
  | 'GothicCabinet_01' | 'painted_wooden_bench' | 'vintage_oil_lamp' | 'vintage_grandfather_clock_01';

export const MODEL_NAMES: ModelName[] = [
  'WoodenTable_02', 'painted_wooden_chair_02', 'plastic_monobloc_chair_01', 'sofa_02', 'painted_wooden_sofa',
  'round_wooden_table_01', 'street_lamp_02', 'hanging_industrial_lamp', 'security_light', 'wooden_lantern_01',
  'potted_plant_04', 'planter_box_01', 'shrub_03', 'shrub_04', 'fern_02', 'ceramic_pot',
  // vintage library (CC0, Poly Haven)
  'GothicCabinet_01', 'painted_wooden_bench', 'vintage_oil_lamp', 'vintage_grandfather_clock_01',
];

export interface Part { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }
export interface Model { parts: Part[]; size: THREE.Vector3; box: THREE.Box3 }

export type Progress = (loaded: number, total: number) => void;

/** Flatten a glTF scene into (geometry, material, local matrix) parts so it can be instanced. */
function flatten(root: THREE.Object3D): Model {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      const s = mat as THREE.MeshStandardMaterial;
      if (s.map) s.map.anisotropy = 4;
      s.envMapIntensity = 0.35;
      // Real glass (transmission) makes three.js render the WHOLE scene a second time, every frame,
      // into a refraction buffer: the single biggest cost in the walk. Plain see-through glass
      // looks the same at lamp size.
      const p = s as THREE.MeshPhysicalMaterial;
      if (p.transmission > 0) {
        p.transmission = 0;
        p.transparent = true;
        p.opacity = Math.min(p.opacity, 0.35);
        p.depthWrite = false;
      }
      parts.push({ geometry: m.geometry, material: s, matrix: m.matrixWorld.clone() });
    });
  });
  const box = new THREE.Box3().setFromObject(root);
  return { parts, box, size: box.getSize(new THREE.Vector3()) };
}

/** `small` = phones: half-size normal/roughness maps and 768 px colour maps (a quarter of the memory, no visible loss at that size) */
export async function loadAssets(renderer: THREE.WebGLRenderer, onProgress: Progress, small = false) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  await MeshoptSimplifier.ready;
  const texLoader = new THREE.TextureLoader();
  let done = 0;
  const TEX = [
    'patterned_paving_02', 'square_brick_paving', 'lawn', 'slate_floor',
    'corrugated_iron_02', 'white_planks_clean',
    // vintage library surfaces
    'terracotta_floor_tiles', 'herringbone_parquet', 'clay_roof_tiles', 'old_wood_floor',
  ];
  const texDir = small ? `${BASE}/tex/s` : `${BASE}/tex`;
  const TREES = ['pine_a', 'pine_c', 'broad_a', 'bush_b'] as const;
  const total = MODEL_NAMES.length + TEX.length + TREES.length + 1;
  const tick = () => onProgress(++done, total);

  const models = {} as Record<ModelName, Model>;
  const modelJobs = MODEL_NAMES.map((n) =>
    loader.loadAsync(`${BASE}/models/${n}/${n}.gltf`).then((g) => {
      models[n] = flatten(g.scene);
      tick();
    }),
  );

  const trees = {} as Record<(typeof TREES)[number], Model>;
  const treeJobs = TREES.map((n) =>
    loader.loadAsync(`${BASE}/trees/${n}.glb`).then((g) => {
      g.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!m) return;
        m.side = THREE.DoubleSide;
        if (o.name.includes('leaves')) { m.alphaTest = 0.5; m.transparent = false; }
      });
      trees[n] = flatten(g.scene);
      tick();
    }),
  );

  const textures: Record<string, { map: THREE.Texture; normal: THREE.Texture; rough?: THREE.Texture }> = {};
  const load = (url: string, srgb: boolean) =>
    texLoader.loadAsync(url).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
  const texJobs = TEX.map(async (n) => {
    const [map, normal, rough] = await Promise.all([
      load(`${texDir}/${n}_diff.webp`, true),
      load(`${texDir}/${n}_nor.webp`, false),
      n === 'lawn' ? undefined : load(`${texDir}/${n}_rough.webp`, false), // grass is simply matt
    ]);
    textures[n] = { map, normal, rough };
    tick();
  });

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envJob = new HDRLoader().loadAsync(`${BASE}/hdri/moonless_golf_512.hdr`).then((hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const env = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
    tick();
    return env;
  });

  // photographed day sky (CC0, Poly Haven 'kloofendal_48d_partly_cloudy_puresky'), tone-mapped to WebP
  const skyJob = texLoader.loadAsync(`${BASE}/sky/day-sky.webp`).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 4;
    return t;
  });
  // the CCT logo, drawn onto the gate emblem, the deck discs and the counter sign
  const logoJob = new Promise<HTMLImageElement | null>((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = '/brand/cct-logo.svg';
  });
  const [env, daySky, logo] = await Promise.all([envJob, skyJob, logoJob, ...modelJobs, ...texJobs, ...treeJobs]);
  return { models, textures, trees, env: env as THREE.Texture, daySky: daySky as THREE.Texture, logo: logo as HTMLImageElement | null };
}

/**
 * Emits instances of one geometry as one or more InstancedMeshes. An InstancedMesh is frustum-culled
 * as a whole, so 500 bushes spread over the whole map are drawn in full even when one is in view.
 * Heavy batches are therefore split into spatial chunks (fine cells near the cafe, coarse ones out in
 * the woodland): each chunk gets its own bounds, and everything behind or beside the camera is skipped.
 * Light batches (posts, pickets: a few triangles each) stay a single draw call.
 */
export function buildInstances(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  mats: THREE.Matrix4[],
  cols?: THREE.Color[],
) {
  if (!mats.length) return;
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  const groups = new Map<string, number[]>();
  if (tris * mats.length < 20000 || mats.length < 4) groups.set('all', mats.map((_, i) => i));
  else {
    mats.forEach((m, i) => {
      const x = m.elements[12], z = m.elements[14];
      // the plot runs roughly x -25..25, z +30..-100
      const near = Math.abs(x) < 70 && z < 60 && z > -130;
      const cell = near ? 24 : 90;
      const k = `${near ? 'n' : 'f'}${Math.floor(x / cell)},${Math.floor(z / cell)}`;
      (groups.get(k) ?? groups.set(k, []).get(k)!).push(i);
    });
  }
  for (const idx of groups.values()) {
    const im = new THREE.InstancedMesh(geo, mat, idx.length);
    idx.forEach((j, k) => {
      im.setMatrixAt(k, mats[j]);
      if (cols) im.setColorAt(k, cols[j]);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    parent.add(im);
  }
}

/**
 * A lighter copy of a tree. Bark is simplified; of the leaves a share of the whole clusters is kept and
 * grown to cover the same crown, so from where it stands the tree looks the same and costs a fraction.
 */
export function thin(model: Model, bark: number, leaves: number): Model {
  const parts = model.parts.map((p) => {
    const src = p.geometry, pos = src.attributes.position as THREE.BufferAttribute, index = src.index;
    if (!index) return p;
    const idx = Uint32Array.from(index.array as ArrayLike<number>), n = pos.count;
    const xyz = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { xyz[i * 3] = pos.getX(i); xyz[i * 3 + 1] = pos.getY(i); xyz[i * 3 + 2] = pos.getZ(i); }
    const g = new THREE.BufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    if (!(p.material as THREE.MeshStandardMaterial).alphaTest) {
      const goal = Math.max(60, Math.floor((idx.length * bark) / 3) * 3);
      let out = MeshoptSimplifier.simplify(idx, xyz, 3, goal, 0.05)[0];
      if (out.length > goal * 1.6) out = MeshoptSimplifier.simplifySloppy(idx, xyz, 3, null, goal, 0.2)[0];
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
    } else {
      // leaf cards that share vertices belong together
      const up = new Int32Array(n).map((_, i) => i);
      const find = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
      for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); up[find(idx[i + 1])] = a; up[find(idx[i + 2])] = a; }
      const mid = new Map<number, [number, number, number, number]>();
      for (let i = 0; i < n; i++) { const r = find(i), c = mid.get(r) ?? mid.set(r, [0, 0, 0, 0]).get(r)!; c[0] += xyz[i * 3]; c[1] += xyz[i * 3 + 1]; c[2] += xyz[i * 3 + 2]; c[3]++; }
      const keep = new Set<number>(); let k = 0;
      for (const r of mid.keys()) { k = (k * 16807 + 11) % 2147483647; if ((k % 1000) / 1000 < leaves) keep.add(r); }
      const grow = Math.min(2.1, leaves ** -0.5);
      for (let i = 0; i < n; i++) { const c = mid.get(find(i))!; for (let a = 0; a < 3; a++) { const m = c[a] / c[3]; xyz[i * 3 + a] = m + (xyz[i * 3 + a] - m) * grow; } }
      g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
      g.setIndex(Array.from(idx).filter((_, i) => keep.has(find(idx[i - (i % 3)]))));
    }
    return { ...p, geometry: g };
  });
  return { ...model, parts };
}

/** Collects placements of one model and builds instanced meshes per part (chunked, see buildInstances). */
export class ModelBatch {
  private placements: THREE.Matrix4[] = [];
  private tmp = new THREE.Object3D();
  constructor(private model: Model, private opts: { tint?: THREE.ColorRepresentation; materialHook?: (m: THREE.Material) => THREE.Material } = {}) {}
  /** y = 0 means "standing on the ground"; scale is relative to the model's real-world size */
  add(x: number, y: number, z: number, ry = 0, s = 1) {
    const t = this.tmp;
    t.position.set(x, y - this.model.box.min.y * s, z);
    t.rotation.set(0, ry, 0);
    t.scale.setScalar(s);
    t.updateMatrix();
    this.placements.push(t.matrix.clone());
    return this;
  }
  get count() { return this.placements.length; }
  build(parent: THREE.Object3D) {
    if (!this.placements.length) return;
    for (const p of this.model.parts) {
      let mat = p.material;
      if (this.opts.tint !== undefined) {
        mat = mat.clone();
        (mat as THREE.MeshStandardMaterial).color?.set(this.opts.tint);
      }
      if (this.opts.materialHook) mat = this.opts.materialHook(mat);
      buildInstances(parent, p.geometry, mat, this.placements.map((pl) => new THREE.Matrix4().multiplyMatrices(pl, p.matrix)));
    }
  }
}

/** PBR surface from a Poly Haven texture set, tiled `rx` x `ry` times. */
export function surface(
  set: { map: THREE.Texture; normal: THREE.Texture; rough?: THREE.Texture },
  rx: number, ry: number,
  extra: THREE.MeshStandardMaterialParameters = {},
) {
  const c = (t?: THREE.Texture) => {
    if (!t) return undefined;
    const k = t.clone();
    k.repeat.set(rx, ry);
    k.needsUpdate = true;
    return k;
  };
  return new THREE.MeshStandardMaterial({
    map: c(set.map),
    normalMap: c(set.normal),
    ...(set.rough ? { roughnessMap: c(set.rough) } : {}),
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    ...extra,
  });
}

/**
 * Which way a seat model faces (yaw, 0 = +z), found from its geometry: the tall
 * backrest sits behind the seat, so "forward" points from the backrest to the centre.
 */
const facingCache = new WeakMap<Model, number>();
export function facingYaw(model: Model): number {
  const hit = facingCache.get(model);
  if (hit !== undefined) return hit;
  // The backrest is the tall part that spans the MIDDLE of the seat. End panels, armrests and
  // decorative scrolls also rise high but sit at the sides, so they are excluded per axis:
  //   along z: only vertices near the lateral centre in x; along x: only those near the centre in z.
  const v = new THREE.Vector3();
  const c = model.box.getCenter(new THREE.Vector3());
  const sx = model.size.x, sz = model.size.z;
  const yCut = model.box.min.y + model.size.y * 0.72;
  let zSum = 0, zN = 0, xSum = 0, xN = 0;
  for (const p of model.parts) {
    const pos = p.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 2) {
      v.fromBufferAttribute(pos, i).applyMatrix4(p.matrix);
      if (v.y < yCut) continue;
      if (Math.abs(v.x - c.x) < sx * 0.3) { zSum += v.z - c.z; zN++; }
      if (Math.abs(v.z - c.z) < sz * 0.3) { xSum += v.x - c.x; xN++; }
    }
  }
  const zOff = zN ? zSum / zN / Math.max(sz, 0.01) : 0;   // normalised backrest offset along z
  const xOff = xN ? xSum / xN / Math.max(sx, 0.01) : 0;   // ... and along x
  let yaw = 0;
  if (Math.abs(zOff) >= Math.abs(xOff) && Math.abs(zOff) > 0.03) yaw = zOff > 0 ? Math.PI : 0;  // backrest at +z -> faces -z
  else if (Math.abs(xOff) > 0.03) yaw = xOff > 0 ? -Math.PI / 2 : Math.PI / 2;                    // backrest at +x -> faces -x
  facingCache.set(model, yaw);
  return yaw;
}

/**
 * Seat geometry of a chair/sofa/bench in model space (scale 1): where the sitter's hips go.
 *   fy     facing yaw of the model (see facingYaw)
 *   seatH  height of the sitting surface above the model's base (front part, armrests excluded)
 *   cx, cz centre of the footprint; width along the sitter's left-right; depth front-to-back
 */
export interface SeatGeom { fy: number; seatH: number; cx: number; cz: number; width: number; depth: number }
const seatCache = new WeakMap<Model, SeatGeom>();
export function seatGeom(model: Model): SeatGeom {
  const hit = seatCache.get(model);
  if (hit) return hit;
  const fy = facingYaw(model);
  const F = new THREE.Vector2(Math.sin(fy), Math.cos(fy));     // forward in model x/z
  const Lt = new THREE.Vector2(Math.cos(fy), -Math.sin(fy));   // lateral
  const v = new THREE.Vector3();
  const pts: THREE.Vector3[] = [];
  for (const p of model.parts) {
    const pos = p.geometry.attributes.position as THREE.BufferAttribute;
    const step = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += step) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(p.matrix).clone());
  }
  let fMin = Infinity, fMax = -Infinity, lMin = Infinity, lMax = -Infinity;
  for (const q of pts) {
    const f = q.x * F.x + q.z * F.y, l = q.x * Lt.x + q.z * Lt.y;
    fMin = Math.min(fMin, f); fMax = Math.max(fMax, f); lMin = Math.min(lMin, l); lMax = Math.max(lMax, l);
  }
  const fC = (fMin + fMax) / 2, lC = (lMin + lMax) / 2;
  const depth = fMax - fMin, width = lMax - lMin;
  // sitting surface: the highest point in the front half, away from the armrests
  let top = -Infinity;
  for (const q of pts) {
    const f = q.x * F.x + q.z * F.y - fC, l = q.x * Lt.x + q.z * Lt.y - lC;
    if (f > -depth * 0.05 && f < depth * 0.42 && Math.abs(l) < width * 0.32) top = Math.max(top, q.y);
  }
  if (!isFinite(top)) top = model.box.min.y + model.size.y * 0.45;
  const g: SeatGeom = {
    fy,
    seatH: top - model.box.min.y,
    cx: F.x * fC + Lt.x * lC,
    cz: F.y * fC + Lt.y * lC,
    width,
    depth,
  };
  seatCache.set(model, g);
  return g;
}
