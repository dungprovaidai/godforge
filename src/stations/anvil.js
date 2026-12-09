import * as THREE from 'three';
import { h } from '../ui/hud.js';
import { clamp, damp, rand, lerp } from '../core/util.js';
import { N, plasticity, heatColor } from '../craft/blade.js';
import { CLASSES, PATTERNS } from '../data/content.js';
import { forgeQuality } from '../craft/weapon.js';
import { Station, FLAT, needPiece } from './common.js';
import { gaugeColor } from './furnace.js';

export const MODES = [
  { id: 'draw', name: 'Draw', key: 'KeyQ', k: 'Q', text: 'Flat face. Makes the section thinner and longer.', color: 0xffc050 },
  { id: 'spread', name: 'Spread', key: 'KeyW', k: 'W', text: 'Cross peen. Widens the side you strike.', color: 0x6fe8ff },
  { id: 'narrow', name: 'Narrow', key: 'KeyE', k: 'E', text: 'Edge blows. Narrows and thickens. Shapes points and necks.', color: 0xc98bff },
  { id: 'upset', name: 'Upset', key: 'KeyR', k: 'R', text: 'Compress. Shorter, wider, thicker. Builds hammer heads.', color: 0xff6f6f },
  { id: 'bend', name: 'Bend', key: 'KeyT', k: 'T', text: 'Curves the blade away from the side you strike.', color: 0x8cff8c },
];
const BEAT = 0.62, WINDOW = 0.14;

export class AnvilStation extends Station {
  constructor(game) {
    super(game);
    this.mode = 'draw';
    this.guide = null;
    this.auto = false;
    this.autoTimer = 0;
    this.combo = 0;
    this.nextBeat = -1;
    this.press = null;
    this.aim = null;

    const ringMat = (op) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    this.reticle = new THREE.Group();
    const r1 = new THREE.Mesh(new THREE.RingGeometry(0.056, 0.066, 36), ringMat(0.95));
    const r2 = new THREE.Mesh(new THREE.RingGeometry(0.006, 0.012, 12), ringMat(0.95));
    this.beatRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 48), ringMat(0.9));
    for (const m of [r1, r2, this.beatRing]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 12; m.raycast = () => {}; this.reticle.add(m); }
    this.reticle.visible = false;
    game.scene.add(this.reticle);
    this.ghost = new THREE.Group();
    game.scene.add(this.ghost);
  }

  enter() {
    const g = this.game;
    if (!g.piece) return needPiece(g, 'The rune anvil');
    g.showPiece(g.world.anchors.anvil);
    this.place(1);
    this.combo = 0;
    this.nextBeat = -1;
    this.auto = false;
    this.press = null;
    this.aim = null;
    g.smith.showHammer = true;
    g.smith.showTongs = true;
    g.smith.target.set(0.12, 1.05, 0);
    g.smith.cur.copy(g.smith.target);
    g.hud.title('Shape it', 'Click the blade to strike; hold to wind up. Strike as the ring closes for a Perfect. Q W E R T changes the hammer face.');
    this.buildGhost();
    this.refresh();
    this.info();
  }

  exit() {
    const g = this.game;
    g.smith.showHammer = false;
    g.smith.showTongs = false;
    g.smith.charging = false;
    this.reticle.visible = false;
    this.ghost.visible = false;
    this.auto = false;
    this.press = null;
    g.hud.gauge(null);
    g.hud.bladeInfo(null);
    g.hud.combo(0);
    g.canvas.style.cursor = '';
  }

  setMode(id) {
    this.mode = id;
    this.game.sound.clink(1.3);
    this.refresh();
  }

  setGuide(id) {
    this.guide = id;
    if (!id) this.auto = false;
    this.buildGhost();
    this.refresh();
    this.info();
  }

  buildGhost() {
    this.ghost.children.slice().forEach((c) => { c.geometry.dispose(); c.material.dispose(); c.removeFromParent(); });
    this.ghost.visible = !!this.guide;
    if (!this.guide) return;
    const p = PATTERNS[this.guide];
    const pts = [];
    for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(new THREE.Vector3(u * p.L, 0, p.c(u) + p.a(u))); }
    pts.push(new THREE.Vector3(p.L + 0.05, 0, p.c(1)));
    for (let i = 40; i >= 0; i--) { const u = i / 40; pts.push(new THREE.Vector3(u * p.L, 0, p.c(u) - p.b(u))); }
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
    const geo = new THREE.TubeGeometry(curve, 220, 0.0042, 5, true);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x55e0ff).multiplyScalar(1.5), transparent: true, opacity: 0.75, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.renderOrder = 11;
    m.raycast = () => {};
    this.ghost.add(m);
  }

  place(snap = 0, dt = 0.016) {
    const pc = this.game.piece;
    const m = pc.mesh, mod = pc.model;
    const L = mod.length;
    const tx = 0.04 - L / 2;
    const ty = 1.001 + Math.max(...mod.th) / 2;
    const tz = -mod.c[N >> 1] * 0.6;
    m.position.x = snap ? tx : damp(m.position.x, tx, 6, dt);
    m.position.y = snap ? ty : damp(m.position.y, ty, 20, dt);
    m.position.z = snap ? tz : damp(m.position.z, tz, 6, dt);
    m.quaternion.copy(FLAT);
  }

  // blade coordinates under the pointer
  locate(e) {
    const g = this.game, pc = g.piece;
    const mod = pc.model;
    const planeY = pc.mesh.position.y + 0.012;
    const p = g.pointerOnPlane(e, planeY);
    if (!p) return null;
    p.x = clamp(p.x, -1.05, 1.15);
    p.z = clamp(p.z, -0.34, 0.34);
    return this.coords(p.x, p.z);
  }

  coords(wx, wz) {
    const pc = this.game.piece, mod = pc.model;
    const ys = mod.ys(), L = ys[N - 1];
    const y = wx - pc.mesh.position.x;
    const cy = clamp(y, 0, L);
    const v = wz - pc.mesh.position.z - mod.sample(mod.c, cy, ys);
    const half = v >= 0 ? mod.sample(mod.wa, cy, ys) : mod.sample(mod.wb, cy, ys);
    const on = y > -0.04 && y < L + 0.09 && Math.abs(v) < half + 0.075;
    const top = on ? pc.mesh.position.y + mod.sample(mod.th, cy, ys) / 2 : 1.0;
    return { x: wx, z: wz, y: cy, v, on, top };
  }

  down(e) {
    const g = this.game;
    if (!g.piece) return;
    if (e.button === 2) {
      const i = MODES.findIndex((m) => m.id === this.mode);
      return this.setMode(MODES[(i + 1) % MODES.length].id);
    }
    this.auto = false;
    if (e.x !== undefined) { this.aim = this.locate(e); this.moveHammer(); }
    if (g.smith.busy || this.press) return;
    const now = performance.now() / 1000;
    this.press = { t: now, perfect: this.nextBeat > 0 && Math.abs(now - this.nextBeat) <= WINDOW };
    g.smith.charging = true;
    g.smith.charge = 0;
  }

  move(e) {
    if (!this.game.piece || this.auto) return;
    this.aim = this.locate(e);
    this.moveHammer();
    this.game.canvas.style.cursor = this.aim?.on ? 'none' : 'crosshair';
  }

  moveHammer() {
    const a = this.aim;
    if (a) this.game.smith.target.set(a.x, a.top + 0.002, a.z);
  }

  up(e) {
    const g = this.game;
    if (!this.press || (e && e.button === 2)) return;
    const now = performance.now() / 1000;
    const held = now - this.press.t;
    const power = 0.88 + clamp((held - 0.16) / 0.6) * 0.72;
    const perfect = this.press.perfect;
    this.press = null;
    const aim = this.aim ? { ...this.aim } : this.coords(g.smith.target.x, g.smith.target.z);
    g.smith.strike(power, () => this.impact(aim, power, perfect));
  }

  wheel(e) {
    const i = MODES.findIndex((m) => m.id === this.mode);
    this.setMode(MODES[(i + (e.deltaY > 0 ? 1 : MODES.length - 1)) % MODES.length].id);
  }

  key(code) {
    const m = MODES.find((x) => x.key === code);
    if (m) this.setMode(m.id);
    if (code === 'Space') this.down({ button: 0 });
    if (code === 'KeyG') {
      const ids = [null, ...Object.keys(PATTERNS)];
      this.setGuide(ids[(ids.indexOf(this.guide) + 1) % ids.length]);
    }
  }
  keyUp(code) { if (code === 'Space') this.up(); }

  impact(aim, power, perfect, assisted = false) {
    const g = this.game, pc = g.piece;
    if (!pc || g.station !== 'anvil') return;
    const now = performance.now() / 1000;
    const world = new THREE.Vector3(aim.x, aim.top + 0.012, aim.z);
    const mat = pc.mat;
    if (!aim.on) {
      g.sound.hammer(power * 0.7, 0, false);
      g.fx.sparks.burst(world, 8, { color: 0xbfe0ff, speed: 1.6, life: 0.35, size: 0.007, floor: 1.0 });
      g.fx.flash(world, 0x9fd0ff, 0.22, 0.12, 1.5);
      g.shake(0.012);
      this.combo = 0;
      g.hud.combo(0);
      return;
    }
    const before = pc.model.analyze().cls;
    let res;
    if (assisted) {
      const i = pc.model.indexAt(aim.y);
      const T = pc.model.temp[i];
      pc.model.assist(this.guide, i);
      res = { temp: T, f: plasticity(T, mat), cold: T < mat.lo - 80, cracked: false };
    } else {
      res = pc.model.strike(aim.y, aim.v, this.mode, power * (perfect ? 1.2 : 1), mat);
    }
    const f = pc.forge;
    f.strikes++;
    const good = res.temp >= mat.lo - 25 && res.temp <= mat.hi + 60;
    if (good) f.good++;
    if (assisted) f.assisted++;
    if (perfect && good) { f.perfect++; this.combo++; } else if (!perfect) this.combo = 0;
    f.bestCombo = Math.max(f.bestCombo, this.combo);
    this.nextBeat = assisted ? -1 : now + BEAT;
    if (pc.quench) { pc.quench = null; pc.mesh.setStyle(mat, { quenched: 0 }); }

    this.place(0, 0.016);
    pc.mesh.rebuild();
    const hot = clamp((res.temp - (mat.lo - 300)) / (mat.hi - mat.lo + 300));
    g.sound.hammer(power, hot, perfect && good);

    const sparkCount = Math.round(hot > 0.15 ? 14 + 40 * hot * power + (perfect ? 28 : 0) : 7);
    const color = res.temp > mat.hi - 40 ? 0xffe9a0 : hot > 0.4 ? 0xffa028 : hot > 0.15 ? 0xff5a18 : 0xcfe8ff;
    g.fx.sparks.burst(world, sparkCount, { color, speed: 2.2 + power * 1.1, up: 1.1, life: 0.75, size: 0.0085, floor: 1.002, intensity: 3.6 });
    g.fx.sparks.burst(world, Math.round(sparkCount * 0.35), { color, speed: 3.6, up: 0.5, life: 1.1, size: 0.007, floor: 0.01, intensity: 3 });
    g.fx.flash(world, color, 0.24 + 0.2 * power * hot + (perfect ? 0.12 : 0), 0.13, 2.4);
    g.fx.light(world, color, 3 + 6 * hot * power, 0.22);
    if (hot > 0.3) {
      g.fx.ring(world, color, 0.03, 0.2 + power * 0.14, 0.24, { intensity: 1.8, thick: 0.1 });
      g.fx.debris.emit(world, 3 + Math.round(power * 3), { color: 0x2e1a1e, speed: 1.4, size: 0.012, floor: 1.0 });
    }
    g.shake(0.013 + power * 0.015 + (perfect ? 0.012 : 0));
    g.world.anvilCircle.userData.pulse = 1;

    const above = world.clone();
    above.y += 0.2;
    if (res.cracked) { g.popupWorld(above, 'Cracked!', 'bad'); g.sound.clink(0.4); g.hud.toast('The cold metal cracked. Reheat before you keep striking.'); }
    else if (res.cold) g.popupWorld(above, 'Too cold!', 'cold');
    else if (perfect && good) {
      g.popupWorld(above, 'Perfect!', 'perfect');
      g.hitStop(0.055);
      g.fx.ring(world, 0xffe6a0, 0.05, 0.55, 0.38, { intensity: 2.4, thick: 0.07 });
    }
    g.hud.combo(this.combo);
    const after = pc.model.analyze().cls;
    if (after !== before && f.strikes > 5) {
      g.sound.chime(520, 4, 0.08);
      g.hud.toast(`The billet now reads as a ${CLASSES[after].name}.`);
      this.refresh();
    }
    if (f.strikes === 6) this.refresh();
    this.info();
  }

  info() {
    const pc = this.game.piece;
    if (!pc) return;
    const a = pc.model.analyze();
    const { q } = forgeQuality(pc.forge, a, pc.model);
    const match = this.guide ? `<span>${PATTERNS[this.guide].name} blueprint <b>${Math.round(pc.model.match(this.guide) * 100)}%</b></span>` : '';
    const cracks = pc.model.cracks.length ? `<span class="warn">${pc.model.cracks.length} crack${pc.model.cracks.length > 1 ? 's' : ''}</span>` : '';
    this.game.hud.bladeInfo(`<b>${CLASSES[a.cls].name}</b><span>${Math.round(a.L * 78)} cm</span><span>Craft ${Math.round(q * 100)}%</span><span>${pc.forge.strikes} strikes</span>${match}${cracks}`);
  }

  toggleAuto() {
    const g = this.game;
    if (!this.guide) { g.hud.toast('Pick a blueprint first so the apprentice knows what to make.'); g.sound.deny(); return; }
    if (!this.auto && g.piece.model.workTemp() < g.piece.mat.lo - 60) { g.hud.toast('Too cold to work. Reheat it in the furnace.'); g.sound.deny(); return; }
    this.auto = !this.auto;
    this.autoCount = 0;
    this.autoTimer = 0;
    this.refresh();
  }

  refresh() {
    const g = this.game, pc = g.piece;
    if (!pc) return needPiece(g, 'The rune anvil');
    const mode = MODES.find((m) => m.id === this.mode);
    g.hud.panel(
      h('h2', {}, 'Hammer face'),
      h('div', { class: 'seg' }, MODES.map((m) => h('button', { class: m.id === this.mode ? 'on' : '', 'data-mode': m.id, onclick: (e) => { this.setMode(m.id); e.currentTarget.blur(); } }, h('b', {}, m.k), m.name))),
      h('p', {}, mode.text),
      h('h3', {}, 'Blueprint guide (G)'),
      h('div', { class: 'seg', style: 'grid-auto-flow:row;grid-template-columns:1fr 1fr 1fr' },
        [[null, { name: 'None' }], ...Object.entries(PATTERNS)].map(([id, p]) => h('button', { class: this.guide === id ? 'on' : '', 'data-guide': id || 'none', onclick: (e) => { this.setGuide(id); e.currentTarget.blur(); } }, p.name.replace('Great Cleaver', 'Cleaver').replace('Battle Axe', 'Axe')))),
      h('button', { class: 'btn wide', 'data-act': 'auto', onclick: (e) => { this.toggleAuto(); e.currentTarget.blur(); } }, this.auto ? 'Stop the apprentice' : 'Apprentice: hammer it for me'),
      h('p', {}, 'The apprentice is steady but never scores Perfects.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', 'data-act': 'reheat', onclick: () => g.go('furnace') }, 'Reheat'),
        h('button', { class: `btn ${pc.forge.strikes >= 10 ? 'primary' : ''}`, 'data-act': 'quench', onclick: () => g.go('quench') }, 'Quench')),
    );
  }

  update(dt) {
    const g = this.game, pc = g.piece;
    if (!pc) return;
    const mat = pc.mat;
    pc.model.thermal(dt, mat, { rate: 1.0 });
    this.place(0, dt);
    pc.mesh.refreshHeat(dt);
    const now = performance.now() / 1000;
    const work = pc.model.workTemp();

    if (this.press) g.smith.charge = clamp((now - this.press.t - 0.16) / 0.6);
    else g.smith.charging = false;

    if (this.auto) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0 && !g.smith.busy) {
        const match = pc.model.match(this.guide);
        if (work < mat.lo - 70) { this.auto = false; g.hud.toast('The metal cooled. Reheat it, then let the apprentice continue.'); this.refresh(); }
        else if (match > 0.9 || this.autoCount > 60) { this.auto = false; g.hud.toast('The apprentice has finished the shape.'); g.sound.chime(700, 4); this.refresh(); }
        else {
          this.autoCount++;
          this.autoTimer = 0.3;
          const i = pc.model.worst(this.guide);
          const ys = pc.model.ys();
          const aim = this.coords(pc.mesh.position.x + ys[i], pc.mesh.position.z + pc.model.c[i] + rand(-0.02, 0.02));
          aim.on = true;
          this.aim = aim;
          this.moveHammer();
          g.smith.strike(1.0, () => this.impact(aim, 1.0, false, true));
        }
      }
    }

    // tongs grip the tang
    g.smith.tongTip.set(pc.mesh.position.x - 0.1, pc.mesh.position.y, pc.mesh.position.z + pc.model.c[0]);

    // aiming reticle and rhythm ring
    const a = this.aim;
    const mode = MODES.find((m) => m.id === this.mode);
    this.reticle.visible = !!a && a.on;
    if (a && a.on) {
      this.reticle.position.set(a.x, a.top + 0.006, a.z);
      this.reticle.children.forEach((c) => c.material.color.set(mode.color).multiplyScalar(1.6));
      const left = this.nextBeat - now;
      const br = this.beatRing;
      br.visible = this.nextBeat > 0 && left > -WINDOW && left < BEAT;
      if (br.visible) {
        const s = lerp(0.066, 0.21, clamp(left / BEAT));
        br.scale.setScalar(s);
        const inWindow = Math.abs(left) <= WINDOW;
        br.material.color.set(inWindow ? 0xffe27a : 0xffffff).multiplyScalar(inWindow ? 2.4 : 0.9);
        br.material.opacity = inWindow ? 1 : 0.6;
      }
    }
    if (this.nextBeat > 0 && now - this.nextBeat > WINDOW + 0.25 && !this.press && this.combo) { this.combo = 0; g.hud.combo(0); }

    this.ghost.position.set(pc.mesh.position.x, 1.006, 0);

    const col = heatColor(work);
    g.hud.gauge({ temp: work, lo: mat.lo, hi: mat.hi, melt: mat.melt, color: gaugeColor(work, col) });
    g.heatLight(pc.mesh, work);
  }
}
