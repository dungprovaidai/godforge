// First-person gloved hands, forearms, the forge hammer and tongs.
import * as THREE from 'three';
import { toon, glow, mesh, extrude, starShape, outlineAll, box } from '../core/toon.js';
import { leatherWrap } from '../core/textures.js';
import { clamp, ease, lerp, damp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

let M = null;
function mats() {
  if (M) return M;
  const wrap = leatherWrap('#8c2732');
  wrap.repeat.set(2, 6);
  M = {
    skin: toon(0xd9996f, { rim: 0.25, rimColor: 0xffc090 }),
    glove: toon(0x4a3440, { rim: 0.45, rimColor: 0xffb080 }),
    leather: toon(0x7a4a32, { rim: 0.45, rimColor: 0xffc890 }),
    gold: toon(0xedb348, { rim: 0.6, rimColor: 0xfff0c0 }),
    cloth: toon(0xa32c38, { rim: 0.4 }),
    sleeve: toon(0x5a2436, { rim: 0.3, rimColor: 0xff9060 }),
    iron: toon(0x6a6480, { rim: 0.55, rimColor: 0xc0c8ff }),
    head: toon(0x8a6a62, { rim: 0.5, rimColor: 0xffb060 }),
    headDark: toon(0x5e4650, { rim: 0.4, rimColor: 0xffb060 }),
    wrap: toon(0xffffff, { map: wrap }),
  };
  return M;
}

// A fist closed around a handle that runs along local +Y through the origin.
// `side` = +1 right hand, -1 left hand. The wrist leaves toward local +Z.
function buildFist(side) {
  const m = mats();
  const g = new THREE.Group();
  const capsule = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), mat);
  const seg = (a, b, r, mat) => {
    const d = b.clone().sub(a);
    const c = capsule(r, d.length(), mat);
    c.position.copy(a).addScaledVector(d, 0.5);
    c.quaternion.setFromUnitVectors(UP, d.normalize());
    g.add(c);
    return c;
  };
  // palm
  const palm = mesh(new THREE.SphereGeometry(0.05, 12, 10), m.glove, side * 0.026, 0, 0.03, g);
  palm.scale.set(0.8, 1.15, 0.95);
  for (let i = 0; i < 4; i++) {
    const y = 0.043 - i * 0.029;
    const r = 0.0155 - (i === 3 ? 0.002 : 0);
    const k0 = V(side * 0.043, y, 0.0), k1 = V(side * 0.014, y, -0.043), k2 = V(-side * 0.033, y, -0.022);
    seg(k0, k1, r, m.glove);
    seg(k1, k2, r * 0.93, m.skin);
    mesh(new THREE.SphereGeometry(r * 1.08, 8, 6), m.glove, k0.x, k0.y, k0.z, g);
  }
  seg(V(side * 0.022, 0.032, 0.05), V(-side * 0.032, 0.052, 0.025), 0.018, m.glove);
  seg(V(-side * 0.032, 0.052, 0.025), V(-side * 0.038, 0.055, -0.018), 0.015, m.skin);
  const stud = mesh(new THREE.OctahedronGeometry(0.014), m.gold, side * 0.07, 0.002, 0.026, g);
  stud.scale.set(0.5, 1.4, 1);
  outlineAll(g, 2.1);
  g.userData.wrist = V(side * 0.03, -0.004, 0.078);
  return g;
}

function buildForearm() {
  const m = mats();
  const g = new THREE.Group(); // origin at the wrist, extends along +Y toward the elbow
  mesh(new THREE.CylinderGeometry(0.05, 0.037, 0.12, 12), m.skin, 0, 0.055, 0, g);
  mesh(new THREE.CylinderGeometry(0.067, 0.047, 0.23, 12), m.leather, 0, 0.2, 0, g);
  for (const [y, r] of [[0.1, 0.05], [0.2, 0.06], [0.305, 0.069]]) mesh(new THREE.TorusGeometry(r, 0.0085, 6, 20).rotateX(Math.PI / 2), m.gold, 0, y, 0, g);
  mesh(box(0.03, 0.045, 0.018, 1), m.gold, 0, 0.2, 0.064, g);
  mesh(extrude(starShape(0.03, 0.25, 4), 0.008, 0.002), m.gold, 0, 0.255, 0.067, g);
  mesh(new THREE.CylinderGeometry(0.082, 0.066, 0.09, 12), m.cloth, 0, 0.355, 0, g);
  mesh(new THREE.CylinderGeometry(0.074, 0.086, 0.55, 12), m.sleeve, 0, 0.66, 0, g);
  mesh(new THREE.TorusGeometry(0.084, 0.012, 6, 20).rotateX(Math.PI / 2), m.gold, 0, 0.405, 0, g);
  outlineAll(g, 2.1);
  return g;
}

// Roll a fist about its handle so the wrist faces the elbow.
const _z = new THREE.Vector3();
export function orientFist(handle, wanted) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, handle);
  const w = wanted.clone().addScaledVector(handle, -wanted.dot(handle)).normalize();
  const z = _z.set(0, 0, 1).applyQuaternion(q);
  const ang = Math.atan2(z.clone().cross(w).dot(handle), z.dot(w));
  return new THREE.Quaternion().setFromAxisAngle(handle, ang).multiply(q);
}

export class Arm {
  constructor(parent, side) {
    this.fist = buildFist(side);
    this.forearm = buildForearm();
    parent.add(this.fist, this.forearm);
    this.tmp = V(0, 0, 0);
    this.tmp2 = V(0, 0, 0);
  }
  // place the fist at a handle pose and stretch the forearm toward the elbow
  pose(handPos, handQuat, elbow) {
    this.fist.position.copy(handPos);
    this.fist.quaternion.copy(handQuat);
    const wrist = this.tmp.copy(this.fist.userData.wrist).applyQuaternion(handQuat).add(handPos);
    this.forearm.position.copy(wrist);
    const d = this.tmp2.copy(elbow).sub(wrist).normalize();
    this.forearm.quaternion.setFromUnitVectors(UP, d);
  }
  set visible(v) { this.fist.visible = v; this.forearm.visible = v; }
}

export const HAMMER_LEN = 0.46;

export function buildHammer() {
  const m = mats();
  const g = new THREE.Group(); // grip at origin, head at +Y; striking face is -Z
  mesh(new THREE.CylinderGeometry(0.025, 0.028, HAMMER_LEN + 0.12, 10), m.wrap, 0, HAMMER_LEN / 2 - 0.05, 0, g);
  for (const y of [-0.11, 0.15, HAMMER_LEN - 0.09]) mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 10), m.gold, 0, y, 0, g);
  mesh(new THREE.SphereGeometry(0.036, 10, 8), m.gold, 0, -0.14, 0, g);
  const head = new THREE.Group();
  head.position.y = HAMMER_LEN;
  g.add(head);
  const oct = new THREE.CylinderGeometry(0.085, 0.085, 0.2, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).toNonIndexed();
  oct.computeVertexNormals();
  mesh(oct, m.head, 0, 0, 0, head);
  for (const z of [-0.094, 0.094]) {
    const cap = new THREE.CylinderGeometry(0.094, 0.094, 0.034, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).toNonIndexed();
    cap.computeVertexNormals();
    mesh(cap, m.headDark, 0, 0, z, head);
  }
  for (const z of [-0.062, 0.062]) mesh(new THREE.TorusGeometry(0.087, 0.009, 5, 8).rotateZ(Math.PI / 8), m.gold, 0, 0, z, head);
  const runes = [];
  for (const side of [-1, 1]) {
    const star = mesh(extrude(starShape(0.056, 0.22, 4), 0.01, 0.003), glow(0xffb028, 2.2), side * 0.083, 0, 0, head);
    star.rotation.y = Math.PI / 2;
    star.userData.noOutline = true;
    runes.push(star);
  }
  mesh(box(0.08, 0.03, 0.075, 1), m.gold, 0, 0.088, 0, head);
  outlineAll(g, 2.2);
  g.userData.runes = runes;
  return g;
}

export function buildTongs() {
  const m = mats();
  const g = new THREE.Group(); // grip at origin, jaws at +Y (length TONG_LEN)
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    g.add(arm);
    const curve = new THREE.CatmullRomCurve3([V(s * 0.03, -0.12, 0), V(s * 0.034, 0.12, 0), V(s * 0.006, 0.38, 0), V(-s * 0.012, 0.44, 0), V(s * 0.016, 0.5, 0), V(s * 0.012, 0.56, 0)]);
    mesh(new THREE.TubeGeometry(curve, 30, 0.0105, 7), m.iron, 0, 0, s * 0.006, arm);
    mesh(box(0.016, 0.07, 0.035, 1), m.iron, s * 0.013, 0.555, 0, arm);
    mesh(new THREE.SphereGeometry(0.016, 8, 6), m.iron, s * 0.03, -0.12, 0, arm);
  }
  mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 8).rotateX(Math.PI / 2), m.gold, 0, 0.41, 0, g);
  outlineAll(g, 1.8);
  return g;
}
export const TONG_LEN = 0.56;

// Hammer + tongs + both arms, positioned in world space every frame.
export class Smith {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.right = new Arm(this.root, 1);
    this.left = new Arm(this.root, -1);
    this.hammer = buildHammer();
    this.tongs = buildTongs();
    this.root.add(this.hammer, this.tongs);
    this.showHammer = false;
    this.showTongs = false;
    this.target = V(0, 1.03, 0);
    this.cur = V(0, 1.03, 0);
    this.swing = null; // {t, phase, power, onImpact}
    this.charge = 0;
    this.charging = false;
    this.tongTip = V(0.5, 1.03, 0);
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.idle = 0;
  }

  get busy() { return !!this.swing && !this.swing.landed; }

  strike(power, onImpact) {
    if (this.busy) return false;
    const from = this.swing ? this.theta : this.restAngle();
    this.swing = { t: 0, power, onImpact, landed: false, from };
    this.charging = false;
    return true;
  }

  restAngle() { return this.charging ? 0.75 + this.charge * 0.62 : 0.52; }

  update(dt, camera) {
    this.idle += dt;
    this.hammer.visible = this.right.fist.visible = this.right.forearm.visible = this.showHammer;
    this.tongs.visible = this.showTongs;
    this.left.visible = this.showTongs;
    const camRight = V(1, 0, 0).applyQuaternion(camera.quaternion);
    const camDown = V(0, -1, 0).applyQuaternion(camera.quaternion);
    const camFwd = V(0, 0, -1).applyQuaternion(camera.quaternion);
    const camPos = camera.position;

    if (this.showHammer) {
      if (!this.swing) this.cur.lerp(this.target, 1 - Math.exp(-18 * dt));
      let theta = this.restAngle() + Math.sin(this.idle * 2.1) * 0.025;
      let squash = 0, lift = theta * 0.09;
      const s = this.swing;
      if (s) {
        s.t += dt;
        const wind = 0.07, slam = 0.075, hold = 0.06, back = 0.2;
        const peak = 0.95 + 0.55 * clamp(s.power - 0.7, 0, 1);
        if (s.t < wind) theta = lerp(s.from, peak, ease.outQuad(s.t / wind));
        else if (s.t < wind + slam) theta = lerp(peak, 0, ease.inCubic((s.t - wind) / slam));
        else {
          if (!s.landed) { s.landed = true; s.onImpact?.(); }
          const a = s.t - wind - slam;
          if (a < hold) { theta = 0; squash = 1 - a / hold; }
          else theta = lerp(0, this.restAngle(), ease.outBack(clamp((a - hold) / back)));
          if (a >= hold + back) this.swing = null;
        }
        lift = theta * 0.09;
      }
      this.theta = theta;
      // handle direction: from the grip (lower right, near) to the head at the target
      const h = V(0, 0, 0).addScaledVector(camRight, -0.86).addScaledVector(camFwd, 0.5);
      h.y = -0.1;
      h.normalize();
      const down = V(0, -1, 0);
      const f = down.addScaledVector(h, -down.dot(h)).normalize();
      const z = f.clone().negate();
      const x = V(0, 0, 0).crossVectors(h, z).normalize();
      this.m.makeBasis(x, h, z);
      const qImpact = new THREE.Quaternion().setFromRotationMatrix(this.m);
      const q = new THREE.Quaternion().setFromAxisAngle(x, theta).multiply(qImpact);
      const headAtImpact = this.cur.clone();
      headAtImpact.y += 0.105;
      const grip = headAtImpact.addScaledVector(h, -HAMMER_LEN);
      grip.y += lift;
      grip.addScaledVector(camRight, theta * 0.04);
      this.hammer.position.copy(grip);
      this.hammer.quaternion.copy(q);
      this.hammer.scale.set(1 + squash * 0.08, 1, 1 - squash * 0.12);
      const elbow = camPos.clone().addScaledVector(camRight, 0.62).addScaledVector(camDown, 0.55).addScaledVector(camFwd, 0.38);
      const axis = V(0, 1, 0).applyQuaternion(q);
      this.right.pose(grip, orientFist(axis, elbow.clone().sub(grip)), elbow);
    } else {
      this.swing = null;
    }

    if (this.showTongs) {
      const dir = V(0, 0, 0).addScaledVector(camRight, 0.82).addScaledVector(camFwd, 0.22);
      dir.y = -0.1;
      if (this.tongDir) dir.copy(this.tongDir);
      dir.normalize();
      const grip = this.tongTip.clone().addScaledVector(dir, -TONG_LEN);
      const side = dir.dot(camRight) > 0 ? -1 : 1;
      this.tongs.position.copy(grip);
      this.tongs.quaternion.setFromUnitVectors(UP, dir);
      const elbow = camPos.clone().addScaledVector(camRight, side * 0.68).addScaledVector(camDown, 0.62).addScaledVector(camFwd, 0.34);
      const hq = orientFist(dir, elbow.clone().sub(grip));
      this.left.pose(grip, hq, elbow);
    }
  }
}
