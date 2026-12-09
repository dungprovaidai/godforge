import { h, css } from '../ui/hud.js';
import { damp } from '../core/util.js';
import { setHighlight } from '../core/toon.js';
import { MATERIALS, mixMaterial } from '../data/content.js';
import { Station, statRow } from './common.js';

export class IngotStation extends Station {
  constructor(game) {
    super(game);
    this.sel = ['iron'];
    this.hover = null;
  }

  enter() {
    const g = this.game;
    g.hud.title('Choose your metal', 'Click one ingot stack, or two to weld them into an alloy. Then take the billet to the fire.');
    for (const [id, s] of Object.entries(g.world.ingotStacks)) s.setLocked(!g.unlocked(id));
    this.refresh();
  }

  exit() {
    for (const s of Object.values(this.game.world.ingotStacks)) { s.group.position.y = 0.852; setHighlight(s.group, false); }
    this.game.canvas.style.cursor = '';
  }

  toggle(id) {
    const g = this.game;
    if (!g.unlocked(id)) {
      g.sound.deny();
      const n = MATERIALS[id].unlock - g.save.forged;
      g.hud.toast(`${MATERIALS[id].name} unlocks after you finish ${n} more weapon${n > 1 ? 's' : ''}.`);
      return;
    }
    g.sound.clink(0.7 + MATERIALS[id].rank * 0.08);
    const i = this.sel.indexOf(id);
    if (i >= 0) { if (this.sel.length > 1) this.sel.splice(i, 1); }
    else { this.sel.push(id); if (this.sel.length > 2) this.sel.shift(); }
    const p = g.world.ingotStacks[id].group.getWorldPosition(g.tmpV);
    p.y += 0.12;
    g.fx.sparks.burst(p, 10, { color: MATERIALS[id].color, speed: 0.8, life: 0.5, size: 0.006, gravity: 2 });
    this.refresh();
  }

  take() {
    const g = this.game;
    g.newPiece(this.sel.slice());
    g.sound.thud(0.3);
    g.hud.toast('Billet in the tongs. Heat it until the gauge reads Forging heat.');
    g.go('furnace');
  }

  refresh() {
    const g = this.game;
    const mat = mixMaterial(this.sel);
    const cards = h('div', { class: 'grid2' }, Object.entries(MATERIALS).map(([id, m]) => {
      const locked = !g.unlocked(id);
      return h('button', { class: `card ${this.sel.includes(id) ? 'on' : ''}`, onclick: () => this.toggle(id), 'data-mat': id },
        h('strong', { style: `color:${locked ? '#8a7a86' : css(m.color)}` }, m.name),
        h('small', {}, locked ? `Forge ${m.unlock} weapon${m.unlock > 1 ? 's' : ''} to unlock` : m.traitName));
    }));
    g.hud.panel(
      cards,
      h('h2', { style: `color:${css(mat.color)}` }, mat.name),
      h('p', {}, this.sel.length > 1 ? (mat.alloy ? `Named alloy. ${mat.alloy.text}` : 'An untried weld. Each metal lends half its gift.') : MATERIALS[this.sel[0]].blurb),
      statRow('Damage', mat.damage / 1.9, mat.damage.toFixed(2)),
      statRow('Lightness', 1 - mat.weight / 1.8, (1 / Math.max(0.4, mat.weight)).toFixed(2)),
      statRow('Toughness', mat.durability / 1.9, mat.durability.toFixed(2)),
      statRow('Edge', mat.edge / 1.7, mat.edge.toFixed(2)),
      statRow('Magic', mat.arcane / 2.2, mat.arcane.toFixed(2)),
      h('p', {}, `Forging heat ${mat.lo}° to ${mat.hi}°. Melts at ${mat.melt}°.`),
      mat.traits.map((t) => h('div', { class: 'trait' }, h('b', {}, `${t.name}. `), t.text)),
      g.piece ? h('p', { class: 'warn' }, 'Starting a new billet throws away the unfinished one.') : null,
      h('button', { class: 'btn primary', 'data-act': 'take', onclick: () => this.take() }, g.piece ? 'Discard it and take a new billet' : 'Take this billet to the fire'),
    );
  }

  pickAt(e) {
    const hits = this.game.pick(e, Object.values(this.game.world.ingotStacks).map((s) => s.hit));
    return hits.length ? hits[0].object.userData.id : null;
  }
  move(e) {
    this.hover = this.pickAt(e);
    this.game.canvas.style.cursor = this.hover ? 'pointer' : '';
  }
  down(e) { const id = this.pickAt(e); if (id) this.toggle(id); }
  key(code) { if (code === 'Enter') this.take(); }

  update(dt) {
    for (const [id, s] of Object.entries(this.game.world.ingotStacks)) {
      const on = this.sel.includes(id);
      s.group.position.y = damp(s.group.position.y, 0.852 + (on ? 0.07 : 0) + (this.hover === id ? 0.025 : 0), 12, dt);
      setHighlight(s.group, on || this.hover === id);
      if (on && Math.random() < dt * 5) {
        const p = s.group.getWorldPosition(this.game.tmpV);
        p.x += (Math.random() - 0.5) * 0.22; p.z += (Math.random() - 0.5) * 0.18; p.y += 0.1;
        this.game.fx.glows.emit(p, { color: MATERIALS[id].color, intensity: 1.6, size: 0.025, life: 0.8, vel: { x: 0, y: 0.18, z: 0 } });
      }
    }
  }
}
