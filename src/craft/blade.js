// The deformable billet: 32 cross-sections that conserve volume under the hammer.
import * as THREE from 'three';
import { clamp, lerp, smooth, avg } from '../core/util.js';
import { gradientMap, outlineMaterial } from '../core/toon.js';
import { PATTERNS } from '../data/content.js';

export const N = 32;
const L0 = 0.85, W0 = 0.065, T0 = 0.086;
const LMAX = 2.05, TMIN = 0.014, TMAX = 0.15, WMIN = 0.012, WMAX = 0.24;

export function plasticity(T, mat) {
  if (T < mat.lo - 240) return 0.03;
  if (T < mat.lo) return lerp(0.03, 0.85, smooth(mat.lo - 240, mat.lo, T));
  if (T <= mat.hi) return lerp(0.92, 1.15, (T - mat.lo) / (mat.hi - mat.lo));
  return 1.2;
}

export class BladeModel {
  constructor(data) {
    this.seg = new Array(N - 1).fill(L0 / (N - 1));
    this.wa = new Array(N).fill(W0);
    this.wb = new Array(N).fill(W0);
    this.th = new Array(N).fill(T0);
    this.c = new Array(N).fill(0);
    this.temp = new Array(N).fill(20);
    this.stress = new Array(N).fill(0);
    this.cracks = [];
    if (data) {
      for (const k of ['seg', 'wa', 'wb', 'th', 'c']) if (data[k]) this[k] = data[k].slice();
      this.cracks = (data.cracks || []).map((x) => ({ ...x }));
    }
  }

  serialize() {
    const r = (a) => a.map((v) => Math.round(v * 1e4) / 1e4);
    return { seg: r(this.seg), wa: r(this.wa), wb: r(this.wb), th: r(this.th), c: r(this.c), cracks: this.cracks };
  }

  ys() {
    const y = [0];
    for (let i = 0; i < N - 1; i++) y.push(y[i] + this.seg[i]);
    return y;
  }
  get length() { return this.seg.reduce((a, b) => a + b, 0); }
  avgTemp() { return avg(this.temp); }
  workTemp() { return avg(this.temp.slice(3)); }
  maxTemp() { return Math.max(...this.temp); }

  // value of an array at arc position y
  sample(arr, y, ys = this.ys()) {
    if (y <= 0) return arr[0];
    for (let i = 1; i < N; i++) {
      if (y <= ys[i]) return lerp(arr[i - 1], arr[i], (y - ys[i - 1]) / (ys[i] - ys[i - 1] || 1));
    }
    return arr[N - 1];
  }

  indexAt(y) {
    const ys = this.ys();
    let best = 0;
    for (let i = 1; i < N; i++) if (Math.abs(ys[i] - y) < Math.abs(ys[best] - y)) best = i;
    return best;
  }

  /**
   * y: arc position of the blow, v: lateral offset from the centre line (+ = front edge).
   * mode: draw | spread | narrow | upset | bend
   */
  strike(y, v, mode, power, mat) {
    const ys = this.ys();
    const hit = this.indexAt(clamp(y, 0, ys[N - 1]));
    const T = this.temp[hit];
    const f = plasticity(T, mat);
    const sigma = { draw: 0.072, spread: 0.065, narrow: 0.066, upset: 0.07, bend: 0.1 }[mode];
    const k = ys.map((yy) => Math.exp(-((yy - y) ** 2) / (2 * sigma * sigma)));
    const soft = mat.soft * f;
    const base = 0.2 * power * soft;
    const side = v >= 0 ? 1 : -1;
    const off = clamp(Math.abs(v) / 0.07); // 0 = centre blow, 1 = edge blow
    const L = this.length;
    const near = side > 0 ? this.wa : this.wb;
    const far = side > 0 ? this.wb : this.wa;

    if (mode === 'bend') {
      const amt = 0.11 * power * soft;
      for (let i = 0; i < N; i++) {
        const d = ys[i] - y + 0.05;
        if (d > 0) this.c[i] = clamp(this.c[i] - side * amt * (d * d) / (d + 0.12), -0.5, 0.5);
      }
    } else {
      const r = new Array(N);
      for (let i = 0; i < N; i++) {
        let ri = base * k[i];
        if (mode === 'draw' || mode === 'spread') ri *= smooth(TMIN, TMIN + 0.022, this.th[i]);
        if (mode === 'narrow') ri *= smooth(TMAX, TMAX - 0.03, this.th[i]);
        r[i] = ri;
      }
      for (let i = 0; i < N; i++) {
        const q = r[i];
        if (q < 1e-4) continue;
        if (mode === 'draw') {
          this.th[i] *= 1 - q;
          this.wa[i] *= 1 + q * 0.22; this.wb[i] *= 1 + q * 0.22;
        } else if (mode === 'spread') {
          this.th[i] *= 1 - q;
          near[i] *= 1 + q * (1 + 0.85 * off);
          far[i] *= 1 + q * (1 - 0.8 * off);
        } else if (mode === 'narrow') {
          const nq = q * (1 + 0.6 * off), fq = q * (1 - 0.75 * off);
          const before = near[i] + far[i];
          near[i] = Math.max(WMIN, near[i] * (1 - nq * 1.25));
          far[i] = Math.max(WMIN, far[i] * (1 - fq * 1.25));
          const lost = 1 - (near[i] + far[i]) / before;
          this.th[i] *= 1 + lost * 0.45;
        } else if (mode === 'upset') {
          this.th[i] *= 1 + q * 0.55 * smooth(TMAX, TMAX - 0.03, this.th[i]);
          this.wa[i] *= 1 + q * 0.62; this.wb[i] *= 1 + q * 0.62;
        }
        this.th[i] = clamp(this.th[i], TMIN, TMAX);
        this.wa[i] = clamp(this.wa[i], WMIN, WMAX);
        this.wb[i] = clamp(this.wb[i], WMIN, WMAX);
      }
      for (let i = 0; i < N - 1; i++) {
        const q = (r[i] + r[i + 1]) / 2;
        if (mode === 'draw' && L < LMAX) this.seg[i] *= 1 + q * 0.82;
        else if (mode === 'narrow' && L < LMAX) this.seg[i] *= 1 + q * 0.22;
        else if (mode === 'upset') this.seg[i] *= 1 - q * 0.8;
        this.seg[i] = clamp(this.seg[i], 0.009, 0.09);
      }
      // light smoothing keeps the profile organic
      for (const a of [this.wa, this.wb, this.th]) {
        const copy = a.slice();
        for (let i = 1; i < N - 1; i++) {
          if (k[i] < 0.06) continue;
          a[i] = lerp(copy[i], (copy[i - 1] + 2 * copy[i] + copy[i + 1]) / 4, 0.3 * k[i]);
        }
      }
    }

    let cracked = false;
    if (f < 0.3) {
      this.stress[hit] += (0.3 - f) * (0.6 + mat.brittle * 3) * power;
      if (this.stress[hit] > 1.0 && this.cracks.length < 8) {
        this.stress[hit] = 0;
        this.cracks.push({ i: hit, s: side, r: Math.random() });
        cracked = true;
      }
    }
    // hammering sheds a little heat
    for (let i = 0; i < N; i++) this.temp[i] = Math.max(20, this.temp[i] - 4.5 * k[i] * power);
    return { f, hit, temp: T, cracked, cold: f < 0.45, burned: T > mat.melt - 40 };
  }

  // Newton cooling plus conduction along the bar.
  thermal(dt, mat, { ambient = 20, rate = 1 } = {}) {
    const t = this.temp;
    const prev = t.slice();
    for (let i = 0; i < N; i++) {
      const l = prev[Math.max(0, i - 1)], r = prev[Math.min(N - 1, i + 1)];
      t[i] += (l + r - 2 * prev[i]) * Math.min(0.45, 1.5 * dt);
      const thin = clamp(0.06 / (this.th[i] + 0.02), 0.6, 1.5);
      const k = 0.017 * mat.cool * thin * rate;
      t[i] = ambient + (t[i] - ambient) * Math.exp(-k * dt);
    }
  }

  // the section furthest from the blueprint
  worst(id) {
    const p = PATTERNS[id];
    const ys = this.ys();
    const L = ys[N - 1];
    let worst = 0, we = -1;
    for (let i = 0; i < N; i++) {
      const u = ys[i] / L;
      const e = Math.abs(this.wa[i] - p.a(u)) + Math.abs(this.wb[i] - p.b(u)) + Math.abs(this.th[i] - p.t(u)) * 1.5 + Math.abs(this.c[i] - p.c(u)) * 0.5 + Math.random() * 0.012;
      if (e > we) { we = e; worst = i; }
    }
    return worst;
  }

  // one apprentice blow: nudge the region around `worst` toward the blueprint
  assist(id, worst = this.worst(id)) {
    const p = PATTERNS[id];
    const ys = this.ys();
    const L = ys[N - 1];
    const hitY = ys[worst], side = this.wa[worst] - p.a(hitY / L) > 0 ? 0.03 : -0.03;
    for (let i = 0; i < N; i++) {
      const u = ys[i] / L;
      const k = 0.16 + 0.6 * Math.exp(-((ys[i] - hitY) ** 2) / (2 * 0.14 ** 2));
      this.wa[i] = lerp(this.wa[i], p.a(u), k * 0.55);
      this.wb[i] = lerp(this.wb[i], p.b(u), k * 0.55);
      this.th[i] = lerp(this.th[i], p.t(u), k * 0.5);
      this.c[i] = lerp(this.c[i], p.c(u), k * 0.5);
      this.temp[i] = Math.max(20, this.temp[i] - 3);
    }
    const scale = lerp(1, p.L / L, 0.2);
    for (let i = 0; i < N - 1; i++) this.seg[i] = lerp(this.seg[i] * scale, (L * scale) / (N - 1), 0.12);
    return { i: worst, side };
  }

  match(id) {
    const p = PATTERNS[id];
    const ys = this.ys(), L = ys[N - 1];
    let err = 0, norm = 0, tErr = 0, tNorm = 0, cErr = 0;
    for (let k = 0; k <= 24; k++) {
      const u = k / 24, y = u * L;
      const a = this.sample(this.wa, y, ys), b = this.sample(this.wb, y, ys);
      err += Math.abs(a - p.a(u)) + Math.abs(b - p.b(u));
      norm += p.a(u) + p.b(u);
      tErr += Math.abs(this.sample(this.th, y, ys) - p.t(u));
      tNorm += p.t(u);
      cErr += Math.abs(this.sample(this.c, y, ys) - this.c[0] - p.c(u));
    }
    const score = 1 - (err / norm) * 1.15 - (Math.abs(L - p.L) / p.L) * 0.9 - (tErr / tNorm) * 0.22 - (cErr / 25) * 2.2;
    return clamp(score);
  }

  analyze() {
    const ys = this.ys(), L = ys[N - 1];
    const samp = (arr, u) => this.sample(arr, u * L, ys);
    const W = (u) => samp(this.wa, u) + samp(this.wb, u);
    const range = (a, b, fn, n = 12) => { const out = []; for (let i = 0; i <= n; i++) out.push(fn(lerp(a, b, i / n))); return out; };
    const baseW = avg(range(0.05, 0.5, W));
    const headList = range(0.62, 0.97, W, 16);
    const headW = avg(headList.slice().sort((a, b) => b - a).slice(0, 5));
    const headT = avg(range(0.68, 0.94, (u) => samp(this.th, u)));
    const meanW = avg(range(0.02, 0.86, W, 24));
    const avgT = avg(range(0.05, 0.92, (u) => samp(this.th, u), 24));
    const headA = avg(range(0.65, 0.92, (u) => samp(this.wa, u)));
    const headB = avg(range(0.65, 0.92, (u) => samp(this.wb, u)));
    const asym = Math.abs(headA - headB) / (headA + headB);
    let curve = 0;
    for (let i = 0; i < N; i++) curve = Math.max(curve, Math.abs(this.c[i] - this.c[0]));
    curve /= L;
    let rough = 0;
    for (let i = 1; i < N - 1; i++) {
      rough += Math.abs(this.wa[i - 1] + this.wa[i + 1] - 2 * this.wa[i]);
      rough += Math.abs(this.wb[i - 1] + this.wb[i + 1] - 2 * this.wb[i]);
      rough += Math.abs(this.th[i - 1] + this.th[i + 1] - 2 * this.th[i]) * 1.4;
    }
    const evenness = clamp(1 - (rough - 0.06) * 2.6);
    let volume = 0;
    for (let i = 0; i < N - 1; i++) volume += this.seg[i] * (this.wa[i] + this.wb[i]) * this.th[i];

    const ratio = headW / Math.max(0.001, baseW);
    let cls;
    const thickHead = headT >= 0.062 && headW >= 0.15 && ratio > 1.3;
    if (thickHead) cls = 'hammer';
    else if (ratio >= 1.42 && headW >= 0.15) {
      if (asym > 0.2) cls = L >= 1.42 ? 'glaive' : 'axe';
      else cls = L >= 1.12 ? 'spear' : 'axe';
    } else if (avgT > 0.066) cls = 'club';
    else if (curve > 0.055) cls = L >= 1.15 && meanW < 0.158 ? 'katana' : 'scimitar';
    else if (L >= 1.42 && meanW >= 0.19) cls = 'greatsword';
    else if (meanW >= 0.205) cls = 'cleaver';
    else if (L < 1.08) cls = 'dagger';
    else if (meanW < 0.092) cls = 'rapier';
    else cls = 'longsword';

    const sharp = clamp((0.07 - avgT) / 0.042);
    return { L, baseW, headW, headT, meanW, avgT, asym, curve, evenness, volume, sharp, cls };
  }
}

// ---------------------------------------------------------------------------

const RING = 10;

export function bladeGeometry(model, { tang = true } = {}) {
  const ys = model.ys();
  const verts = [], heats = [], edges = [];
  const tris = [];
  const push = (x, y, z, h, e) => { verts.push(x, y, z); heats.push(h); edges.push(e); return heats.length - 1; };

  for (let i = 0; i < N; i++) {
    const wa = model.wa[i], wb = model.wb[i], th = model.th[i], c = model.c[i], y = ys[i], h = model.temp[i];
    const sharp = clamp((0.072 - th) / 0.042);
    const eh = Math.max(0.0035, th * (1 - sharp * 0.92)) / 2;
    const b = lerp(0.9, 0.52, sharp);
    const t = th / 2;
    const fuller = wa + wb > 0.1 ? t * (1 - sharp * 0.34 * smooth(0.02, 0.12, i / N) * smooth(0.98, 0.7, i / N)) : t;
    push(c + wa, y, eh, h, 1);
    push(c + wa * b, y, t, h, 0);
    push(c + (wa - wb) * 0.06, y, fuller, h, 0);
    push(c - wb * b, y, t, h, 0);
    push(c - wb, y, eh, h, 1);
    push(c - wb, y, -eh, h, 1);
    push(c - wb * b, y, -t, h, 0);
    push(c + (wa - wb) * 0.06, y, -fuller, h, 0);
    push(c + wa * b, y, -t, h, 0);
    push(c + wa, y, -eh, h, 1);
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < RING; j++) {
      const p = i * RING + j, p1 = i * RING + ((j + 1) % RING), q = p + RING, q1 = p1 + RING;
      tris.push([p, q, p1], [p1, q, q1]);
    }
  }
  // base cap
  const b0 = push(model.c[0], 0, 0, model.temp[0], 0);
  for (let j = 0; j < RING; j++) tris.push([b0, j, (j + 1) % RING]);
  // tip
  const e = N - 1;
  const wsum = model.wa[e] + model.wb[e];
  const blunt = model.th[e] > 0.064 && wsum > 0.11;
  const tipLen = blunt ? 0.012 : clamp(wsum * 0.85, 0.025, 0.17);
  const apex = push(model.c[e] + (blunt ? 0 : (model.wa[e] - model.wb[e]) * 0.35 - (model.c[e] < -0.02 ? 0.01 : 0)), ys[e] + tipLen, 0, model.temp[e], blunt ? 0 : 1);
  for (let j = 0; j < RING; j++) tris.push([e * RING + j, apex, e * RING + ((j + 1) % RING)]);

  if (tang) {
    const w = 0.026, t = Math.min(0.026, model.th[0] / 2), h = model.temp[0], y0 = -0.17, y1 = 0.004, c = model.c[0];
    const ids = [];
    for (const y of [y0, y1]) ids.push([push(c + w, y, t, h, 0), push(c - w, y, t, h, 0), push(c - w, y, -t, h, 0), push(c + w, y, -t, h, 0)]);
    for (let j = 0; j < 4; j++) {
      const p = ids[0][j], p1 = ids[0][(j + 1) % 4], q = ids[1][j], q1 = ids[1][(j + 1) % 4];
      tris.push([p, q, p1], [p1, q, q1]);
    }
    tris.push([ids[0][0], ids[0][1], ids[0][2]], [ids[0][0], ids[0][2], ids[0][3]]);
  }

  // smooth normals (for the ink hull) and flat expansion (for crisp facets)
  const sn = new Float32Array(verts.length);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), nn = new THREE.Vector3(), t1 = new THREE.Vector3();
  const faceN = [];
  for (const [a, b, c] of tris) {
    A.fromArray(verts, a * 3); B.fromArray(verts, b * 3); C.fromArray(verts, c * 3);
    nn.subVectors(B, A).cross(t1.subVectors(C, A)).normalize();
    faceN.push(nn.x, nn.y, nn.z);
    for (const v of [a, b, c]) { sn[v * 3] += nn.x; sn[v * 3 + 1] += nn.y; sn[v * 3 + 2] += nn.z; }
  }
  const count = tris.length * 3;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), onor = new Float32Array(count * 3);
  const heat = new Float32Array(count), edge = new Float32Array(count);
  let k = 0;
  tris.forEach((tri, f) => {
    for (const v of tri) {
      pos.set([verts[v * 3], verts[v * 3 + 1], verts[v * 3 + 2]], k * 3);
      nor.set([faceN[f * 3], faceN[f * 3 + 1], faceN[f * 3 + 2]], k * 3);
      const l = Math.hypot(sn[v * 3], sn[v * 3 + 1], sn[v * 3 + 2]) || 1;
      onor.set([sn[v * 3] / l, sn[v * 3 + 1] / l, sn[v * 3 + 2] / l], k * 3);
      heat[k] = heats[v]; edge[k] = edges[v];
      k++;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('onormal', new THREE.BufferAttribute(onor, 3));
  g.setAttribute('heat', new THREE.BufferAttribute(heat, 1));
  g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  g.userData.vertStation = null;
  return g;
}

const HEAT_STOPS = [
  [480, [0.0, 0.0, 0.0]], [640, [0.2, 0.006, 0.0]], [780, [0.62, 0.035, 0.0]], [930, [1.15, 0.14, 0.0]], [1090, [1.7, 0.4, 0.008]],
  [1260, [2.1, 0.74, 0.05]], [1470, [2.4, 1.25, 0.24]], [1750, [2.6, 1.8, 0.75]], [2100, [2.7, 2.35, 1.7]],
];
export function heatColor(T, out = new THREE.Color()) {
  if (T <= HEAT_STOPS[0][0]) return out.setRGB(0, 0, 0);
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    if (T <= HEAT_STOPS[i][0]) {
      const [t0, a] = HEAT_STOPS[i - 1], [t1, b] = HEAT_STOPS[i];
      const k = (T - t0) / (t1 - t0);
      return out.setRGB(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
    }
  }
  const l = HEAT_STOPS[HEAT_STOPS.length - 1][1];
  return out.setRGB(l[0], l[1], l[2]);
}

const HEAT_GLSL = `vec3 heatRamp(float t){
  vec3 c = vec3(0.0);
  ${HEAT_STOPS.slice(1).map(([t1, b], i) => {
    const [t0, a] = HEAT_STOPS[i];
    const v = (x) => `vec3(${x.map((n) => n.toFixed(3)).join(',')})`;
    return `if (t > ${t0.toFixed(1)}) c = mix(${v(a)}, ${v(b)}, clamp((t - ${t0.toFixed(1)}) / ${(t1 - t0).toFixed(1)}, 0.0, 1.0));`;
  }).join('\n  ')}
  return c;
}`;

export const bladeTime = { value: 0 };

export function bladeMaterial(mat, { quenched = 0, edgeColor = 0xffffff, edgeGlow = 0, element2 = null } = {}) {
  const a = new THREE.Color(mat.color), b = new THREE.Color(mat.color2 ?? mat.color);
  const alloyed = mat.ids && mat.ids.length > 1;
  const u = {
    baseA: { value: a }, baseB: { value: alloyed ? b : a.clone().multiplyScalar(0.86) },
    pattern: { value: alloyed ? 0.36 : 0.08 }, temper: { value: quenched },
    edgeColor: { value: new THREE.Color(edgeColor) }, edgeColor2: { value: new THREE.Color(element2 ?? edgeColor) },
    edgeGlow: { value: edgeGlow }, time: bladeTime,
  };
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradientMap() });
  m.userData.uniforms = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float heat; attribute float edge; varying float vHeat; varying float vEdge; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = heat; vEdge = edge; vObj = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 baseA, baseB, edgeColor, edgeColor2; uniform float pattern, temper, edgeGlow, time;
        varying float vHeat; varying float vEdge; varying vec3 vObj;
        ${HEAT_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float warp = sin(vObj.x * 41.0 + vObj.y * 8.0) * 1.7 + sin(vObj.y * 17.0 - vObj.x * 63.0) * 1.3 + sin(vObj.y * 5.0 + 2.0) * 2.0;
        float wave = sin(vObj.y * 31.0 + warp * 1.5);
        diffuseColor.rgb = mix(baseA, baseB, smoothstep(0.15, 0.65, wave) * pattern);
        float ham = smoothstep(0.5, 0.62, vEdge + 0.12 * sin(vObj.y * 38.0) * sin(vObj.y * 11.0 + 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.16 * temper), diffuseColor.rgb * 1.38, ham * (0.45 + 0.55 * temper));
        float hotAmt = smoothstep(520.0, 1100.0, vHeat);
        diffuseColor.rgb *= 1.0 - hotAmt * 0.82;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 hc = heatRamp(vHeat);
        float scaleN = sin(vObj.y * 23.0 + sin(vObj.x * 37.0 + vObj.y * 9.0) * 2.5) * sin(vObj.y * 9.0 - vObj.x * 53.0 + vObj.z * 40.0);
        totalEmissiveRadiance += hc * (0.92 - 0.14 * smoothstep(0.2, 0.75, scaleN)) * (1.0 + 0.3 * smoothstep(0.5, 1.0, vEdge));
        float em = smoothstep(0.52, 0.95, vEdge);
        float flow = 0.5 + 0.5 * sin(vObj.y * 11.0 - time * 5.0);
        totalEmissiveRadiance += mix(edgeColor, edgeColor2, flow) * edgeGlow * em * (0.75 + 0.45 * flow);`)
      .replace('#include <opaque_fragment>', `
        float spec = step(0.86, dot(normal, normalize(vec3(-0.42, 0.62, 0.66))));
        float sweep = pow(max(0.0, sin(vObj.y * 2.6 + vObj.x * 5.0 - time * 1.3)), 24.0);
        float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += (baseA * 0.35 + 0.1) * (spec * 0.55 + sweep * 0.6 + smoothstep(0.6, 0.75, rimF) * 0.5) * (1.0 - hotAmt);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'godforgeBlade';
  return m;
}

export class BladeMesh extends THREE.Group {
  constructor(model, mat, opts = {}) {
    super();
    this.model = model;
    this.opts = opts;
    this.body = new THREE.Mesh(bladeGeometry(model, opts), bladeMaterial(mat, opts));
    this.body.castShadow = true;
    this.hull = new THREE.Mesh(this.body.geometry, outlineMaterial(0x1a0b14, opts.line ?? 2.2));
    this.hull.userData.isOutline = true;
    this.hull.raycast = () => {};
    this.add(this.body, this.hull);
    this.cracks = new THREE.Group();
    this.add(this.cracks);
    this.timer = 0;
    this.rebuildCracks();
  }

  setStyle(mat, opts) {
    this.opts = { ...this.opts, ...opts };
    this.body.material.dispose();
    this.body.material = bladeMaterial(mat, this.opts);
  }

  rebuild() {
    this.body.geometry.dispose();
    this.body.geometry = bladeGeometry(this.model, this.opts);
    this.hull.geometry = this.body.geometry;
    this.rebuildCracks();
  }

  // cheap heat-only refresh: reuse topology
  refreshHeat(dt) {
    this.timer += dt;
    if (this.timer < 0.07) return;
    this.timer = 0;
    this.rebuild();
  }

  rebuildCracks() {
    const m = this.model;
    if (this.cracks.children.length === m.cracks.length * 2) {
      if (!m.cracks.length) return;
    }
    this.cracks.children.slice().forEach((c) => { c.geometry.dispose(); c.removeFromParent(); });
    const ys = m.ys();
    const mat = new THREE.LineBasicMaterial({ color: 0x120408 });
    for (const cr of m.cracks) {
      const i = cr.i;
      for (const zs of [1, -1]) {
        const z = zs * (m.th[i] / 2 + 0.002);
        const edge = m.c[i] + (cr.s > 0 ? m.wa[i] : -m.wb[i]);
        const pts = [];
        for (let k = 0; k <= 4; k++) {
          const t = k / 4;
          pts.push(new THREE.Vector3(lerp(edge, m.c[i], t * 0.85), ys[i] + Math.sin(k * 5.3 + cr.r * 9) * 0.014, z));
        }
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
        line.raycast = () => {};
        this.cracks.add(line);
      }
    }
  }

  dispose() {
    this.body.geometry.dispose();
    this.body.material.dispose();
    this.cracks.children.forEach((c) => c.geometry.dispose());
    this.removeFromParent();
  }
}

// a finished blade that follows a blueprint, used for the starter and showcase weapons
export function patternBlade(id, wobble = 0) {
  const p = PATTERNS[id];
  const m = new BladeModel();
  m.seg = new Array(N - 1).fill(p.L / (N - 1));
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const w = 1 + Math.sin(i * 1.7) * wobble;
    m.wa[i] = p.a(u) * w;
    m.wb[i] = p.b(u) * w;
    m.th[i] = p.t(u);
    m.c[i] = p.c(u);
  }
  return m;
}
