// GODFORGE: game shell. Owns the renderer, the save, the camera and the flow between stations.
import * as THREE from 'three';
import { clamp, damp, rand, Tweens } from './core/util.js';
import { Gfx } from './core/gfx.js';
import { Sound } from './core/audio.js';
import { outlineRes } from './core/toon.js';
import { pointScale } from './fx/particles.js';
import { Effects } from './fx/effects.js';
import { buildWorkshop } from './world/workshop.js';
import { skyTime } from './world/sky.js';
import { Smith } from './world/hands.js';
import { MATERIALS, ALLOYS, DISCOVERIES, TIERS, mixMaterial, alloyKey, comboName, forgeName } from './data/content.js';
import { BladeModel, BladeMesh, bladeTime, patternBlade, heatColor } from './craft/blade.js';
import { newForge, computeStats, buildWeapon } from './craft/weapon.js';
import { Hud, h, STATIONS } from './ui/hud.js';
import { FLAT } from './stations/common.js';
import { IngotStation } from './stations/ingots.js';
import { FurnaceStation } from './stations/furnace.js';
import { AnvilStation } from './stations/anvil.js';
import { QuenchStation } from './stations/quench.js';
import { AssemblyStation } from './stations/assembly.js';
import { AltarStation } from './stations/altar.js';
import { RackStation } from './stations/rack.js';
import { RoamStation } from './stations/roam.js';
import { Arena } from './arena/arena.js';

const SAVE_KEY = 'godforge.save.v1';
const ANCHOR_OF = { assembly: 'bench' };

const starter = () => ({
  id: 'starter', name: "Apprentice's Blade", mats: ['iron'], blade: patternBlade('longsword', 0.04).serialize(),
  forge: { strikes: 20, good: 17, perfect: 4, assisted: 0, burns: 0, bestCombo: 2 },
  quench: { medium: 'oil', q: 0.7, cracked: false }, parts: { guard: 'bar', grip: 'leather', pommel: 'orb', gem: null }, enchant: null, xp: 0, kills: 0,
});

const showcase = () => ({
  id: 'showcase', name: 'Heavenfall', mats: ['dragonsteel', 'starmetal'], blade: patternBlade('greatsword').serialize(),
  forge: { strikes: 40, good: 40, perfect: 30, assisted: 0, burns: 0, bestCombo: 9 },
  quench: { medium: 'moon', q: 1, cracked: false }, parts: { guard: 'wings', grip: 'crystal', pommel: 'cage', gem: 'sapphire' },
  enchant: { essences: ['frost', 'radiant', 'void'], power: 1 }, xp: 3000, kills: 0,
});

function loadSave() {
  const base = { weapons: [starter()], forged: 0, combos: [], alloys: [], muted: false };
  try {
    const raw = JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null');
    if (!raw || !Array.isArray(raw.weapons)) return base;
    const weapons = raw.weapons.filter((w) => {
      try { return w && w.blade && w.mats.every((m) => MATERIALS[m]) && !!computeStats(w).cls; } catch { return false; }
    });
    return { ...base, ...raw, weapons, combos: raw.combos || [], alloys: raw.alloys || [] };
  } catch { return base; }
}

class Game {
  constructor() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    this.canvas = document.getElementById('game');
    this.gfx = new Gfx(this.canvas);
    this.lowq = params.has('lowq');
    if (this.lowq) { this.gfx.scale = Number(params.get('lowq')) || 0.6; this.gfx.samples = 0; }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
    this.camPos = new THREE.Vector3(0.15, 2.15, 1.9);
    this.camLook = new THREE.Vector3(-0.2, 1.2, -0.8);
    this.camQuat = new THREE.Quaternion();
    this.camFov = 62;
    this.viewShift = 0;
    this.viewTarget = 0;
    this.sound = new Sound();
    this.tweens = new Tweens();
    this.keys = {};
    this.tmpV = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.save = loadSave();
    this.world = buildWorkshop(this.scene);
    this.fx = new Effects(this.scene);
    this.smith = new Smith(this.scene);
    this.bladeLight = new THREE.PointLight(0xff8a30, 0, 2.4, 1.6);
    this.scene.add(this.bladeLight);
    this.arena = null;
    this.piece = null;
    this.station = null;
    this.state = 'title';
    this.fire = 1000;
    this.shakeAmt = 0;
    this.stop = 0;
    this.flash = 0;
    this.time = 0;
    this.frameAvg = 16;
    this.slowFor = 0;
    this.lastWeapon = this.save.weapons[0]?.id || null;
    this.hud = new Hud(this);
    this.hud.show(false);
    this.stations = {
      ingots: new IngotStation(this), furnace: new FurnaceStation(this), anvil: new AnvilStation(this), quench: new QuenchStation(this),
      assembly: new AssemblyStation(this), altar: new AltarStation(this), rack: new RackStation(this), roam: new RoamStation(this),
    };
    this.stations.rack.hang();
    this.sound.setMuted(this.save.muted);
    this.hud.soundBtn.textContent = this.save.muted ? 'Sound off' : 'Sound on';
    this.updateRenown();
    this.bind();
    this.resize();
    this.buildTitle();
  }

  // ------------------------------------------------------------------ title

  buildTitle() {
    const g = this;
    const blade = patternBlade('longsword');
    blade.temp.fill(1180);
    const mesh = new BladeMesh(blade, mixMaterial(['iron']), { tang: true });
    mesh.quaternion.copy(FLAT);
    mesh.position.set(0.04 - blade.length / 2, 1.02, 0);
    this.scene.add(mesh);
    const hero = buildWeapon(showcase(), { effects: true });
    hero.group.scale.setScalar(0.62);
    hero.group.position.set(-0.98, 1.34, -0.78);
    hero.group.rotation.set(0.08, 0.35, -0.38);
    this.scene.add(hero.group);
    this.title = { mesh, blade, hero, timer: 0.9 };
    this.smith.showHammer = true;
    this.smith.showTongs = true;
    this.smith.target.set(0.12, 1.05, 0.02);
    this.smith.cur.copy(this.smith.target);
    this.smith.tongTip.set(mesh.position.x - 0.1, 1.02, 0);
    this.titleEl = h('div', { id: 'title' },
      h('h1', {}, 'GODFORGE'),
      h('p', {}, 'Heat the metal, shape it with your own hammer blows, wake it with essences, then prove it in the arena.'),
      h('button', { class: 'btn primary', 'data-act': 'start', onclick: () => g.start() }, 'Enter the forge'),
      h('small', {}, 'Made for mouse and keyboard. Best with sound.'),
    );
    document.body.append(this.titleEl);
  }

  start() {
    if (this.state !== 'title') return;
    this.sound.unlock();
    this.sound.setMuted(this.save.muted);
    this.sound.ui();
    const t = this.title;
    t.mesh.dispose();
    t.hero.dispose();
    this.title = null;
    this.smith.showHammer = false;
    this.smith.showTongs = false;
    this.smith.swing = null;
    this.titleEl.remove();
    this.hud.show(true);
    this.state = 'forge';
    this.go('ingots');
    if (!this.save.forged) this.hud.toast('Welcome, smith. Pick a metal to begin, or try the blade already on your rack.', 5200);
  }

  updateTitle(dt, t) {
    const T = this.title;
    T.timer -= dt;
    T.blade.temp.fill(1130 + Math.sin(t * 0.8) * 60);
    T.mesh.refreshHeat(dt);
    if (T.timer <= 0 && !this.smith.busy) {
      T.timer = 1.25;
      const x = rand(-0.15, 0.4);
      this.smith.target.set(x, 1.05, rand(-0.02, 0.04));
      this.smith.strike(1.1, () => {
        if (!this.title) return;
        const p = new THREE.Vector3(this.smith.cur.x, 1.06, this.smith.cur.z);
        this.fx.sparks.burst(p, 55, { color: 0xffb030, speed: 3, life: 0.85, size: 0.009, floor: 1.002, intensity: 3.6 });
        this.fx.flash(p, 0xffc860, 0.5, 0.14, 2.4);
        this.fx.light(p, 0xffa030, 8, 0.25);
        this.fx.ring(p, 0xffa040, 0.03, 0.32, 0.28, { intensity: 1.8, thick: 0.1 });
        this.world.anvilCircle.userData.pulse = 1;
        this.shake(0.012);
      });
    }
    this.smith.tongTip.set(T.mesh.position.x - 0.1, 1.02, 0);
    T.hero.group.position.y = 1.34 + Math.sin(t * 1.1) * 0.04;
    T.hero.group.rotation.y = 0.35 + Math.sin(t * 0.5) * 0.55;
    T.hero.group.updateMatrixWorld(true);
    T.hero.update(dt, t, this.fx, 1);
    this.heatLight(T.mesh, 1100);
  }

  // ------------------------------------------------------------------ flow

  go(id, arg) {
    if (this.state !== 'forge') return;
    if (id === 'arena') return this.enterArena(this.lastWeapon);
    if (!this.stations[id]) return;
    if (this.hud.modalOpen) this.hud.closeModal();
    const prev = this.station && this.stations[this.station];
    if (prev) prev.exit();
    this.hud.panel();
    this.hud.gauge(null);
    this.hud.bladeInfo(null);
    this.hud.combo(0);
    this.hud.prompt(null);
    this.smith.showHammer = false;
    this.smith.showTongs = false;
    this.smith.tongDir = null;
    this.hidePiece();
    this.station = id;
    this.hud.setStation(id);
    this.stations[id].enter(arg);
    this.updateViewOffset();
  }

  enterArena(id) {
    const w = this.save.weapons.find((x) => x.id === id) || this.save.weapons[0];
    if (!w) { this.hud.toast('Your rack is empty. Forge a weapon first.'); this.sound.deny(); return; }
    this.hud.closeModal();
    if (this.station) this.stations[this.station].exit();
    this.station = null;
    this.hidePiece();
    this.smith.showHammer = this.smith.showTongs = false;
    this.hud.panel();
    this.hud.gauge(null);
    this.hud.bladeInfo(null);
    this.hud.prompt(null);
    this.hud.setStation('arena');
    this.hud.toastEl.classList.remove('show');
    this.hud.root.classList.add('inarena');
    this.lastWeapon = w.id;
    this.state = 'arena';
    this.sound.setFire(0);
    this.camera.clearViewOffset();
    this.viewShift = 0;
    this.camera.fov = 70;
    this.camera.updateProjectionMatrix();
    this.arena ||= new Arena(this);
    this.arena.enter(w);
  }

  leaveArena() {
    if (this.state !== 'arena') return;
    this.arena.exit();
    this.hud.root.classList.remove('inarena');
    this.state = 'forge';
    this.stop = 0;
    this.flash = 0;
    this.keys = {};
    // cut straight back to the rack
    const a = this.world.anchors.rack;
    a.updateMatrixWorld(true);
    this.camPos.copy(a.localToWorld(a.userData.cam.clone()));
    this.camLook.copy(a.localToWorld(a.userData.look.clone()));
    this.camFov = a.userData.fov;
    this.go('rack', { inspect: this.lastWeapon });
  }

  // ------------------------------------------------------------------ the piece on the tongs

  newPiece(ids) {
    this.disposePiece();
    const mat = mixMaterial(ids);
    const model = new BladeModel();
    const mesh = new BladeMesh(model, mat, { tang: true, quenched: 0 });
    this.piece = { mats: ids.slice(), mat, model, mesh, forge: newForge(), quench: null, parts: { guard: null, grip: null, pommel: null, gem: null }, enchant: null, xp: 0, kills: 0, fromRack: null, name: null };
  }

  pieceData() {
    const p = this.piece;
    return { mats: p.mats.slice(), blade: p.model.serialize(), forge: { ...p.forge }, quench: p.quench ? { ...p.quench } : null, parts: { ...p.parts }, enchant: p.enchant ? { essences: p.enchant.essences.slice(), power: p.enchant.power } : null, xp: p.xp || 0 };
  }

  showPiece(anchor) {
    const p = this.piece;
    if (!p) return;
    anchor.add(p.mesh);
    p.mesh.visible = true;
    p.mesh.rebuild();
  }

  hidePiece() { this.piece?.mesh.removeFromParent(); }

  disposePiece() {
    if (this.piece) this.piece.mesh.dispose();
    this.piece = null;
  }

  finishPiece() {
    const pc = this.piece;
    if (!pc) return;
    const P = pc.parts;
    if (!(P.guard && P.grip && P.pommel)) { this.hud.toast('Fit a guard, grip and pommel first.'); this.sound.deny(); return; }
    const st = computeStats(this.pieceData());
    const input = h('input', { id: 'nameInput', value: pc.name || forgeName(st.clsId, pc.mats, pc.enchant?.essences), maxlength: '24', 'aria-label': 'Weapon name' });
    const tier = TIERS[st.tier];
    const commit = () => {
      const name = input.value.trim() || 'Nameless';
      const data = this.pieceData();
      const existing = pc.fromRack && this.save.weapons.find((w) => w.id === pc.fromRack);
      let weapon;
      if (existing) { Object.assign(existing, data, { name }); weapon = existing; }
      else {
        weapon = { ...data, id: `w${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, name, kills: pc.kills || 0 };
        this.save.weapons.unshift(weapon);
        this.save.weapons.length = Math.min(this.save.weapons.length, 40);
        this.save.forged++;
      }
      let note = '';
      if (pc.mats.length === 2) {
        const key = alloyKey(pc.mats);
        if (ALLOYS[key] && !this.save.alloys.includes(key)) { this.save.alloys.push(key); note = `New alloy in the codex: ${ALLOYS[key].name}.`; }
      }
      const unlocked = existing ? [] : Object.values(MATERIALS).filter((m) => m.unlock && m.unlock === this.save.forged);
      if (unlocked.length) note = `${unlocked.map((m) => m.name).join(' and ')} unlocked at the ingot table.`;
      this.persist();
      this.updateRenown();
      this.disposePiece();
      this.lastWeapon = weapon.id;
      this.stations.rack.page = 0;
      this.go('rack', { inspect: weapon.id });
      this.hud.banner(name, `${tier.name} ${st.cls.name}`, tier.css);
      this.sound.fanfare();
      this.screenFlash(tier.color, 0.3);
      if (note) this.hud.toast(note, 4800);
      else this.hud.toast('Hung on the rack. Test it in the arena.', 4000);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { this.hud.closeModal(); commit(); } });
    this.hud.modal('Name your weapon', [
      h('p', {}, `A ${tier.name.toLowerCase()} ${st.cls.name.toLowerCase()} of ${st.mat.name}, forge power ${st.score}.`),
      input,
    ], [{ label: 'Keep working' }, { label: 'Hang it on the rack', primary: true, onClick: commit }]);
    input.focus();
    input.select();
  }

  reworkWeapon(id) {
    const w = this.save.weapons.find((x) => x.id === id);
    if (!w) return;
    const load = () => {
      this.disposePiece();
      const mat = mixMaterial(w.mats);
      const model = new BladeModel(w.blade);
      const mesh = new BladeMesh(model, mat, { tang: true, quenched: w.quench?.q ?? 0 });
      this.piece = { mats: w.mats.slice(), mat, model, mesh, forge: { ...w.forge }, quench: w.quench ? { ...w.quench } : null, parts: { ...w.parts }, enchant: w.enchant ? { essences: w.enchant.essences.slice(), power: w.enchant.power } : null, xp: w.xp || 0, kills: w.kills || 0, fromRack: w.id, name: w.name };
      this.go('altar');
    };
    if (this.piece && this.piece.fromRack !== id) {
      this.hud.modal('Set the other work aside?', h('p', {}, 'The unfinished billet in your tongs will be lost.'), [{ label: 'Keep it' }, { label: 'Discard and rework', primary: true, onClick: load }]);
    } else load();
  }

  nextStep() {
    const p = this.piece;
    if (!p) return 'ingots';
    const hot = p.model.workTemp();
    if (p.forge.strikes < 10) return hot < p.mat.lo - 40 ? 'furnace' : 'anvil';
    if (!p.quench) return hot < p.mat.lo - 160 ? 'furnace' : 'quench';
    if (!(p.parts.guard && p.parts.grip && p.parts.pommel)) return 'assembly';
    return 'altar';
  }

  unlocked(id) { return MATERIALS[id].unlock <= this.save.forged; }
  updateRenown() { this.hud.renown.textContent = `${this.save.forged} forged`; }
  persist() { try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch { /* storage may be unavailable */ } }

  toggleSound() {
    this.save.muted = !this.save.muted;
    this.sound.unlock();
    this.sound.setMuted(this.save.muted);
    this.hud.soundBtn.textContent = this.save.muted ? 'Sound off' : 'Sound on';
    this.persist();
  }

  showCodex() {
    const S = this.save;
    const alloys = Object.entries(ALLOYS).map(([key, a]) => {
      const known = S.alloys.includes(key);
      return h('span', { class: 'tag', style: `color:${known ? '#ffd76a' : '#7d6674'}` }, known ? a.name : 'Unknown alloy');
    });
    const combos = S.combos.map((k) => h('span', { class: 'tag', style: 'color:#7fe8ff' }, comboName(k)));
    this.hud.modal('Codex', [
      h('h3', {}, `Alloys ${S.alloys.length} of ${DISCOVERIES.alloys}`),
      h('div', { class: 'tags' }, alloys),
      h('p', {}, 'Weld two metals at the ingot table. Some pairs forge into a named alloy.'),
      h('h3', {}, `Enchantment unions ${S.combos.length} of ${DISCOVERIES.combos}`),
      h('div', { class: 'tags' }, combos.length ? combos : h('p', {}, 'None yet. Bind two or three different essences at the altar.')),
      h('h3', {}, 'Evolution'),
      h('p', {}, `${TIERS.map((t) => `${t.name} ${t.min}`).join(', ')}. Forge power comes from craft, metal, temper, fittings, essences and combat experience.`),
    ]);
  }

  showHelp() {
    const rows = [
      ['1 to 8', 'Jump between stations'], ['F', 'Walk around the forge'], ['M', 'Sound on or off'],
      ['Furnace', 'Drag the blade. Space pumps the bellows'], ['Anvil', 'Click to strike, hold to wind up. Q W E R T faces, G blueprint, right click or wheel cycles'],
      ['Quench', 'Drag down to plunge, side to side to swirl'], ['Altar', 'Draw circles around the weapon, or hold Space'],
      ['Rack', 'Drag to turn, wheel to zoom, Shift drag to slide'], ['Arena', 'Click attack, hold right click or F for heavy, Q ultimate, Space dash'],
    ];
    this.hud.modal('How to smith', h('div', { class: 'keys' }, rows.map(([k, v]) => [h('kbd', {}, k), h('span', {}, v)])));
  }

  // ------------------------------------------------------------------ helpers used by stations

  ndc(e) { return { x: (e.x / window.innerWidth) * 2 - 1, y: -(e.y / window.innerHeight) * 2 + 1 }; }
  setRay(e) { this.ray.setFromCamera(this.ndc(e), this.camera); return this.ray; }
  pick(e, objects) { return this.setRay(e).intersectObjects(objects, true); }
  pointerOnPlane(e, y) {
    const p = new THREE.Vector3();
    return this.setRay(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null;
  }
  pointerOnDepth(e, through) {
    const n = this.camera.getWorldDirection(new THREE.Vector3());
    const p = new THREE.Vector3();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, through);
    return this.setRay(e).ray.intersectPlane(plane, p) || through.clone();
  }
  toScreen(v) {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight, z: p.z };
  }
  popupWorld(v, text, cls = '', color = '') {
    const s = this.toScreen(v);
    if (s.z > 1) return;
    this.hud.popup(text, clamp(s.x, 40, window.innerWidth - 40), clamp(s.y, 60, window.innerHeight - 60), cls, color);
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  hitStop(s) { this.stop = Math.max(this.stop, s); }
  screenFlash(color, amount) {
    if (amount >= this.flash) this.gfx.params.flashColor.value.set(color);
    this.flash = Math.max(this.flash, amount);
  }
  heatLight(mesh, temp) {
    const L = mesh.model?.length || 1;
    this.bladeLight.position.set(0, L * 0.55, 0);
    mesh.updateWorldMatrix(true, false);
    mesh.localToWorld(this.bladeLight.position);
    this.bladeLight.position.y += 0.28;
    this.bladeHeat = clamp((temp - 600) / 900);
    heatColor(Math.max(800, temp), this.bladeLight.color);
    const m = Math.max(this.bladeLight.color.r, this.bladeLight.color.g, this.bladeLight.color.b, 1);
    this.bladeLight.color.multiplyScalar(1 / m);
  }

  // ------------------------------------------------------------------ input

  bind() {
    const c = this.canvas;
    const ev = (e) => ({ x: e.clientX, y: e.clientY, dx: e.movementX || 0, dy: e.movementY || 0, button: e.button, shiftKey: e.shiftKey, deltaY: e.deltaY });
    const handler = () => (this.state === 'arena' ? this.arena : this.state === 'forge' && this.station ? this.stations[this.station] : null);
    let dragging = false;
    c.addEventListener('mousedown', (e) => {
      if (this.hud.modalOpen) return;
      e.preventDefault();
      document.activeElement?.blur?.();
      dragging = true;
      handler()?.down(ev(e));
    });
    window.addEventListener('mousemove', (e) => {
      const hnd = handler();
      if (!hnd || this.hud.modalOpen) return;
      if (!dragging && e.target !== c && document.pointerLockElement !== c) return;
      hnd.move(ev(e));
    });
    window.addEventListener('mouseup', (e) => {
      dragging = false;
      handler()?.up(ev(e));
    });
    c.addEventListener('wheel', (e) => { e.preventDefault(); handler()?.wheel?.(ev(e)); }, { passive: false });
    window.addEventListener('contextmenu', (e) => { if (e.target === c || this.state === 'arena') e.preventDefault(); });
    // mouse clicks should not leave buttons focused, or Space would press them again
    document.addEventListener('click', (e) => { if (e.detail > 0) e.target.closest?.('button')?.blur(); });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' && this.hud.modalOpen) { this.hud.closeModal(); return; }
      if (e.target.tagName === 'INPUT' || this.hud.modalOpen) return;
      if (e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
      if (this.state === 'title') { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.start(); } return; }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'KeyM') return this.toggleSound();
      if (this.state === 'arena') return this.arena.key(e.code);
      const digit = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if (digit) { this.sound.ui(); return this.go(STATIONS[Number(digit[1]) - 1][0]); }
      if (e.code === 'KeyF') { this.sound.ui(); return this.go('roam'); }
      if (e.code === 'KeyH') return this.showHelp();
      handler()?.key(e.code, e);
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      handler()?.keyUp?.(e.code);
    });
    window.addEventListener('blur', () => { this.keys = {}; dragging = false; });
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth || 1280, ht = window.innerHeight || 720;
    this.gfx.setSize(w, ht);
    this.camera.aspect = w / ht;
    this.camera.updateProjectionMatrix();
    outlineRes.value.set(this.gfx.width, this.gfx.height);
    this.updateViewOffset();
  }

  updateViewOffset() {
    this.viewTarget = this.state === 'forge' && this.hud ? (this.hud.panelWidth ? this.hud.panelWidth / 2 + 10 : 0) : 0;
  }

  // ------------------------------------------------------------------ frame

  updateCamera(dt, t) {
    const cam = this.camera;
    const W = window.innerWidth, H = window.innerHeight;
    let fov = this.camFov;
    const st = this.station && this.stations[this.station];
    if (this.state === 'forge' && st?.cameraPose) {
      const p = st.cameraPose();
      const k = 1 - Math.exp(-10 * dt);
      this.camPos.lerp(p.pos, k);
      this.camQuat.slerp(p.quat, k);
      this.camLook.copy(this.camPos).add(new THREE.Vector3(0, 0, -2).applyQuaternion(this.camQuat));
      cam.position.copy(this.camPos);
      cam.quaternion.copy(this.camQuat);
      fov = p.fov;
    } else {
      const target = new THREE.Vector3(), look = new THREE.Vector3();
      if (this.state === 'title') {
        target.set(0.12 + Math.sin(t * 0.23) * 0.22, 2.12 + Math.sin(t * 0.31) * 0.05, 1.72);
        look.set(-0.22, 1.24, -0.7);
        fov = 62;
      } else {
        const a = this.world.anchors[ANCHOR_OF[this.station] || this.station] || this.world.anchors.anvil;
        a.updateMatrixWorld();
        target.copy(a.userData.cam);
        look.copy(a.userData.look);
        a.localToWorld(target);
        a.localToWorld(look);
        fov = a.userData.fov;
      }
      const k = 1 - Math.exp(-5.5 * dt);
      this.camPos.lerp(target, k);
      this.camLook.lerp(look, k);
      cam.position.copy(this.camPos);
      cam.position.y += Math.sin(t * 1.3) * 0.004;
      cam.lookAt(this.camLook);
      this.camQuat.copy(cam.quaternion);
    }
    // keep the work in frame beside the side panel and on narrower screens
    this.viewShift = damp(this.viewShift, this.viewTarget, 8, dt);
    const usable = (W - this.viewShift * 2) / H;
    if (this.state === 'forge' && usable < 1.5 && !st?.cameraPose) {
      const hh = Math.tan((fov * Math.PI) / 360) * 1.5;
      fov = Math.min(fov + 22, (Math.atan(hh / Math.max(0.7, usable)) * 360) / Math.PI);
    }
    cam.fov = damp(cam.fov, fov, 8, dt);
    if (this.viewShift > 0.5) cam.setViewOffset(W, H, this.viewShift, 0, W, H);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }

  frame(dtReal) {
    let dt = dtReal;
    if (this.stop > 0) { this.stop -= dtReal; dt = dtReal * 0.08; }
    this.time += dt;
    const t = this.time;
    skyTime.value = t;
    bladeTime.value = t;
    this.tweens.update(dt);
    const cam = this.camera;
    let scene = this.scene;

    if (this.state === 'arena') {
      this.arena.update(dt, t);
      if (this.state === 'arena') scene = this.arena.scene;
    }
    if (this.state !== 'arena') {
      this.fire = this.fire > 1000 ? Math.max(1000, this.fire - dt * (24 + (this.fire - 1000) * 0.022)) : damp(this.fire, 1000, 0.4, dt);
      const level = clamp((this.fire - 800) / 1500);
      this.world.setFire(level);
      this.sound.setFire(this.station === 'furnace' ? 0.35 + level * 0.65 : level * 0.4);
      this.bladeHeat = damp(this.bladeHeat || 0, 0, 6, dt);
      this.updateCamera(dt, t);
      cam.updateMatrixWorld();
      if (this.state === 'title') this.updateTitle(dt, t);
      else if (this.station) this.stations[this.station].update(dt, t);
      this.bladeLight.intensity = (this.bladeHeat || 0) * 1.1;
      this.world.update(dt, t);
      this.world.furnaceEmbers(this.fx, dt, t);
      const ac = this.world.anvilCircle;
      ac.userData.pulse = damp(ac.userData.pulse || 0, 0, 5, dt);
      ac.rotation.z += dt * (0.25 + ac.userData.pulse * 5);
      ac.scale.setScalar(1 + ac.userData.pulse * 0.45);
      this.smith.update(dt, cam);
      this.fx.update(dt, cam);
      if (this.state === 'forge') this.hud.next(this.nextStep());
    }

    // shake is applied only for the render so it never drifts the camera
    const base = cam.position.clone();
    if (this.shakeAmt > 0.0005) {
      cam.position.x += rand(-1, 1) * this.shakeAmt * 0.6;
      cam.position.y += rand(-1, 1) * this.shakeAmt * 0.6;
      cam.position.z += rand(-1, 1) * this.shakeAmt * 0.3;
      this.shakeAmt *= Math.exp(-11 * dtReal);
    }
    cam.updateMatrixWorld();

    const P = this.gfx.params;
    P.flash.value = this.flash;
    this.flash = Math.max(0, this.flash - dtReal * 2.2);
    P.aberr.value = clamp(this.shakeAmt * 7);
    const haze = P.haze.value;
    if (this.state === 'forge' && this.station === 'furnace') {
      const f = this.world.anchors.furnace;
      const s = f.localToWorld(new THREE.Vector3(0, 1.25, -0.1)).project(cam);
      haze.set((s.x + 1) / 2, (s.y + 1) / 2, 0.55, clamp((this.fire - 800) / 1300));
    } else haze.w = 0;
    pointScale.value = this.gfx.height * cam.projectionMatrix.elements[5] * 0.5;
    this.gfx.render(scene, cam, t);
    cam.position.copy(base);
    cam.updateMatrixWorld();
  }

  // drop render resolution if the machine cannot keep up
  adapt(ms) {
    if (this.lowq || document.hidden) return;
    this.frameAvg += (Math.min(100, ms) - this.frameAvg) * 0.04;
    this.slowFor = this.frameAvg > 26 ? this.slowFor + ms : 0;
    if (this.slowFor > 3000 && this.gfx.scale > 0.55) {
      this.gfx.scale *= 0.8;
      if (this.gfx.scale < 0.7) this.gfx.samples = 0;
      this.slowFor = 0;
      this.frameAvg = 18;
      this.resize();
    }
  }

  run() {
    let last = performance.now();
    let first = true;
    const loop = (now) => {
      requestAnimationFrame(loop);
      const ms = now - last;
      last = now;
      try {
        this.frame(clamp(ms / 1000, 0.001, 0.05));
      } catch (err) {
        if (!this.reported) { this.reported = true; console.error(err); }
      }
      this.adapt(ms);
      if (first) {
        first = false;
        window.__booted = true;
        const l = document.getElementById('loading');
        if (l) { l.style.opacity = '0'; setTimeout(() => l.remove(), 500); }
      }
    };
    requestAnimationFrame(loop);
  }
}

function boot() {
  try {
    const game = new Game();
    window.__GF = game;
    game.run();
  } catch (err) {
    console.error(err);
    const l = document.getElementById('loading');
    if (l) l.textContent = 'GODFORGE needs a browser with WebGL 2. Try a current desktop Chrome, Edge, Firefox or Safari.';
    window.__booted = true;
  }
}

// wait for the embedded fonts so canvas text and layout are right on the first frame
(document.fonts?.ready || Promise.resolve()).then(() => setTimeout(boot, 30));
