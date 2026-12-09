// First-person weapon poses and swing timelines, in camera space.
import * as THREE from 'three';

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

// pose from a hand position, blade direction and cutting-edge direction
export function pose(p, d, e) {
  _y.fromArray(d).normalize();
  _x.fromArray(e);
  _x.addScaledVector(_y, -_x.dot(_y));
  if (_x.lengthSq() < 1e-5) _x.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _x.normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  return { p: new THREE.Vector3().fromArray(p), q: new THREE.Quaternion().setFromRotationMatrix(_m) };
}

export const IDLE = pose([0.29, -0.3, -0.56], [-0.2, 0.86, -0.47], [-0.62, -0.05, -0.78]);
export const IDLE_POLE = pose([0.27, -0.36, -0.5], [-0.17, 0.76, -0.63], [-0.7, -0.1, -0.7]);

const mirror = (k) => [k[0], [-k[1][0] * 0.85 + 0.04, k[1][1], k[1][2]], [-k[2][0], k[2][1], k[2][2]], [-k[3][0], k[3][1], k[3][2]]];

const SLASH_R = [
  [0.22, [0.46, -0.15, -0.5], [0.8, 0.55, -0.15], [-0.35, 0.3, -0.88]],
  [0.44, [0.1, -0.19, -0.68], [0.05, 0.24, -0.97], [-0.95, -0.28, -0.1]],
  [0.62, [-0.27, -0.3, -0.56], [-0.88, -0.08, -0.47], [-0.45, -0.35, 0.82]],
  [0.76, [-0.31, -0.34, -0.52], [-0.93, -0.25, -0.26], [-0.2, -0.4, 0.9]],
];
const CHOP_R = [
  [0.28, [0.4, -0.03, -0.48], [0.45, 0.85, 0.28], [-0.3, 0.4, -0.86]],
  [0.48, [0.1, -0.18, -0.68], [-0.2, 0.36, -0.91], [-0.45, -0.85, -0.27]],
  [0.64, [-0.14, -0.38, -0.56], [-0.62, -0.5, -0.6], [-0.2, -0.82, 0.55]],
  [0.78, [-0.16, -0.4, -0.54], [-0.66, -0.56, -0.5], [-0.2, -0.7, 0.68]],
];
const SWEEP_R = [
  [0.3, [0.52, -0.24, -0.45], [0.97, 0.12, 0.2], [0.2, 0, -0.98]],
  [0.48, [0.12, -0.24, -0.7], [0.15, 0.06, -0.99], [-0.99, 0, -0.15]],
  [0.64, [-0.3, -0.26, -0.58], [-0.95, 0.06, -0.3], [-0.3, 0, 0.95]],
  [0.78, [-0.36, -0.3, -0.5], [-0.97, 0.05, 0.24], [0.25, 0, 0.97]],
];

// roll: tilt of the slash arc around the view axis. mirror: sweeps left to right.
export const MOVES = {
  slashR: { dur: 0.46, hit: 0.44, mul: 1.0, arc: 2.3, keys: SLASH_R, roll: 0.2, flip: false },
  slashL: { dur: 0.46, hit: 0.44, mul: 1.0, arc: 2.3, keys: SLASH_R.map(mirror), roll: -0.2, flip: true },
  chopR: { dur: 0.56, hit: 0.48, mul: 1.12, arc: 1.7, keys: CHOP_R, roll: 0.75, flip: false },
  chopL: { dur: 0.56, hit: 0.48, mul: 1.12, arc: 1.7, keys: CHOP_R.map(mirror), roll: -0.75, flip: true },
  sweepR: { dur: 0.62, hit: 0.48, mul: 1.15, arc: 3.0, keys: SWEEP_R, roll: 0.05, flip: false },
  sweepL: { dur: 0.62, hit: 0.48, mul: 1.15, arc: 3.0, keys: SWEEP_R.map(mirror), roll: -0.05, flip: true },
  overhead: { dur: 0.66, hit: 0.52, mul: 1.45, arc: 1.2, roll: 1.57, flip: false, slam: true, keys: [
    [0.32, [0.13, 0.0, -0.46], [0.1, 0.72, 0.69], [0, 0.69, -0.72]],
    [0.5, [0.07, -0.14, -0.68], [-0.04, 0.42, -0.91], [0, -0.91, -0.42]],
    [0.66, [0.05, -0.36, -0.6], [-0.08, -0.46, -0.88], [0, -0.88, 0.46]],
    [0.8, [0.05, -0.38, -0.59], [-0.09, -0.52, -0.85], [0, -0.85, 0.52]],
  ] },
  rising: { dur: 0.5, hit: 0.46, mul: 1.12, arc: 1.9, roll: 0.7, flip: true, keys: [
    [0.26, [-0.2, -0.42, -0.54], [-0.8, -0.5, -0.32], [0.3, 0.2, -0.93]],
    [0.46, [0.1, -0.26, -0.68], [-0.1, 0.2, -0.97], [0.6, 0.8, 0.1]],
    [0.66, [0.34, -0.07, -0.52], [0.45, 0.88, -0.15], [0.4, 0.1, 0.9]],
    [0.78, [0.36, -0.05, -0.5], [0.5, 0.86, 0.05], [0.4, 0, 0.9]],
  ] },
  spin: { dur: 0.66, hit: 0.45, mul: 1.3, arc: 6.3, roll: 0, flip: false, keys: [
    [0.18, [0.48, -0.22, -0.48], [0.98, 0.06, 0.2], [0.2, 0, -0.98]],
    [0.34, [0.05, -0.22, -0.72], [0, 0.06, -1], [-1, 0, 0]],
    [0.5, [-0.36, -0.24, -0.5], [-0.98, 0.06, 0.1], [-0.1, 0, 0.98]],
    [0.7, [0.1, -0.1, -0.45], [0.1, 0.8, 0.6], [1, 0, 0]],
    [0.82, [0.34, -0.2, -0.52], [0.5, 0.82, -0.2], [0, 0, -1]],
  ] },
  stab: { dur: 0.36, hit: 0.46, mul: 0.92, arc: 0.7, thrust: true, keys: [
    [0.24, [0.32, -0.25, -0.38], [-0.16, 0.11, -0.98], [0, -1, -0.1]],
    [0.46, [0.1, -0.18, -0.95], [-0.07, 0.07, -0.995], [0, -1, -0.07]],
    [0.64, [0.13, -0.2, -0.88], [-0.08, 0.08, -0.99], [0, -1, -0.07]],
  ] },
};

export const CHARGE = {
  default: pose([0.4, -0.1, -0.5], [0.42, 0.72, 0.55], [-0.5, 0.6, -0.6]),
  slam: pose([0.16, 0.02, -0.5], [0.12, 0.78, 0.62], [0, 0.62, -0.78]),
  leap: pose([0.16, 0.02, -0.5], [0.12, 0.78, 0.62], [0, 0.62, -0.78]),
  spin: pose([0.5, -0.24, -0.45], [0.96, 0.1, 0.26], [0.26, 0, -0.96]),
  iai: pose([-0.24, -0.38, -0.5], [-0.82, -0.08, 0.57], [0, 1, 0.14]),
  flurry: pose([0.32, -0.24, -0.34], [-0.17, 0.12, -0.98], [0, -1, -0.12]),
  javelin: pose([0.4, -0.06, -0.38], [-0.1, 0.14, -0.99], [0, -1, -0.14]),
  blink: pose([-0.05, -0.28, -0.52], [-0.88, 0.2, -0.43], [0, -1, 0]),
};

// sample a list of {t, p, q} keys
export function samplePose(keys, t, outP, outQ) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  let u = Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-4, b.t - a.t)));
  if (b.t >= 0.999 || a.t <= 0) u = u * u * (3 - 2 * u);
  outP.lerpVectors(a.p, b.p, u);
  outQ.slerpQuaternions(a.q, b.q, u);
}

export function timeline(from, keys, to) {
  return [{ t: 0, p: from.p.clone(), q: from.q.clone() }, ...keys.map((k) => ({ t: k[0], ...pose(k[1], k[2], k[3]) })), { t: 1, p: to.p, q: to.q }];
}
