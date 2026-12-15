// The people of CCT: a man in kurta, Nehru jacket and safa, and a woman in ghagra, choli and
// odhni. Both are tailored offline onto rigged skeletons (scripts/characters/bake.ts) and ship
// as two small files; garments named stand_* / sit_* are switched by pose.
// Poses are "aimed": each limb bone is rotated so it points in a direction given in the
// character's own space (thigh forward, shin down, forearm to the mouth...). That works on
// any rig regardless of how its bones were authored, so sitting, eating, reading, chai,
// typing, cooking, walking and tray-carrying all look right on both models.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { PersonSpec, Act } from './crowd';

const BASE = '/3d-v3/people';
const NAMES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftHandMiddle1', 'RightHandMiddle1'] as const;
type BoneName = (typeof NAMES)[number];

interface Rig {
  skirt?: THREE.Mesh; skirtQ?: THREE.Quaternion;
  root: THREE.Object3D; bones: Partial<Record<BoneName, THREE.Bone>>; bind: Map<THREE.Bone, THREE.Quaternion>;
  hipY: number; shin: number; spec: PersonSpec; phase: number; act: Act; speed: number;
  props: { tray?: THREE.Object3D; book?: THREE.Object3D; cup?: THREE.Object3D };
  walk?: { seg: number; dir: number; t: number; wait: number; yaw: number };
}

type Models = { woman: GLTF; man: GLTF };
/** start downloading the two characters (call early, in parallel with the rest of the scene) */
export async function loadPeopleModels(): Promise<Models> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder); // characters ship meshopt-compressed
  const [woman, man] = await Promise.all(['woman.glb', 'man.glb'].map((f) => loader.loadAsync(`${BASE}/${f}`)));
  return { woman, man };
}

export function createPeople(parent: THREE.Object3D, specs: PersonSpec[], models: Models, opts: { low: boolean; seed?: number }) {
  let s = opts.seed ?? 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const { woman, man } = models;

  const propMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const trayGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 20);
  const plateGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.03, 16);
  const foodGeo = new THREE.SphereGeometry(0.06, 10, 8);
  const bookGeo = new THREE.BoxGeometry(0.2, 0.025, 0.15);
  const cupGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.08, 12);

  const rigs: Rig[] = [];
  const list = specs;
  for (const spec of list) {
    const isMan = spec.model ? spec.model === 'man' : rnd() < 0.55;
    const root = SkeletonUtils.clone((isMan ? man : woman).scene);

    // ----- files are in metres; every person differs a little in height -----
    root.updateMatrixWorld(true);
    const bones: Rig['bones'] = {};
    let skirt: THREE.Mesh | undefined;
    root.traverse((n) => {
      if (!(n as THREE.Bone).isBone) return;
      const k = n.name.replace(/^mixamorig:?/, '') as BoneName;
      if ((NAMES as readonly string[]).includes(k)) bones[k] = n as THREE.Bone;
    });
    const target = isMan ? 1.76 : 1.62;
    root.scale.multiplyScalar(spec.look?.tall ?? 0.98 + rnd() * 0.04);
    root.updateMatrixWorld(true);
    const hipY = bones.Hips ? bones.Hips.getWorldPosition(new THREE.Vector3()).y : target * 0.53;
    const shin = bones.LeftLeg && bones.LeftFoot ? bones.LeftLeg.getWorldPosition(new THREE.Vector3()).distanceTo(bones.LeftFoot.getWorldPosition(new THREE.Vector3())) : target * 0.25;

    const bind = new Map<THREE.Bone, THREE.Quaternion>();
    Object.values(bones).forEach((b) => b && bind.set(b, b.quaternion.clone()));

    // ----- look: which garments this pose wears, and the dye of the cloth -----
    const sit = spec.pose === 'sit', tint = spec.look?.tint;
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const piece = `${m.parent?.name ?? ''} ${m.name}`; // compression moves the name onto a parent node
      if (sit ? /\bstand_/.test(piece) : /\bsit_/.test(piece)) { m.visible = false; return; }
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.envMapIntensity = mat.metalness > 0.5 ? 1 : 0.45;
      const dye = tint?.[mat.name];
      if (dye !== undefined) { const c = mat.clone(); c.color.setHex(dye); m.material = c; }
      if (mat.name === 'ghagra' && !sit) skirt = m;
    });
    parent.add(root);

    // ----- held props -----
    const props: Rig['props'] = {};
    if (spec.act === 'serve') {
      const tray = new THREE.Group();
      tray.add(new THREE.Mesh(trayGeo, new THREE.MeshStandardMaterial({ color: 0xc9c3b6, metalness: 0.85, roughness: 0.3 })));
      for (const [dx, dz] of [[0.07, 0.02], [-0.08, -0.04]]) {
        const pl = new THREE.Mesh(plateGeo, propMat(0xf4f1ea)); pl.position.set(dx, 0.025, dz); tray.add(pl);
        const fd = new THREE.Mesh(foodGeo, propMat(pick([0xd9a441, 0xc0392b, 0xf1e3c6, 0x6aa84f]))); fd.scale.set(1, 0.55, 1); fd.position.set(dx, 0.06, dz); tray.add(fd);
      }
      parent.add(tray); props.tray = tray;
    }
    if (spec.act === 'read') { const b = new THREE.Mesh(bookGeo, propMat(pick([0x7a2b22, 0x1f3550, 0x2f4a33, 0x6b4a1e]))); parent.add(b); props.book = b; }
    if (spec.act === 'chai') { const c = new THREE.Mesh(cupGeo, propMat(0xf2ede4)); parent.add(c); props.cup = c; }

    root.position.set(spec.x, spec.y, spec.z);
    root.rotation.y = spec.yaw;
    const walk = spec.pose === 'walk' && spec.path && spec.path.length > 1
      ? { seg: Math.floor(rnd() * (spec.path.length - 1)), dir: 1, t: rnd(), wait: rnd() * 2, yaw: spec.yaw }
      : undefined;
    rigs.push({ skirt, root, bones, bind, hipY, shin, spec, phase: rnd() * 50, act: spec.act, speed: 0.85 + rnd() * 0.3, props, walk });
  }

  // ---------- posing helpers ----------
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), dirW = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  /** rotate bone `b` so the segment b -> child points along `d` (character space) */
  const aim = (r: Rig, b: THREE.Bone | undefined, child: THREE.Bone | undefined, d: THREE.Vector3) => {
    if (!b || !child || !b.parent) return;
    b.getWorldPosition(va);
    child.getWorldPosition(vb);
    const cur = vb.sub(va).normalize();
    dirW.copy(d).normalize().applyQuaternion(r.root.quaternion);
    qa.setFromUnitVectors(cur, dirW);
    b.getWorldQuaternion(wq);
    wq.premultiply(qa);
    b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(wq));
    b.updateMatrixWorld(true);
  };
  /** extra rotation about an axis given in character space (head turns, spine lean) */
  const turn = (r: Rig, b: THREE.Bone | undefined, axis: THREE.Vector3, ang: number) => {
    if (!b || !b.parent) return;
    tmp.copy(axis).applyQuaternion(r.root.quaternion);
    qb.setFromAxisAngle(tmp, ang);
    b.getWorldQuaternion(wq);
    wq.premultiply(qb);
    b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(wq));
    b.updateMatrixWorld(true);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** two-bone reach: put the wrist at `to` (character space, metres from the root), elbow swung towards `pole` */
  const sh = new THREE.Vector3(), el = new THREE.Vector3(), hd = new THREE.Vector3(), tg = new THREE.Vector3(), inv = new THREE.Quaternion();
  const reach = (r: Rig, side: 1 | -1, to: THREE.Vector3, pole: THREE.Vector3) => {
    const L = side > 0 ? 'Left' : 'Right', A = r.bones[`${L}Arm`], F = r.bones[`${L}ForeArm`], H = r.bones[`${L}Hand`];
    if (!A || !F || !H) return;
    A.getWorldPosition(sh); F.getWorldPosition(el); H.getWorldPosition(hd);
    const a = sh.distanceTo(el), b = el.distanceTo(hd);
    inv.copy(r.root.quaternion).invert();
    sh.sub(r.root.position).applyQuaternion(inv);
    const d = tg.copy(to).sub(sh), len = Math.min(d.length(), (a + b) * 0.995);
    d.normalize();
    const along = (a * a - b * b + len * len) / (2 * len), up = Math.sqrt(Math.max(0, a * a - along * along));
    const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const e = d.clone().multiplyScalar(along).addScaledVector(p, up);
    aim(r, A, F, e);
    aim(r, F, H, d.clone().multiplyScalar(len).sub(e));
  };
  const X = V(1, 0, 0), Y = V(0, 1, 0);
  const mix = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k);
  const cullSphere = new THREE.Sphere(new THREE.Vector3(), 1.4);

  return {
    count: rigs.length,
    update(time: number, dt: number, cam: THREE.Vector3, frustum?: THREE.Frustum) {
      for (const r of rigs) {
        const sp = r.spec;
        // ---- walkers move along their route ----
        let moving = false;
        if (r.walk && sp.path) {
          const w = r.walk, P = sp.path;
          if (w.wait > 0) w.wait -= dt;
          else {
            const a = P[w.seg], b = P[w.seg + w.dir] ?? a;
            w.t += (dt * 1.05) / Math.max(0.01, a.distanceTo(b));
            if (w.t >= 1) {
              w.t = 0; w.seg += w.dir;
              if (w.seg <= 0 || w.seg >= P.length - 1) { w.dir *= -1; w.wait = sp.pause ?? 3; w.seg = Math.max(0, Math.min(P.length - 1, w.seg)); }
            }
            const a2 = P[w.seg], b2 = P[w.seg + w.dir] ?? a2;
            r.root.position.lerpVectors(a2, b2, w.t);
            const ty = Math.atan2(b2.x - a2.x, b2.z - a2.z);
            w.yaw += Math.atan2(Math.sin(ty - w.yaw), Math.cos(ty - w.yaw)) * Math.min(1, dt * 7);
            r.root.rotation.y = w.yaw;
            moving = true;
          }
        }
        if (r.root.position.distanceToSquared(cam) > 55 * 55 && !moving) continue; // far away: keep last pose
        // off-screen: skip the pose solve (nobody can see it); the pose catches up as soon as they're in view
        if (frustum) {
          cullSphere.center.copy(r.root.position);
          cullSphere.center.y += 0.9;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }

        // ---- reset to bind pose, place root ----
        r.bind.forEach((q, b) => b.quaternion.copy(q));
        const t = (time + r.phase) * r.speed;
        const fwd = tmp2.set(0, 0, 1).applyQuaternion(r.root.quaternion);
        if (sp.pose === 'sit') {
          r.root.position.set(sp.x, sp.y + 0.08 - r.hipY, sp.z); // spec = hips spot measured on the seat
        } else if (!moving && !r.walk) {
          r.root.position.set(sp.x, sp.y, sp.z);
        }
        const gait = moving ? Math.sin(t * 6.4) : 0;
        if (moving) r.root.position.y = (sp.path ? r.root.position.y : sp.y) + Math.abs(Math.cos(t * 6.4)) * 0.02;
        r.root.updateMatrixWorld(true);
        const B = r.bones;

        // ---- legs ----
        if (sp.pose === 'sit') {
          // How a real person sits: the shin hangs (nearly) straight down with the sole flat on the
          // floor, and the THIGH takes up the difference: on a low bench the knees rise above the
          // hips, on a high stool they slope down. Only when that would need an unnatural knee lift
          // does the foot move forward, so legs never stick out flat under the table.
          const floor = sp.floor ?? sp.y - 0.45;
          const ankle = floor + 0.085;
          for (const sd of [1, -1]) {
            const L = sd > 0 ? 'Left' : 'Right';
            const up = B[`${L}UpLeg`], kn = B[`${L}Leg`], ft = B[`${L}Foot`];
            if (!up || !kn || !ft) continue;
            const hip = up.getWorldPosition(vb.set(0, 0, 0)).clone();
            const thigh = hip.distanceTo(kn.getWorldPosition(va));
            // knee height that lets the shin hang vertically, limited to a comfortable range
            const want = ankle + r.shin * 0.985;
            const ty = THREE.MathUtils.clamp((want - hip.y) / thigh, -0.35, 0.42);
            aim(r, up, kn, V(sd * 0.1, ty, Math.sqrt(1 - ty * ty)));
            const knee = kn.getWorldPosition(va);
            const dy = THREE.MathUtils.clamp((knee.y - ankle) / r.shin, 0.55, 1);
            // a touch of forward slant reads more relaxed than a perfectly vertical shin
            aim(r, kn, ft, V(sd * 0.03, -dy, Math.sqrt(1 - dy * dy) + 0.08));
          }
          turn(r, B.Spine, X, 0.06);
        } else if (moving) {
          for (const sd of [1, -1]) {
            const L = sd > 0 ? 'Left' : 'Right';
            const g = sd > 0 ? gait : -gait;                         // legs swing in opposition
            aim(r, B[`${L}UpLeg`], B[`${L}Leg`], V(sd * 0.04, -Math.cos(g * 0.45), Math.sin(g * 0.45)));
            const knee = Math.max(0, -g) * 0.75 + 0.05;               // the back leg bends as it lifts
            aim(r, B[`${L}Leg`], B[`${L}Foot`], V(0, -Math.cos(g * 0.45 - knee), Math.sin(g * 0.45 - knee)));
          }
        } else {
          for (const sd of [1, -1]) {
            const L = sd > 0 ? 'Left' : 'Right';
            aim(r, B[`${L}UpLeg`], B[`${L}Leg`], V(sd * 0.05, -1, 0.01));
            aim(r, B[`${L}Leg`], B[`${L}Foot`], V(sd * 0.01, -1, -0.02));
          }
        }

        // ---- arms (left = +x in character space) ----
        const arm = (side: 1 | -1, upper: THREE.Vector3, fore: THREE.Vector3) => {
          const L = side > 0 ? 'Left' : 'Right';
          aim(r, B[`${L}Arm`], B[`${L}ForeArm`], V(upper.x * side, upper.y, upper.z));
          aim(r, B[`${L}ForeArm`], B[`${L}Hand`], V(fore.x * side, fore.y, fore.z));
        };
        const restU = V(0.12, -1, 0.02), restF = V(0.05, -1, 0.12);
        switch (r.act) {
          case 'eat': {
            const k = Math.max(0, Math.sin(t * 1.4)) ** 2;            // fork to mouth every few seconds
            arm(-1, V(0.1, -0.85, 0.45), mix(V(-0.25, -0.1, 1), V(-0.45, 0.85, 0.35), k));
            arm(1, V(0.12, -0.85, 0.4), V(-0.35, -0.15, 1));
            turn(r, B.Spine1, X, 0.12 - k * 0.04);
            turn(r, B.Head, X, 0.12 - k * 0.12);
            turn(r, B.Head, Y, Math.sin(t * 0.3) * 0.25);
            break;
          }
          case 'read':
            arm(-1, V(0.15, -0.8, 0.45), V(-0.35, 0.35, 1));
            arm(1, V(0.15, -0.8, 0.45), V(-0.35, 0.35, 1));
            turn(r, B.Head, X, 0.38 + Math.sin(t * 0.4) * 0.04);
            break;
          case 'chai': {
            const k = Math.max(0, Math.sin(t * 0.8)) ** 3;
            arm(-1, V(0.12, -0.85, 0.4), mix(V(-0.2, 0.0, 1), V(-0.4, 0.9, 0.3), k));
            arm(1, V(0.12, -0.9, 0.3), V(-0.2, -0.3, 1));
            turn(r, B.Head, Y, Math.sin(t * 0.25) * 0.4);
            break;
          }
          case 'talk': {
            const g = Math.max(0, Math.sin(t * 1.8));
            arm(-1, V(0.25, -0.8, 0.4 + g * 0.2), mix(V(0.0, -0.3, 1), V(0.25, 0.4, 0.9), g));
            arm(1, V(0.12, -0.9, 0.3), V(-0.25, -0.3, 1));
            turn(r, B.Head, Y, Math.sin(t * 0.6) * 0.5);
            turn(r, B.Head, X, Math.sin(t * 1.3) * 0.05);
            break;
          }
          case 'type': {
            const f = Math.sin(t * 12) * 0.05;
            arm(-1, V(0.12, -0.8, 0.5), V(-0.15, -0.15 + f, 1));
            arm(1, V(0.12, -0.8, 0.5), V(-0.15, -0.15 - f, 1));
            turn(r, B.Head, X, 0.15);
            break;
          }
          case 'stir': {
            const a = t * 3;
            arm(-1, V(0.15, -0.7, 0.6), V(-0.2 + Math.cos(a) * 0.25, -0.35, 1 + Math.sin(a) * 0.2));
            arm(1, V(0.15, -0.8, 0.5), V(-0.2, -0.3, 1));
            turn(r, B.Spine1, X, 0.12); turn(r, B.Head, X, 0.3);
            break;
          }
          case 'chop': {
            const k = Math.abs(Math.sin(t * 6));
            arm(-1, V(0.12, -0.75, 0.55), V(-0.1, -0.5 + k * 0.6, 1));
            arm(1, V(0.15, -0.8, 0.5), V(-0.3, -0.35, 1));
            turn(r, B.Spine1, X, 0.12); turn(r, B.Head, X, 0.35);
            break;
          }
          case 'namaste': {
            // palms together at the chest, a small bow every few seconds
            const k = Math.pow(Math.max(0, Math.sin(t * 0.55)), 6);
            turn(r, B.Spine1, X, 0.02 + k * 0.12);
            B.Spine2?.getWorldPosition(va);
            const cy = va.y - r.root.position.y - 0.085, fz = (fwd.dot(va.sub(r.root.position))) + 0.2;
            for (const sd of [-1, 1] as const) {
              reach(r, sd, V(sd * 0.03, cy, fz), V(sd * 1, -0.75, -0.15));
              aim(r, sd > 0 ? B.LeftHand : B.RightHand, sd > 0 ? B.LeftHandMiddle1 : B.RightHandMiddle1, V(sd * -0.06, 1, 0.22));
            }
            turn(r, B.Head, X, 0.04 + k * 0.24);
            turn(r, B.Head, Y, Math.sin(t * 0.22) * 0.12 * (1 - k));
            break;
          }
          case 'show': {
            // drawing a customer's eye to the cloth: one hand offers, the other rests
            const g = 0.5 + 0.5 * Math.sin(t * 0.7);
            arm(-1, V(0.42, -0.78, 0.4), V(0.5 + g * 0.25, 0.12 + g * 0.16, 0.82));
            arm(1, V(0.16, -0.95, 0.14), V(-0.42, -0.1, 0.9));
            turn(r, B.Head, Y, -0.16 - g * 0.16); turn(r, B.Head, X, 0.05);
            turn(r, B.Spine1, Y, -0.05 * g);
            break;
          }
          case 'serve':
            // tray on the left palm at chest height; the right arm swings with the stride
            arm(1, V(0.25, -0.85, 0.35), V(-0.15, 0.05, 1));
            arm(-1, V(0.12, -1, moving ? -gait * 0.35 : 0.05), V(0.05, -1, moving ? -gait * 0.2 + 0.15 : 0.15));
            break;
          default:
            arm(1, moving ? V(0.12, -1, gait * 0.35) : restU, moving ? V(0.05, -1, gait * 0.2 + 0.15) : restF);
            arm(-1, moving ? V(0.12, -1, -gait * 0.35) : restU, moving ? V(0.05, -1, -gait * 0.2 + 0.15) : restF);
            turn(r, B.Head, Y, Math.sin(t * 0.3) * 0.45);
        }

        // ---- props follow the hands ----
        const hand = (L: 'Left' | 'Right', out: THREE.Vector3) => B[`${L}Hand`]?.getWorldPosition(out);
        if (r.props.tray && hand('Left', tmp)) {
          r.props.tray.position.set(tmp.x + fwd.x * 0.06, tmp.y + 0.05, tmp.z + fwd.z * 0.06);
          r.props.tray.rotation.y = r.root.rotation.y;
        }
        if (r.props.book && hand('Left', tmp) && hand('Right', va)) {
          r.props.book.position.copy(tmp).add(va).multiplyScalar(0.5);
          r.props.book.position.y += 0.03;
          r.props.book.rotation.set(-0.75, r.root.rotation.y, 0, 'YXZ');
        }
        if (r.props.cup && hand('Right', tmp)) r.props.cup.position.set(tmp.x, tmp.y + 0.04, tmp.z);
      }
    },
  };
}
