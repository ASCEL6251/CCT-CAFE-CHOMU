// The cafe host: one rigged character who greets the visitor at the hero, then walks a few steps
// ahead of the camera through the whole cafe and turns to present each spot when the scroll rests.
// Poses are "aimed" (each limb bone is rotated to point along a direction in the character's own
// space), so this works on any humanoid rig: Mixamo, Ready Player Me, Sketchfab exports.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const NAMES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'] as const;
type BoneName = (typeof NAMES)[number];
// common alternative bone names (Blender/Rigify-style and generic exports) -> our names
const ALIAS: Record<string, BoneName> = {
  pelvis: 'Hips', hip: 'Hips', hips: 'Hips', spine: 'Spine', spine_01: 'Spine', spine01: 'Spine', spine1: 'Spine1', spine_02: 'Spine1', spine2: 'Spine2', spine_03: 'Spine2', chest: 'Spine2',
  neck: 'Neck', neck_01: 'Neck', head: 'Head',
  upperarm_l: 'LeftArm', 'upper_arm.l': 'LeftArm', leftupperarm: 'LeftArm', lowerarm_l: 'LeftForeArm', 'forearm.l': 'LeftForeArm', leftlowerarm: 'LeftForeArm', hand_l: 'LeftHand', 'hand.l': 'LeftHand',
  upperarm_r: 'RightArm', 'upper_arm.r': 'RightArm', rightupperarm: 'RightArm', lowerarm_r: 'RightForeArm', 'forearm.r': 'RightForeArm', rightlowerarm: 'RightForeArm', hand_r: 'RightHand', 'hand.r': 'RightHand',
  thigh_l: 'LeftUpLeg', 'thigh.l': 'LeftUpLeg', leftupperleg: 'LeftUpLeg', calf_l: 'LeftLeg', 'shin.l': 'LeftLeg', leftlowerleg: 'LeftLeg', foot_l: 'LeftFoot', 'foot.l': 'LeftFoot',
  thigh_r: 'RightUpLeg', 'thigh.r': 'RightUpLeg', rightupperleg: 'RightUpLeg', calf_r: 'RightLeg', 'shin.r': 'RightLeg', rightlowerleg: 'RightLeg', foot_r: 'RightFoot', 'foot.r': 'RightFoot',
};

export interface GuideState {
  pos: THREE.Vector3;          // feet on the floor
  heading: number;             // yaw of travel (world)
  speed: number;               // m/s along the walk
  stride: number;              // accumulated walk phase (radians), driven by distance so feet never slide
  climb: number;               // rise/run of the route: >0 going up stairs, <0 going down
  mode: 'greet' | 'walk' | 'present';
  look: THREE.Vector3;         // camera position (he looks at the visitor)
  point: THREE.Vector3;        // what he presents when resting
}

export async function createGuide(parent: THREE.Object3D, url: string, opts: { height?: number; restyle?: boolean } = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const root = new THREE.Group();
  const model = gltf.scene;
  root.add(model);

  // ---- bones ----
  const bones: Partial<Record<BoneName, THREE.Bone>> = {};
  model.traverse((n) => {
    if (!(n as THREE.Bone).isBone) return;
    const raw = n.name.replace(/^mixamorig[:_]?/i, '').replace(/^(Armature|Bip0?1|CC_Base)[_ ]?/i, '');
    const k = ((NAMES as readonly string[]).includes(raw) ? raw : ALIAS[raw.toLowerCase()]) as BoneName | undefined;
    if (k && !bones[k]) bones[k] = n as THREE.Bone;
  });

  // ---- materials ----
  model.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false; // skinned bounds don't follow the pose
    m.castShadow = true;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
    m.material = mats.map((src) => {
      const mat = src.clone();
      mat.envMapIntensity = 0.35;
      if (opts.restyle) {
        // placeholder model dressed as a Rajasthani host: saffron kurta, cream churidar, brown juttis
        const nm = mat.name;
        if (/Outfit_Top/.test(nm)) mat.color.setHex(0xc8641e);
        else if (/Outfit_Bottom/.test(nm)) mat.color.setHex(0xcbbfa6);
        else if (/Footwear/.test(nm)) mat.color.setHex(0x5a3a22);
        else if (/Skin|Body/.test(nm)) mat.color.setRGB(0.66, 0.5, 0.4);
        else if (/Beard/.test(nm)) mat.color.setHex(0x120d0a);
        else if (/Headwear/.test(nm)) m.visible = false;
      }
      return mat;
    }) as any;
    if ((m.material as THREE.Material[]).length === 1) m.material = (m.material as THREE.Material[])[0];
  });

  // ---- scale to a real person's height, feet on the floor ----
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const h = Math.max(0.01, box.max.y - box.min.y);
  const s = (opts.height ?? 1.72) / h;
  model.scale.multiplyScalar(s);
  model.updateMatrixWorld(true);
  box.setFromObject(model, true);
  model.position.y -= box.min.y;
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x;
  model.position.z -= c.z;
  model.updateMatrixWorld(true);
  parent.add(root);

  const bind = new Map<THREE.Bone, THREE.Quaternion>();
  Object.values(bones).forEach((b) => b && bind.set(b, b.quaternion.clone()));

  // ---------- aim helpers (character space: +z forward, +x the character's left, +y up) ----------
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), dirW = new THREE.Vector3(), tmp = new THREE.Vector3();
  const aim = (b: THREE.Bone | undefined, child: THREE.Bone | undefined, d: THREE.Vector3) => {
    if (!b || !child || !b.parent) return;
    b.getWorldPosition(va);
    child.getWorldPosition(vb);
    const cur = vb.sub(va).normalize();
    dirW.copy(d).normalize().applyQuaternion(root.quaternion);
    qa.setFromUnitVectors(cur, dirW);
    b.getWorldQuaternion(wq);
    wq.premultiply(qa);
    b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(wq));
    b.updateMatrixWorld(true);
  };
  const turn = (b: THREE.Bone | undefined, axis: THREE.Vector3, ang: number) => {
    if (!b || !b.parent) return;
    tmp.copy(axis).applyQuaternion(root.quaternion);
    qb.setFromAxisAngle(tmp, ang);
    b.getWorldQuaternion(wq);
    wq.premultiply(qb);
    b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(wq));
    b.updateMatrixWorld(true);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const X = V(1, 0, 0), Y = V(0, 1, 0);
  /** world point -> direction in the character's own space */
  const inv = new THREE.Quaternion();
  const toLocal = (p: THREE.Vector3, from: THREE.Vector3) => tmp.copy(p).sub(from).applyQuaternion(inv.copy(root.quaternion).invert()).normalize().clone();

  let yaw = 0, yawInit = false;
  let walkW = 0, greetW = 1, presentW = 0; // blended pose weights
  const lerp = THREE.MathUtils.lerp;
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  return {
    object: root,
    /** forget facing and pose blending (after the hidden warm-up rehearsal) */
    reset() { yawInit = false; walkW = 0; greetW = 1; presentW = 0; },
    update(st: GuideState, time: number, dt: number) {
      // ---- where he faces: travel direction while walking, the visitor otherwise ----
      const toCam = Math.atan2(st.look.x - st.pos.x, st.look.z - st.pos.z);
      const want = st.mode === 'walk' ? st.heading : toCam;
      if (!yawInit) { yaw = want; yawInit = true; }
      yaw += wrap(want - yaw) * Math.min(1, dt * (st.mode === 'walk' ? 8 : 4));
      root.position.copy(st.pos);
      root.rotation.y = yaw;

      const k = Math.min(1, dt * 5);
      walkW = lerp(walkW, st.mode === 'walk' ? Math.min(1, st.speed / 0.6) : 0, k);
      greetW = lerp(greetW, st.mode === 'greet' ? 1 : 0, k);
      presentW = lerp(presentW, st.mode === 'present' ? 1 : 0, k);
      const g = Math.sin(st.stride) * walkW; // -1..1 leg swing
      root.position.y += Math.abs(Math.cos(st.stride)) * 0.025 * walkW;
      root.updateMatrixWorld(true);

      bind.forEach((q, b) => b.quaternion.copy(q));
      root.updateMatrixWorld(true);
      const B = bones;

      // hips sway with the stride (before the legs are aimed, so the legs keep their own directions)
      turn(B.Hips, Y, Math.sin(st.stride) * 0.09 * walkW);
      // ---- legs ----
      // flat walk: thighs swing, the back knee folds as the foot lifts.
      // stairs: the leading leg lifts high (thigh up to the next tread, shin vertical), the trailing
      // leg pushes off straight; going down, the leading leg reaches forward and lower.
      const up = Math.max(0, st.climb) * walkW, down = Math.max(0, -st.climb) * walkW;
      for (const sd of [1, -1]) {
        const L = sd > 0 ? 'Left' : 'Right';
        const ph = sd > 0 ? g : -g;                    // +1 = this leg forward
        const lift = Math.max(0, Math.sin(st.stride + (sd > 0 ? 0 : Math.PI) + Math.PI / 2)) * walkW; // swing phase
        let sw = ph * 0.5;
        sw += up * (0.25 + lift * 0.75);               // knee comes up toward the next tread
        sw += down * ph * 0.15;
        aim(B[`${L}UpLeg`], B[`${L}Leg`], V(sd * 0.05, -Math.cos(sw), Math.sin(sw)));
        let knee = (Math.max(0, -ph) * 0.8 + 0.04) * walkW + 0.03;
        knee += up * (0.35 + lift * 0.9);              // shin drops back to vertical under the knee
        knee += down * lift * 0.5;
        aim(B[`${L}Leg`], B[`${L}Foot`], V(sd * 0.01, -Math.cos(sw - knee), Math.sin(sw - knee)));
      }

      // ---- arms: natural swing, blended with greeting (wave) and presenting (open palm) ----
      const arm = (side: 1 | -1, upper: THREE.Vector3, fore: THREE.Vector3) => {
        const L = side > 0 ? 'Left' : 'Right';
        aim(B[`${L}Arm`], B[`${L}ForeArm`], upper);
        aim(B[`${L}ForeArm`], B[`${L}Hand`], fore);
      };
      const swing = (side: 1 | -1) => {
        const a = (side > 0 ? -g : g) * 0.4;
        return [V(side * 0.14, -Math.cos(a), Math.sin(a)), V(side * 0.06, -Math.cos(a + 0.25), Math.sin(a + 0.25))] as const;
      };
      // presenting: an open-palm gesture toward the spot (usually behind him, he faces the visitor),
      // with the arm on that side; the other arm rests
      const p = presentW > 0.001 ? toLocal(st.point, root.position) : V(0, 0, 1);
      const pSide: 1 | -1 = p.x >= 0 ? 1 : -1;
      const presentArm = (side: 1 | -1, u: THREE.Vector3, f: THREE.Vector3) => {
        if (presentW < 0.001 || side !== pSide) return;
        const sx = Math.max(Math.abs(p.x), 0.55) * side;   // out to the side...
        const sz = THREE.MathUtils.clamp(p.z, -0.55, 0.35); // ...and back toward the spot
        u.lerp(V(sx, -0.42, sz * 0.6).normalize(), presentW);
        f.lerp(V(sx, -0.1, sz * 0.8 + 0.15).normalize(), presentW);
      };
      // left arm: relaxed swing (or a hand on the chest while greeting, a namaste-like welcome)
      {
        const [u, f] = swing(1);
        u.lerp(V(0.18, -0.85, 0.45), greetW * 0.9);
        f.lerp(V(-0.75, 0.35, 0.55), greetW * 0.9);
        presentArm(1, u, f);
        arm(1, u, f);
      }
      // right arm: swing / wave
      {
        const [u, f] = swing(-1);
        const wave = Math.sin(time * 7) * 0.35;
        u.lerp(V(-0.55, 0.35, 0.35), greetW);
        f.lerp(V(-0.15 + wave, 1, 0.15), greetW);
        presentArm(-1, u, f);
        arm(-1, u, f);
      }

      // ---- torso and head: slight lean into the walk, eyes on the visitor when not walking ----
      // lean into the walk (more when climbing), hips sway and shoulders counter-rotate with the stride
      turn(B.Spine, X, 0.06 * walkW + up * 0.12);
      turn(B.Spine1 ?? B.Spine, Y, -Math.sin(st.stride) * 0.14 * walkW);
      const lookYaw = wrap(toCam - yaw);
      const hy = THREE.MathUtils.clamp(lookYaw, -1.0, 1.0) * (1 - walkW * 0.85);
      turn(B.Neck ?? B.Head, Y, hy * 0.5);
      turn(B.Head, Y, hy * 0.5);
      turn(B.Head, X, Math.sin(time * 0.9) * 0.025);
    },
  };
}
