import * as THREE from 'three';
import { h } from '../ui/hud.js';
import { clamp, damp, rand } from '../core/util.js';
import { setHighlight } from '../core/toon.js';
import { N, heatColor } from '../craft/blade.js';
import { Station, FLAT, needPiece } from './common.js';

export class FurnaceStation extends Station {
  constructor(game) {
    super(game);
    this.x = 0;          // blade centre along the hearth
    this.depth = 0.65;   // 0 held above the coals, 1 buried
    this.drag = null;
    this.pumpHeld = false;
    this.pumpTimer = 0;
    this.burnAcc = 0;
  }

  enter() {
    const g = this.game;
    if (!g.piece) return needPiece(g, 'The dragon furnace');
    g.showPiece(g.world.anchors.furnace);
    this.x = 0;
    this.depth = 0.65;
    this.warned = false;
    this.reached = g.piece.model.workTemp() >= g.piece.mat.lo + 60;
    g.hud.title('Heat the steel', 'Drag to slide the blade through the coals. Drag down to bury it. Pump the bellows (Space) to raise the fire.');
    g.smith.showTongs = true;
    g.smith.showHammer = false;
    this.place(1);
    this.refresh();
  }

  exit() {
    this.drag = null;
    this.pumpHeld = false;
    this.game.smith.showTongs = false;
    setHighlight(this.game.world.bellows.group, false);
    this.game.canvas.style.cursor = '';
    this.game.hud.gauge(null);
  }

  pump() {
    const g = this.game;
    if (this.pumpTimer > 0) return;
    this.pumpTimer = 0.34;
    g.fire = Math.min(2380, g.fire + 175);
    g.world.bellows.pump();
    g.sound.bellows();
    const f = g.world.anchors.furnace;
    for (let i = 0; i < 26; i++) {
      const p = g.tmpV.set(rand(-0.75, 0.75), 0.8, rand(-0.2, 0.2));
      f.localToWorld(p);
      g.fx.sparks.emit(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0.8, 2.6), rand(-0.3, 0.3), g.fire > 1800 ? 0xffd890 : 0xff8a20, 3.2, 0.009, rand(0.35, 1.0), 1.2, 0.9);
    }
    g.shake(0.012);
  }

  refresh() {
    const g = this.game, pc = g.piece;
    if (!pc) return needPiece(g, 'The dragon furnace');
    const hot = pc.model.workTemp() >= pc.mat.lo - 20;
    g.hud.panel(
      h('h2', {}, pc.mat.name),
      h('p', {}, `Work it between ${pc.mat.lo}° and ${pc.mat.hi}°. Past ${pc.mat.melt}° the metal burns.`),
      pc.quench ? h('p', { class: 'warn' }, 'Heating past 600° will undo the quench.') : null,
      h('button', {
        class: 'btn wide', 'data-act': 'pump',
        onpointerdown: () => { this.pumpHeld = true; this.pump(); },
        onpointerup: () => { this.pumpHeld = false; },
        onpointerleave: () => { this.pumpHeld = false; },
      }, 'Pump the bellows (hold)'),
      h('p', {}, 'The middle of the hearth is hottest. Slide long blades back and forth to heat them evenly.'),
      h('button', { class: `btn wide ${hot ? 'primary' : ''}`, 'data-act': 'anvil', onclick: () => g.go('anvil') }, 'Carry it to the anvil'),
      pc.forge.strikes >= 6 ? h('button', { class: 'btn wide', onclick: () => g.go('quench') }, 'Carry it to the quench trough') : null,
    );
    this.wasHot = hot;
  }

  place(snap = 0, dt = 0.016) {
    const pc = this.game.piece;
    const m = pc.mesh;
    const L = pc.model.length;
    const tx = this.x - L / 2, ty = 1.04 - this.depth * 0.21;
    m.position.x = snap ? tx : damp(m.position.x, tx, 14, dt);
    m.position.y = snap ? ty : damp(m.position.y, ty, 14, dt);
    m.position.z = 0.04;
    m.quaternion.copy(FLAT);
  }

  update(dt) {
    const g = this.game, pc = g.piece;
    this.pumpTimer -= dt;
    if (this.pumpHeld || g.keys.Space) this.pump();
    if (!pc) return;
    const speed = dt * 0.9;
    if (g.keys.KeyA || g.keys.ArrowLeft) this.x -= speed;
    if (g.keys.KeyD || g.keys.ArrowRight) this.x += speed;
    if (g.keys.KeyW || g.keys.ArrowUp) this.depth -= dt * 1.2;
    if (g.keys.KeyS || g.keys.ArrowDown) this.depth += dt * 1.2;
    this.x = clamp(this.x, -0.75, 0.75);
    this.depth = clamp(this.depth, 0, 1);
    this.place(0, dt);

    const m = pc.model, mat = pc.mat, ys = m.ys();
    for (let i = 0; i < N; i++) {
      const x = pc.mesh.position.x + ys[i];
      const flux = Math.exp(-(x * x) / (2 * 0.5 * 0.5));
      const target = 20 + (g.fire - 20) * (0.5 + 0.5 * flux) * (0.5 + 0.5 * Math.min(1, this.depth * 1.5));
      const rate = (0.05 + 0.62 * this.depth * flux) * (0.8 + mat.cool * 0.2);
      if (target > m.temp[i]) m.temp[i] += (target - m.temp[i]) * (1 - Math.exp(-rate * dt));
    }
    m.thermal(dt, mat, { rate: 0.25 });
    pc.mesh.refreshHeat(dt);

    if (pc.quench && m.maxTemp() > 600) {
      pc.quench = null;
      pc.mesh.setStyle(pc.mat, { quenched: 0 });
      g.hud.toast('The temper is gone. Quench the blade again when you finish.');
      this.refresh();
    }

    // overheating
    let burning = false;
    for (let i = 0; i < N; i++) {
      if (m.temp[i] > mat.melt - 20) {
        burning = true;
        if (Math.random() < dt * 5) {
          const p = g.tmpV.set(pc.mesh.position.x + ys[i], pc.mesh.position.y + 0.05, rand(-0.05, 0.09));
          g.world.anchors.furnace.localToWorld(p);
          g.fx.sparks.burst(p, 5, { color: 0xfff2c0, speed: 1.3, life: 0.45, size: 0.007, intensity: 4, gravity: 3 });
        }
        m.th[i] = Math.max(0.014, m.th[i] * (1 - dt * 0.015));
      }
    }
    if (burning) {
      this.burnAcc += dt;
      if (this.burnAcc > 1) { this.burnAcc = 0; pc.forge.burns++; g.sound.sizzle(); g.popupWorld(pc.mesh.getWorldPosition(g.tmpV).add({ x: 0, y: 0.35, z: 0 }), 'Burning!', 'bad'); }
    }

    const work = m.workTemp();
    if (!this.reached && work >= mat.lo + 50) {
      this.reached = true;
      g.sound.chime(660, 3, 0.07);
      g.hud.toast('Forging heat. Carry it to the anvil.');
    }
    if ((work >= mat.lo - 20) !== this.wasHot) this.refresh();

    // tongs hold the tang
    const tip = g.tmpV.set(pc.mesh.position.x - 0.1, pc.mesh.position.y, pc.mesh.position.z);
    g.world.anchors.furnace.localToWorld(tip);
    g.smith.tongTip.copy(tip);

    const col = heatColor(work);
    g.hud.gauge({ temp: work, lo: mat.lo, hi: mat.hi, melt: mat.melt, fire: g.fire, color: gaugeColor(work, col) });
    g.heatLight(pc.mesh, work);
    if (Math.random() < dt * 3 && work > 700) {
      const p = pc.mesh.getWorldPosition(new THREE.Vector3());
      p.y += 0.06;
      g.fx.glows.emit(p, { color: 0xff7a20, intensity: 1.2, size: 0.05, life: 0.6, jitter: 0.2, vel: { x: 0, y: 0.3, z: 0 } });
    }
  }

  onBellows(e) { return this.game.pick(e, [this.game.world.bellows.group]).length > 0; }

  down(e) {
    if (!this.game.piece) return;
    if (this.onBellows(e)) { this.pumpHeld = true; this.pump(); return; }
    this.drag = { x: e.x, y: e.y, bx: this.x, bd: this.depth };
  }
  move(e) {
    if (!this.game.piece) return;
    if (this.drag) {
      this.x = this.drag.bx + ((e.x - this.drag.x) / window.innerWidth) * 3.2;
      this.depth = this.drag.bd + ((e.y - this.drag.y) / window.innerHeight) * 2.6;
    } else {
      const on = this.onBellows(e);
      setHighlight(this.game.world.bellows.group, on);
      this.game.canvas.style.cursor = on ? 'pointer' : 'grab';
    }
  }
  up() { this.drag = null; this.pumpHeld = false; }
  wheel(e) { this.depth = clamp(this.depth + Math.sign(e.deltaY) * 0.12); }
}

export function gaugeColor(T, c) {
  if (T < 560) return '#6a8cb8';
  const m = Math.max(c.r, c.g, c.b, 1);
  const f = (v) => Math.round(Math.pow(v / m, 0.6) * 255);
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}
