// The weapon rack and the hands-on 3D inspector.
import * as THREE from 'three';
import { h } from '../ui/hud.js';
import { clamp, damp, rand } from '../core/util.js';
import { setHighlight } from '../core/toon.js';
import { buildWeapon, computeStats, matNames } from '../craft/weapon.js';
import { TIERS, ELEMENTS, QUENCH } from '../data/content.js';
import { Station, weaponSummary } from './common.js';

export class RackStation extends Station {
  constructor(game) {
    super(game);
    this.items = [];
    this.page = 0;
    this.inspect = null;
    this.hover = null;
    this.holder = new THREE.Group();
    game.world.anchors.rack.add(this.holder);
    this.dim = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), new THREE.MeshBasicMaterial({ color: 0x120610, transparent: true, opacity: 0, depthWrite: false }));
    this.dim.position.set(0, 1.65, 0.62);
    this.dim.visible = false;
    game.world.anchors.rack.add(this.dim);
    this.keyLight = new THREE.PointLight(0xfff0e0, 0, 4, 1.4);
    this.keyLight.position.set(-0.8, 2.3, 2.1);
    game.world.anchors.rack.add(this.keyLight);
  }

  // (re)hang the weapons; called whenever the collection changes
  hang() {
    const g = this.game;
    this.items.forEach((it) => it.view.dispose());
    this.holder.children.slice().forEach((c) => c.removeFromParent());
    this.items = [];
    const list = g.save.weapons;
    const pages = Math.max(1, Math.ceil(list.length / 8));
    this.page = clamp(this.page, 0, pages - 1);
    list.slice(this.page * 8, this.page * 8 + 8).forEach((w, i) => {
      const view = buildWeapon(w, { effects: true, line: 1.8 });
      const total = view.topY - view.bottomY;
      const s = Math.min(0.6, 1.08 / total);
      const mount = new THREE.Group();
      const slot = g.world.rackSlots[i];
      mount.position.copy(slot);
      view.group.scale.setScalar(s);
      view.group.position.y = -view.bottomY * s;
      mount.add(view.group);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.12, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.56;
      hit.userData = { id: w.id };
      mount.add(hit);
      this.holder.add(mount);
      this.items.push({ w, view, mount, hit });
    });
  }

  enter(arg) {
    const g = this.game;
    this.hover = null;
    this.hang();
    if (arg?.inspect) this.open(arg.inspect);
    else this.showList();
  }

  exit() {
    this.close(true);
    this.game.canvas.style.cursor = '';
  }

  showList() {
    const g = this.game;
    g.hud.title('The weapon rack', 'Click a weapon to take it down and turn it in your hands.');
    const list = g.save.weapons;
    const pages = Math.max(1, Math.ceil(list.length / 8));
    g.hud.panel(
      h('h2', {}, `Your weapons (${list.length})`),
      list.length ? list.slice(this.page * 8, this.page * 8 + 8).map((w) => {
        const st = computeStats(w);
        return h('button', { class: 'card', 'data-weapon': w.id, onclick: () => this.open(w.id) },
          h('span', { class: 'sw', style: `background:${TIERS[st.tier].css}` }),
          h('span', {}, h('strong', {}, w.name), h('small', {}, `${TIERS[st.tier].name} ${st.cls.name}, forge power ${st.score}`)));
      }) : h('p', {}, 'The rack is empty. Forge something at the ingot table.'),
      pages > 1 ? h('div', { class: 'row' },
        h('button', { class: 'btn', disabled: this.page === 0, onclick: () => { this.page--; this.hang(); this.showList(); } }, 'Previous'),
        h('button', { class: 'btn', disabled: this.page >= pages - 1, onclick: () => { this.page++; this.hang(); this.showList(); } }, 'Next')) : null,
      h('button', { class: 'btn primary wide', onclick: () => g.go('ingots') }, 'Forge a new weapon'),
    );
  }

  open(id) {
    const g = this.game;
    const w = g.save.weapons.find((x) => x.id === id);
    if (!w) return;
    this.close(true);
    const idx = g.save.weapons.indexOf(w);
    if (Math.floor(idx / 8) !== this.page) { this.page = Math.floor(idx / 8); this.hang(); }
    const item = this.items.find((i) => i.w.id === id);
    const view = buildWeapon(w, { effects: true });
    const total = view.topY - view.bottomY;
    const scale = 1.12 / total;
    const pivot = new THREE.Group();
    view.group.position.y = -((view.topY + view.bottomY) / 2);
    const spin = new THREE.Group();
    spin.add(view.group);
    pivot.add(spin);
    const rack = g.world.anchors.rack;
    rack.add(pivot);
    const start = item ? item.mount.position.clone().add(new THREE.Vector3(0, 0.5, 0)) : new THREE.Vector3(0, 1.6, 0);
    pivot.position.copy(start);
    pivot.scale.setScalar(scale * 0.55);
    if (item) item.view.group.visible = false;
    this.inspect = { w, view, pivot, spin, item, scale, yaw: -0.5, pitch: 0, roll: -0.42, vy: 0.5, vp: 0, zoom: 1, panY: 0, age: 0 };
    this.dim.visible = true;
    g.sound.whoosh(0.8);
    g.sound.clink(0.8);
    this.card();
  }

  close(silent = false) {
    const it = this.inspect;
    this.inspect = null;
    this.drag = null;
    this.dim.visible = false;
    this.dim.material.opacity = 0;
    this.keyLight.intensity = 0;
    if (!it) return;
    if (it.item) it.item.view.group.visible = true;
    it.view.dispose();
    it.pivot.removeFromParent();
    if (!silent) { this.game.sound.clink(0.7); this.showList(); }
  }

  card() {
    const g = this.game, it = this.inspect;
    const w = it.w, st = it.view.stats;
    g.hud.title(w.name, 'Drag to turn it. Scroll to zoom. Hold Shift while dragging to slide along the blade.');
    g.hud.panel(
      h('h2', { style: `color:${TIERS[st.tier].css}` }, w.name),
      h('p', {}, `${matNames(w.mats)}. ${w.quench ? `Quenched in ${QUENCH[w.quench.medium].name}.` : 'Never quenched.'} ${w.kills || 0} foes felled.`),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', 'data-act': 'test', onclick: () => g.enterArena(w.id) }, 'Test in the arena')),
      weaponSummary(st, w),
      h('div', { class: 'row' },
        h('button', { class: 'btn', 'data-act': 'rework', onclick: () => g.reworkWeapon(w.id) }, 'Rework at the altar'),
        h('button', { class: 'btn', onclick: () => this.rename() }, 'Rename')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', 'data-act': 'melt', onclick: () => this.melt() }, 'Melt down'),
        h('button', { class: 'btn', 'data-act': 'back', onclick: () => this.close() }, 'Hang it back')),
    );
  }

  rename() {
    const g = this.game, w = this.inspect?.w;
    if (!w) return;
    const input = h('input', { id: 'nameInput', value: w.name, maxlength: '24' });
    g.hud.modal('Rename weapon', input, [
      { label: 'Cancel' },
      { label: 'Save name', primary: true, onClick: () => { w.name = input.value.trim() || w.name; g.persist(); this.hang(); this.open(w.id); } },
    ]);
    input.focus();
    input.select();
  }

  melt() {
    const g = this.game, w = this.inspect?.w;
    if (!w) return;
    g.hud.modal('Melt it down?', h('p', {}, `${w.name} will be gone for good.`), [
      { label: 'Keep it' },
      { label: 'Melt it', primary: true, onClick: () => {
        g.save.weapons = g.save.weapons.filter((x) => x !== w);
        g.persist();
        this.close(true);
        this.hang();
        this.showList();
        g.sound.hiss(1.2, 0.2);
        g.hud.toast(`${w.name} returned to the crucible.`);
      } },
    ]);
  }

  pickAt(e) {
    const hits = this.game.pick(e, this.items.map((i) => i.hit));
    return hits.length ? hits[0].object.userData.id : null;
  }

  down(e) {
    if (this.inspect) { this.drag = { x: e.x, y: e.y }; this.game.canvas.style.cursor = 'grabbing'; return; }
    const id = this.pickAt(e);
    if (id) this.open(id);
  }
  move(e) {
    const it = this.inspect;
    if (it && this.drag) {
      const dx = e.x - this.drag.x, dy = e.y - this.drag.y;
      this.drag = { x: e.x, y: e.y };
      if (e.shiftKey) it.panY = clamp(it.panY - dy / 260, -1, 1);
      else {
        it.yaw += dx * 0.011;
        it.pitch = clamp(it.pitch + dy * 0.008, -1.5, 1.5);
        it.vy = dx * 0.35;
      }
    } else if (!it) {
      this.hover = this.pickAt(e);
      this.game.canvas.style.cursor = this.hover ? 'pointer' : '';
    } else this.game.canvas.style.cursor = 'grab';
  }
  up() { this.drag = null; }
  wheel(e) { if (this.inspect) this.inspect.zoom = clamp(this.inspect.zoom * (e.deltaY > 0 ? 0.9 : 1.11), 0.7, 2.8); }
  key(code) { if (code === 'Escape' && this.inspect) this.close(); }

  update(dt, t) {
    const g = this.game;
    for (const it of this.items) {
      if (!it.view.group.visible) continue;
      it.view.group.updateMatrixWorld(true);
      it.view.update(dt, t, this.inspect ? null : g.fx, 0.25);
      const on = this.hover === it.w.id;
      it.mount.position.z = damp(it.mount.position.z, g.world.rackSlots[0].z + (on ? 0.1 : 0), 12, dt);
      setHighlight(it.view.group, on);
    }
    const it = this.inspect;
    if (!it) return;
    it.age += dt;
    if (!this.drag) { it.yaw += it.vy * dt; it.vy = damp(it.vy, 0.45, 1.5, dt); }
    const k = 1 - Math.exp(-9 * dt);
    const target = new THREE.Vector3(0, 1.66 + it.panY * 0.55 * it.zoom + Math.sin(t * 1.4) * 0.012, 1.18);
    it.pivot.position.lerp(target, k);
    const s = it.pivot.scale.x + (it.scale * it.zoom - it.pivot.scale.x) * k;
    it.pivot.scale.setScalar(s);
    it.pivot.rotation.set(it.pitch, 0, it.roll * Math.max(0, 1 - (it.zoom - 1) * 1.2));
    it.spin.rotation.y = it.yaw;
    this.dim.material.opacity = damp(this.dim.material.opacity, 0.7, 8, dt);
    this.keyLight.intensity = damp(this.keyLight.intensity, 4, 8, dt);
    it.pivot.updateMatrixWorld(true);
    it.view.update(dt, t, g.fx, 0.8);
  }
}
