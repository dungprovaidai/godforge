import * as THREE from 'three';
import { rand } from '../core/util.js';
import { gradientMap } from '../core/toon.js';

export const pointScale = { value: 800 };

const _c = new THREE.Color();

// Velocity-stretched additive streaks.
export class Sparks {
  constructor(scene, max = 1400) {
    this.max = max; this.n = 0;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(base.index);
    g.setAttribute('position', base.attributes.position);
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.aPos = attr('iPos', 3); this.aVel = attr('iVel', 3); this.aColor = attr('iColor', 3); this.aData = attr('iData', 2);
    g.instanceCount = 0;
    this.vel = new Float32Array(max * 3);
    this.meta = new Float32Array(max * 7); // life, maxLife, size, gravity, drag, floor, bounce
    const m = new THREE.ShaderMaterial({
      vertexShader: /* glsl */`
        attribute vec3 iPos, iVel, iColor; attribute vec2 iData;
        varying vec2 vP; varying vec3 vC; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          vec3 v = mat3(modelViewMatrix) * iVel;
          vec2 dir = length(v.xy) > 0.001 ? normalize(v.xy) : vec2(1.0, 0.0);
          vec2 perp = vec2(-dir.y, dir.x);
          float len = iData.x * (1.0 + min(length(v) * 3.2, 12.0));
          mv.xy += dir * position.x * len + perp * position.y * iData.x;
          gl_Position = projectionMatrix * mv;
          vP = position.xy * 2.0; vC = iColor; vA = iData.y;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vP; varying vec3 vC; varying float vA;
        void main(){
          float a = (1.0 - vP.y * vP.y) * (1.0 - vP.x * vP.x);
          gl_FragColor = vec4(vC, clamp(a * 1.4, 0.0, 1.0) * vA);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  emit(x, y, z, vx, vy, vz, color, intensity = 3, size = 0.012, life = 0.6, gravity = 7, drag = 0.8, floor = -100, bounce = 0.45) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.aPos.array.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    _c.set(color).multiplyScalar(intensity);
    this.aColor.array.set([_c.r, _c.g, _c.b], i * 3);
    this.meta.set([life, life, size, gravity, drag, floor, bounce], i * 7);
  }

  burst(p, count, { color = 0xffa030, speed = 2.5, up = 1.2, spread = 1, size = 0.01, life = 0.7, gravity = 8, floor = -100, intensity = 3, dir = null } = {}) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, e = rand(-0.2, 1), s = speed * rand(0.35, 1.15);
      let vx = Math.cos(a) * s * spread, vy = e * s * up, vz = Math.sin(a) * s * spread;
      if (dir) { vx = vx * 0.45 + dir.x * s; vy = vy * 0.45 + dir.y * s; vz = vz * 0.45 + dir.z * s; }
      this.emit(p.x, p.y, p.z, vx, vy, vz, color, intensity * rand(0.7, 1.3), size * rand(0.6, 1.4), life * rand(0.5, 1.3), gravity, 1.1, floor);
    }
  }

  update(dt) {
    const P = this.aPos.array, V = this.vel, M = this.meta, C = this.aColor.array, D = this.aData.array;
    for (let i = this.n - 1; i >= 0; i--) {
      const m = i * 7, j = i * 3;
      M[m] -= dt;
      if (M[m] <= 0) {
        const last = --this.n;
        if (i !== last) {
          P.copyWithin(j, last * 3, last * 3 + 3); V.copyWithin(j, last * 3, last * 3 + 3);
          C.copyWithin(j, last * 3, last * 3 + 3); M.copyWithin(m, last * 7, last * 7 + 7);
          D.copyWithin(i * 2, last * 2, last * 2 + 2); this.aVel.array.copyWithin(j, last * 3, last * 3 + 3);
        }
        continue;
      }
      const drag = Math.exp(-M[m + 4] * dt);
      V[j] *= drag; V[j + 2] *= drag; V[j + 1] = V[j + 1] * drag - M[m + 3] * dt;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      if (P[j + 1] < M[m + 5]) { P[j + 1] = M[m + 5]; V[j + 1] = Math.abs(V[j + 1]) * M[m + 6]; V[j] *= 0.7; V[j + 2] *= 0.7; }
      const k = M[m] / M[m + 1];
      this.aVel.array[j] = V[j] * 0.35; this.aVel.array[j + 1] = V[j + 1] * 0.35; this.aVel.array[j + 2] = V[j + 2] * 0.35;
      D[i * 2] = M[m + 2] * (0.4 + 0.6 * k);
      D[i * 2 + 1] = Math.min(1, k * 2.2);
    }
    const g = this.mesh.geometry;
    g.instanceCount = this.n;
    for (const a of [this.aPos, this.aVel, this.aColor, this.aData]) {
      a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize); a.needsUpdate = true;
    }
  }
  clear() { this.n = 0; this.mesh.geometry.instanceCount = 0; }
}

// Round glows (additive) or hard-edged anime puffs (alpha).
export class Puffs {
  constructor(scene, { additive = true, max = 900 } = {}) {
    this.max = max; this.list = [];
    const g = new THREE.BufferGeometry();
    const mk = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aPos = mk('position', 3); this.aSize = mk('size', 1); this.aCol = mk('rgba', 4);
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: { scale: pointScale },
      vertexShader: /* glsl */`
        attribute float size; attribute vec4 rgba; uniform float scale; varying vec4 vC;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(512.0, size * scale / max(0.05, -mv.z));
          vC = rgba;
        }`,
      fragmentShader: additive ? /* glsl */`
        varying vec4 vC;
        void main(){
          float r = length(gl_PointCoord * 2.0 - 1.0);
          if (r > 1.0) discard;
          float a = pow(1.0 - r, 1.7);
          gl_FragColor = vec4(vC.rgb, a * vC.a);
        }` : /* glsl */`
        varying vec4 vC;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float a = smoothstep(1.0, 0.72, r);
          float shadeBand = step(0.28, p.y - p.x * 0.35);
          gl_FragColor = vec4(vC.rgb * (1.0 - shadeBand * 0.22), a * vC.a);
        }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 4;
    scene.add(this.points);
  }

  emit(p, { color = 0xffffff, intensity = 1, size = 0.1, grow = 0, life = 1, vel = null, jitter = 0, alpha = 1, gravity = 0, drag = 0.5, fadeIn = 0.1 } = {}) {
    if (this.list.length >= this.max) this.list.shift();
    _c.set(color).multiplyScalar(intensity);
    this.list.push({
      x: p.x + rand(-jitter, jitter), y: p.y + rand(-jitter, jitter), z: p.z + rand(-jitter, jitter),
      vx: vel ? vel.x : 0, vy: vel ? vel.y : 0, vz: vel ? vel.z : 0,
      r: _c.r, g: _c.g, b: _c.b, a: alpha, size, grow, life, max: life, gravity, drag, fadeIn,
    });
  }

  update(dt) {
    const L = this.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      q.life -= dt;
      if (q.life <= 0) continue;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.gravity * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.size += q.grow * dt;
      const age = q.max - q.life;
      const a = q.a * Math.min(1, age / (q.fadeIn * q.max + 0.001)) * Math.min(1, (q.life / q.max) * 1.8);
      this.aPos.array.set([q.x, q.y, q.z], n * 3);
      this.aSize.array[n] = q.size;
      this.aCol.array.set([q.r, q.g, q.b, a], n * 4);
      L[n] = q; n++;
    }
    L.length = n;
    this.points.geometry.setDrawRange(0, n);
    for (const a of [this.aPos, this.aSize, this.aCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; }
  }
  clear() { this.list.length = 0; this.points.geometry.setDrawRange(0, 0); }
}

// Small bouncing solid chips (scale flakes, shattered golems, wood splinters).
export class Debris {
  constructor(scene, max = 260) {
    this.max = max; this.list = [];
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradientMap() });
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);
    this.dummy = new THREE.Object3D();
  }
  emit(p, count, { color = 0x333333, speed = 2, size = 0.02, life = 1.2, floor = 0 } = {}) {
    for (let k = 0; k < count; k++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * Math.PI * 2, s = speed * rand(0.3, 1);
      this.list.push({
        p: new THREE.Vector3(p.x + rand(-0.03, 0.03), p.y, p.z + rand(-0.03, 0.03)),
        v: new THREE.Vector3(Math.cos(a) * s, rand(0.5, 1.4) * speed, Math.sin(a) * s),
        r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), spin: rand(-14, 14), size: size * rand(0.5, 1.5), life: life * rand(0.7, 1.3), floor, color: new THREE.Color(color),
      });
    }
  }
  update(dt) {
    let n = 0;
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      q.life -= dt;
      if (q.life <= 0) continue;
      q.v.y -= 9.8 * dt;
      q.p.addScaledVector(q.v, dt);
      if (q.p.y < q.floor + q.size * 0.4) { q.p.y = q.floor + q.size * 0.4; q.v.y = Math.abs(q.v.y) * 0.35; q.v.x *= 0.6; q.v.z *= 0.6; q.spin *= 0.6; }
      q.r.x += q.spin * dt; q.r.z += q.spin * 0.6 * dt;
      this.dummy.position.copy(q.p);
      this.dummy.rotation.copy(q.r);
      this.dummy.scale.setScalar(q.size * Math.min(1, q.life * 3));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n, this.dummy.matrix);
      this.mesh.setColorAt(n, q.color);
      L[n] = q; n++;
    }
    L.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.mesh.count = 0; }
}
