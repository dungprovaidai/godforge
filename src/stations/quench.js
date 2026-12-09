import * as THREE from 'three';
import { h, css } from '../ui/hud.js';
import { clamp, damp, rand, lerp, avg } from '../core/util.js';
import { setHighlight } from '../core/toon.js';
import { N, heatColor } from '../craft/blade.js';
import { QUENCH } from '../data/content.js';
import { Station, FLAT, needPiece } from './common.js';
import { gaugeColor } from './furnace.js';

const SURFACE = 0.8;

export class QuenchStation extends Station {
  constructor(game) {
    super(game);
    this.medium = 'oil';
    this.colorNow = new THREE.Color(QUENCH.oil.color);
    this.height = 1.18;
    this.x = 0;
    this.session = null;
    this.drag = null;
  }

  enter() {
    const g = this.game;
    this.session = null;
    this.drag = null;
    this.height = 1.18;
    this.x = 0;
    this.warned = false;
    if (!g.piece) return needPiece(g, 'The quenching trough');
    g.showPiece(g.world.anchors.quench);
    g.smith.showTongs = true;
    g.smith.showHammer = false;
    g.hud.title('Quench', 'Pick a liquid, then drag down to plunge the glowing blade. Swirl it side to side until the boiling stops.');
    this.place(1);
    this.refresh();
  }

  exit() {
    const g = this.game;
    g.smith.showTongs = false;
    g.hud.gauge(null);
    g.world.liquid.material.uniforms.boil.value = 0;
    for (const f of Object.values(g.world.flasks)) { setHighlight(f.group, false); f.group.position.y = 1.03; }
    g.canvas.style.cursor = '';
  }

  setMedium(id) {
    const g = this.game;
    if (this.session) { g.hud.toast('The blade is mid-quench. Finish it first.'); g.sound.deny(); return; }
    if (this.height < 0.92) this.height = 1.18;
    this.medium = id;
    g.sound.bubble(); g.sound.bubble(); g.sound.clink(0.9);
    const q = g.world.anchors.quench;
    for (let i = 0; i < 24; i++) {
      const p = g.tmpV.set(rand(-0.9, 0.9), SURFACE + 0.02, rand(-0.14, 0.14));
      q.localToWorld(p);
      g.fx.sparks.emit(p.x, p.y, p.z, rand(-0.2, 0.2), rand(0.4, 1.1), rand(-0.2, 0.2), QUENCH[id].color, 1.6, 0.012, rand(0.25, 0.55), 4, 0.4);
    }
    this.refresh();
  }

  refresh() {
    const g = this.game, pc = g.piece;
    if (!pc) return needPiece(g, 'The quenching trough');
    const done = pc.quench;
    g.hud.panel(
      h('h2', {}, 'Quenching liquid'),
      Object.entries(QUENCH).map(([id, q]) => h('button', { class: `card ${this.medium === id ? 'on' : ''}`, 'data-medium': id, onclick: (e) => { this.setMedium(id); e.currentTarget.blur(); } },
        h('span', { class: 'sw', style: `background:${css(q.color)}` }), h('span', {}, h('strong', {}, q.name), h('small', {}, q.text)))),
      done ? h('p', { class: done.cracked ? 'warn' : 'ok' }, `Hardened in ${QUENCH[done.medium].name}: ${Math.round(done.q * 100)}% temper${done.cracked ? ', but it cracked' : ''}.`)
        : h('p', {}, `Best results come from plunging near ${Math.round((pc.mat.lo + pc.mat.hi) / 2)}°, evenly heated.`),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => g.go('furnace') }, 'Reheat'),
        h('button', { class: `btn ${done ? 'primary' : ''}`, 'data-act': 'assembly', onclick: () => g.go('assembly') }, 'To assembly')),
    );
  }

  place(snap = 0, dt = 0.016) {
    const pc = this.game.piece;
    const m = pc.mesh, L = pc.model.length;
    const tx = this.x - L / 2;
    m.position.x = snap ? tx : damp(m.position.x, tx, 16, dt);
    m.position.y = snap ? this.height : damp(m.position.y, this.height, 12, dt);
    m.position.z = -0.01;
    m.quaternion.copy(FLAT);
  }

  begin() {
    const g = this.game, pc = g.piece;
    const m = pc.model;
    const temps = m.temp.slice(2);
    const entry = avg(temps);
    if (entry < pc.mat.lo - 190) {
      if (!this.warned) { this.warned = true; g.hud.toast('Too cool to harden. Bring it to forging heat in the furnace first.'); g.sound.deny(); }
      return;
    }
    const std = Math.sqrt(avg(temps.map((t) => (t - entry) ** 2)));
    this.session = { entry, std, agit: 0 };
    g.sound.hiss(2.6, 0.34);
    g.shake(0.025);
    const q = g.world.anchors.quench;
    const ys = m.ys();
    for (let i = 0; i < 34; i++) {
      const p = new THREE.Vector3(pc.mesh.position.x + rand(0, ys[N - 1]), SURFACE + 0.03, rand(-0.13, 0.13));
      q.localToWorld(p);
      g.fx.puffs.emit(p, { color: 0xe6e2f6, size: rand(0.05, 0.11), grow: 0.17, life: rand(0.6, 1.3), alpha: 0.42, vel: { x: rand(-0.2, 0.2), y: rand(0.4, 1.0), z: rand(-0.15, 0.25) }, drag: 1 });
      g.fx.sparks.emit(p.x, p.y, p.z, rand(-0.8, 0.8), rand(0.6, 1.8), rand(-0.8, 0.8), QUENCH[this.medium].color, 2, 0.012, rand(0.3, 0.6), 6, 0.4);
    }
    const c = q.localToWorld(new THREE.Vector3(pc.mesh.position.x + ys[N - 1] / 2, SURFACE + 0.02, 0));
    g.fx.ring(c, QUENCH[this.medium].color, 0.15, 1.0, 0.55, { intensity: 1.4 });
  }

  finish() {
    const g = this.game, pc = g.piece;
    const s = this.session;
    this.session = null;
    const mat = pc.mat, med = QUENCH[this.medium];
    const ideal = (mat.lo + mat.hi) / 2;
    const qTemp = clamp(1 - Math.max(0, Math.abs(s.entry - ideal) - 40) / ((mat.hi - mat.lo) * 0.8 + 90));
    const uni = clamp(1 - Math.max(0, s.std - 40) / 260);
    const agit = clamp(s.agit / 1.6);
    const q = clamp(0.55 * qTemp + 0.25 * uni + 0.2 * agit);
    const risk = med.crack * (mat.brittle * 1.7) * (1.35 - uni) * (s.entry > mat.hi ? 1.8 : 1) * (1 - agit * 0.55);
    const cracked = Math.random() < risk;
    if (cracked && pc.model.cracks.length < 8) pc.model.cracks.push({ i: 6 + ((Math.random() * 20) | 0), s: Math.random() > 0.5 ? 1 : -1, r: Math.random() });
    pc.quench = { medium: this.medium, q, cracked };
    pc.mesh.setStyle(mat, { quenched: q });
    pc.mesh.rebuild();
    const grade = cracked ? 'It cracked!' : q > 0.82 ? 'Flawless temper!' : q > 0.6 ? 'Good temper' : q > 0.35 ? 'Rough temper' : 'Soft temper';
    g.hud.banner(grade, `${med.name}  ${Math.round(q * 100)}%`, cracked ? '#ff7a80' : css(med.color));
    if (cracked) { g.sound.clink(0.35); g.sound.thud(0.5); } else g.sound.chime(520 + q * 300, 4, 0.1);
    this.height = 1.18;
    this.drag = null;
    this.refresh();
  }

  update(dt, t) {
    const g = this.game;
    const med = QUENCH[this.medium];
    this.colorNow.lerp(new THREE.Color(med.color), 1 - Math.exp(-6 * dt));
    g.world.liquid.material.uniforms.color.value.copy(this.colorNow);
    for (const [id, f] of Object.entries(g.world.flasks)) {
      const on = id === this.medium;
      f.group.position.y = damp(f.group.position.y, on ? 1.085 : 1.03, 10, dt);
      setHighlight(f.group, on);
    }
    const pc = g.piece;
    if (!pc) return;
    if (g.keys.KeyS || g.keys.ArrowDown || g.keys.Space) this.height -= dt * 0.7;
    if (g.keys.KeyW || g.keys.ArrowUp) this.height += dt * 0.7;
    if (g.keys.KeyA || g.keys.ArrowLeft) { this.x -= dt * 0.9; if (this.session) this.session.agit += dt * 0.7; }
    if (g.keys.KeyD || g.keys.ArrowRight) { this.x += dt * 0.9; if (this.session) this.session.agit += dt * 0.7; }
    this.height = clamp(this.height, 0.7, 1.32);
    this.x = clamp(this.x, -0.25, 0.25);
    this.place(0, dt);

    const m = pc.model;
    const under = pc.mesh.position.y < SURFACE - 0.005;
    const hot = clamp((m.maxTemp() - 100) / 900);
    if (under) {
      if (!this.session && m.maxTemp() > 300) this.begin();
      for (let i = 0; i < N; i++) m.temp[i] = 30 + (m.temp[i] - 30) * Math.exp(-med.rate * 0.78 * dt);
      const q = g.world.anchors.quench;
      if (hot > 0.02) {
        const L = m.length;
        for (let k = 0; k < 2; k++) {
          if (Math.random() < dt * 30 * hot) {
            const p = q.localToWorld(new THREE.Vector3(pc.mesh.position.x + rand(0, L), SURFACE + 0.02, rand(-0.12, 0.12)));
            g.fx.puffs.emit(p, { color: med.element === 'fire' ? 0xffd0c8 : 0xf0f0ff, size: rand(0.035, 0.08), grow: 0.16, life: rand(0.5, 1.1), alpha: 0.36, vel: { x: rand(-0.15, 0.15), y: rand(0.35, 0.8), z: rand(-0.1, 0.2) }, drag: 0.8 });
          }
          if (Math.random() < dt * 24 * hot) {
            const p = q.localToWorld(new THREE.Vector3(pc.mesh.position.x + rand(0, L), SURFACE, rand(-0.14, 0.14)));
            g.fx.sparks.emit(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0.4, 1.2), rand(-0.3, 0.3), med.color, 1.8, 0.01, rand(0.2, 0.4), 6, 0.3);
          }
        }
        if (Math.random() < dt * 14 * hot) g.sound.bubble();
      }
      if (this.session && m.maxTemp() < 210) this.finish();
    } else {
      m.thermal(dt, pc.mat, { rate: 0.9 });
    }
    g.world.liquid.material.uniforms.boil.value = under ? hot : 0;
    pc.mesh.refreshHeat(dt);

    const tip = g.tmpV.set(pc.mesh.position.x - 0.1, pc.mesh.position.y, pc.mesh.position.z);
    g.world.anchors.quench.localToWorld(tip);
    g.smith.tongTip.copy(tip);

    const work = m.workTemp();
    g.hud.gauge({
      temp: work, lo: pc.mat.lo, hi: pc.mat.hi, melt: pc.mat.melt, color: gaugeColor(work, heatColor(work)),
      label: this.session ? (under ? 'Quenching' : 'Plunge it back') : undefined, labelColor: this.session ? '#8ff0a0' : undefined,
    });
    g.heatLight(pc.mesh, under ? work * 0.7 : work);
  }

  pickFlask(e) {
    const hits = this.game.pick(e, Object.values(this.game.world.flasks).map((f) => f.hit));
    return hits.length ? hits[0].object.userData.id : null;
  }
  down(e) {
    const f = this.pickFlask(e);
    if (f) return this.setMedium(f);
    if (this.game.piece) this.drag = { x: e.x, y: e.y, h: this.height, bx: this.x, lx: e.x };
  }
  move(e) {
    if (this.drag) {
      this.height = this.drag.h - ((e.y - this.drag.y) / window.innerHeight) * 1.5;
      this.x = this.drag.bx + ((e.x - this.drag.x) / window.innerWidth) * 1.4;
      if (this.session && this.height < SURFACE + 0.02) this.session.agit += Math.abs(e.x - this.drag.lx) / window.innerWidth;
      this.drag.lx = e.x;
    } else this.game.canvas.style.cursor = this.pickFlask(e) ? 'pointer' : 'grab';
  }
  up() { this.drag = null; }
}
