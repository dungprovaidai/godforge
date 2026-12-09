// Practice targets: straw dummies, crystal golems, wisps and one colossus.
import * as THREE from 'three';
import { clamp, damp, rand, TAU } from '../core/util.js';
import { toon, glow, mesh, outlineAll, crystal, box } from '../core/toon.js';

const TYPES = {
  dummy: { hp: 1100, radius: 0.5, height: 1.95, speed: 0, color: 0xd9a95a },
  golem: { hp: 1700, radius: 0.65, height: 2.1, speed: 1.15, color: 0x8a76a8 },
  wisp: { hp: 700, radius: 0.45, height: 1.8, speed: 2.0, color: 0x6fe0ff },
  colossus: { hp: 14000, radius: 1.5, height: 4.9, speed: 0.8, color: 0x7a5a70 },
};

const barGeo = new THREE.PlaneGeometry(1, 1);

export class Enemy {
  constructor(type, home, scene) {
    this.type = type;
    this.def = TYPES[type];
    this.home = home.clone();
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    scene.add(this.group);
    this.mats = [];
    this.build();
    // health bar
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x1a0812, depthTest: false, transparent: true, opacity: 0.85 }));
    bg.scale.set(1.04, 0.13, 1);
    this.fill = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xff5a52, depthTest: false, transparent: true }));
    this.fill.scale.set(1, 0.085, 1);
    bg.renderOrder = 20; this.fill.renderOrder = 21;
    this.bar.add(bg, this.fill);
    this.bar.position.y = this.def.height + 0.35;
    if (type === 'colossus') this.bar.scale.setScalar(2.6);
    this.group.add(this.bar);
    this.reset();
  }

  mat(color, opts = {}) { const m = toon(color, opts); m.userData.baseEm = m.emissive.clone(); this.mats.push(m); return m; }

  build() {
    const b = this.body;
    if (this.type === 'dummy') {
      const wood = this.mat(0x7a4a2c), straw = this.mat(0xe0b45c), red = this.mat(0xb83444), white = this.mat(0xf4e8d0), iron = this.mat(0x6a6284);
      mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 10), iron, 0, 0.07, 0, b);
      mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 8), wood, 0, 0.55, 0, b);
      mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.74, 12), straw, 0, 1.18, 0, b);
      for (const y of [0.92, 1.45]) mesh(new THREE.TorusGeometry(y > 1 ? 0.32 : 0.28, 0.03, 6, 18).rotateX(Math.PI / 2), wood, 0, y, 0, b);
      mesh(box(1.2, 0.09, 0.09, 1), wood, 0, 1.36, 0, b);
      for (const x of [-0.6, 0.6]) mesh(new THREE.IcosahedronGeometry(0.11, 0), straw, x, 1.36, 0, b);
      mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 20).rotateX(Math.PI / 2), white, 0, 1.2, 0.3, b);
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.045, 20).rotateX(Math.PI / 2), red, 0, 1.2, 0.31, b);
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16).rotateX(Math.PI / 2), white, 0, 1.2, 0.32, b);
      mesh(new THREE.SphereGeometry(0.23, 12, 10), straw, 0, 1.76, 0, b);
      mesh(new THREE.CylinderGeometry(0.17, 0.25, 0.22, 10), iron, 0, 1.94, 0, b);
      for (const x of [-0.08, 0.08]) mesh(box(0.07, 0.025, 0.02, 1), wood, x, 1.76, 0.225, b).rotation.z = x > 0 ? -0.3 : 0.3;
    } else if (this.type === 'wisp') {
      const c = this.mat(0x7fe8ff, { emissive: new THREE.Color(0x1c7fb8) });
      const shell = this.mat(0x5a4a8a);
      this.core = mesh(new THREE.IcosahedronGeometry(0.28, 0), c, 0, 1.35, 0, b);
      const eye = mesh(new THREE.OctahedronGeometry(0.09), glow(0xffffff, 2.5), 0, 1.35, 0.27, b);
      eye.userData.noOutline = true;
      this.shards = [];
      for (let i = 0; i < 5; i++) {
        const s = mesh(crystal(0.07, 0.3, 5), shell, 0, 1.35, 0, b);
        this.shards.push(s);
      }
    } else {
      const rock = this.mat(this.def.color), dark = this.mat(0x4e3a58);
      const coreCol = this.type === 'colossus' ? 0xff6a2a : 0x6fe8ff;
      const cm = this.mat(coreCol, { emissive: new THREE.Color(coreCol).multiplyScalar(0.9) });
      const k = new THREE.Group();
      b.add(k);
      mesh(new THREE.DodecahedronGeometry(0.52), rock, 0, 1.2, 0, k).scale.set(1.15, 1, 0.85);
      mesh(new THREE.DodecahedronGeometry(0.32), dark, 0, 0.72, 0, k);
      mesh(new THREE.DodecahedronGeometry(0.25), rock, 0, 1.78, 0.08, k);
      this.core = mesh(new THREE.OctahedronGeometry(0.16), cm, 0, 1.25, 0.43, k);
      for (const x of [-0.09, 0.09]) { const e = mesh(new THREE.SphereGeometry(0.035, 6, 5), glow(coreCol, 2.6), x, 1.8, 0.31, k); e.userData.noOutline = true; }
      this.arms = [];
      this.legs = [];
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 0.68, 1.45, 0);
        mesh(new THREE.DodecahedronGeometry(0.24), rock, s * 0.04, 0, 0, arm);
        mesh(new THREE.DodecahedronGeometry(0.17), dark, s * 0.1, -0.38, 0, arm);
        mesh(new THREE.DodecahedronGeometry(0.27), rock, s * 0.12, -0.78, 0.04, arm);
        mesh(crystal(0.08, 0.36, 5), cm, s * 0.1, 0.1, -0.05, arm).rotation.z = -s * 0.5;
        k.add(arm);
        this.arms.push(arm);
        const leg = new THREE.Group();
        leg.position.set(s * 0.28, 0.6, 0);
        mesh(new THREE.DodecahedronGeometry(0.19), dark, 0, -0.14, 0, leg);
        mesh(box(0.34, 0.26, 0.42, 1), rock, 0, -0.46, 0.04, leg);
        k.add(leg);
        this.legs.push(leg);
      }
      mesh(crystal(0.13, 0.55, 6), cm, 0.05, 1.55, -0.38, k).rotation.x = -0.6;
      if (this.type === 'colossus') {
        for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.1, 0.5, 5), dark, s * 0.22, 2.04, 0, k).rotation.z = -s * 0.6;
        b.scale.setScalar(2.35);
      }
    }
    outlineAll(b, 2.4);
    b.traverse((o) => { if (o.isMesh && !o.userData.isOutline) o.castShadow = true; });
  }

  reset() {
    this.maxHp = this.def.hp;
    this.hp = this.maxHp;
    this.alive = true;
    this.group.visible = true;
    this.group.position.copy(this.home);
    this.vel = new THREE.Vector3();
    this.burn = { t: 0, dps: 0 };
    this.poison = { t: 0, dps: 0 };
    this.frost = 0;
    this.frozen = 0;
    this.root = 0;
    this.stun = 0;
    this.weak = 0;
    this.flash = 0;
    this.wobble = new THREE.Vector2();
    this.wobbleV = new THREE.Vector2();
    this.attackCd = rand(1, 2.5);
    this.swing = 0;
    this.respawn = 0;
    this.spawnScale = 0.01;
    this.phase = rand(0, 6);
    this.aggro = this.type === 'colossus' || this.type === 'dummy';
    this.fill.scale.x = 1;
    this.fill.position.x = 0;
  }

  get centre() { return new THREE.Vector3(this.group.position.x, this.def.height * 0.6, this.group.position.z); }
  get top() { return new THREE.Vector3(this.group.position.x, this.def.height + 0.1, this.group.position.z); }

  push(dir, force) {
    const w = this.type === 'colossus' ? 0.12 : this.type === 'wisp' ? 1.4 : 1;
    if (this.type !== 'dummy') this.vel.addScaledVector(dir, force * w);
    const local = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.body.rotation.y);
    this.wobbleV.x += local.z * force * 1.4 * w;
    this.wobbleV.y -= local.x * force * 1.4 * w;
  }

  update(dt, t, arena) {
    if (!this.alive) {
      this.respawn -= dt;
      if (this.respawn <= 0 && this.type !== 'colossus') {
        this.reset();
        arena.fx.pillar(new THREE.Vector3(this.home.x, 0, this.home.z), 0x7fd0ff, 0.7, 5, 0.6);
      }
      return;
    }
    this.spawnScale = damp(this.spawnScale, 1, 8, dt);
    this.group.scale.setScalar(this.spawnScale);
    this.flash = Math.max(0, this.flash - dt * 6);
    this.frozen = Math.max(0, this.frozen - dt);
    this.root = Math.max(0, this.root - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.weak = Math.max(0, this.weak - dt * 0.04);
    this.frost = Math.max(0, this.frost - dt * 0.12);

    for (const [key, color] of [['burn', 0xff7a1a], ['poison', 0x7ee04a]]) {
      const s = this[key];
      if (s.t > 0) {
        s.t -= dt;
        s.acc = (s.acc || 0) + s.dps * dt;
        s.clock = (s.clock || 0) + dt;
        if (s.clock > 0.5) { s.clock = 0; const d = Math.round(s.acc); s.acc = 0; if (d > 0) arena.damage(this, d, { color: key === 'burn' ? '#ff9a3a' : '#9aee5a', dot: true }); }
        if (Math.random() < dt * 22) {
          const p = this.centre;
          p.y += rand(-0.6, 0.5); p.x += rand(-0.35, 0.35); p.z += rand(-0.35, 0.35);
          arena.fx.glows.emit(p, { color, intensity: 1.8, size: rand(0.12, 0.26), life: 0.5, vel: { x: 0, y: key === 'burn' ? 1.5 : 0.5, z: 0 } });
        }
      } else s.dps = 0;
    }
    if (!this.alive) return;

    const frozenNow = this.frozen > 0;
    const slow = frozenNow ? 0 : clamp(1 - this.frost * 0.3, 0.3, 1);
    const pos = this.group.position;
    const toPlayer = new THREE.Vector3(arena.pos.x - pos.x, 0, arena.pos.z - pos.z);
    const dist = toPlayer.length();
    toPlayer.normalize();
    if (!frozenNow) {
      const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
      let d = targetYaw - this.body.rotation.y;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      this.body.rotation.y += d * Math.min(1, dt * 3 * slow);
    }
    const canMove = this.root <= 0 && this.stun <= 0 && !frozenNow;
    let walking = false;
    if (dist < 6) this.aggro = true;
    if (canMove && this.def.speed > 0 && this.aggro) {
      const reach = this.def.radius + (this.type === 'wisp' ? 2.6 : 1.1);
      if (dist > reach) { pos.addScaledVector(toPlayer, this.def.speed * slow * dt); walking = true; }
      if (this.type === 'wisp') {
        const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x);
        pos.addScaledVector(side, Math.sin(t * 1.3 + this.phase) * 1.6 * slow * dt);
      }
    }
    pos.addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-5 * dt));
    pos.y = damp(pos.y, 0, 6, dt);
    const r = Math.hypot(pos.x, pos.z), lim = arena.radius - this.def.radius;
    if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; }

    // wobble spring
    this.wobbleV.x += (-this.wobble.x * 90 - this.wobbleV.x * 7) * dt;
    this.wobbleV.y += (-this.wobble.y * 90 - this.wobbleV.y * 7) * dt;
    this.wobble.addScaledVector(this.wobbleV, dt);
    this.body.rotation.x = clamp(this.wobble.x * 0.22, -0.5, 0.5);
    this.body.rotation.z = clamp(this.wobble.y * 0.22, -0.5, 0.5);

    if (this.type === 'golem' || this.type === 'colossus') {
      const sp = walking ? Math.sin(t * 5 * slow + this.phase) : 0;
      this.legs[0].rotation.x = sp * 0.5; this.legs[1].rotation.x = -sp * 0.5;
      this.attackCd -= dt * slow * (this.stun > 0 ? 0 : 1);
      if (this.attackCd <= 0 && dist < this.def.radius + 1.7) { this.attackCd = 2.6; this.swing = 1; }
      if (this.swing > 0) {
        const before = this.swing;
        this.swing -= dt * 1.4 * slow;
        const k = 1 - this.swing;
        const a = k < 0.55 ? -2.4 * (k / 0.55) : -2.4 + 3.2 * Math.min(1, (k - 0.55) / 0.15);
        this.arms[0].rotation.x = a; this.arms[1].rotation.x = a;
        if (before > 0.34 && this.swing <= 0.34) {
          arena.fx.ring(new THREE.Vector3(pos.x + toPlayer.x * 1.2, 0.05, pos.z + toPlayer.z * 1.2), 0xffa060, 0.2, this.type === 'colossus' ? 4 : 1.8, 0.4);
          if (dist < this.def.radius + (this.type === 'colossus' ? 2.8 : 1.9)) arena.hurt(this.type === 'colossus' ? 22 : 8, toPlayer);
        }
      } else {
        this.arms[0].rotation.x = -sp * 0.5; this.arms[1].rotation.x = sp * 0.5;
      }
    } else if (this.type === 'wisp') {
      this.body.position.y = Math.sin(t * 2.3 + this.phase) * 0.18;
      if (!frozenNow) {
        this.core.rotation.y += dt * 1.5;
        this.shards.forEach((s, i) => {
          const a = t * 2 * slow + (i / 5) * TAU;
          s.position.set(Math.cos(a) * 0.5, 1.2 + Math.sin(a * 2) * 0.12, Math.sin(a) * 0.5);
          s.rotation.z = Math.cos(a) * 0.4;
        });
      }
    }

    // tint: white hit flash, icy when frozen
    for (const m of this.mats) {
      const base = m.userData.baseEm;
      m.emissive.copy(base);
      if (frozenNow) m.emissive.lerp(new THREE.Color(0x3fa8ff), 0.75);
      else if (this.frost > 0.4) m.emissive.lerp(new THREE.Color(0x2a6ab0), 0.35);
      if (this.flash > 0) m.emissive.lerp(new THREE.Color(0xffffff), Math.min(1, this.flash));
    }
    this.bar.quaternion.copy(arena.camera.quaternion);
    const frac = clamp(this.hp / this.maxHp);
    this.fill.scale.x = Math.max(0.001, frac);
    this.fill.position.set(-(1 - frac) / 2, 0, 0.001);
  }

  dispose() {
    this.group.removeFromParent();
    this.mats.forEach((m) => m.dispose());
  }
}
