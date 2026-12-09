import * as THREE from 'three';
import { h } from '../ui/hud.js';
import { clamp, damp, rand, TAU } from '../core/util.js';
import { setHighlight, toon, addOutline } from '../core/toon.js';
import { glowDot, softDisc } from '../core/textures.js';
import { ELEMENTS, GEMS, enchantInfo, TIERS } from '../data/content.js';
import { buildWeapon, computeStats } from '../craft/weapon.js';
import { Station, needPiece, weaponSummary, statRow } from './common.js';

export class AltarStation extends Station {
  constructor(game) {
    super(game);
    this.chosen = [];
    this.view = null;
    this.orbs = [];
    this.progress = 0;
    this.circle = 0;
    this.drag = null;
    this.held = false;
    this.group = new THREE.Group();
    game.world.anchors.altar.add(this.group);
    this.dot = glowDot();
    this.soundTimer = 0;
    // a soft pool of dusk behind the floating weapon so the metal and magic read clearly
    this.dusk = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc(), color: 0x0c0524, opacity: 0.95, transparent: true, depthWrite: false }));
    this.dusk.position.set(0, 1.55, -0.55);
    this.dusk.scale.set(3.5, 3.9, 1);
    this.dusk.visible = false;
    this.dusk.renderOrder = 1; // over distant haze and clouds, under the weapon's own glows
    game.world.anchors.altar.add(this.dusk);
    this.spin = 0;
  }

  enter() {
    const g = this.game, pc = g.piece;
    this.progress = 0;
    this.circle = 0;
    this.held = false;
    this.drag = null;
    if (!pc) return needPiece(g, 'The enchanting altar');
    const p = pc.parts;
    if (!(p.guard && p.grip && p.pommel)) {
      g.showPiece(g.world.anchors.altar);
      pc.mesh.position.set(0, 1.0, 0);
      pc.mesh.quaternion.identity();
      g.hud.title('The enchanting altar', 'Magic needs a hilt to anchor it.');
      g.hud.panel(h('h2', {}, 'Not assembled yet'), h('p', {}, 'Fit a guard, grip and pommel first.'), h('button', { class: 'btn primary', onclick: () => g.go('assembly') }, 'Go to the assembly bench'));
      return;
    }
    g.hidePiece();
    g.world.reliquary.visible = false;
    g.world.bellows.group.visible = false; // it stands between the camera and the altar
    g.world.shafts.visible = false;
    this.dusk.visible = true;
    pc.model.temp.fill(20);
    this.chosen = pc.enchant ? pc.enchant.essences.slice() : [];
    g.hud.title('Bind an enchantment', 'Choose up to three essences. Then hold the mouse and draw circles around the weapon, or hold Space.');
    this.rebuild();
    this.syncOrbs();
    this.refresh();
  }

  exit() {
    this.game.world.reliquary.visible = true;
    this.game.world.bellows.group.visible = true;
    this.game.world.shafts.visible = true;
    this.dusk.visible = false;
    this.view?.dispose();
    this.view = null;
    this.orbs.forEach((o) => o.removeFromParent());
    this.orbs = [];
    this.held = false;
    this.drag = null;
    for (const p of Object.values(this.game.world.pedestals)) setHighlight(p.orb, false);
    this.game.canvas.style.cursor = '';
  }

  get active() { const p = this.game.piece?.parts; return !!(this.view && p && p.guard && p.grip && p.pommel); }

  rebuild() {
    const g = this.game;
    this.view?.dispose();
    this.view = buildWeapon(g.pieceData(), { effects: true });
    const total = this.view.topY - this.view.bottomY;
    this.scale = Math.min(0.95, 1.22 / total);
    this.view.group.scale.setScalar(this.scale);
    this.baseY = 0.99 - this.view.bottomY * this.scale;
    this.height = total * this.scale;
    this.view.group.position.set(0, this.baseY, 0);
    this.view.group.traverse((o) => { o.renderOrder = Math.max(o.renderOrder, 2); });
    this.group.add(this.view.group);
  }

  syncOrbs() {
    this.orbs.forEach((o) => o.removeFromParent());
    this.orbs = this.chosen.map((id, i) => {
      const E = ELEMENTS[id];
      const o = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), toon(E.color, { emissive: new THREE.Color(E.color), emissiveIntensity: 1.4 }));
      addOutline(ball, 1.8);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: new THREE.Color(E.color).multiplyScalar(1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      halo.scale.setScalar(0.24);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      hit.userData = { index: i };
      o.add(ball, halo, hit);
      o.userData = { id, hit, born: 0 };
      ball.renderOrder = halo.renderOrder = 2;
      const ped = this.game.world.pedestals[id].orb;
      const from = ped.getWorldPosition(new THREE.Vector3());
      this.game.world.anchors.altar.worldToLocal(from);
      o.position.copy(from);
      this.group.add(o);
      return o;
    });
  }

  add(id) {
    const g = this.game;
    if (!this.active) return;
    if (this.chosen.length >= 3) { g.hud.toast('Three essences is the limit. Click an orbiting orb to remove one.'); g.sound.deny(); return; }
    this.chosen.push(id);
    this.progress = 0; this.circle = 0;
    g.sound.element(id, 0.8);
    const old = this.orbs.map((o) => o.position.clone());
    this.syncOrbs();
    old.forEach((p, i) => this.orbs[i].position.copy(p));
    const w = g.world.pedestals[id].orb.getWorldPosition(new THREE.Vector3());
    g.fx.sparks.burst(w, 16, { color: ELEMENTS[id].color, speed: 1, life: 0.5, size: 0.007, gravity: 1 });
    this.refresh();
  }

  remove(i) {
    this.chosen.splice(i, 1);
    this.progress = 0; this.circle = 0;
    this.game.sound.ui();
    const old = this.orbs.map((o) => o.position.clone());
    old.splice(i, 1);
    this.syncOrbs();
    old.forEach((p, k) => this.orbs[k].position.copy(p));
    this.refresh();
  }

  bound() {
    const e = this.game.piece?.enchant?.essences;
    return !!e && e.slice().sort().join() === this.chosen.slice().sort().join();
  }

  complete() {
    const g = this.game, pc = g.piece;
    const power = clamp(0.62 + 0.38 * this.circle);
    const prevTier = computeStats(g.pieceData()).tier;
    pc.enchant = { essences: this.chosen.slice(), power };
    this.progress = 0;
    this.held = false;
    this.drag = null;
    this.rebuild();
    const st = this.view.stats;
    const info = enchantInfo(this.chosen);
    const isNew = info.key && !g.save.combos.includes(info.key);
    if (isNew) { g.save.combos.push(info.key); g.persist(); }
    const centre = g.world.anchors.altar.localToWorld(new THREE.Vector3(0, this.baseY + this.height * 0.35, 0));
    const floor = g.world.anchors.altar.localToWorld(new THREE.Vector3(0, 0.81, 0));
    const cols = this.chosen.map((c) => ELEMENTS[c].color);
    g.fx.pillar(floor, cols[0], 0.55, 3.4, 1.3);
    cols.forEach((c, i) => {
      g.fx.ring(centre, c, 0.1, 1.2 + i * 0.35, 0.7 + i * 0.15, { up: false, intensity: 2 });
      g.fx.sparks.burst(centre, 60, { color: c, speed: 3, life: 1.2, size: 0.01, gravity: 1.5 });
    });
    if (this.chosen.includes('storm')) for (let i = 0; i < 6; i++) g.fx.lightning(centre, floor.clone().add(new THREE.Vector3(rand(-1, 1), rand(0, 1.8), rand(-1, 1))), 0xbfe0ff, 0.5);
    if (this.chosen.includes('frost')) g.fx.iceBurst(floor, 8, 0.55, 0.3, 1.6);
    if (this.chosen.includes('nature')) g.fx.vineBurst(floor, 6, 0.6, 0.9, 1.8);
    if (this.chosen.includes('void')) g.fx.shell(centre, 0x8a35ff, 0.9, 0.05, 0.6, { dark: true });
    g.fx.flash(centre, cols[0], 1.8, 0.35, 2.2);
    g.fx.light(centre, cols[0], 18, 0.9);
    g.screenFlash(cols[0], 0.5);
    g.shake(0.06);
    g.sound.fanfare();
    this.chosen.forEach((c) => g.sound.element(c));
    g.hud.banner(info.name, st.tier > prevTier ? `Evolved to ${TIERS[st.tier].name}${isNew ? '. New codex entry.' : ''}` : isNew ? 'New codex entry' : info.text, ELEMENTS[this.chosen[0]].css);
    this.refresh();
  }

  refresh() {
    const g = this.game, pc = g.piece;
    if (!this.active) return;
    const info = enchantInfo(this.chosen);
    const data = g.pieceData();
    const st = computeStats(data);
    const known = info && (!info.key || g.save.combos.includes(info.key));
    const gem = pc.parts.gem && GEMS[pc.parts.gem];
    g.hud.panel(
      h('h2', {}, 'Essences'),
      h('div', { class: 'grid2' }, Object.entries(ELEMENTS).map(([id, E]) => h('button', { class: `card ${this.chosen.includes(id) ? 'on' : ''}`, 'data-essence': id, onclick: (e) => { this.add(id); e.currentTarget.blur(); } },
        h('strong', { style: `color:${E.css}` }, E.name), h('small', {}, E.text)))),
      h('div', { class: 'tags' }, this.chosen.length ? this.chosen.map((c, i) => h('button', { class: 'tag', style: `color:${ELEMENTS[c].css}`, title: 'Remove', onclick: () => this.remove(i) }, `${ELEMENTS[c].name} ×`)) : h('p', {}, 'No essence chosen yet.')),
      info ? h('h3', {}, known ? info.name : 'Undiscovered union') : null,
      info ? h('p', {}, known ? info.text : 'Complete the ritual to learn what these make together.') : null,
      gem ? h('p', { class: this.chosen.includes(gem.element) ? 'ok' : '' }, this.chosen.includes(gem.element) ? `The ${gem.name.toLowerCase()} resonates.` : `Your ${gem.name.toLowerCase()} would resonate with ${ELEMENTS[gem.element].name}.`) : null,
      this.chosen.length && !this.bound() ? [
        h('div', { id: 'ritualBar' }, statRow('Ritual', this.progress, `${Math.round(this.progress * 100)}%`)),
        h('button', { class: 'btn wide primary', 'data-act': 'channel', onpointerdown: () => { this.held = true; }, onpointerup: () => { this.held = false; }, onpointerleave: () => { this.held = false; } }, 'Hold to channel'),
        h('p', {}, 'Drawing circles by hand binds the magic more strongly.'),
      ] : null,
      this.bound() ? h('p', { class: 'ok' }, `Bound at ${Math.round(pc.enchant.power * 100)}% strength.`) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => g.go('assembly') }, 'Change parts'),
        h('button', { class: `btn ${this.bound() ? 'primary' : ''}`, 'data-act': 'finish', onclick: () => g.finishPiece() }, 'Name and finish')),
      weaponSummary(st, data),
    );
  }

  pickAt(e) {
    const g = this.game;
    const orbHits = g.pick(e, this.orbs.map((o) => o.userData.hit));
    if (orbHits.length) return { type: 'orb', index: orbHits[0].object.userData.index };
    const ped = g.pick(e, Object.values(g.world.pedestals).map((p) => p.hit));
    if (ped.length) return { type: 'essence', id: ped[0].object.userData.id };
    return null;
  }

  angleAt(e) {
    const c = this.game.world.anchors.altar.localToWorld(new THREE.Vector3(0, this.baseY + this.height * 0.4, 0));
    const s = this.game.toScreen(c);
    return Math.atan2(e.y - s.y, e.x - s.x);
  }

  down(e) {
    if (!this.active) return;
    const hit = this.pickAt(e);
    if (hit?.type === 'essence') return this.add(hit.id);
    if (hit?.type === 'orb') return this.remove(hit.index);
    if (this.chosen.length && !this.bound()) this.drag = { a: this.angleAt(e) };
  }
  move(e) {
    if (!this.active) return;
    if (this.drag) {
      const a = this.angleAt(e);
      let d = a - this.drag.a;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      this.drag.a = a;
      const step = Math.min(0.8, Math.abs(d)) / (TAU * 2.2);
      this.progress = Math.min(1, this.progress + step);
      this.circle = Math.min(1, this.circle + step);
      this.traced = performance.now();
      const p = this.game.pointerOnDepth(e, this.view.group.getWorldPosition(new THREE.Vector3()));
      const col = ELEMENTS[this.chosen[(Math.random() * this.chosen.length) | 0]].color;
      this.game.fx.glows.emit(p, { color: col, intensity: 2, size: 0.07, life: 0.55 });
      this.game.canvas.style.cursor = 'crosshair';
    } else {
      const hit = this.pickAt(e);
      this.hover = hit?.type === 'essence' ? hit.id : null;
      this.game.canvas.style.cursor = hit ? 'pointer' : this.chosen.length && !this.bound() ? 'crosshair' : '';
    }
  }
  up() { this.drag = null; this.held = false; }

  update(dt, t) {
    const g = this.game;
    for (const [id, p] of Object.entries(g.world.pedestals)) setHighlight(p.orb, this.hover === id || this.chosen.includes(id));
    if (!this.active) return;
    // sway face-on while idle so the shape reads; whirl only while the ritual builds
    if (this.progress > 0.02) this.spin += dt * this.progress * 9;
    else this.spin = damp(this.spin, Math.round(this.spin / TAU) * TAU, 4, dt);
    this.view.group.rotation.y = this.spin + Math.sin(t * 0.7) * 0.6;
    this.view.group.position.y = this.baseY + Math.sin(t * 1.5) * 0.025 + this.progress * 0.08;
    this.view.group.updateMatrixWorld(true);
    this.view.update(dt, t, g.fx, 1);
    const cy = this.baseY + this.height * 0.38;
    this.orbs.forEach((o, i) => {
      const a = t * (0.9 + this.progress * 5) + (i / Math.max(1, this.orbs.length)) * TAU;
      const r = 0.38 * (1 - this.progress * 0.55);
      const tx = Math.cos(a) * r, ty = cy + Math.sin(a * 2 + i) * 0.06, tz = Math.sin(a) * r;
      o.position.x = damp(o.position.x, tx, 8, dt);
      o.position.y = damp(o.position.y, ty, 8, dt);
      o.position.z = damp(o.position.z, tz, 8, dt);
      if (Math.random() < dt * 18) {
        const w = o.getWorldPosition(new THREE.Vector3());
        g.fx.glows.emit(w, { color: ELEMENTS[o.userData.id].color, intensity: 1.5, size: 0.04, life: 0.45 });
      }
    });

    const channeling = (this.held || g.keys.Space) && this.chosen.length && !this.bound();
    if (channeling) this.progress = Math.min(1, this.progress + dt / 3.0);
    const tracing = this.drag && performance.now() - (this.traced || 0) < 250;
    if (!channeling && !tracing) this.progress = Math.max(0, this.progress - dt * 0.12);
    if (this.progress > 0.02 && (channeling || tracing)) {
      this.soundTimer -= dt;
      if (this.soundTimer <= 0) { this.soundTimer = 0.5; g.sound.swell(130 + this.progress * 260, 0.8); }
      g.shake(0.002 + this.progress * 0.006);
      if (Math.random() < dt * 40) {
        const id = this.chosen[(Math.random() * this.chosen.length) | 0];
        const target = new THREE.Vector3(0, cy, 0);
        const from = new THREE.Vector3(rand(-0.9, 0.9), rand(0.85, 2.1), rand(-0.7, 0.7));
        g.world.anchors.altar.localToWorld(from);
        g.world.anchors.altar.localToWorld(target);
        const v = target.sub(from).multiplyScalar(2.4);
        g.fx.sparks.emit(from.x, from.y, from.z, v.x, v.y, v.z, ELEMENTS[id].color, 3, 0.009, 0.4, 0, 0);
      }
    }
    g.world.altarCircle.rotation.z += dt * this.progress * 6;
    g.world.altarCircle.scale.setScalar(1 + this.progress * 0.25);
    const bar = document.querySelector('#ritualBar .stat');
    if (bar) {
      bar.querySelector('i').style.width = `${Math.max(2, this.progress * 100)}%`;
      bar.lastChild.textContent = `${Math.round(this.progress * 100)}%`;
    }
    if (this.progress >= 1 && this.chosen.length && !this.bound()) this.complete();
  }
}
