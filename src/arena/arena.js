// The proving grounds: a floating arena where every construction choice shows up in how the weapon fights.
import * as THREE from 'three';
import { clamp, damp, lerp, rand, ease, TAU } from '../core/util.js';
import { toon, glow, mesh, crystal, box, mergeStatic } from '../core/toon.js';
import { flagstones, magicCircle } from '../core/textures.js';
import { buildSky, island } from '../world/sky.js';
import { Effects } from '../fx/effects.js';
import { Arm, orientFist } from '../world/hands.js';
import { h } from '../ui/hud.js';
import { ELEMENTS, TIERS, GUARDS, POMMELS, tierOf } from '../data/content.js';
import { buildWeapon, computeStats } from '../craft/weapon.js';
import { Enemy } from './enemies.js';
import { MOVES, CHARGE, IDLE, IDLE_POLE, samplePose, timeline } from './moves.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const TRAIL = 40;

export class Arena {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.radius = 13;
    this.build();
    this.fx = new Effects(this.scene);
    this.pos = V(0, 0, 7);
    this.knock = V();
    this.enemies = [];
    this.shots = [];
    this.timers = [];
    this.view = null;
    this.active = false;
    this.buildViewmodel();
    this.buildTrail();
  }

  get camera() { return this.game.camera; }

  build() {
    const s = this.scene;
    s.add(buildSky({ top: 0x2b2f86, mid: 0x7a6fd8, low: 0xffc9a8, warm: 0xffb070 }));
    s.fog = new THREE.Fog(0xb9a6e0, 40, 150);
    s.add(new THREE.HemisphereLight(0xd0ccff, 0x6a4660, 1.5));
    const sun = new THREE.DirectionalLight(0xffe2c0, 2.1);
    sun.position.set(9, 15, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 45 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    s.add(sun);
    const back = new THREE.DirectionalLight(0x8fb0ff, 0.8);
    back.position.set(-8, 5, 9);
    s.add(back);

    const stage = new THREE.Group();
    s.add(stage);
    const R = this.radius;
    const tex = flagstones(17, ['#a893a0', '#938aa6', '#b09c98', '#8a7d98'], '#3a2a40');
    tex.repeat.set(7, 7);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 0.4, 72), toon(0xffffff, { map: tex, rim: 0 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const rock = toon(0x6a5278), rock2 = toon(0x503c62), gold = toon(0xe6ad48), stone = toon(0xbfb0c8), dark = toon(0x7a6a90);
    mesh(new THREE.CylinderGeometry(R + 0.5, R - 0.2, 1.1, 48, 1, true), stone, 0, -0.56, 0, stage);
    mesh(new THREE.TorusGeometry(R + 0.42, 0.12, 6, 96).rotateX(Math.PI / 2), gold, 0, 0.02, 0, stage);
    const cone = mesh(new THREE.ConeGeometry(R - 0.4, 12, 14, 3).toNonIndexed(), rock, 0, -7.1, 0, stage);
    cone.rotation.x = Math.PI;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const c = mesh(new THREE.ConeGeometry(2 + (i % 3), 5 + (i % 4) * 1.6, 6).toNonIndexed(), rock2, Math.cos(a) * 7.5, -4 - (i % 3), Math.sin(a) * 7.5, stage);
      c.rotation.x = Math.PI;
    }
    // ring of broken pillars with crystals
    this.crystals = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.31;
      const x = Math.cos(a) * (R - 0.35), z = Math.sin(a) * (R - 0.35);
      const hgt = [4.6, 2.2, 3.7, 1.4, 4.1][i % 5];
      mesh(box(1.0, 0.35, 1.0, 1), dark, x, 0.17, z, stage).rotation.y = -a;
      const col = mesh(new THREE.CylinderGeometry(0.3, 0.36, hgt, 9), stone, x, 0.35 + hgt / 2, z, stage);
      col.castShadow = true;
      mesh(new THREE.TorusGeometry(0.34, 0.06, 5, 14).rotateX(Math.PI / 2), gold, x, 0.65, z, stage);
      if (hgt > 3) {
        mesh(box(0.85, 0.25, 0.85, 1), dark, x, 0.45 + hgt, z, stage).rotation.y = -a;
        const c = mesh(crystal(0.2, 0.9, 6), glow(i % 2 ? 0x6fe0ff : 0xc98aff, 1.5), x, 0.9 + hgt, z, s);
        c.userData.base = c.position.y;
        this.crystals.push(c);
      }
    }
    stage.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    mergeStatic(stage);
    const circle = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: magicCircle(5), color: new THREE.Color(0x7fb8ff).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.012;
    s.add(circle);
    this.floorCircle = circle;
    for (const [r, d, seed, x, y, z, opts] of [
      [11, 14, 41, 6, 2, -72, { castle: true, trees: 14, fall: true }], [5, 8, 43, -36, 6, -40, { trees: 9, fall: true }],
      [3, 5, 47, 30, 10, -30, { trees: 6, fall: true }], [6, 9, 53, 44, -6, 20, { trees: 10 }], [4, 6, 59, -40, -2, 34, { trees: 8, fall: true }],
      [2, 3, 61, -18, 13, -34, { trees: 3 }], [8, 10, 67, 5, -18, 55, { trees: 14 }],
    ]) {
      const isl = island(r, d, seed, opts);
      isl.position.set(x, y, z);
      s.add(isl);
    }
  }

  buildViewmodel() {
    this.vm = new THREE.Group();
    this.scene.add(this.vm);
    this.holder = new THREE.Group();
    this.vm.add(this.holder);
    this.armRoot = new THREE.Group();
    this.armScale = 0.82;
    this.armRoot.scale.setScalar(this.armScale);
    this.vm.add(this.armRoot);
    this.right = new Arm(this.armRoot, 1);
    this.left = new Arm(this.armRoot, -1);
    this.curPose = { p: IDLE.p.clone(), q: IDLE.q.clone() };
    this.vmLight = new THREE.PointLight(0xffe8d0, 1.2, 3, 1.5);
    this.vmLight.position.set(-0.3, 0.2, 0.1);
    this.vm.add(this.vmLight);
  }

  buildTrail() {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(TRAIL * 2 * 3), al = new Float32Array(TRAIL * 2), idx = [];
    for (let i = 0; i < TRAIL - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('al', new THREE.BufferAttribute(al, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() } },
      vertexShader: 'attribute float al; varying float vA; varying float vE; void main(){ vA = al; vE = mod(float(gl_VertexID), 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 c1, c2; varying float vA; varying float vE; void main(){ vec3 c = mix(c2, c1, smoothstep(0.35, 0.9, vE)) + step(0.9, vE) * c1; gl_FragColor = vec4(c, vA * smoothstep(0.0, 0.6, vE)); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.trail = new THREE.Mesh(g, m);
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);
    this.trailPts = [];
  }

  // ------------------------------------------------------------------ lifecycle

  enter(w) {
    this.active = true;
    this.w = w;
    this.pos.set(0, 0, 6.2);
    this.knock.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.08;
    this.jumpY = 0;
    this.hp = 100;
    this.ult = 0;
    this.total = 0;
    this.best = 0;
    this.kills = 0;
    this.chain = 0;
    this.chainT = 0;
    this.maxChain = 0;
    this.log = [];
    this.time = 0;
    this.action = null;
    this.queued = false;
    this.comboStep = 0;
    this.comboT = 0;
    this.tempo = 0;
    this.charging = false;
    this.charge = 0;
    this.heavyCd = 0;
    this.dashCd = 0;
    this.dashT = 0;
    this.hitCount = 0;
    this.bob = 0;
    this.sway = V();
    this.locked = false;
    this.lockFailed = false;
    this.drag = null;
    this.hudClock = 0;
    this.pendingEvolve = false;
    this.thrownActive = false;
    this.spinA = 0;
    this.assist = 0;
    this.loadWeapon();
    this.spawn();
    this.buildHud();
    this.updateCamera(0);
    this.game.hud.banner(w.name, `${TIERS[this.st.tier].name} ${this.st.cls.name}`, TIERS[this.st.tier].css);
  }

  loadWeapon() {
    const w = this.w;
    this.catchWeapon();
    this.view?.dispose();
    this.thrown?.dispose();
    this.st = computeStats(w);
    const st = this.st;
    this.view = buildWeapon(w, { effects: true, stats: st, line: 2.4 });
    this.thrown = buildWeapon(w, { effects: false, stats: st, line: 2.4 });
    this.thrown.group.visible = false;
    this.scene.add(this.thrown.group);
    const pole = !!st.cls.polearm;
    this.vmScale = pole ? 0.44 : st.cls.twoHand ? 0.46 : st.clsId === 'dagger' ? 0.62 : 0.52;
    this.view.group.scale.setScalar(this.vmScale);
    this.view.group.position.set(0, -this.view.handY * this.vmScale, 0);
    this.holder.add(this.view.group);
    this.idlePose = pole ? IDLE_POLE : IDLE;
    this.curPose.p.copy(this.idlePose.p);
    this.curPose.q.copy(this.idlePose.q);
    this.twoHands = pole || !!st.cls.twoHand;
    this.left.visible = this.twoHands;
    this.trail.material.uniforms.c1.value.set(st.colors[0]).multiplyScalar(2.2);
    this.trail.material.uniforms.c2.value.set(st.colors[1]).multiplyScalar(1.1);
    this.color = st.colors[0];
    this.color2 = st.colors[1];
    this.scoreBase = st.score - Math.min(48, (w.xp || 0) / 28);
    const P = w.parts || {};
    this.guard = (P.guard && GUARDS[P.guard]) || {};
    this.pommel = (P.pommel && POMMELS[P.pommel]) || {};
    this.knockMul = (this.guard.knock || 1) * (this.pommel.knock || 1) * (0.6 + st.mass * 0.45);
  }

  traitStrength(id) { return this.st.mat.traits.find((t) => t.id === id)?.strength || 0; }
  elementV(id) { return this.st.elements.find((e) => e.id === id)?.v || 0; }

  spawn() {
    this.enemies.forEach((e) => e.dispose());
    const mk = (type, x, z) => new Enemy(type, V(x, 0, z), this.scene);
    this.enemies = [
      mk('dummy', -2.6, 1.2), mk('dummy', 0, 0.2), mk('dummy', 2.6, 1.2),
      mk('golem', -5, -5), mk('golem', 5, -5.5),
      mk('wisp', 0.5, -7.5), mk('wisp', -8, 0),
    ];
  }

  summonColossus() {
    const old = this.enemies.find((e) => e.type === 'colossus');
    if (old?.alive) { this.game.hud.toast('The colossus is already here.'); return; }
    if (old) { old.dispose(); this.enemies = this.enemies.filter((e) => e !== old); }
    const c = new Enemy('colossus', V(0, 0, -7.5), this.scene);
    this.enemies.push(c);
    this.fx.pillar(V(0, 0, -7.5), 0xff7040, 2, 14, 1.2);
    this.fx.ring(V(0, 0.1, -7.5), 0xff9050, 0.5, 8, 0.9);
    this.game.shake(0.14);
    this.game.sound.thud(0.7);
    this.game.sound.swell(80, 1.6);
    this.game.hud.banner('Crystal Colossus', 'A worthy target', '#ff9a6a');
  }

  exit() {
    if (!this.active) return;
    this.catchWeapon();
    this.active = false;
    this.game.persist();
    document.exitPointerLock?.();
    this.el?.remove();
    this.el = null;
    this.enemies.forEach((e) => e.dispose());
    this.enemies = [];
    this.clearShots();
    this.timers = [];
    this.view?.dispose();
    this.thrown?.dispose();
    this.view = this.thrown = null;
    this.fx.clear();
    this.trailPts = [];
    this.game.hud.cross.classList.add('hidden');
  }

  clearShots() {
    this.shots.forEach((s) => s.obj && this.fx.dispose(s.obj));
    this.shots = [];
  }

  // ------------------------------------------------------------------ HUD

  buildHud() {
    const st = this.st;
    const meter = (cls) => h('div', { class: `meter ${cls}` }, h('i'));
    this.ui = {
      name: h('strong'), sub: h('div', { class: 'lab' }),
      hp: meter('hp'), ult: meter('ult'), xp: meter('xp'),
      ultLab: h('div', { class: 'lab' }, h('span'), h('span')), xpLab: h('div', { class: 'lab' }, h('span'), h('span')),
      total: h('b'), dps: h('b'), bestHit: h('b'), kills: h('b'), chain: h('b'),
      hits: h('div', { class: 'hits' }), chargeEl: h('div', { class: 'charge hidden' }, h('i')),
    };
    const u = this.ui;
    const btn = (label, fn, primary, act) => h('button', { class: `btn ${primary ? 'primary' : ''}`, 'data-act': act, onclick: (e) => { this.game.sound.ui(); e.currentTarget.blur(); fn(); } }, label);
    this.el = h('div', { id: 'arena' },
      h('div', { id: 'arenaPops' }),
      h('div', { class: 'vitals plate' }, u.name, u.sub, h('div', { class: 'lab' }, h('span', {}, 'Health'), h('span')), u.hp, u.ultLab, u.ult, u.xpLab, u.xp),
      h('div', { class: 'report plate' },
        h('span', {}, 'Total damage'), u.total, h('span', {}, 'Damage per second'), u.dps, h('span', {}, 'Biggest hit'), u.bestHit, h('span', {}, 'Longest chain'), u.chain, h('span', {}, 'Foes felled'), u.kills),
      h('div', { class: 'actions' },
        btn('Summon colossus', () => this.summonColossus(), false, 'colossus'),
        btn('Reset targets', () => this.spawn(), false, 'reset'),
        btn('Back to the forge', () => this.game.leaveArena(), true, 'leave')),
      h('div', { class: 'controls plate keys' },
        [['Click or J', 'Attack'], ['Hold right or F', st.cls.heavyName], ['Q', 'Ultimate'], ['WASD, Shift', 'Move, sprint'], ['Space', 'Dash'], ['Esc', 'Free mouse, leave']].map(([k, v]) => [h('kbd', {}, k), h('span', {}, v)])),
      u.hits, u.chargeEl,
    );
    this.game.hud.root.append(this.el);
    this.game.hud.cross.classList.remove('hidden');
    this.refreshHud();
  }

  ultName() {
    const st = this.st;
    if (st.enchant) return st.enchant.name;
    return st.elements.length ? `${ELEMENTS[st.elements[0].id].name} Burst` : 'Grand Strike';
  }

  refreshHud() {
    const u = this.ui, st = this.st, w = this.w;
    if (!u || !this.el) return;
    const tier = TIERS[st.tier];
    u.name.textContent = w.name;
    u.name.style.color = tier.css;
    u.sub.textContent = `${tier.name} ${st.cls.name}, ${st.mat.name}`;
    u.hp.firstChild.style.width = `${this.hp}%`;
    u.ult.firstChild.style.width = `${this.ult}%`;
    u.ult.classList.toggle('full', this.ult >= 100);
    u.ultLab.children[0].textContent = this.ultName();
    u.ultLab.children[1].textContent = this.ult >= 100 ? 'Press Q' : `${Math.floor(this.ult)}%`;
    const score = this.scoreBase + Math.min(48, (w.xp || 0) / 28);
    const next = TIERS[st.tier + 1];
    let frac = 1, label = 'Fully evolved', right = '';
    if (next) {
      if (this.scoreBase + 48 < next.min) { frac = Math.min(1, (w.xp || 0) / (48 * 28)); label = 'Evolution capped'; right = 'craft a finer one'; }
      else { frac = clamp((score - tier.min) / (next.min - tier.min)); label = `Evolving to ${next.name}`; right = `${Math.floor(frac * 100)}%`; }
    }
    u.xp.firstChild.style.width = `${frac * 100}%`;
    u.xpLab.children[0].textContent = label;
    u.xpLab.children[1].textContent = right;
    const now = this.time;
    this.log = this.log.filter((l) => now - l[0] < 4);
    const sum = this.log.reduce((a, l) => a + l[1], 0);
    u.total.textContent = Math.round(this.total).toLocaleString('en-US');
    u.dps.textContent = Math.round(sum / 4).toLocaleString('en-US');
    u.bestHit.textContent = Math.round(this.best).toLocaleString('en-US');
    u.chain.textContent = this.maxChain;
    u.kills.textContent = this.kills;
    u.hits.textContent = this.chain >= 3 ? `${this.chain} hit chain` : '';
  }

  // ------------------------------------------------------------------ geometry

  forward(out = V()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  rightDir(out = V()) { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  chest() { return V(this.pos.x, 1.25 + this.jumpY, this.pos.z); }
  ahead(d, y = 0) { return this.forward().multiplyScalar(d).add(V(this.pos.x, y, this.pos.z)); }

  inCone(e, reach, arc) {
    const dx = e.group.position.x - this.pos.x, dz = e.group.position.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d - e.def.radius > reach) return false;
    if (arc >= 6 || d < e.def.radius + 0.55) return true;
    const f = this.forward();
    const ang = Math.acos(clamp((dx * f.x + dz * f.z) / (d || 1), -1, 1));
    return ang <= arc / 2 + Math.atan(e.def.radius / Math.max(0.4, d));
  }

  nearest(from, maxD = 30, skip = null) {
    let best = null, bd = maxD;
    for (const e of this.enemies) {
      if (!e.alive || (skip && skip.has(e))) continue;
      const d = Math.hypot(e.group.position.x - from.x, e.group.position.z - from.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  within(centre, r) { return this.enemies.filter((e) => e.alive && Math.hypot(e.group.position.x - centre.x, e.group.position.z - centre.z) - e.def.radius <= r); }

  later(delay, fn) { this.timers.push({ t: delay, fn }); }

  // ------------------------------------------------------------------ damage

  damage(e, amount, { color = '#ffffff', crit = false, dot = false } = {}) {
    if (!e.alive || !this.active) return 0;
    amount = Math.max(1, Math.round(amount));
    const dealt = Math.min(amount, e.hp);
    e.hp -= amount;
    e.aggro = true;
    this.total += amount;
    this.log.push([this.time, amount]);
    if (!dot && amount > this.best) this.best = amount;
    const p = e.centre;
    p.x += rand(-0.35, 0.35); p.z += rand(-0.2, 0.2); p.y += rand(0.1, 0.7);
    this.game.popupWorld(p, crit ? `${amount}!` : String(amount), `dmg ${crit ? 'crit' : ''}`, crit ? '#ffe27a' : color);
    this.gainXp(dealt / 42);
    if (!dot) this.ult = Math.min(100, this.ult + Math.min(7, amount * 0.025));
    if (e.hp <= 0) this.kill(e);
    return amount;
  }

  gainXp(x) {
    const w = this.w;
    w.xp = (w.xp || 0) + x * (this.pommel.xp || 1);
    const tier = tierOf(Math.round(this.scoreBase + Math.min(48, w.xp / 28)));
    if (tier > this.st.tier && !this.pendingEvolve) { this.pendingEvolve = true; this.later(0.35, () => this.evolve()); }
  }

  evolve() {
    this.pendingEvolve = false;
    const before = this.st.tier;
    this.action = null;
    this.charging = false;
    this.clearShots();
    this.loadWeapon();
    const st = this.st;
    if (st.tier <= before) return;
    const base = V(this.pos.x, 0, this.pos.z);
    this.fx.pillar(this.ahead(1.6), TIERS[st.tier].color, 0.6, 12, 1.4);
    for (let i = 0; i < 3; i++) this.later(i * 0.16, () => this.fx.ring(V(this.pos.x, 0.08 + i * 0.5, this.pos.z), i % 2 ? this.color : TIERS[st.tier].color, 0.5, 6 + i, 0.8));
    this.fx.decal(V(base.x, 0.03, base.z), TIERS[st.tier].color, 6, 2.2);
    this.fx.sparks.burst(this.ahead(1.4, 1.3), 140, { color: TIERS[st.tier].color, speed: 6, life: 1.4, size: 0.02, gravity: 3, floor: 0 });
    this.game.screenFlash(TIERS[st.tier].color, 0.55);
    this.game.shake(0.09);
    this.game.sound.fanfare();
    this.game.hud.banner(`Evolved: ${TIERS[st.tier].name}`, `${this.w.name} awakens further`, TIERS[st.tier].css);
    for (const e of this.within(this.pos, 5)) { e.push(V(e.group.position.x - this.pos.x, 0, e.group.position.z - this.pos.z).normalize(), 6); this.damage(e, st.damage, { color: TIERS[st.tier].css }); }
    this.game.persist();
    this.refreshHud();
  }

  kill(e) {
    if (!e.alive) return;
    e.alive = false;
    e.group.visible = false;
    e.respawn = 3.6;
    this.kills++;
    this.w.kills = (this.w.kills || 0) + 1;
    this.ult = Math.min(100, this.ult + 9);
    const p = e.centre;
    this.fx.debris.emit(p, e.type === 'colossus' ? 90 : 28, { color: e.def.color, speed: e.type === 'colossus' ? 7 : 3.6, size: e.type === 'colossus' ? 0.28 : 0.11, life: 2, floor: 0 });
    this.fx.sparks.burst(p, 40, { color: this.color, speed: 5, life: 0.9, size: 0.022, floor: 0 });
    this.fx.flash(p, this.color, 2.2, 0.28, 2.4);
    this.fx.shell(p, this.color, 0.2, e.type === 'colossus' ? 5 : 1.7, 0.45);
    this.game.sound.thud(0.5);
    this.gainXp(e.type === 'colossus' ? 260 : 22);
    if (this.elementV('radiant') > 0) this.smite(p, this.st.damage * 0.5 * this.elementV('radiant'));
    if (e.type === 'colossus') {
      this.game.hud.banner('Colossus shattered', `Felled by ${this.w.name}`, '#ffe27a');
      this.game.sound.fanfare();
      this.game.shake(0.2);
      this.game.hitStop(0.25);
    }
  }

  hurt(amount, from) {
    if (!this.active || this.dashT > 0) return;
    this.hp -= amount;
    this.knock.addScaledVector(from, 5);
    this.game.screenFlash(0xff2040, 0.28);
    this.game.shake(0.05);
    this.game.sound.thud(0.45);
    if (this.hp <= 0) {
      this.hp = 100;
      this.game.hud.toast('Knocked flat. The proving grounds put you back on your feet.');
      for (const e of this.enemies) e.push(V(e.group.position.x - this.pos.x, 0, e.group.position.z - this.pos.z).normalize(), 9);
      this.fx.ring(V(this.pos.x, 0.2, this.pos.z), 0xffffff, 0.5, 7, 0.6);
    }
  }

  smite(p, dmg) {
    const base = V(p.x, 0, p.z);
    this.fx.pillar(base, 0xffc85a, 0.38, 12, 0.5);
    this.fx.ring(V(p.x, 0.08, p.z), 0xfff0b0, 0.2, 2.2, 0.45);
    for (const e of this.within(base, 1.9)) this.damage(e, dmg, { color: '#fff0b0' });
    this.game.sound.element('radiant', 0.8);
  }

  burst(p, radius, dmg, color, cssColor, force = 3) {
    this.fx.shell(p, color, 0.2, radius, 0.4);
    this.fx.ring(V(p.x, 0.08, p.z), color, 0.2, radius * 1.15, 0.45);
    for (const e of this.within(p, radius)) {
      e.push(V(e.group.position.x - p.x, 0, e.group.position.z - p.z).normalize(), force);
      this.damage(e, dmg, { color: cssColor });
    }
  }

  // a direct blow from the weapon: criticals, elements, metal traits and fittings all apply here
  strike(e, mul, { heavy = false, point = null, dir = null, light = false } = {}) {
    if (!e.alive) return;
    const st = this.st, fx = this.fx;
    const black = st.enchant?.key === 'storm+void' ? 0.12 : 0;
    const crit = Math.random() < st.crit + black;
    let dmg = st.damage * mul * (crit ? 2.1 : 1) * rand(0.92, 1.08) * (1 + e.weak * 0.3) * (e.frozen > 0 ? 1.15 : 1);
    const p = point || e.centre.add(V(this.pos.x - e.group.position.x, 0, this.pos.z - e.group.position.z).normalize().multiplyScalar(e.def.radius * 0.7));
    const away = dir || V(e.group.position.x - this.pos.x, 0, e.group.position.z - this.pos.z).normalize();
    this.hitCount++;
    this.chain++;
    this.chainT = 2.4;
    this.maxChain = Math.max(this.maxChain, this.chain);

    e.flash = 1;
    e.push(away, this.knockMul * (heavy ? 3.4 : 1.25));
    fx.flash(p, crit ? 0xfff0a0 : this.color, crit ? 1.5 : 0.9, crit ? 0.22 : 0.16, 2.6);
    fx.sparks.burst(p, crit ? 36 : 16, { color: this.color, speed: crit ? 6 : 3.8, life: 0.55, size: 0.018, floor: 0, dir: V(away.x * 0.4, 0.35, away.z * 0.4) });
    fx.debris.emit(p, 4, { color: e.def.color, speed: 2.4, size: 0.05, life: 0.9, floor: 0 });
    fx.light(p, this.color, 7, 0.18);
    if (!light) {
      this.game.hitStop(crit ? 0.085 : heavy ? 0.07 : 0.038);
      this.game.shake(crit ? 0.05 : heavy ? 0.045 : 0.018 * Math.min(2, st.mass));
    }
    this.game.sound.impact(clamp(0.5 + st.mass * 0.35 + (crit ? 0.3 : 0), 0.4, 1.3));
    if (st.a.cls === 'hammer' || st.a.cls === 'club') this.game.sound.thud(0.4); else this.game.sound.clink(rand(0.7, 1.1));

    const shattered = heavy && e.frozen > 0;
    this.damage(e, dmg, { crit, color: '#ffffff' });
    if (shattered) {
      e.frozen = 0;
      fx.debris.emit(p, 26, { color: 0xbfefff, speed: 4, size: 0.08, life: 1.3, floor: 0 });
      this.damage(e, dmg * 0.7, { color: '#bff4ff' });
      this.game.popupWorld(e.top, 'Shattered', 'dmg', '#bff4ff');
      this.game.sound.element('frost', 1.2);
    }

    // essences
    for (const { id, v } of st.elements.slice(0, 3)) {
      const E = ELEMENTS[id];
      if (id === 'fire') {
        e.burn.t = 3.2; e.burn.dps = Math.max(e.burn.dps, dmg * 0.17 * v);
        fx.sparks.burst(p, 8, { color: E.color, speed: 2, life: 0.7, size: 0.016, gravity: -2 });
      } else if (id === 'frost') {
        if (e.frozen <= 0) {
          e.frost += 0.3 * v + (heavy ? 0.25 : 0);
          if (e.frost >= 1) {
            e.frost = 0; e.frozen = 2.0;
            fx.iceBurst(V(e.group.position.x, 0, e.group.position.z), 9, e.def.radius + 0.25, 1.1, 1.8);
            this.game.sound.element('frost', 1);
          }
        }
        for (let i = 0; i < 5; i++) fx.glows.emit(p, { color: E.color2, intensity: 1.5, size: 0.12, life: 0.5, vel: { x: rand(-1, 1), y: rand(-0.5, 1), z: rand(-1, 1) } });
      } else if (id === 'storm') {
        const hitSet = new Set([e]);
        let from = e;
        const jumps = 1 + Math.floor(v);
        for (let j = 0; j < jumps; j++) {
          const nx = this.nearest(from.group.position, 6, hitSet);
          if (!nx) break;
          hitSet.add(nx);
          fx.lightning(from.centre, nx.centre, E.color2, 0.22, 0.05);
          fx.lightning(from.centre, nx.centre, E.color, 0.18, 0.025);
          this.damage(nx, dmg * 0.24 * v, { color: E.css });
          from = nx;
        }
        fx.lightning(p, p.clone().add(V(rand(-0.8, 0.8), rand(0.3, 1.2), rand(-0.8, 0.8))), E.color2, 0.14, 0.025);
      } else if (id === 'void') {
        e.weak = Math.min(1, e.weak + 0.22 * v);
        for (const o of this.within(e.group.position, 4)) {
          if (o === e || o.type === 'dummy') continue;
          o.push(V(e.group.position.x - o.group.position.x, 0, e.group.position.z - o.group.position.z).normalize(), 2.6 * v);
        }
        fx.shell(p, E.color, 0.55 * Math.min(1.4, v), 0.05, 0.28, { dark: true });
      } else if (id === 'nature') {
        e.poison.t = 4; e.poison.dps = Math.max(e.poison.dps, dmg * 0.1 * v);
        if (Math.random() < 0.28 * v) {
          e.root = 2.2;
          fx.vineBurst(V(e.group.position.x, 0, e.group.position.z), 6, e.def.radius + 0.15, 1.2, 1.9);
          this.game.sound.element('nature', 0.9);
        }
        for (let i = 0; i < 4; i++) fx.debris.emit(p, 1, { color: E.color, speed: 2, size: 0.045, life: 1, floor: 0 });
      } else if (id === 'radiant') {
        if (crit) this.smite(e.centre, dmg * 0.45 * v);
        fx.glow(p, E.color, 0.9, 0.25, 1.4);
      }
    }

    // metal traits
    let s;
    if ((s = this.traitStrength('stagger'))) e.stun = Math.max(e.stun, 0.8 * s);
    if ((s = this.traitStrength('resonance')) && this.hitCount % 3 === 0) {
      this.burst(e.centre, 3.2 * (0.6 + s * 0.4), st.damage * 0.45 * s, 0xffc060, '#ffcf8a', 3.5);
      this.game.sound.chime(330, 3, 0.1);
    }
    if ((s = this.traitStrength('echo'))) {
      const amt = dmg * 0.38 * s;
      this.later(0.2, () => {
        if (!e.alive) return;
        const c = e.centre;
        fx.slashArc(c, this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rand(0, TAU))), 0xcfe8ff, 0.85, 0.3, 2.2, 0.22);
        e.flash = 0.7;
        this.damage(e, amt, { color: '#cfe8ff' });
        this.game.sound.clink(1.5);
      });
    }
    if ((s = this.traitStrength('wyrmfire'))) {
      const burning = e.burn.t > 0;
      e.burn.t = 3; e.burn.dps = Math.max(e.burn.dps, dmg * 0.13 * s);
      if (burning && this.hitCount % 4 === 0) {
        this.burst(e.centre, 2.6, st.damage * 0.55 * s, 0xff4a20, '#ff8a4a', 4);
        fx.pillar(V(e.group.position.x, 0, e.group.position.z), 0xff6a20, 0.7, 5, 0.5);
        this.game.sound.element('fire', 1.2);
      }
    }

    // fittings
    if (this.guard.leech) {
      this.hp = Math.min(100, this.hp + Math.min(5, dmg * this.guard.leech * 0.2));
      for (let i = 0; i < 4; i++) { const to = this.chest().sub(p).multiplyScalar(1.8); fx.glows.emit(p, { color: 0xff3a5a, intensity: 2, size: 0.1, life: 0.5, vel: to, jitter: 0.15, drag: 0 }); }
    }
    if (this.guard.starburst && crit) {
      this.burst(p, 2.4, st.damage * 0.42, 0xfff0b0, '#fff2bd', 2);
      for (let i = 0; i < 6; i++) fx.flash(p.clone().add(V(rand(-1, 1), rand(-0.6, 0.9), rand(-1, 1))), 0xfff0c0, rand(0.4, 0.9), rand(0.25, 0.45), 2.4);
      this.game.sound.chime(1180, 4, 0.07);
    }
  }

  // ------------------------------------------------------------------ attacks

  aimAssist(range) {
    let best = null, bs = 0.75;
    const f = this.forward();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.group.position.x - this.pos.x, dz = e.group.position.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d - e.def.radius > range) continue;
      const ang = Math.acos(clamp((dx * f.x + dz * f.z) / (d || 1), -1, 1));
      const score = ang + d * 0.03;
      if (score < bs) { bs = score; best = { dx, dz }; }
    }
    if (best) {
      const target = Math.atan2(-best.dx, -best.dz);
      let diff = target - this.yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      this.assist = diff * 0.75;
    }
  }

  begin(keys, dur, events, extra = {}) {
    this.action = { keys, dur, t: 0, events: events.map(([at, fn]) => ({ at, fn, done: false })), ...extra };
  }

  attack() {
    if (!this.active || this.charging) return;
    if (this.action) { if (this.action.t / this.action.dur > 0.4 || this.action.kind === 'light') this.queued = true; return; }
    const st = this.st;
    if (this.comboT <= 0) { this.comboStep = 0; this.tempo = 0; }
    const name = st.cls.combo[this.comboStep % st.cls.combo.length];
    const mv = MOVES[name];
    const last = this.comboStep % st.cls.combo.length === st.cls.combo.length - 1;
    const tempoMul = this.pommel.tempo ? 1 + this.tempo * 0.09 : 1;
    const dur = clamp(mv.dur / st.speed / tempoMul, 0.17, 1.3);
    this.aimAssist(st.reach + 0.4);
    this.comboStep++;
    this.tempo = Math.min(5, this.tempo + 1);
    const heft = st.mass > 1.15 ? 0.7 : 1;
    this.begin(timeline(this.curPose, mv.keys, this.idlePose), dur, [
      [Math.max(0, mv.hit - 0.16), () => { this.game.sound.whoosh(clamp(st.speed * heft, 0.5, 2.2)); this.slashFx(mv, last); }],
      [mv.hit, () => this.resolveSwing(mv, mv.mul * (last ? 1.2 : 1))],
    ], { kind: 'light', trail: true });
  }

  slashFx(mv, big = false, scale = 1) {
    const st = this.st;
    const reach = st.reach * scale;
    const cam = this.camera;
    if (mv.thrust) {
      const dir = V(0, 0, -1).applyQuaternion(cam.quaternion);
      const from = cam.position.clone().addScaledVector(dir, 0.8).add(V(0, -0.2, 0));
      for (let i = 0; i < 14; i++) {
        const o = from.clone().add(V(rand(-0.12, 0.12), rand(-0.12, 0.12), rand(-0.12, 0.12)));
        const sp = reach * rand(3.5, 6);
        this.fx.sparks.emit(o.x, o.y, o.z, dir.x * sp, dir.y * sp, dir.z * sp, i % 2 ? this.color : this.color2, 2.6, 0.014, 0.18, 0, 1);
      }
      const tip = cam.position.clone().addScaledVector(dir, reach * 0.9).add(V(0, -0.25, 0));
      this.fx.ring(tip, this.color, 0.05, 0.5, 0.22, { up: false });
      return;
    }
    const q = cam.quaternion.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), mv.roll || 0))
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2 + 0.22));
    if (mv.flip) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2));
    const at = cam.position.clone().add(V(0, -0.36, 0));
    const radius = Math.max(1.4, reach * 0.82);
    const arc = Math.min(5.8, mv.arc * 1.05);
    this.fx.slashArc(at, q, this.color, radius, radius * (big ? 0.36 : 0.24), arc, big ? 0.34 : 0.25, this.color2);
    if (this.st.tier >= 3) this.fx.slashArc(at, q, this.color2, radius * 1.18, radius * 0.08, arc, 0.3, this.color);
    const e = st.elements[0];
    if (e) {
      const f = this.forward(), r = this.rightDir();
      for (let i = 0; i < 6 + st.tier * 3; i++) {
        const a = rand(-arc / 2, arc / 2);
        const p = this.chest().addScaledVector(f, Math.cos(a) * radius * 0.9).addScaledVector(r, Math.sin(a) * radius * 0.9);
        p.y += rand(-0.35, 0.15);
        this.fx.glows.emit(p, { color: ELEMENTS[e.id].color, intensity: 1.7, size: rand(0.08, 0.2), life: rand(0.25, 0.55), vel: { x: 0, y: rand(-0.2, 0.9), z: 0 } });
      }
    }
  }

  resolveSwing(mv, mul, opts = {}) {
    const st = this.st;
    const reach = st.reach * (mv.thrust ? 1.14 : 1) * (opts.reachMul || 1);
    let any = false;
    for (const e of this.enemies) {
      if (e.alive && this.inCone(e, reach, mv.arc)) { this.strike(e, mul, opts); any = true; }
    }
    if (mv.slam) {
      const p = this.ahead(Math.min(2.2, st.reach * 0.8), 0.06);
      this.fx.ring(p, this.color, 0.2, 1.2 + st.mass, 0.35);
      this.fx.debris.emit(p, 8, { color: 0x8a7a90, speed: 2.4, size: 0.07, life: 1, floor: 0 });
      if (st.mass > 1) this.game.shake(0.025 * st.mass);
      this.game.sound.thud(0.2 + st.mass * 0.15);
    }
    const s = this.traitStrength('spellbolt');
    if (s && !opts.noBolt) this.spellbolt(st.damage * 0.3 * s);
    return any;
  }

  spellbolt(dmg) {
    const target = this.nearest(this.pos, 16);
    if (!target) return;
    const start = this.chest().addScaledVector(this.forward(), 0.8).addScaledVector(this.rightDir(), 0.4);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glow(this.color, 3));
    core.position.copy(start);
    const vel = this.forward().multiplyScalar(5).add(V(rand(-3, 3), rand(1.5, 3.5), rand(-3, 3)));
    this.addShot({
      obj: core, pos: core.position, vel, life: 2.2, radius: 0.35, homing: target, turn: 9, speed: 13,
      trail: this.color,
      hit: (e) => {
        this.fx.flash(core.position, this.color, 0.9, 0.18);
        this.fx.ring(core.position, this.color, 0.1, 0.7, 0.25, { up: false });
        e.flash = 0.7;
        this.damage(e, dmg, { color: css(this.color) });
        this.game.sound.chime(1400, 2, 0.04);
        return true;
      },
    });
  }

  addShot(s) {
    this.scene.add(s.obj);
    s.t = 0;
    s.seen = new Set();
    this.shots.push(s);
    return s;
  }

  // -------------------------------------------------------------- heavy attack

  startCharge() {
    if (!this.active || this.charging || this.heavyCd > 0 || (this.action && this.action.kind !== 'light')) return;
    this.action = null;
    this.queued = false;
    this.charging = true;
    this.charge = 0;
    this.aimAssist(this.st.reach + 2);
    this.game.sound.swell(180, 0.9);
  }

  releaseCharge() {
    if (!this.charging) return;
    this.charging = false;
    const c = this.charge;
    this.charge = 0;
    this.heavy(0.75 + c * 0.75, c);
  }

  heavyExtras(power) {
    // effects shared by every heavy attack, from metal and fittings
    const st = this.st;
    let s;
    if (this.guard.crescent) this.crescent(st.damage * 0.75 * power);
    if (this.guard.lunge) { this.knock.addScaledVector(this.forward(), 11 * this.guard.lunge * 0.5); this.fx.ring(this.chest(), 0xffffff, 0.2, 1.4, 0.3, { up: false }); }
    if ((s = this.traitStrength('gravity'))) {
      const c = this.ahead(2.6, 1);
      this.fx.shell(c, 0x7a4aff, 3 * s + 0.5, 0.1, 0.55, { dark: true });
      for (const e of this.within(c, 7)) if (e.type !== 'dummy') e.push(V(c.x - e.group.position.x, 0, c.z - e.group.position.z).normalize(), 9 * s);
      for (const e of this.within(c, 4)) this.damage(e, st.damage * 0.4 * s * power, { color: '#b99aff' });
      this.game.sound.element('void', 1);
    }
    if ((s = this.traitStrength('starfall'))) {
      const targets = this.enemies.filter((e) => e.alive).sort((a, b) => a.group.position.distanceTo(this.pos) - b.group.position.distanceTo(this.pos)).slice(0, 4);
      const n = Math.round(4 * s) + 1;
      for (let i = 0; i < n; i++) {
        const t = targets[i % Math.max(1, targets.length)];
        const p = t ? V(t.group.position.x, 0.2, t.group.position.z) : this.ahead(rand(2, 6), 0.2).add(V(rand(-3, 3), 0, rand(-2, 2)));
        this.fx.meteor(p, 0x8ffff0, (at) => {
          this.burst(at, 1.9, st.damage * 0.5 * s * power, 0x8ffff0, '#a8fff2', 3);
          this.fx.pillar(V(at.x, 0, at.z), 0x8ffff0, 0.35, 8, 0.4);
          this.game.shake(0.03);
          this.game.sound.impact(0.8);
        }, 0.12 + i * 0.14);
      }
    }
    if ((s = this.traitStrength('spellbolt'))) for (let i = 0; i < 4; i++) this.later(i * 0.07, () => this.spellbolt(st.damage * 0.3 * s * power));
  }

  crescent(dmg) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.25, 40, 1, Math.PI * 0.12, Math.PI * 0.76), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color).multiplyScalar(2.4), transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.geometry.translate(0, -0.9, 0);
    const dir = this.forward();
    m.position.copy(this.chest()).addScaledVector(dir, 1.2).add(V(0, -0.15, 0));
    m.rotation.set(-Math.PI / 2 + 0.35, this.yaw, 0, 'YXZ');
    this.addShot({
      obj: m, pos: m.position, vel: dir.multiplyScalar(15), life: 0.9, radius: 1.2, pierce: true, trail: this.color2,
      hit: (e) => { this.strikeProc(e, dmg, this.color); return false; },
    });
  }

  strikeProc(e, dmg, color) {
    e.flash = 0.9;
    this.fx.flash(e.centre, color, 1.1, 0.2);
    this.fx.sparks.burst(e.centre, 18, { color, speed: 4, life: 0.5, size: 0.016, floor: 0 });
    this.damage(e, dmg, { color: css(color) });
  }

  heavy(power, charge) {
    const st = this.st;
    const type = st.cls.heavy;
    const spd = Math.sqrt(st.speed);
    const w = this.curPose;
    const idle = this.idlePose;
    this.heavyCd = 1.15 / spd;
    this.comboStep = 0;
    const tl = (keys) => timeline(w, keys, idle);
    const done = () => this.heavyExtras(power);
    this.game.popupWorld(this.ahead(1.8, 2.05), st.cls.heavyName, 'perfect');

    if (type === 'slam' || type === 'leap') {
      const leap = type === 'leap';
      const mv = MOVES.overhead;
      const keys = leap
        ? tl([[0.2, [0.12, 0.05, -0.46], [0.1, 0.7, 0.7], [0, 0.7, -0.7]], [0.62, [0.12, 0.07, -0.44], [0.12, 0.6, 0.79], [0, 0.79, -0.6]], [0.74, [0.05, -0.34, -0.6], [-0.06, -0.4, -0.91], [0, -0.91, 0.4]], [0.88, [0.05, -0.38, -0.58], [-0.08, -0.5, -0.86], [0, -0.86, 0.5]]])
        : tl(mv.keys);
      const impact = leap ? 0.74 : 0.55;
      const dur = (leap ? 0.95 : 0.82) / spd;
      const start = this.pos.clone();
      const target = this.nearest(this.pos, 8);
      const dist = leap ? clamp(target ? target.group.position.distanceTo(this.pos) - target.def.radius - 1 : 3.5, 0, 6) : 0;
      const fwd = this.forward();
      this.begin(keys, dur, [
        [impact - 0.12, () => { this.game.sound.whoosh(0.5); this.slashFx(mv, true, 1.15); }],
        [impact, () => {
          const centre = this.ahead(Math.min(2.4, st.reach * 0.75), 0.08);
          const radius = (leap ? 3.8 : 3.4) * (0.75 + power * 0.25);
          for (const e of this.within(centre, radius)) this.strike(e, 2.1 * power, { heavy: true, dir: V(e.group.position.x - centre.x, 0, e.group.position.z - centre.z).normalize(), light: true });
          this.fx.ring(centre, this.color, 0.3, radius * 1.2, 0.5, { intensity: 3 });
          this.fx.ring(centre, this.color2, 0.1, radius * 0.8, 0.65);
          this.fx.shell(centre, this.color, 0.3, radius * 0.7, 0.35);
          this.fx.decal(V(centre.x, 0.03, centre.z), this.color, radius * 1.6, 1.2);
          this.fx.debris.emit(centre, 36, { color: 0x8a7a92, speed: 5, size: 0.12, life: 1.6, floor: 0 });
          for (let i = 0; i < 26; i++) { const a = rand(0, TAU), r = rand(0.3, radius * 0.7); this.fx.puffs.emit(V(centre.x + Math.cos(a) * r, 0.15, centre.z + Math.sin(a) * r), { color: 0xc9b8d0, size: 0.35, grow: 0.8, life: 0.7, alpha: 0.7, vel: { x: Math.cos(a) * 2, y: 0.6, z: Math.sin(a) * 2 } }); }
          this.game.shake(0.13);
          this.game.hitStop(0.09);
          this.game.sound.thud(0.8);
          this.game.sound.impact(1.3);
          done();
        }],
      ], {
        kind: 'heavy', trail: true,
        move: leap ? (k) => {
          const q = clamp((k - 0.12) / 0.62);
          this.pos.x = start.x + fwd.x * dist * q;
          this.pos.z = start.z + fwd.z * dist * q;
          this.jumpY = Math.sin(Math.PI * q) * 1.5;
        } : null,
      });
    } else if (type === 'spin') {
      const mv = MOVES.spin;
      const dur = 0.86 / spd;
      const spinHit = (m) => {
        for (const e of this.within(this.pos, st.reach + 0.7)) this.strike(e, m * power, { heavy: true });
        for (let i = 0; i < 2; i++) {
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + rand(-0.12, 0.12), rand(-0.12, 0.12), rand(0, TAU)));
          this.fx.slashArc(V(this.pos.x, 1.0 + i * 0.25, this.pos.z), q, i ? this.color2 : this.color, st.reach + 0.5 - i * 0.2, 0.7, 6.1, 0.4, this.color2);
        }
        this.fx.ring(V(this.pos.x, 0.07, this.pos.z), this.color, 0.5, st.reach + 1.2, 0.4);
        this.game.sound.whoosh(0.8);
        this.game.shake(0.05);
      };
      this.begin(tl(mv.keys), dur, [[0.3, () => spinHit(1.2)], [0.58, () => { spinHit(1.0); done(); }]], { kind: 'heavy', trail: true });
    } else if (type === 'iai') {
      const fwd = this.forward();
      const start = this.pos.clone();
      const dist = 5.5 * (0.7 + 0.3 * power);
      const crossed = this.enemies.filter((e) => {
        if (!e.alive) return false;
        const dx = e.group.position.x - start.x, dz = e.group.position.z - start.z;
        const along = dx * fwd.x + dz * fwd.z;
        const off = Math.abs(dx * fwd.z - dz * fwd.x);
        return along > -0.5 && along < dist + 1.4 && off < e.def.radius + 1.5;
      });
      this.begin(tl([[0.1, [-0.24, -0.38, -0.5], [-0.82, -0.08, 0.57], [0, 1, 0.14]], [0.38, [-0.24, -0.38, -0.5], [-0.82, -0.08, 0.57], [0, 1, 0.14]], [0.55, [0.2, -0.18, -0.7], [0.4, 0.2, -0.9], [0.9, 0.1, 0.4]], [0.68, [0.42, -0.1, -0.5], [0.93, 0.3, 0.2], [-0.2, 0, 1]], [0.88, [0.42, -0.1, -0.5], [0.93, 0.3, 0.2], [-0.2, 0, 1]]]), 0.75 / spd, [
        [0.4, () => { this.game.sound.whoosh(2); this.slashFx(MOVES.rising, true, 1.3); this.fx.ring(this.chest(), 0xffffff, 0.2, 2, 0.25, { up: false }); }],
        [0.9, () => {
          for (const e of crossed) {
            const c = e.centre;
            const q = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rand(-0.6, 0.6)));
            this.fx.lightning(c.clone().add(V(-1.4, -0.4, 0).applyQuaternion(q)), c.clone().add(V(1.4, 0.4, 0).applyQuaternion(q)), 0xffffff, 0.3, 0.05, 6, 0.02);
            this.strike(e, 2.5 * power, { heavy: true });
          }
          this.game.hitStop(0.12);
          this.game.screenFlash(0xffffff, 0.25);
          done();
        }],
      ], {
        kind: 'heavy', trail: true,
        move: (k) => {
          const q = ease.outCubic(clamp((k - 0.38) / 0.3));
          this.pos.x = start.x + fwd.x * dist * q;
          this.pos.z = start.z + fwd.z * dist * q;
          if (k > 0.38 && k < 0.68) this.fx.glows.emit(this.chest(), { color: this.color, intensity: 1.5, size: 0.5, life: 0.35, jitter: 0.3 });
        },
      });
    } else if (type === 'blink') {
      const target = this.nearest(this.pos, 12);
      const blink = () => {
        if (target?.alive) {
          const dx = target.group.position.x - this.pos.x, dz = target.group.position.z - this.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          this.fx.shell(this.chest(), this.color, 1.2, 0.1, 0.3, { dark: true });
          this.pos.x = target.group.position.x + (dx / d) * (target.def.radius + 1);
          this.pos.z = target.group.position.z + (dz / d) * (target.def.radius + 1);
          this.yaw = Math.atan2(dx, dz);
          this.assist = 0;
          this.fx.shell(this.chest(), this.color, 0.1, 1.4, 0.3);
        } else this.knock.addScaledVector(this.forward(), 14);
        this.game.sound.element('void', 0.7);
      };
      const cut = (mv) => () => { this.slashFx(mv); this.resolveSwing(mv, 1.15 * power, { heavy: true, noBolt: true }); this.game.sound.whoosh(2); };
      const a = MOVES.slashR.keys, b = MOVES.slashL.keys;
      this.begin(tl([[0.15, [-0.05, -0.28, -0.52], [-0.88, 0.2, -0.43], [0, -1, 0]], [0.3, a[0][1], a[0][2], a[0][3]], [0.42, a[2][1], a[2][2], a[2][3]], [0.52, b[0][1], b[0][2], b[0][3]], [0.64, b[2][1], b[2][2], b[2][3]], [0.74, a[0][1], a[0][2], a[0][3]], [0.86, a[2][1], a[2][2], a[2][3]]]), 0.95 / spd, [
        [0.12, blink], [0.36, cut(MOVES.slashR)], [0.58, cut(MOVES.slashL)], [0.8, () => { cut(MOVES.slashR)(); done(); }],
      ], { kind: 'heavy', trail: true });
    } else if (type === 'flurry') {
      const keys = [];
      const events = [];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const t = 0.08 + (i / n) * 0.84;
        const ox = rand(-0.1, 0.1), oy = rand(-0.1, 0.1);
        keys.push([t, [0.3, -0.25 + oy * 0.3, -0.42], [-0.15 + ox, 0.1 + oy, -0.98], [0, -1, -0.1]]);
        keys.push([t + 0.045, [0.1 + ox, -0.18 + oy, -0.95], [-0.07 + ox, 0.07 + oy, -0.99], [0, -1, -0.07]]);
        events.push([t + 0.045, () => {
          this.slashFx(MOVES.stab);
          this.resolveSwing({ ...MOVES.stab, arc: 1.1 }, 0.46 * power, { light: i < n - 1, heavy: i === n - 1, noBolt: true });
          this.game.sound.whoosh(2.4);
          if (i === n - 1) done();
        }]);
      }
      this.begin(tl(keys), 1.25 / spd, events, { kind: 'heavy', trail: false });
    } else if (type === 'javelin' || type === 'boomerang') {
      this.throwWeapon(type, power);
    } else if (type === 'wave') {
      const mv = MOVES.overhead;
      const fwd = this.forward();
      const origin = this.pos.clone();
      this.begin(tl(mv.keys), 0.85 / spd, [
        [0.4, () => { this.game.sound.whoosh(0.6); this.slashFx(mv, true, 1.2); }],
        [0.55, () => {
          const hit = new Set();
          this.resolveSwing(mv, 1.5 * power, { heavy: true });
          for (let i = 0; i < 9; i++) {
            this.later(i * 0.055, () => {
              const p = V(origin.x + fwd.x * (1.4 + i * 1.05), 0, origin.z + fwd.z * (1.4 + i * 1.05));
              if (Math.hypot(p.x, p.z) > this.radius) return;
              const el = this.st.elements[0]?.id;
              if (el === 'frost') this.fx.iceBurst(p, 6, 0.55, 1.1 + i * 0.07, 1);
              else if (el === 'nature') this.fx.vineBurst(p, 5, 0.6, 1.3, 1.1);
              else this.fx.pillar(p, this.color, 0.45 + i * 0.03, 2.4, 0.4);
              this.fx.ring(V(p.x, 0.07, p.z), this.color2, 0.2, 1.3, 0.35);
              this.fx.debris.emit(p, 8, { color: 0x8a7a92, speed: 3.4, size: 0.1, life: 1.2, floor: 0 });
              for (const e of this.within(p, 1.2)) if (!hit.has(e)) { hit.add(e); this.strike(e, 1.7 * power, { heavy: true, light: true }); }
              this.game.shake(0.025);
              this.game.sound.thud(0.28);
            });
          }
          done();
        }],
      ], { kind: 'heavy', trail: true });
    }
  }

  throwWeapon(type, power) {
    const st = this.st;
    const javelin = type === 'javelin';
    const fwd = V(0, 0, -1).applyQuaternion(this.camera.quaternion);
    fwd.y = clamp(fwd.y, -0.12, 0.2);
    fwd.normalize();
    const obj = new THREE.Group();
    const wp = this.thrown.group;
    wp.visible = true;
    wp.position.set(0, -(this.view.topY + this.view.bottomY) / 2, 0);
    wp.rotation.set(0, 0, 0);
    const tilt = new THREE.Group();
    tilt.add(wp);
    obj.add(tilt);
    obj.position.copy(this.chest()).addScaledVector(fwd, 1.1).add(V(0, -0.1, 0));
    if (javelin) tilt.quaternion.setFromUnitVectors(UP, fwd);
    const start = obj.position.clone();
    const dist = Math.min(javelin ? 13 : 8.5, this.radius * 1.4);
    const end = start.clone().addScaledVector(fwd, dist);
    end.y = Math.max(0.8, end.y);
    const side = this.rightDir();
    const total = (javelin ? 0.95 : 1.15) / Math.sqrt(st.speed);
    const out = new Set(), back = new Set();
    this.thrownActive = true;
    this.view.group.visible = false;
    this.begin(timeline(this.curPose, javelin
      ? [[0.08, [0.4, -0.06, -0.38], [-0.1, 0.14, -0.99], [0, -1, -0.14]], [0.16, [0.14, -0.14, -0.9], [-0.08, 0.1, -0.99], [0, -1, -0.1]], [0.9, [0.3, -0.34, -0.56], [-0.2, 0.7, -0.68], [-0.7, 0, -0.7]]]
      : [[0.1, [0.5, -0.1, -0.45], [0.8, 0.5, 0.2], [0, 0, -1]], [0.2, [-0.2, -0.3, -0.6], [-0.9, 0, -0.4], [0, -1, 0]], [0.9, [0.3, -0.34, -0.56], [-0.2, 0.7, -0.68], [-0.7, 0, -0.7]]], this.idlePose), total, [
      [0.02, () => { this.game.sound.whoosh(0.9); this.heavyExtras(power); }],
    ], {
      kind: 'heavy', trail: false,
      move: (k, dt) => {
        if (!this.thrownActive) return;
        const going = k < 0.52;
        const q = going ? ease.outCubic(k / 0.52) : 1 - ease.inCubic((k - 0.52) / 0.48);
        const target = going ? start : this.chest().addScaledVector(this.forward(), 0.8);
        obj.position.lerpVectors(target, end, q);
        if (!javelin) {
          obj.position.addScaledVector(side, Math.sin(q * Math.PI) * (going ? 2.1 : -2.1));
          this.spinA += dt * 24;
          tilt.rotation.set(Math.PI / 2, 0, this.spinA);
        }
        this.fx.glows.emit(obj.position, { color: this.color, intensity: 1.6, size: 0.45, life: 0.28, jitter: 0.15 });
        const set = going ? out : back;
        for (const e of this.within(obj.position, javelin ? 0.8 : 1.4)) {
          if (set.has(e)) continue;
          set.add(e);
          this.strike(e, (javelin ? (going ? 2.6 : 1.0) : 1.45) * power, { heavy: true, point: e.centre, light: !going });
        }
        if (javelin && going && k > 0.46 && !this.speared) {
          this.speared = true;
          this.burst(end.clone(), 2.6, st.damage * 0.8 * power, this.color, css(this.color), 4);
          this.game.shake(0.06);
          this.game.sound.impact(1.2);
        }
      },
      end: () => this.catchWeapon(),
    });
    this.speared = false;
    this.scene.add(obj);
    this.thrownObj = obj;
  }

  catchWeapon() {
    if (!this.thrownActive) return;
    this.thrownActive = false;
    this.thrown.group.visible = false;
    this.scene.add(this.thrown.group);
    this.thrownObj?.removeFromParent();
    this.thrownObj = null;
    this.view.group.visible = true;
    this.game.sound.clink(0.8);
    this.game.shake(0.015);
  }

  // ------------------------------------------------------------------ ultimate

  ultimate() {
    if (!this.active || this.ult < 100) { if (this.active) { this.game.sound.deny(); this.game.popupWorld(this.ahead(1.8, 1.9), 'Not charged', 'cold'); } return; }
    if (this.thrownActive) return;
    const st = this.st;
    this.ult = 0;
    this.action = null;
    this.charging = false;
    this.heavyCd = 1.2;
    const ids = st.enchant ? st.enchant.elements : st.elements.length ? [st.elements[0].id] : [];
    const key = ids.slice().sort().join('+');
    const mag = st.enchant ? 0.8 + 0.35 * st.ritual + (st.enchant.count - 1) * 0.2 : 0.8;
    const power = st.damage * 2.6 * mag;
    const col = ids.length ? ELEMENTS[ids[0]].color : this.color;
    this.game.hud.banner(this.ultName(), st.enchant?.text || st.cls.text, ids.length ? ELEMENTS[ids[0]].css : '#ffd76a');
    this.game.sound.swell(110, 1.8);
    this.fx.decal(V(this.pos.x, 0.04, this.pos.z), col, 5, 2.2);
    const raise = [[0.18, [0.12, -0.06, -0.6], [-0.05, 0.99, -0.13], [-0.8, 0, -0.6]], [0.6, [0.12, -0.02, -0.6], [-0.03, 0.99, -0.1], [-0.8, 0, -0.6]], [0.72, [0.05, -0.34, -0.6], [-0.06, -0.4, -0.91], [0, -0.91, 0.4]], [0.86, [0.05, -0.38, -0.58], [-0.08, -0.5, -0.86], [0, -0.86, 0.5]]];
    this.begin(timeline(this.curPose, raise, this.idlePose), 1.35, [
      [0.15, () => { const p = this.ahead(0.9, 2.2); this.fx.shell(p, col, 1.1, 0.05, 0.55); this.fx.flash(p, col, 1.4, 0.55, 2.4); }],
      [0.4, () => { for (let i = 0; i < 40; i++) { const a = rand(0, TAU), r = rand(0.8, 5); this.fx.glows.emit(V(this.pos.x + Math.cos(a) * r, rand(0, 0.5), this.pos.z + Math.sin(a) * r), { color: ids.length ? ELEMENTS[ids[i % ids.length]].color : col, intensity: 2, size: 0.16, life: 1, vel: { x: 0, y: rand(1, 3.5), z: 0 } }); } }],
      [0.72, () => {
        this.game.shake(0.16);
        this.game.screenFlash(col, 0.32);
        this.game.hitStop(0.1);
        this.game.sound.impact(1.4);
        this.game.sound.thud(0.8);
        if (!ids.length) this.ultNova(power);
        ids.forEach((id, i) => this.later(i * 0.5, () => this.ultElement(id, power / Math.sqrt(ids.length))));
        this.ultFlourish(key, power, ids.length * 0.5);
        const s = this.traitStrength('starfall') || this.traitStrength('gravity');
        if (s) this.heavyExtras(1.2);
      }],
    ], { kind: 'ult', trail: true });
    this.refreshHud();
  }

  ultNova(power) {
    const c = V(this.pos.x, 0.1, this.pos.z);
    for (let i = 0; i < 3; i++) this.later(i * 0.14, () => {
      this.fx.ring(c, i % 2 ? this.color2 : this.color, 0.5, 10, 0.7, { intensity: 3, thick: 0.1 });
      this.fx.debris.emit(this.ahead(rand(1.5, 5), 0.1).add(V(rand(-3, 3), 0, rand(-3, 3))), 20, { color: 0x8a7a92, speed: 5, size: 0.13, life: 1.6, floor: 0 });
      this.game.shake(0.07);
    });
    for (const e of this.within(c, 10)) { this.strikeProc(e, power, this.color); e.push(V(e.group.position.x - c.x, 0, e.group.position.z - c.z).normalize(), 8); e.stun = 1.5; }
  }

  ultElement(id, power) {
    const E = ELEMENTS[id];
    const foes = this.enemies.filter((e) => e.alive);
    const base = (e) => V(e.group.position.x, 0, e.group.position.z);
    this.game.sound.element(id, 1.5);
    this.game.screenFlash(E.color, 0.25);
    if (id === 'fire') {
      for (let ring = 0; ring < 3; ring++) this.later(ring * 0.14, () => {
        const n = 7 + ring * 4, r = 2.4 + ring * 2.3;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + ring * 0.3;
          const p = V(this.pos.x + Math.cos(a) * r, 0, this.pos.z + Math.sin(a) * r);
          if (Math.hypot(p.x, p.z) < this.radius) this.fx.pillar(p, i % 2 ? E.color : E.color2, 0.38, 3.6, 0.65);
        }
        this.game.shake(0.05);
      });
      for (const e of foes) { this.strikeProc(e, power, E.color); this.fx.shell(e.centre, E.color2, 0.2, 1.8, 0.5); e.burn.t = 5; e.burn.dps = power * 0.12; }
    } else if (id === 'frost') {
      this.fx.ring(V(this.pos.x, 0.1, this.pos.z), E.color2, 0.5, 14, 0.8, { thick: 0.22 });
      for (const e of foes) { this.fx.iceBurst(base(e), 11, e.def.radius + 0.6, 1.9, 2.4); e.frozen = 3; this.strikeProc(e, power * 0.8, E.color); }
      for (let i = 0; i < 80; i++) this.fx.glows.emit(V(this.pos.x + rand(-9, 9), rand(2, 6), this.pos.z + rand(-9, 9)), { color: E.color2, intensity: 1.5, size: 0.09, life: rand(1, 2.4), vel: { x: rand(-0.5, 0.5), y: rand(-1.8, -0.5), z: rand(-0.5, 0.5) } });
    } else if (id === 'storm') {
      for (let w = 0; w < 3; w++) this.later(w * 0.2, () => {
        for (const e of this.enemies.filter((x) => x.alive)) {
          const sky = e.centre.add(V(rand(-2, 2), 11, rand(-2, 2)));
          this.fx.lightning(sky, base(e), E.color2, 0.26, 0.16, 18, 0.7);
          this.fx.lightning(sky, base(e), E.color, 0.2, 0.07, 18, 1.1);
          this.fx.ring(base(e).add(V(0, 0.08, 0)), E.color, 0.2, 2, 0.3);
          this.strikeProc(e, power * 0.4, E.color);
        }
        this.game.shake(0.07);
        this.game.screenFlash(0xcfe8ff, 0.2);
        this.game.sound.element('storm', 1.2);
      });
    } else if (id === 'void') {
      const c = this.ahead(4.5, 1.7);
      this.fx.shell(c, E.color, 0.2, 2.1, 1.0, { dark: true });
      this.fx.ring(c, E.color2, 4, 0.2, 0.9, { up: false });
      for (const e of foes) { if (e.type !== 'dummy') e.push(V(c.x - e.group.position.x, 0, c.z - e.group.position.z).normalize(), 14); e.weak = 1; this.fx.lightning(c, e.centre, E.color, 0.7, 0.05, 14, 0.5); }
      this.later(0.7, () => {
        this.fx.shell(c, E.color2, 0.3, 7, 0.5);
        this.fx.flash(c, E.color, 5, 0.35);
        this.fx.sparks.burst(c, 120, { color: E.color2, speed: 9, life: 0.9, size: 0.025, gravity: 1 });
        for (const e of this.enemies.filter((x) => x.alive)) this.strikeProc(e, power * 1.15, E.color);
        this.game.shake(0.13);
        this.game.sound.impact(1.4);
      });
    } else if (id === 'nature') {
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.later(i * 0.03, () => this.fx.vineBurst(V(this.pos.x + Math.cos(a) * 4.5, 0, this.pos.z + Math.sin(a) * 4.5), 4, 0.6, 1.5, 2)); }
      for (const e of foes) { this.fx.vineBurst(base(e), 9, e.def.radius + 0.5, e.def.height, 2.6); e.root = 4; e.poison.t = 6; e.poison.dps = power * 0.1; this.strikeProc(e, power * 0.8, E.color); }
      this.hp = Math.min(100, this.hp + 20);
    } else if (id === 'radiant') {
      foes.forEach((e, i) => this.later(i * 0.07, () => {
        if (!e.alive) return;
        this.fx.pillar(base(e), E.color, e.def.radius + 0.5, 16, 0.9);
        this.fx.pillar(base(e), 0xffffff, e.def.radius * 0.5, 16, 0.7);
        this.fx.ring(base(e).add(V(0, 0.08, 0)), E.color, 0.2, 2.6, 0.45);
        this.strikeProc(e, power * 1.1, E.color);
        this.game.sound.chime(900 + i * 80, 3, 0.07);
      }));
      this.hp = Math.min(100, this.hp + 25);
    }
  }

  // extra signature for particular unions
  ultFlourish(key, power, delay) {
    const c = this.ahead(5, 0);
    const big = (fn) => this.later(delay, fn);
    if (key === 'fire+frost') big(() => {
      for (const e of this.enemies.filter((x) => x.alive)) {
        const p = V(e.group.position.x, 0, e.group.position.z);
        this.fx.pillar(p, 0xe8f6ff, 0.9, 7, 0.9);
        for (let i = 0; i < 18; i++) this.fx.puffs.emit(p, { color: 0xf0f6ff, size: 0.4, grow: 1.2, life: 1.4, alpha: 0.75, vel: { x: rand(-1, 1), y: rand(2, 5), z: rand(-1, 1) } });
        this.strikeProc(e, power * 0.6, 0xe8f6ff);
      }
    });
    else if (key === 'radiant+void' || key === 'fire+radiant' || key === 'fire+radiant+void') {
      const eclipse = key !== 'fire+radiant';
      const p = c.clone().add(V(0, 3.4, 0));
      this.later(0.1, () => { this.fx.shell(p, eclipse ? 0xffb020 : 0xffe080, 0.4, 1.9, delay + 0.7, { dark: eclipse }); this.fx.ring(p, 0xffd060, 1.6, 2.6, delay + 0.7, { up: false, thick: 0.08 }); });
      this.later(delay + 0.7, () => {
        this.fx.shell(p, 0xffb040, 0.5, 11, 0.7);
        this.fx.flash(p, 0xfff0c0, 9, 0.45);
        this.fx.sparks.burst(p, 200, { color: eclipse && key !== 'radiant+void' ? 0xff5020 : 0xffd060, speed: 11, life: 1.2, size: 0.035, floor: 0 });
        for (const e of this.enemies.filter((x) => x.alive)) this.strikeProc(e, power * 0.9, 0xffc040);
        this.game.screenFlash(0xfff0c0, 0.4);
        this.game.shake(0.18);
        this.game.sound.impact(1.5);
      });
      if (key === 'fire+radiant+void') big(() => {
        const f = this.forward(), r = this.rightDir();
        for (let i = 0; i < 120; i++) {
          const s = i % 2 ? 1 : -1, u = (i / 120);
          const o = this.chest().addScaledVector(f, 1.6).addScaledVector(r, s * u * 3.4).add(V(0, Math.sin(u * Math.PI) * 1.4 + 0.2, 0));
          this.fx.glows.emit(o, { color: i % 3 ? 0xff6a14 : 0xffd23a, intensity: 2.2, size: 0.45 * (1 - u * 0.6), life: 1.2, vel: { x: f.x * 7, y: rand(-0.3, 0.6), z: f.z * 7 }, drag: 0.3 });
        }
        this.game.sound.element('fire', 1.8);
      });
    } else if (key === 'frost+storm' || key === 'fire+frost+storm') big(() => {
      for (const e of this.enemies.filter((x) => x.alive)) {
        this.fx.debris.emit(e.centre, 30, { color: 0xc8f2ff, speed: 6, size: 0.1, life: 1.4, floor: 0 });
        this.fx.shell(e.centre, 0xbfe8ff, 0.2, 2.2, 0.4);
        e.frozen = 0;
        this.strikeProc(e, power * 0.7, 0xbfe8ff);
      }
      this.game.sound.element('frost', 1.8);
      this.game.shake(0.1);
    });
    else if (key === 'nature+storm') {
      for (let i = 0; i < 90; i++) this.later(i * 0.014, () => {
        const a = i * 0.42, r = 1.6 + (i / 90) * 6;
        const p = V(this.pos.x + Math.cos(a) * r, 0.4 + (i % 7) * 0.35, this.pos.z + Math.sin(a) * r);
        this.fx.glows.emit(p, { color: i % 3 ? 0x6ee040 : 0xffe040, intensity: 2, size: 0.34, life: 0.7, vel: { x: -Math.sin(a) * 6, y: 1.2, z: Math.cos(a) * 6 } });
        this.fx.debris.emit(p, 1, { color: 0x52c03a, speed: 2, size: 0.09, life: 1.2, floor: 0 });
        if (i % 18 === 0) for (const e of this.enemies.filter((x) => x.alive)) this.strikeProc(e, power * 0.12, 0x9ee83a);
      });
    } else if (key === 'frost+radiant' || key === 'frost+nature+radiant') {
      [0x60ffd0, 0x70b0ff, 0xd080ff, 0xff90d0].forEach((col, i) => this.later(delay + i * 0.16, () => {
        this.fx.ring(V(this.pos.x, 0.3 + i * 0.45, this.pos.z), col, 0.5, 12, 1, { thick: 0.2, intensity: 2 });
        for (const e of this.enemies.filter((x) => x.alive)) this.strikeProc(e, power * 0.18, col);
      }));
    } else if (key === 'radiant+storm+void') {
      for (let i = 0; i < 14; i++) {
        const p = V(rand(-9, 9), 0.2, rand(-9, 6));
        this.fx.meteor(p, i % 2 ? 0xb060ff : 0xffd060, (at) => {
          this.burst(at, 2.4, power * 0.25, 0xc080ff, '#d8a8ff', 4);
          this.fx.lightning(at.clone().add(V(0, 12, 0)), at, 0xffe8a0, 0.3, 0.14, 18, 0.8);
          this.game.shake(0.07);
          this.game.sound.impact(0.9);
        }, delay + i * 0.11);
      }
    } else if (key === 'frost+void') big(() => {
      this.fx.shell(c.clone().add(V(0, 1.5, 0)), 0x70d8ff, 6, 0.2, 1.2, { dark: true });
      for (const e of this.enemies.filter((x) => x.alive)) { e.frozen = 4.5; this.strikeProc(e, power * 0.4, 0x90d8ff); }
    });
    else if (key.includes('+')) big(() => {
      const cols = key.split('+').map((k) => ELEMENTS[k].color);
      cols.forEach((col, i) => this.fx.ring(V(this.pos.x, 0.12 + i * 0.3, this.pos.z), col, 0.4, 9 + i, 0.8, { intensity: 2.6 }));
      for (const e of this.enemies.filter((x) => x.alive)) { this.fx.shell(e.centre, cols[1], 0.2, 2, 0.5); this.strikeProc(e, power * 0.5, cols[0]); }
      this.game.shake(0.1);
    });
  }

  // ------------------------------------------------------------------ input

  requestLock() {
    if (this.lockFailed) return;
    const c = this.game.canvas;
    try {
      const r = c.requestPointerLock?.();
      if (r && r.catch) r.catch(() => { this.lockFailed = true; });
      if (!c.requestPointerLock) this.lockFailed = true;
    } catch { this.lockFailed = true; }
  }

  down(e) {
    this.locked = document.pointerLockElement === this.game.canvas;
    if (this.locked) {
      if (e.button === 2) this.startCharge();
      else if (e.button === 0) this.attack();
      return;
    }
    if (e.button === 2) { this.startCharge(); return; }
    this.drag = { x: e.x, y: e.y, moved: 0 };
    this.requestLock();
  }

  move(e) {
    this.locked = document.pointerLockElement === this.game.canvas;
    if (this.locked) this.look(e.dx, e.dy);
    else if (this.drag) {
      const dx = e.x - this.drag.x, dy = e.y - this.drag.y;
      this.drag.x = e.x; this.drag.y = e.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.look(dx * 1.6, dy * 1.6);
    }
  }

  up(e) {
    if (e.button === 2) { this.releaseCharge(); return; }
    if (this.drag) {
      const click = this.drag.moved < 7;
      this.drag = null;
      if (click && document.pointerLockElement !== this.game.canvas) this.attack();
    }
  }

  look(dx, dy) {
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
    this.yaw -= dx * 0.0024;
    this.pitch = clamp(this.pitch - dy * 0.0022, -0.9, 0.9);
    this.sway.x = clamp(this.sway.x - dx * 0.00018, -0.07, 0.07);
    this.sway.y = clamp(this.sway.y + dy * 0.00018, -0.05, 0.05);
    this.assist = 0;
  }

  key(code) {
    if (code === 'KeyJ') this.attack();
    else if (code === 'KeyF') this.startCharge();
    else if (code === 'KeyQ') this.ultimate();
    else if (code === 'Space') this.dash();
    else if (code === 'KeyR') this.spawn();
    else if (code === 'Escape') this.game.leaveArena();
  }
  keyUp(code) { if (code === 'KeyF') this.releaseCharge(); }

  dash() {
    if (this.dashCd > 0) return;
    const k = this.game.keys;
    const dir = V();
    if (k.KeyW) dir.add(this.forward());
    if (k.KeyS) dir.sub(this.forward());
    if (k.KeyD) dir.add(this.rightDir());
    if (k.KeyA) dir.sub(this.rightDir());
    if (!dir.lengthSq()) dir.copy(this.forward());
    this.knock.addScaledVector(dir.normalize(), 17);
    this.dashCd = 0.7;
    this.dashT = 0.25;
    this.game.sound.whoosh(1.5);
  }

  // ------------------------------------------------------------------ frame

  updateCamera(dt) {
    const cam = this.camera;
    cam.position.set(this.pos.x, 1.66 + this.jumpY + Math.sin(this.bob * 2) * 0.025, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
  }

  update(dt, t) {
    if (!this.active) return;
    this.time += dt;
    const keys = this.game.keys;
    // timers
    for (const tm of this.timers.slice()) {
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(this.timers.indexOf(tm), 1); tm.fn(); if (!this.active) return; }
    }
    this.heavyCd = Math.max(0, this.heavyCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    this.comboT -= dt;
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    this.hp = Math.min(100, this.hp + dt * 3);

    if (this.assist) {
      const step = this.assist * Math.min(1, dt * 14);
      this.yaw += step;
      this.assist -= step;
      if (Math.abs(this.assist) < 0.002) this.assist = 0;
    }
    if (keys.ArrowLeft) this.yaw += dt * 2.4;
    if (keys.ArrowRight) this.yaw -= dt * 2.4;

    // movement
    const move = V();
    if (keys.KeyW || keys.ArrowUp) move.add(this.forward());
    if (keys.KeyS || keys.ArrowDown) move.sub(this.forward());
    if (keys.KeyD) move.add(this.rightDir());
    if (keys.KeyA) move.sub(this.rightDir());
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const slow = this.charging ? 0.5 : this.action ? 0.65 : 1;
    if (move.lengthSq()) {
      move.normalize().multiplyScalar((sprint ? 6.8 : 4.4) * slow * dt);
      this.pos.add(move);
      this.bob += dt * (sprint ? 7 : 5);
    }
    this.pos.addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.exp(-7 * dt));
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = this.pos.x - e.group.position.x, dz = this.pos.z - e.group.position.z;
      const d = Math.hypot(dx, dz), min = e.def.radius + 1.2;
      if (d < min && this.jumpY < 0.6) { this.pos.x = e.group.position.x + (dx / (d || 1)) * min; this.pos.z = e.group.position.z + (dz / (d || 1)) * min; }
    }
    const r = Math.hypot(this.pos.x, this.pos.z), lim = this.radius - 1.0;
    if (r > lim) { this.pos.x *= lim / r; this.pos.z *= lim / r; }

    // charging
    if (this.charging) {
      const was = this.charge;
      this.charge = Math.min(1, this.charge + dt / 0.8);
      if (was < 1 && this.charge >= 1) { this.game.sound.chime(990, 3, 0.1); this.game.shake(0.02); }
      if (Math.random() < dt * 60) {
        const p = this.ahead(0.9, 1.35).addScaledVector(this.rightDir(), 0.45).add(V(rand(-0.3, 0.3), rand(-0.3, 0.4), rand(-0.3, 0.3)));
        const to = this.ahead(0.9, 1.5).addScaledVector(this.rightDir(), 0.4).sub(p).multiplyScalar(3);
        this.fx.glows.emit(p, { color: this.color, intensity: 2, size: 0.04, life: 0.3, vel: to, drag: 0 });
      }
    }

    // action timeline
    const a = this.action;
    const prevT = a ? a.t : 0;
    if (a) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      if (a.move) a.move(k, dt);
      for (const ev of a.events) if (!ev.done && k >= ev.at && this.action === a) { ev.done = true; ev.fn(); }
      if (this.action === a) {
        samplePose(a.keys, k, this.curPose.p, this.curPose.q);
        if (k >= 1) {
          this.action = null;
          a.end?.();
          this.jumpY = 0;
          this.comboT = 0.55;
          if (this.queued) { this.queued = false; this.attack(); }
        }
      }
    }
    if (!this.action) {
      if (this.thrownActive) this.catchWeapon();
      this.jumpY = damp(this.jumpY, 0, 12, dt);
      const target = this.charging ? (CHARGE[this.st.cls.heavy] || CHARGE.default) : this.idlePose;
      const kk = 1 - Math.exp(-(this.charging ? 9 : 12) * dt);
      this.curPose.p.lerp(target.p, kk);
      this.curPose.q.slerp(target.q, kk);
    }

    this.updateCamera(dt);
    this.updateViewmodel(dt, t, a, prevT);

    for (const e of this.enemies) e.update(dt, t, this);
    this.updateShots(dt);
    for (const c of this.crystals) { c.position.y = c.userData.base + Math.sin(t * 1.4 + c.position.x) * 0.12; c.rotation.y = t * 0.5; }
    this.floorCircle.rotation.z = t * 0.04;
    if (Math.random() < dt * 10) {
      this.fx.glows.emit(V(this.pos.x + rand(-10, 10), rand(0.4, 5), this.pos.z + rand(-12, 6)), { color: Math.random() < 0.5 ? 0xff9ad0 : 0x9fd8ff, intensity: 1.3, size: rand(0.03, 0.08), life: rand(2, 4), vel: { x: rand(-0.4, 0.4), y: rand(-0.15, 0.25), z: rand(-0.2, 0.2) } });
    }
    this.fx.update(dt, this.camera);

    this.hudClock -= dt;
    if (this.hudClock <= 0) { this.hudClock = 0.1; this.refreshHud(); }
    this.ui.chargeEl.classList.toggle('hidden', !this.charging);
    if (this.charging) this.ui.chargeEl.firstChild.style.width = `${this.charge * 100}%`;
  }

  updateViewmodel(dt, t, a, prevT) {
    const cam = this.camera;
    this.vm.position.copy(cam.position);
    this.vm.quaternion.copy(cam.quaternion);
    this.sway.multiplyScalar(Math.exp(-8 * dt));
    const breathe = Math.sin(t * 1.8) * 0.006;
    const bx = Math.cos(this.bob) * 0.014, by = Math.abs(Math.sin(this.bob)) * 0.014;
    const off = V(this.sway.x + bx, this.sway.y + breathe - by, 0);
    if (this.charging) off.add(V(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(0.003 * this.charge));
    const hand = this.curPose.p.clone().add(off);
    this.holder.position.copy(hand);
    this.holder.quaternion.copy(this.curPose.q);

    const axis = V(0, 1, 0).applyQuaternion(this.curPose.q);
    const thrown = this.thrownActive;
    const s = this.armScale;
    const place = (arm, at, elbow) => {
      const p = at.clone().divideScalar(s), el = elbow.clone().divideScalar(s);
      arm.pose(p, orientFist(axis, el.clone().sub(p)), el);
    };
    place(this.right, hand, V(0.58 + hand.x * 0.3, -0.72, -0.12));
    this.right.visible = true;
    if (this.twoHands && !thrown) {
      const dy = this.st.cls.polearm ? 0.36 : -0.12;
      place(this.left, hand.clone().addScaledVector(axis, dy * this.vmScale), V(-0.42 + hand.x * 0.3, -0.78, -0.2));
      this.left.visible = true;
    } else this.left.visible = false;

    this.vm.updateMatrixWorld(true);
    if (this.view.group.visible) this.view.update(dt, t, this.fx, 0.4);

    // trail: sample the blade through the part of the swing covered this frame
    for (const p of this.trailPts) p.age += dt;
    const acting = a && this.action === a && a.trail;
    if (acting) {
      const k0 = prevT / a.dur, k1 = Math.min(1, a.t / a.dur);
      const L = this.view.length, hy = this.view.handY, sc = this.vmScale;
      const p = V(), q = new THREE.Quaternion();
      for (let i = 1; i <= 5; i++) {
        const k = lerp(k0, k1, i / 5);
        if (k < 0.14 || k > 0.84) continue;
        samplePose(a.keys, k, p, q);
        p.add(off);
        const at = (y) => V(0, (y - hy) * sc, 0).applyQuaternion(q).add(p).applyMatrix4(cam.matrixWorld);
        this.trailPts.push({ base: at(L * 0.35), tip: at(L * 1.04), age: dt * (1 - i / 5) });
      }
    }
    this.trailPts = this.trailPts.filter((p) => p.age < 0.14).slice(-TRAIL);
    const pos = this.trail.geometry.attributes.position.array, al = this.trail.geometry.attributes.al.array;
    const n = this.trailPts.length;
    for (let i = 0; i < TRAIL; i++) {
      const q = this.trailPts[Math.min(i, n - 1)];
      if (!q) { al[i * 2] = al[i * 2 + 1] = 0; continue; }
      pos.set([q.base.x, q.base.y, q.base.z, q.tip.x, q.tip.y, q.tip.z], i * 6);
      const alpha = i < n ? Math.max(0, 1 - q.age / 0.14) * 0.7 : 0;
      al[i * 2] = al[i * 2 + 1] = alpha;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.al.needsUpdate = true;
    this.trail.visible = n > 1;
  }

  updateShots(dt) {
    for (const s of this.shots.slice()) {
      s.t += dt;
      if (s.homing) {
        if (!s.homing.alive) s.homing = this.nearest(s.pos, 20);
        if (s.homing) {
          const want = s.homing.centre.sub(s.pos).normalize().multiplyScalar(s.speed);
          s.vel.lerp(want, 1 - Math.exp(-s.turn * Math.min(1, s.t * 2) * dt));
        }
      }
      s.pos.addScaledVector(s.vel, dt);
      if (s.trail) this.fx.glows.emit(s.pos, { color: s.trail, intensity: 1.6, size: 0.2, life: 0.25, jitter: 0.08 });
      let dead = s.t > s.life;
      for (const e of this.enemies) {
        if (dead || !e.alive || s.seen.has(e)) continue;
        const dx = e.group.position.x - s.pos.x, dz = e.group.position.z - s.pos.z;
        if (Math.hypot(dx, dz) < e.def.radius + s.radius && s.pos.y > -0.2 && s.pos.y < e.def.height + 0.8) {
          s.seen.add(e);
          if (s.hit(e)) dead = true;
        }
      }
      if (dead) {
        this.fx.dispose(s.obj);
        const i = this.shots.indexOf(s);
        if (i >= 0) this.shots.splice(i, 1);
      }
    }
  }
}
