// Loads the optimised CC0 assets (Poly Haven) and places them as GPU instances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = '/3d';

export type ModelName =
  | 'WoodenTable_02' | 'painted_wooden_chair_02' | 'plastic_monobloc_chair_01' | 'sofa_02'
  | 'painted_wooden_sofa' | 'round_wooden_table_01' | 'street_lamp_02' | 'hanging_industrial_lamp'
  | 'security_light' | 'wooden_lantern_01' | 'potted_plant_04' | 'planter_box_01'
  | 'shrub_03' | 'shrub_04' | 'fern_02' | 'ceramic_pot';

export const MODEL_NAMES: ModelName[] = [
  'WoodenTable_02', 'painted_wooden_chair_02', 'plastic_monobloc_chair_01', 'sofa_02', 'painted_wooden_sofa',
  'round_wooden_table_01', 'street_lamp_02', 'hanging_industrial_lamp', 'security_light', 'wooden_lantern_01',
  'potted_plant_04', 'planter_box_01', 'shrub_03', 'shrub_04', 'fern_02', 'ceramic_pot',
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
      parts.push({ geometry: m.geometry, material: s, matrix: m.matrixWorld.clone() });
    });
  });
  const box = new THREE.Box3().setFromObject(root);
  return { parts, box, size: box.getSize(new THREE.Vector3()) };
}

export async function loadAssets(renderer: THREE.WebGLRenderer, onProgress: Progress) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();
  let done = 0;
  const TEX = [
    'patterned_paving_02', 'square_brick_paving', 'sparse_grass', 'slate_floor',
    'corrugated_iron_02', 'white_planks_clean',
  ];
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
      load(`${BASE}/tex/${n}_diff.webp`, true),
      load(`${BASE}/tex/${n}_nor.webp`, false),
      load(`${BASE}/tex/${n}_rough.webp`, false).catch(() => undefined),
    ]);
    textures[n] = { map, normal, rough };
    tick();
  });

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envJob = new HDRLoader().loadAsync(`${BASE}/hdri/moonless_golf_1k.hdr`).then((hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const env = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
    tick();
    return env;
  });

  // photographed day sky (CC0, Poly Haven 'kloofendal_48d_partly_cloudy_puresky'), tone-mapped to JPEG
  const skyJob = texLoader.loadAsync(`${BASE}/sky/day-sky.jpg`).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 4;
    return t;
  });
  const [env, daySky] = await Promise.all([envJob, skyJob, ...modelJobs, ...texJobs, ...treeJobs]);
  return { models, textures, trees, env: env as THREE.Texture, daySky: daySky as THREE.Texture };
}

/** Collects placements of one model and builds one InstancedMesh per part. */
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
      const im = new THREE.InstancedMesh(p.geometry, mat, this.placements.length);
      const m = new THREE.Matrix4();
      this.placements.forEach((pl, i) => im.setMatrixAt(i, m.multiplyMatrices(pl, p.matrix)));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      parent.add(im);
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
    roughnessMap: c(set.rough),
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    ...extra,
  });
}
