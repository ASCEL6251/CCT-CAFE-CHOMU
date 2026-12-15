// Ambient crowd: seated diners/readers, standing staff and walking waiters.
// Every body part of every person is an instance in one InstancedMesh per part type,
// so ~70 animated people cost about a dozen draw calls. Poses are solved each frame
// with simple forward kinematics (no skeletons, no downloads) and never need input.
import * as THREE from 'three';

export type Act = 'eat' | 'read' | 'talk' | 'chai' | 'type' | 'stir' | 'chop' | 'idle' | 'serve' | 'namaste' | 'show';
export interface Look { skin: number; shirt: number; pants: number; hair: number; longHair?: boolean; apron?: number; chefCap?: boolean; sleeves?: boolean; tall?: number; tint?: Record<string, number> }
export interface PersonSpec {
  x: number; y: number; z: number; yaw: number;           // root on the floor (stand) or seat top (sit)
  pose: 'sit' | 'stand' | 'walk';
  floor?: number;                                          // floor height under a seated person (feet rest here)
  act: Act;
  look?: Partial<Look>;
  path?: THREE.Vector3[];                                    // for walkers: there-and-back route
  pause?: number;                                            // seconds spent at each end of the path
  model?: 'man' | 'woman';                                   // which rigged character to use (people.ts)
}

const SKIN = [0xc68e5c, 0xa8714a, 0x8d5a3b, 0xd9a877, 0x7a4d30, 0xb98057];
const SHIRT = [0x2e5a88, 0xb23a48, 0xe9e2d0, 0x3f6b4a, 0xd98a2b, 0x6b4c9a, 0x1f2a3a, 0xc9b28a, 0x8c2f39, 0x4f8fa8, 0xf0c3c8, 0x556b2f];
const PANTS = [0x1f2633, 0x3b3f4a, 0x5a4632, 0x2c3e50, 0x6b6257, 0x24324a];
const HAIR = [0x1a1410, 0x2a1d14, 0x0f0d0c, 0x3a2a1e];

export class Crowd {
  private specs: PersonSpec[] = [];
  private rnd: () => number;
  private parts!: Record<string, THREE.InstancedMesh>;
  private state: { look: Look; phase: number; t: number; seg: number; dir: number; wait: number; pos: THREE.Vector3; yaw: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(seed = 3) {
    let s = seed;
    this.rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  }

  add(p: PersonSpec) { this.specs.push(p); return this; }
  /** seat/route registrations, rendered by people.ts with real rigged characters */
  get list() { return this.specs; }
  get count() { return this.specs.length; }
  pick<T>(a: T[]) { return a[Math.floor(this.rnd() * a.length)]; }

  build(parent: THREE.Object3D) {
    const n = Math.max(1, this.specs.length);
    const mat = () => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
    const make = (geo: THREE.BufferGeometry, count = n, m: THREE.Material = mat()) => {
      const im = new THREE.InstancedMesh(geo, m, count);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      parent.add(im);
      return im;
    };
    this.parts = {
      torso: make(cap(0.155, 0.3)),
      pelvis: make(cap(0.13, 0.12)),
      head: make(new THREE.SphereGeometry(0.105, 16, 12)),
      hair: make(new THREE.SphereGeometry(0.11, 14, 10)),
      upper: make(cap(0.05, 0.2), n * 2),
      fore: make(cap(0.043, 0.19), n * 2),
      hand: make(new THREE.SphereGeometry(0.042, 8, 6), n * 2),
      thigh: make(cap(0.068, 0.3), n * 2),
      shin: make(cap(0.055, 0.32), n * 2),
      shoe: make(new THREE.BoxGeometry(0.1, 0.07, 0.24), n * 2),
      apron: make(new THREE.BoxGeometry(0.3, 0.5, 0.02)),
      cap: make(new THREE.CylinderGeometry(0.1, 0.085, 0.2, 12)),
      tray: make(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 18), n, new THREE.MeshStandardMaterial({ color: 0xb8b2a6, metalness: 0.8, roughness: 0.3 })),
      food: make(new THREE.SphereGeometry(0.07, 10, 6), n * 2),
      book: make(new THREE.BoxGeometry(0.22, 0.03, 0.16)),
      cup: make(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 10)),
    };
    this.specs.forEach((p, i) => {
      const look: Look = {
        skin: p.look?.skin ?? this.pick(SKIN),
        shirt: p.look?.shirt ?? this.pick(SHIRT),
        pants: p.look?.pants ?? this.pick(PANTS),
        hair: p.look?.hair ?? this.pick(HAIR),
        longHair: p.look?.longHair ?? this.rnd() < 0.45,
        apron: p.look?.apron,
        chefCap: p.look?.chefCap,
        sleeves: p.look?.sleeves ?? this.rnd() < 0.5,
      };
      const c = new THREE.Color();
      const col = (k: string, idx: number, hex: number) => this.parts[k].setColorAt(idx, c.setHex(hex));
      col('torso', i, look.shirt); col('pelvis', i, look.pants); col('head', i, look.skin); col('hair', i, look.hair);
      col('apron', i, look.apron ?? 0xffffff); col('cap', i, 0xf4f4f0); col('tray', i, 0xb8b2a6);
      col('book', i, this.pick([0x7a2b22, 0x1f3550, 0x2f4a33, 0x6b4a1e]));
      col('cup', i, 0xf2ede4);
      for (const s of [0, 1]) {
        col('upper', i * 2 + s, look.shirt); col('fore', i * 2 + s, look.sleeves ? look.shirt : look.skin);
        col('hand', i * 2 + s, look.skin); col('thigh', i * 2 + s, look.pants); col('shin', i * 2 + s, look.pants);
        col('shoe', i * 2 + s, 0x1b1714); col('food', i * 2 + s, this.pick([0xd9a441, 0xc0392b, 0xf1e3c6, 0x6aa84f]));
      }
      // walkers start somewhere along their route (not all bunched at the kitchen door)
      const last = (p.path?.length ?? 1) - 1;
      const seg0 = p.pose === 'walk' && last > 0 ? Math.floor(this.rnd() * last) : 0;
      const start = p.pose === 'walk' && p.path ? p.path[seg0].clone() : new THREE.Vector3(p.x, p.y, p.z);
      this.state.push({ look, phase: this.rnd() * 100, t: this.rnd() * 0.9, seg: seg0, dir: this.rnd() < 0.5 && seg0 > 0 ? -1 : 1, wait: this.rnd() * 2, pos: start, yaw: p.yaw });
    });
    Object.values(this.parts).forEach((im) => { if (im.instanceColor) im.instanceColor.needsUpdate = true; });
    this.update(0, 0);
  }

  // ---------- low-level writers ----------
  private hide(k: string, idx: number) {
    this.m.makeScale(0, 0, 0);
    this.parts[k].setMatrixAt(idx, this.m);
  }
  private place(k: string, idx: number, p: THREE.Vector3, yaw = 0, sx = 1, sy = 1, sz = 1, pitch = 0) {
    this.q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    this.m.compose(p, this.q, this.s.set(sx, sy, sz));
    this.parts[k].setMatrixAt(idx, this.m);
  }
  /** capsule between two points; base length of the geometry is `len` incl. caps */
  private seg(k: string, idx: number, a: THREE.Vector3, b: THREE.Vector3, baseLen: number) {
    const d = this.v.subVectors(b, a);
    const L = d.length();
    this.q.setFromUnitVectors(this.up, d.normalize());
    this.m.compose(a.clone().add(b).multiplyScalar(0.5), this.q, this.s.set(1, L / baseLen, 1));
    this.parts[k].setMatrixAt(idx, this.m);
  }

  update(time: number, dt: number) {
    if (!this.parts) return;
    const W = (x: number, y: number, z: number, root: THREE.Vector3, yaw: number) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return new THREE.Vector3(root.x + x * c + z * s, root.y + y, root.z - x * s + z * c);
    };
    this.specs.forEach((p, i) => {
      const st = this.state[i];
      const t = time + st.phase;
      // ---------- locomotion for walkers ----------
      let walking = false;
      if (p.pose === 'walk' && p.path && p.path.length > 1) {
        if (st.wait > 0) st.wait -= dt;
        else {
          const a = p.path[st.seg], b = p.path[st.seg + st.dir] ?? a;
          const segLen = a.distanceTo(b) || 0.001;
          st.t += (dt * 1.15) / segLen;
          if (st.t >= 1) {
            st.t = 0;
            st.seg += st.dir;
            const last = p.path.length - 1;
            if (st.seg >= last || st.seg <= 0) { st.dir *= -1; st.wait = p.pause ?? 3; st.seg = Math.min(Math.max(st.seg, 0), last); }
          }
          const a2 = p.path[st.seg], b2 = p.path[st.seg + st.dir] ?? a2;
          st.pos.lerpVectors(a2, b2, st.t);
          if (b2 !== a2) {
            const ty = Math.atan2(b2.x - a2.x, b2.z - a2.z);
            let dy = ty - st.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            st.yaw += dy * Math.min(1, dt * 8);
          }
          walking = st.wait <= 0;
        }
      }
      const root = p.pose === 'walk' ? st.pos : new THREE.Vector3(p.x, p.y, p.z);
      const yaw = p.pose === 'walk' ? st.yaw : p.yaw;
      const L = (x: number, y: number, z: number) => W(x, y, z, root, yaw);

      // ---------- pose parameters ----------
      const sit = p.pose === 'sit';
      const gait = walking ? Math.sin(t * 7.2) : 0;
      const pelvisY = sit ? 0.07 : 0.9 + Math.abs(gait) * 0.025;
      let lean = sit ? 0.12 : 0.03;
      let headPitch = 0, headYaw = 0;
      // arms: [forward angle, out angle, elbow bend] for right (0) and left (1)
      const arm: [number, number, number][] = [[0.15, 0.12, 0.15], [0.15, 0.12, 0.15]];
      let holdBook = false, holdCup = false, tray = false;
      switch (p.act) {
        case 'eat': {
          const k = Math.max(0, Math.sin(t * 1.6)) ** 2;              // fork to mouth every few seconds
          arm[0] = [0.75 + k * 0.35, 0.18, 0.45 + k * 1.45];
          arm[1] = [0.9, 0.3, 0.55];
          lean = 0.2 - k * 0.06;
          headPitch = 0.18 - k * 0.1;
          headYaw = Math.sin(t * 0.3) * 0.25;
          break;
        }
        case 'read': {
          holdBook = true;
          arm[0] = [0.85, 0.22, 1.05]; arm[1] = [0.85, 0.22, 1.05];
          headPitch = 0.42 + Math.sin(t * 0.5) * 0.04;
          break;
        }
        case 'chai': {
          const k = Math.max(0, Math.sin(t * 0.9)) ** 3;
          holdCup = true;
          arm[0] = [0.7 + k * 0.4, 0.2, 0.9 + k * 1.0];
          arm[1] = [0.6, 0.25, 0.5];
          headYaw = Math.sin(t * 0.25) * 0.45;
          break;
        }
        case 'talk': {
          const g = Math.sin(t * 2.1);
          arm[0] = [0.55 + Math.max(0, g) * 0.5, 0.25, 0.8 + Math.max(0, g) * 0.6];
          arm[1] = [0.45, 0.2, 0.4];
          headYaw = Math.sin(t * 0.6) * 0.6;
          headPitch = Math.sin(t * 1.3) * 0.06;
          break;
        }
        case 'type': {
          const f = Math.sin(t * 14) * 0.05;
          arm[0] = [0.75 + f, 0.15, 0.85]; arm[1] = [0.75 - f, 0.15, 0.85];
          headPitch = 0.12; lean = sit ? 0.16 : 0.05;
          break;
        }
        case 'stir': {
          const a = t * 3;
          arm[0] = [0.9 + Math.sin(a) * 0.15, 0.2 + Math.cos(a) * 0.12, 0.7];
          arm[1] = [0.6, 0.25, 0.9];
          headPitch = 0.35; lean = 0.1;
          break;
        }
        case 'chop': {
          const k = Math.abs(Math.sin(t * 6));
          arm[0] = [0.7 + k * 0.25, 0.15, 0.9 - k * 0.3];
          arm[1] = [0.8, 0.2, 1.0];
          headPitch = 0.4; lean = 0.12;
          break;
        }
        case 'serve': {
          tray = true;
          arm[1] = [1.25, 0.25, 1.35];                                   // left hand under the tray
          arm[0] = walking ? [0.12 - gait * 0.35, 0.1, 0.25] : [0.35, 0.15, 0.4];
          headYaw = walking ? 0 : Math.sin(t * 0.8) * 0.4;
          break;
        }
        default: {
          arm[0] = [0.1 + Math.sin(t * 0.7) * 0.05, 0.1, 0.2];
          arm[1] = [0.1 - Math.sin(t * 0.7) * 0.05, 0.1, 0.2];
          headYaw = Math.sin(t * 0.35) * 0.5;
          if (walking) { arm[0][0] = -gait * 0.4; arm[1][0] = gait * 0.4; }
        }
      }

      // ---------- skeleton (body-local, facing +z, left = +x) ----------
      const pel = new THREE.Vector3(0, pelvisY, 0);
      const tdir = new THREE.Vector3(0, Math.cos(lean), Math.sin(lean));
      const chest = pel.clone().addScaledVector(tdir, 0.46);
      const neck = pel.clone().addScaledVector(tdir, 0.55);
      const hdir = new THREE.Vector3(Math.sin(headYaw) * Math.sin(-headPitch + 1e-3) * 0, Math.cos(headPitch), Math.sin(headPitch + lean));
      const headC = neck.clone().addScaledVector(hdir.normalize(), 0.12);

      this.seg('torso', i, L(pel.x, pel.y + 0.05, pel.z), L(chest.x, chest.y - 0.02, chest.z), 0.61);
      this.place('pelvis', i, L(pel.x, pel.y, pel.z), yaw, 1, 1, 0.9, Math.PI / 2);
      this.place('head', i, L(headC.x, headC.y, headC.z), yaw + headYaw);
      const lh = this.state[i].look.longHair;
      const hairOff = L(headC.x - Math.sin(headYaw) * 0.0, headC.y + 0.03, headC.z - 0.025);
      this.place('hair', i, hairOff, yaw + headYaw, 1.02, lh ? 1.25 : 0.82, lh ? 1.08 : 1.0);
      if (st.look.chefCap) this.place('cap', i, L(headC.x, headC.y + 0.15, headC.z), yaw); else this.hide('cap', i);
      if (st.look.apron !== undefined) this.place('apron', i, L(0, pel.y + (sit ? 0.15 : -0.05), 0.15), yaw, 1, sit ? 0.6 : 1.4, 1); else this.hide('apron', i);

      const hands: THREE.Vector3[] = [];
      for (const s of [0, 1]) {
        const side = s === 0 ? -1 : 1;
        const [f, o, b] = arm[s];
        const sh = chest.clone().add(new THREE.Vector3(side * 0.19, -0.03, 0));
        const ud = new THREE.Vector3(side * Math.sin(o), -Math.cos(f) * Math.cos(o), Math.sin(f) * Math.cos(o)).normalize();
        const el = sh.clone().addScaledVector(ud, 0.27);
        const f2 = f + b;
        const fd = new THREE.Vector3(side * Math.sin(o) * 0.4, -Math.cos(f2), Math.sin(f2)).normalize();
        const ha = el.clone().addScaledVector(fd, 0.25);
        hands.push(ha);
        this.seg('upper', i * 2 + s, L(sh.x, sh.y, sh.z), L(el.x, el.y, el.z), 0.3);
        this.seg('fore', i * 2 + s, L(el.x, el.y, el.z), L(ha.x, ha.y, ha.z), 0.276);
        this.place('hand', i * 2 + s, L(ha.x, ha.y, ha.z));

        // legs
        const hip = pel.clone().add(new THREE.Vector3(side * 0.09, -0.02, 0));
        let tf: number, sf: number;
        if (sit) { tf = Math.PI / 2 - 0.05; sf = 0.12 + (s ? 0.05 : 0); }
        else if (walking) { const g = s ? gait : -gait; tf = g * 0.42; sf = tf - Math.max(0, -g) * 0.6 - 0.05; }
        else { tf = 0.02; sf = 0; }
        const td = new THREE.Vector3(side * 0.03, -Math.cos(tf), Math.sin(tf)).normalize();
        const kn = hip.clone().addScaledVector(td, 0.42);
        const sd = new THREE.Vector3(0, -Math.cos(sf), Math.sin(sf)).normalize();
        const ft = kn.clone().addScaledVector(sd, 0.42);
        if (sit) ft.y = Math.max(ft.y, -pelvisY - (p.y > 0 ? 0 : 0)); // feet stay above the floor plane under the seat
        this.seg('thigh', i * 2 + s, L(hip.x, hip.y, hip.z), L(kn.x, kn.y, kn.z), 0.436);
        this.seg('shin', i * 2 + s, L(kn.x, kn.y, kn.z), L(ft.x, ft.y, ft.z), 0.43);
        this.place('shoe', i * 2 + s, L(ft.x, ft.y - 0.02, ft.z + 0.05), yaw);
      }

      // ---------- held props ----------
      if (holdBook) {
        const m = hands[0].clone().add(hands[1]).multiplyScalar(0.5);
        this.place('book', i, L(m.x, m.y + 0.04, m.z), yaw, 1, 1, 1, -0.9);
      } else this.hide('book', i);
      if (holdCup) this.place('cup', i, L(hands[0].x, hands[0].y + 0.05, hands[0].z), yaw); else this.hide('cup', i);
      if (tray) {
        const tp = L(hands[1].x - 0.08, hands[1].y + 0.05, hands[1].z + 0.05);
        this.place('tray', i, tp, yaw);
        this.place('food', i * 2, tp.clone().add(new THREE.Vector3(0.07, 0.05, 0)), yaw, 1, 0.6, 1);
        this.place('food', i * 2 + 1, tp.clone().add(new THREE.Vector3(-0.07, 0.05, 0.04)), yaw, 1, 0.6, 1);
      } else {
        this.hide('tray', i);
        this.hide('food', i * 2);
        this.hide('food', i * 2 + 1);
      }
    });
    Object.values(this.parts).forEach((im) => (im.instanceMatrix.needsUpdate = true));
  }
}
