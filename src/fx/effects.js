// One-shot and looping stylised effects, plus the particle pools, bound to one scene.
import * as THREE from 'three';
import { rand, ease, TAU, clamp } from '../core/util.js';
import { glowDot, impactStar, magicCircle } from '../core/textures.js';
import { crystal, taperTube, toon } from '../core/toon.js';
import { Sparks, Puffs, Debris } from './particles.js';

let TEX = null;
const textures = () => (TEX ||= { dot: glowDot(), star: impactStar(), circle: magicCircle(31) });

const hdr = (color, k) => new THREE.Color(color).multiplyScalar(k);

const ARC_VS = `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Sparks(scene);
    this.glows = new Puffs(scene, { additive: true });
    this.puffs = new Puffs(scene, { additive: false, max: 300 });
    this.debris = new Debris(scene);
    this.list = [];
    this.camera = null;
    this.lights = [];
    // fixed pool so lighting never forces shader recompiles
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 6, 1.6);
      scene.add(l);
      this.lights.push({ light: l, t: 0, dur: 1, peak: 0 });
    }
  }

  add(obj, dur, update, onEnd) {
    if (obj) this.scene.add(obj);
    const e = { obj, t: 0, dur, update, onEnd, dead: false };
    this.list.push(e);
    return e;
  }

  light(pos, color, intensity = 8, dur = 0.35) {
    let slot = this.lights[0];
    for (const s of this.lights) if (s.t / s.dur > slot.t / slot.dur) slot = s;
    slot.light.position.copy(pos);
    slot.light.color.set(color);
    slot.peak = intensity; slot.t = 0; slot.dur = dur;
    slot.light.intensity = intensity;
  }

  dispose(obj) {
    obj.removeFromParent();
    obj.traverse((c) => {
      if (c.geometry && !c.userData.sharedGeo && !c.isSprite) c.geometry.dispose();
      if (c.material) c.material.dispose();
    });
  }

  flash(pos, color = 0xffd080, size = 0.5, dur = 0.18, intensity = 2.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures().star, color: hdr(color, intensity), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, rotation: rand(0, TAU) }));
    s.position.copy(pos);
    s.renderOrder = 8;
    return this.add(s, dur, (k) => { s.scale.setScalar(size * (0.35 + ease.outCubic(k) * 0.65)); s.material.opacity = 1 - k * k; });
  }

  glow(pos, color, size = 0.6, dur = 0.5, intensity = 1.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures().dot, color: hdr(color, intensity), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.copy(pos);
    return this.add(s, dur, (k) => { s.scale.setScalar(size * (0.6 + k * 0.6)); s.material.opacity = Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15)); });
  }

  ring(pos, color = 0xffc060, r0 = 0.05, r1 = 0.6, dur = 0.4, { up = true, quat = null, intensity = 2.5, thick = 0.16 } = {}) {
    const g = new THREE.RingGeometry(1 - thick, 1, 48);
    const m = new THREE.MeshBasicMaterial({ color: hdr(color, intensity), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    if (quat) o.quaternion.copy(quat); else if (up) o.rotation.x = -Math.PI / 2;
    o.userData.billboard = !up && !quat;
    return this.add(o, dur, (k) => {
      o.scale.setScalar(r0 + (r1 - r0) * ease.outCubic(k));
      m.opacity = 1 - k * k;
      if (o.userData.billboard && this.camera) o.quaternion.copy(this.camera.quaternion);
    });
  }

  decal(pos, color, size = 2, dur = 1.5, { spin = 1.5, intensity = 2 } = {}) {
    const m = new THREE.MeshBasicMaterial({ map: textures().circle, color: hdr(color, intensity), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    o.position.copy(pos);
    o.rotation.x = -Math.PI / 2;
    return this.add(o, dur, (k) => {
      o.scale.setScalar(size * ease.outBack(Math.min(1, k * 4)));
      o.rotation.z += spin * 0.016;
      m.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    });
  }

  // jagged ribbon between two points that re-jitters while alive
  lightning(a, b, color = 0x9fd8ff, dur = 0.22, width = 0.035, segs = 14, jitter = 0.18) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < segs; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.MeshBasicMaterial({ color: hdr(color, 3.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    const A = a.clone(), B = b.clone();
    const dir = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3(), view = new THREE.Vector3();
    let timer = 0;
    const regen = () => {
      dir.subVectors(B, A);
      const len = dir.length() || 1;
      dir.normalize();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        p.lerpVectors(A, B, t);
        const j = Math.sin(Math.PI * t) * jitter * Math.min(1, len);
        p.x += rand(-j, j); p.y += rand(-j, j); p.z += rand(-j, j);
        view.copy(this.camera ? this.camera.position : new THREE.Vector3(0, 0, 5)).sub(p);
        side.crossVectors(dir, view).normalize().multiplyScalar(width * (1 - t * 0.55));
        pos.set([p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z], i * 6);
      }
      g.attributes.position.needsUpdate = true;
    };
    regen();
    return this.add(o, dur, (k, dt) => { timer += dt; if (timer > 0.045) { timer = 0; regen(); } m.opacity = 1 - k * k; });
  }

  slashArc(pos, quat, color, radius = 1.4, width = 0.5, arc = 2.4, dur = 0.25, color2 = null) {
    const g = new THREE.RingGeometry(radius - width, radius, 48, 1, -arc / 2, arc);
    const m = new THREE.ShaderMaterial({
      uniforms: { c1: { value: hdr(color, 2.4) }, c2: { value: hdr(color2 ?? color, 1.2) }, k: { value: 0 }, arc: { value: arc }, r0: { value: radius - width }, w: { value: width } },
      vertexShader: ARC_VS,
      fragmentShader: /* glsl */`
        uniform vec3 c1, c2; uniform float k, arc, r0, w; varying vec3 vP;
        void main(){
          float a = atan(vP.y, vP.x) / arc + 0.5;
          float r = clamp((length(vP.xy) - r0) / w, 0.0, 1.0);
          float head = clamp(k * 2.2, 0.0, 1.0);
          float body = smoothstep(head, head - 0.12, a) * smoothstep(head - 0.95, head - 0.2, a);
          float edge = smoothstep(0.0, 0.85, r);
          vec3 col = mix(c2, c1, smoothstep(0.45, 0.9, r)) + step(0.9, r) * c1;
          float alpha = body * edge * (1.0 - smoothstep(0.55, 1.0, k));
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    o.quaternion.copy(quat);
    return this.add(o, dur, (k) => { m.uniforms.k.value = k; o.scale.setScalar(0.92 + k * 0.16); });
  }

  pillar(pos, color, radius = 0.4, height = 8, dur = 0.6) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
    const m = new THREE.ShaderMaterial({
      uniforms: { c: { value: hdr(color, 1.5) }, k: { value: 0 } },
      vertexShader: ARC_VS,
      fragmentShader: /* glsl */`
        uniform vec3 c; uniform float k; varying vec2 vUv;
        void main(){
          float streak = 0.65 + 0.35 * sin(vUv.x * 44.0 + vUv.y * 9.0 - k * 22.0);
          float a = (1.0 - vUv.y) * streak * (1.0 - k * k) + smoothstep(0.08, 0.0, vUv.y) * (1.0 - k);
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * 0.55);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    return this.add(o, dur, (k) => {
      m.uniforms.k.value = k;
      const r = radius * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) * 0.8);
      o.scale.set(r, height, r);
      o.position.y = pos.y + height / 2;
    });
  }

  shell(pos, color, r0 = 0.2, r1 = 2, dur = 0.5, { dark = false, intensity = 2.2 } = {}) {
    const g = new THREE.IcosahedronGeometry(1, 4);
    const m = new THREE.ShaderMaterial({
      uniforms: { c: { value: hdr(color, intensity) }, k: { value: 0 }, dark: { value: dark ? 1 : 0 } },
      vertexShader: /* glsl */`
        varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`
        uniform vec3 c; uniform float k, dark; varying vec3 vN, vV;
        void main(){
          float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float rim = smoothstep(0.35, 0.95, f);
          if (dark > 0.5) { gl_FragColor = vec4(mix(vec3(0.02,0.0,0.05), c, rim), (0.85 * (1.0 - rim) + rim) * (1.0 - k * k * k)); }
          else gl_FragColor = vec4(c, (rim + 0.08) * (1.0 - k));
        }`,
      transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const o = new THREE.Mesh(g, m);
    o.position.copy(pos);
    return this.add(o, dur, (k) => { m.uniforms.k.value = k; o.scale.setScalar(r0 + (r1 - r0) * ease.outCubic(k)); });
  }

  iceBurst(pos, count = 7, spread = 0.7, height = 0.8, dur = 1.1, color = 0x9fe6ff) {
    const grp = new THREE.Group();
    const mat = toon(color, { emissive: new THREE.Color(0x2a7fd0), emissiveIntensity: 0.8, transparent: true, opacity: 0.92, rim: 0 });
    const parts = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(crystal(0.09, height * rand(0.5, 1.2), 5), mat);
      const a = (i / count) * TAU + rand(-0.3, 0.3), r = i === 0 ? 0 : spread * rand(0.35, 1);
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.rotation.set(Math.sin(a) * 0.5, rand(0, 3), -Math.cos(a) * 0.5);
      grp.add(m); parts.push(m);
    }
    grp.position.copy(pos);
    return this.add(grp, dur, (k) => {
      parts.forEach((p, i) => { const s = ease.outBack(clamp(k * 6 - i * 0.12)); p.scale.set(s, s, s); });
      mat.opacity = k > 0.75 ? (1 - k) / 0.25 : 0.92;
    });
  }

  vineBurst(pos, count = 5, spread = 0.7, height = 1.1, dur = 1.3, color = 0x4fae3a) {
    const grp = new THREE.Group();
    const mat = toon(color, { emissive: new THREE.Color(0x1d5a18), transparent: true, rim: 0 });
    const parts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.4, 0.4), r = spread * rand(0.5, 1);
      const pts = [new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)];
      pts.push(new THREE.Vector3(Math.cos(a + 0.8) * r * 0.75, height * 0.45, Math.sin(a + 0.8) * r * 0.75));
      pts.push(new THREE.Vector3(Math.cos(a + 1.7) * r * 0.35, height * 0.8, Math.sin(a + 1.7) * r * 0.35));
      pts.push(new THREE.Vector3(Math.cos(a + 2.4) * r * 0.2, height * rand(0.8, 1.2), Math.sin(a + 2.4) * r * 0.2));
      const m = new THREE.Mesh(taperTube(new THREE.CatmullRomCurve3(pts), 0.06, 0.005, 20, 6), mat);
      m.userData.count = m.geometry.index.count;
      grp.add(m); parts.push(m);
    }
    grp.position.copy(pos);
    return this.add(grp, dur, (k) => {
      parts.forEach((p) => p.geometry.setDrawRange(0, Math.floor((p.userData.count * ease.outCubic(clamp(k * 3.5))) / 3) * 3));
      mat.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    });
  }

  meteor(target, color, onImpact, delay = 0, size = 0.22) {
    const start = target.clone().add(new THREE.Vector3(rand(-3, 3), 9, rand(-3, 3)));
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), new THREE.MeshBasicMaterial({ color: hdr(color, 3) }));
    m.visible = false;
    m.position.copy(start);
    let t = -delay;
    return this.add(m, 0.55 + delay, (k, dt) => {
      t += dt;
      if (t < 0) return;
      m.visible = true;
      const q = clamp(t / 0.55);
      m.position.lerpVectors(start, target, q * q);
      m.rotation.x += dt * 9; m.rotation.y += dt * 7;
      this.glows.emit(m.position, { color, intensity: 2, size: size * 2.6, life: 0.3, jitter: size * 0.4 });
    }, () => { onImpact && onImpact(target); });
  }

  update(dt, camera) {
    this.camera = camera;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.dead) continue;
      e.t += dt;
      const k = Math.min(1, e.t / e.dur);
      e.update(k, dt);
      if (k >= 1) { e.dead = true; if (e.obj) this.dispose(e.obj); if (e.onEnd) e.onEnd(); }
    }
    this.list = this.list.filter((e) => !e.dead);
    for (const s of this.lights) {
      s.t += dt;
      s.light.intensity = s.peak * Math.max(0, 1 - s.t / s.dur);
    }
    this.sparks.update(dt);
    this.glows.update(dt);
    this.puffs.update(dt);
    this.debris.update(dt);
  }

  clear() {
    for (const e of this.list) if (e.obj) this.dispose(e.obj);
    this.list = [];
    this.sparks.clear(); this.glows.clear(); this.puffs.clear(); this.debris.clear();
    for (const s of this.lights) { s.peak = 0; s.light.intensity = 0; }
  }
}
