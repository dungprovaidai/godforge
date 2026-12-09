import * as THREE from 'three';
import { h, css } from '../ui/hud.js';
import { clamp, damp, ease, rand } from '../core/util.js';
import { setHighlight } from '../core/toon.js';
import { GUARDS, GRIPS, POMMELS, GEMS, ELEMENTS } from '../data/content.js';
import { buildGuard, buildGrip, buildPommel, buildGem } from '../craft/parts.js';
import { buildWeapon, computeStats } from '../craft/weapon.js';
import { Station, FLAT, needPiece, weaponSummary } from './common.js';

export const CATS = {
  guard: { name: 'Guard', list: GUARDS, build: (id) => buildGuard(id, 0.3), scale: 0.8 },
  grip: { name: 'Grip', list: GRIPS, build: (id) => buildGrip(id, 0.26, false), scale: 1.05 },
  pommel: { name: 'Pommel', list: POMMELS, build: (id) => buildPommel(id), scale: 1.5 },
  gem: { name: 'Gem', list: GEMS, build: (id) => buildGem(id), scale: 1.7 },
};

export class AssemblyStation extends Station {
  constructor(game) {
    super(game);
    this.cat = 'guard';
    this.tray = new THREE.Group();
    game.world.anchors.bench.add(this.tray);
    this.view = null;
    this.held = null;
    this.flying = [];
    this.hover = null;
    this.socket = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.007, 6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x60e8ff).multiplyScalar(2), transparent: true, depthTest: false }));
    this.socket.renderOrder = 12;
    this.socket.rotation.x = -Math.PI / 2;
    this.socket.visible = false;
    game.world.anchors.bench.add(this.socket);
  }

  enter() {
    const g = this.game, pc = g.piece;
    this.held = null;
    if (!pc) return needPiece(g, 'The assembly bench');
    g.hidePiece();
    pc.model.temp.fill(20);
    g.hud.title('Assemble the hilt', 'Drag a part from the tray onto the blade, or just click it. Every part changes how the weapon fights.');
    this.cat = ['guard', 'grip', 'pommel', 'gem'].find((c) => !pc.parts[c]) || 'guard';
    this.rebuild();
    this.buildTray();
    this.refresh();
  }

  exit() {
    this.clearTray();
    this.view?.dispose();
    this.view = null;
    this.socket.visible = false;
    if (this.held) { this.held.obj.removeFromParent(); this.held = null; }
    for (const f of this.flying) f.obj.removeFromParent();
    this.flying = [];
    this.game.canvas.style.cursor = '';
  }

  rebuild() {
    const g = this.game, pc = g.piece;
    this.view?.dispose();
    const data = g.pieceData();
    this.view = buildWeapon(data, { effects: false });
    const grp = this.view.group;
    const total = this.view.topY - this.view.bottomY;
    const s = Math.min(1, 2.0 / total);
    grp.scale.setScalar(s);
    grp.quaternion.copy(FLAT);
    const th = Math.max(...pc.model.th) / 2;
    grp.position.set((-(this.view.topY + this.view.bottomY) / 2) * s, 0.91 + Math.max(th, 0.05) * s, -0.2);
    g.world.anchors.bench.add(grp);
  }

  socketPos(cat, out = new THREE.Vector3()) {
    const v = this.view, g = v.group;
    const y = cat === 'grip' ? -0.035 - v.gripLen / 2 : cat === 'pommel' ? -0.035 - v.gripLen - 0.05 : 0;
    out.set(v.model.c[0], y, cat === 'gem' ? 0.06 : 0);
    return out.applyQuaternion(g.quaternion).multiplyScalar(g.scale.x).add(g.position);
  }

  clearTray() {
    this.tray.children.slice().forEach((c) => c.removeFromParent());
    this.items = [];
  }

  buildTray() {
    this.clearTray();
    const cat = CATS[this.cat];
    const ids = Object.keys(cat.list);
    const spacing = Math.min(0.36, 1.7 / ids.length);
    ids.forEach((id, i) => {
      const holder = new THREE.Group();
      holder.position.set((i - (ids.length - 1) / 2) * spacing, 0.945, 0.28);
      const part = cat.build(id);
      part.scale.multiplyScalar(cat.scale);
      const lay = new THREE.Group();
      lay.add(part);
      if (this.cat === 'grip') { part.position.y = 0.14; lay.rotation.set(-Math.PI / 2, 0, 0); }
      else if (this.cat === 'pommel') { part.position.y = 0.09; lay.rotation.set(-Math.PI / 2, 0, 0); }
      else lay.rotation.x = -Math.PI / 2;
      holder.add(lay);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(spacing * 0.94, 0.16, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
      hit.userData = { id };
      holder.add(hit);
      this.tray.add(holder);
      this.items.push({ id, holder, lay, hit });
    });
  }

  setCat(c) {
    this.cat = c;
    this.game.sound.ui();
    this.buildTray();
    this.refresh();
  }

  install(cat, id, fromWorld = null) {
    const g = this.game, pc = g.piece;
    const bench = g.world.anchors.bench;
    const obj = CATS[cat].build(id);
    obj.quaternion.copy(this.view.group.quaternion);
    const item = this.items.find((i) => i.id === id);
    obj.position.copy(fromWorld || item?.holder.position || new THREE.Vector3(0, 1.2, 0.3));
    bench.add(obj);
    const start = obj.position.clone(), end = this.socketPos(cat);
    const flight = { obj };
    this.flying.push(flight);
    g.sound.whoosh(1.6);
    g.tweens.add(0.28, (k) => {
      obj.position.lerpVectors(start, end, k);
      obj.position.y += Math.sin(Math.PI * k) * 0.22;
    }, {
      ease: ease.inQuad,
      done: () => {
        obj.removeFromParent();
        this.flying = this.flying.filter((f) => f !== flight);
        if (g.station !== 'assembly' || g.piece !== pc) return;
        pc.parts[cat] = id;
        this.rebuild();
        const w = bench.localToWorld(this.socketPos(cat));
        w.y += 0.04;
        g.sound.clink(1 + rand(-0.1, 0.1));
        g.sound.thud(0.2);
        g.fx.sparks.burst(w, 22, { color: 0xffe0a0, speed: 1.4, life: 0.5, size: 0.007, floor: 0.9 });
        g.fx.flash(w, 0xffe6b0, 0.32, 0.16, 2);
        g.fx.ring(w, 0x7fe8ff, 0.04, 0.28, 0.35, { intensity: 1.8 });
        g.shake(0.012);
        const nextCat = ['guard', 'grip', 'pommel', 'gem'].find((c) => !pc.parts[c]);
        if (nextCat && nextCat !== this.cat) { this.cat = nextCat; this.buildTray(); }
        this.refresh();
      },
    });
  }

  ready() { const p = this.game.piece?.parts; return !!(p && p.guard && p.grip && p.pommel); }

  refresh() {
    const g = this.game, pc = g.piece;
    if (!pc) return needPiece(g, 'The assembly bench');
    const cat = CATS[this.cat];
    const data = g.pieceData();
    const st = computeStats(data);
    g.hud.panel(
      h('div', { class: 'seg' }, Object.entries(CATS).map(([id, c]) => h('button', { class: this.cat === id ? 'on' : '', 'data-cat': id, onclick: () => this.setCat(id) },
        h('b', {}, pc.parts[id] ? 'fitted' : 'empty'), id === 'guard' && st.cls.polearm ? 'Collar' : c.name))),
      Object.entries(cat.list).map(([id, p]) => h('button', { class: `card ${pc.parts[this.cat] === id ? 'on' : ''}`, 'data-part': id, onclick: (e) => { this.install(this.cat, id); e.currentTarget.blur(); } },
        h('span', { class: 'sw', style: `background:${this.cat === 'gem' ? css(p.color) : this.cat === 'grip' ? p.color : '#e0a840'}` }),
        h('span', {}, h('strong', {}, p.name), h('small', {}, this.cat === 'gem' ? `Core of ${ELEMENTS[p.element].name}. Resonates with the same essence.` : p.text)))),
      pc.quench ? null : h('p', { class: 'warn' }, 'This blade was never quenched. It will be soft and fragile.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', 'data-act': 'finish', disabled: !this.ready(), onclick: () => g.finishPiece() }, 'Finish now'),
        h('button', { class: `btn ${this.ready() ? 'primary' : ''}`, 'data-act': 'altar', disabled: !this.ready(), onclick: () => g.go('altar') }, 'To the altar')),
      this.ready() ? null : h('p', {}, 'Fit a guard, grip and pommel to continue. The gem is optional.'),
      weaponSummary(st, data),
    );
  }

  hitItem(e) {
    const hits = this.game.pick(e, (this.items || []).map((i) => i.hit));
    return hits.length ? hits[0].object.userData.id : null;
  }

  down(e) {
    const g = this.game;
    if (!g.piece || this.held) return;
    const id = this.hitItem(e);
    if (!id) return;
    const obj = CATS[this.cat].build(id);
    obj.quaternion.copy(this.view.group.quaternion);
    obj.position.copy(this.items.find((i) => i.id === id).holder.position);
    obj.position.y += 0.1;
    g.world.anchors.bench.add(obj);
    this.held = { id, cat: this.cat, obj, x: e.x, y: e.y, moved: 0 };
    g.sound.clink(1.5);
  }

  move(e) {
    const g = this.game;
    if (this.held) {
      this.held.moved = Math.max(this.held.moved, Math.hypot(e.x - this.held.x, e.y - this.held.y));
      const p = g.pointerOnPlane(e, 1.07);
      if (p) {
        g.world.anchors.bench.worldToLocal(p);
        p.x = clamp(p.x, -1.2, 1.2); p.z = clamp(p.z, -0.55, 0.5);
        this.held.obj.position.copy(p);
      }
      g.canvas.style.cursor = 'grabbing';
    } else {
      this.hover = this.hitItem(e);
      g.canvas.style.cursor = this.hover ? 'grab' : '';
    }
  }

  up(e) {
    const g = this.game, held = this.held;
    if (!held) return;
    this.held = null;
    const bench = g.world.anchors.bench;
    const sock = bench.localToWorld(this.socketPos(held.cat));
    const sp = g.toScreen(sock);
    const near = e && Math.hypot(sp.x - e.x, sp.y - e.y) < window.innerHeight * 0.16;
    const from = held.obj.position.clone();
    held.obj.removeFromParent();
    if (held.moved < 8 || near || from.z < 0.0) this.install(held.cat, held.id, from);
    else g.sound.thud(0.12);
  }

  update(dt, t) {
    const g = this.game;
    if (!g.piece || !this.view) return;
    this.view.update(dt, t);
    for (const it of this.items || []) {
      const on = this.hover === it.id || g.piece.parts[this.cat] === it.id;
      it.lay.position.y = damp(it.lay.position.y, this.hover === it.id ? 0.06 : 0, 14, dt);
      it.lay.rotation.z = this.hover === it.id ? Math.sin(t * 4) * 0.08 : 0;
      setHighlight(it.holder, on);
    }
    const cat = this.held?.cat || this.cat;
    this.socket.visible = !!this.held || !g.piece.parts[cat];
    if (this.socket.visible) {
      this.socketPos(cat, this.socket.position);
      this.socket.position.y += 0.05;
      this.socket.scale.setScalar(1 + Math.sin(t * 6) * 0.12 + (this.held ? 0.25 : 0));
    }
  }
}
