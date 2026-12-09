// A finished (or in-progress) weapon: derived statistics and the 3D model with its evolution effects.
import * as THREE from 'three';
import { clamp, rand, TAU } from '../core/util.js';
import { runeStrip } from '../core/textures.js';
import { toon, mesh, extrude, starShape, glow } from '../core/toon.js';
import { MATERIALS, mixMaterial, CLASSES, QUENCH, GUARDS, GRIPS, POMMELS, GEMS, ELEMENTS, enchantInfo, TIERS, tierOf, PATTERNS } from '../data/content.js';
import { BladeModel, BladeMesh, N } from './blade.js';
import { buildGuard, buildGrip, buildPommel, buildGem, buildCollar, buildFloatingShard } from './parts.js';

export const newForge = () => ({ strikes: 0, good: 0, perfect: 0, assisted: 0, burns: 0, bestCombo: 0 });

export function forgeQuality(forge, a, model) {
  const s = Math.max(1, forge.strikes);
  const effort = clamp(forge.strikes / 22);
  const heat = forge.good / s;
  const rhythm = clamp((forge.perfect / s) * 1.5);
  const match = PATTERNS[a.cls] ? model.match(a.cls) : 0;
  const q = 0.1 + effort * 0.14 + heat * 0.24 * effort + rhythm * 0.18 + a.evenness * 0.18 * (0.4 + 0.6 * effort) + match * 0.22
    - model.cracks.length * 0.07 - Math.min(0.2, forge.burns * 0.035) - (forge.assisted / s) * 0.1;
  return { q: clamp(q), match };
}

export function computeStats(w) {
  const mat = mixMaterial(w.mats);
  const model = new BladeModel(w.blade);
  const a = model.analyze();
  const cls = CLASSES[a.cls];
  const { q, match } = forgeQuality(w.forge, a, model);
  const quench = w.quench ? QUENCH[w.quench.medium] : null;
  const qq = w.quench?.q ?? 0;
  let hardness = quench ? 1 + (quench.hardness - 1) * (0.35 + 0.65 * qq) : 0.88;
  let tough = quench ? quench.tough * (0.86 + 0.2 * qq) : 0.76;
  if (w.quench?.cracked) { tough *= 0.6; hardness *= 0.92; }
  const P = w.parts || {};
  const parts = [P.guard && GUARDS[P.guard], P.grip && GRIPS[P.grip], P.pommel && POMMELS[P.pommel]].filter(Boolean);
  const mod = (k) => parts.reduce((v, p) => v * (p[k] ?? 1), 1);
  const mass = clamp((a.volume * mat.weight) / 0.0085, 0.35, 2.2);
  const edgeF = a.cls === 'hammer' || a.cls === 'club' ? 1 : 0.9 + 0.18 * a.sharp;
  const damage = Math.round(50 * cls.damage * mat.damage * (0.68 + 0.66 * q) * hardness * mod('damage') * (0.86 + 0.14 * mass) * edgeF * (P.grip ? 1 : 0.9));
  const speed = cls.speed * mod('speed') * clamp(1.17 - 0.17 * mass, 0.76, 1.16) * (mat.bonus.speed || 1);
  const reach = cls.reach * clamp(0.76 + (0.24 * a.L) / 1.3, 0.82, 1.2);
  const crit = clamp(0.04 + 0.11 * mat.edge * q * hardness + (P.pommel ? POMMELS[P.pommel].crit || 0 : 0) + (P.guard ? GUARDS[P.guard].crit || 0 : 0), 0, 0.75);
  const durability = Math.round(100 * mat.durability * tough * mod('durability') * (1 - 0.08 * model.cracks.length));
  const arcane = mat.arcane * mod('arcane') * (quench?.arcane || 1);

  const essences = w.enchant?.essences || [];
  const enchant = enchantInfo(essences);
  const el = {};
  const addEl = (id, v) => { if (id) el[id] = (el[id] || 0) + v; };
  const ritual = w.enchant ? 0.7 + 0.5 * (w.enchant.power ?? 0.7) : 0;
  essences.forEach((e) => addEl(e, ritual * clamp(0.55 + arcane * 0.45, 0.6, 1.6)));
  let resonance = false;
  if (P.gem) {
    const ge = GEMS[P.gem].element;
    if (essences.includes(ge)) { resonance = true; addEl(ge, 0.6); } else addEl(ge, 0.4);
  }
  if (quench?.element) addEl(quench.element, 0.25);
  if (mat.affinity) addEl(mat.affinity, 0.3);
  const elements = Object.entries(el).sort((x, y) => y[1] - x[1]).map(([id, v]) => ({ id, v }));
  const elSum = elements.reduce((s, e) => s + e.v, 0);

  const partCount = ['guard', 'grip', 'pommel', 'gem'].filter((k) => P[k]).length;
  const score = Math.round(q * 46 + mat.rank * 8 + partCount * 3 + qq * 10
    + (w.enchant ? essences.length * 9 * (0.65 + 0.35 * (w.enchant.power ?? 0.7)) : 0) + (resonance ? 7 : 0) + Math.min(48, (w.xp || 0) / 28));
  const tier = tierOf(score);
  const tierMul = 1 + tier * 0.09;
  const dmg = Math.round(damage * tierMul);
  const rating = Math.round(dmg * speed * (1 + crit) * (1 + 0.22 * elSum) * 2);

  const colors = elements.length ? elements.slice(0, 2).map((e) => ELEMENTS[e.id].color) : [TIERS[tier].color];
  if (colors.length === 1) colors.push(elements.length ? ELEMENTS[elements[0].id].color2 : 0xffffff);

  return { mat, a, cls, clsId: a.cls, q, match, hardness, tough, damage: dmg, speed, reach, crit, durability, arcane, enchant, elements, elSum, resonance, score, tier, rating, colors, mass, ritual, quench };
}

let RUNES = null;

function runeRibbon(model, color, face) {
  RUNES ||= runeStrip(21, 9);
  const ys = model.ys(), L = ys[N - 1];
  const pos = [], uv = [], idx = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = L * (0.07 + 0.68 * t);
    const c = model.sample(model.c, y, ys), th = model.sample(model.th, y, ys);
    const w = Math.min(0.034, (model.sample(model.wa, y, ys) + model.sample(model.wb, y, ys)) * 0.28);
    const z = face * (th / 2 + 0.0035);
    pos.push(c - w, y, z, c + w, y, z);
    uv.push(0, t, 1, t);
    if (i < steps) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ map: RUNES, color: new THREE.Color(color).multiplyScalar(1.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const r = new THREE.Mesh(g, m);
  r.userData.noOutline = true;
  return r;
}

function helixRibbon(len, radius, color, phase) {
  const pos = [], alpha = [], idx = [];
  const steps = 70;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = t * TAU * 1.7 + phase;
    const r = radius * (0.75 + 0.35 * Math.sin(t * Math.PI));
    const y = t * len;
    const w = 0.028 * Math.sin(Math.PI * t);
    pos.push(Math.cos(a) * r, y - w, Math.sin(a) * r * 0.65, Math.cos(a) * r, y + w, Math.sin(a) * r * 0.65);
    alpha.push(Math.sin(Math.PI * t), Math.sin(Math.PI * t));
    if (i < steps) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('al', new THREE.Float32BufferAttribute(alpha, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(2.2) }, t: { value: 0 } },
    vertexShader: 'attribute float al; varying float vA; varying float vY; void main(){ vA = al; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 c; uniform float t; varying float vA; varying float vY; void main(){ float f = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vY * 9.0 - t * 6.0), 2.0); gl_FragColor = vec4(c, vA * f * 0.75); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const r = new THREE.Mesh(g, m);
  r.userData.noOutline = true;
  return r;
}

function lightWing(color, side) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.18, 0.2, 0.46, 0.34);
  s.lineTo(0.27, 0.2); s.lineTo(0.43, 0.19); s.lineTo(0.23, 0.1); s.lineTo(0.36, 0.06); s.lineTo(0.17, 0.02); s.lineTo(0.24, -0.06);
  s.quadraticCurveTo(0.1, -0.03, 0, -0.04);
  const g = new THREE.ShapeGeometry(s, 12);
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.7), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const w = new THREE.Mesh(g, m);
  w.scale.x = side;
  w.userData.noOutline = true;
  return w;
}

export const polearmLength = (clsId) => (CLASSES[clsId].polearm ? 0.95 : CLASSES[clsId].twoHand ? 0.4 : 0.28);

export function buildWeapon(w, { effects = true, tang = false, line = 2.2, stats = null } = {}) {
  const st = stats || computeStats(w);
  const group = new THREE.Group();
  const model = new BladeModel(w.blade);
  const P = w.parts || {};
  const tier = st.tier;
  const edgeGlow = effects ? [0, 0.1, 0.32, 0.55, 0.8][tier] + (w.enchant ? 0.4 : 0) : 0;
  const blade = new BladeMesh(model, st.mat, { tang: tang || !P.grip, quenched: w.quench?.q ?? 0, edgeColor: st.colors[0], element2: st.colors[1], edgeGlow, line });
  group.add(blade);
  const L = model.length;
  const pole = !!st.cls.polearm;
  const gripLen = polearmLength(st.clsId);
  const baseWidth = model.wa[0] + model.wb[0];
  const parts = {};
  const spins = [];

  if (P.guard) {
    parts.guard = pole ? buildCollar() : buildGuard(P.guard, clamp(baseWidth * 1.5 + 0.2, 0.28, 0.52));
    parts.guard.position.x = model.c[0] + (model.wa[0] - model.wb[0]) / 2;
    if (pole) {
      const orn = buildGuard(P.guard, 0.24);
      orn.position.y = -0.1;
      parts.guard.add(orn);
    }
    group.add(parts.guard);
  }
  if (P.grip) {
    parts.grip = buildGrip(P.grip, gripLen, pole);
    parts.grip.position.y = -0.035;
    group.add(parts.grip);
  }
  if (P.pommel) {
    parts.pommel = buildPommel(P.pommel);
    parts.pommel.position.y = -0.035 - (P.grip ? gripLen : 0.17);
    group.add(parts.pommel);
    parts.pommel.traverse((o) => { if (o.userData.spin) spins.push(o); });
  }
  if (P.gem) {
    parts.gem = buildGem(P.gem);
    parts.gem.position.set(P.guard ? parts.guard.position.x : model.c[0], pole ? -0.01 : 0, 0);
    if (pole) parts.gem.scale.setScalar(1.15);
    group.add(parts.gem);
  }

  const shards = [], ribbons = [], extras = [];
  if (effects && (tier >= 1 || w.enchant)) {
    for (const face of [1, -1]) { const r = runeRibbon(model, st.colors[0], face); group.add(r); extras.push(r); }
  }
  const maxW = Math.max(...model.wa.map((v, i) => v + model.wb[i])) / 2;
  if (effects && tier >= 3) {
    const n = tier >= 4 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const s = buildFloatingShard(st.colors[i % 2]);
      s.userData = { a: (i / n) * TAU, y: 0.12 + (i / n) * L * 0.85, r: maxW + 0.09 + (i % 3) * 0.025, sp: 0.8 + (i % 2) * 0.35 };
      group.add(s);
      shards.push(s);
    }
    for (let i = 0; i < 2; i++) {
      const r = helixRibbon(L * 1.02, maxW + 0.065, st.colors[i], i * Math.PI);
      group.add(r);
      ribbons.push(r);
    }
  }
  let halo = null;
  const wings = [];
  if (effects && tier >= 4) {
    halo = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(0.24, 0.008, 6, 48), glow(0xffd76a, 2.4), 0, 0, 0, halo);
    ring.userData.noOutline = true;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const s = mesh(extrude(starShape(i % 2 ? 0.025 : 0.045, 0.22, 4), 0.006, 0), glow(0xfff0b0, 2.6), Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0, halo);
      s.userData.noOutline = true;
    }
    halo.position.set(0, L * 0.2, -0.07);
    group.add(halo);
    for (const side of [-1, 1]) {
      const wing = lightWing(st.colors[side > 0 ? 0 : 1], side);
      wing.position.set(side * 0.05, 0.04, -0.03);
      group.add(wing);
      wings.push(wing);
    }
  }

  let emit = 0;
  const tmp = new THREE.Vector3();
  const api = {
    group, blade, parts, stats: st, model, length: L, gripLen,
    handY: pole ? -gripLen + 0.2 : -0.035 - gripLen * 0.5,
    bottomY: -0.035 - (P.grip ? gripLen : 0.17) - (P.pommel ? 0.12 : 0),
    topY: L + 0.12,
    update(dt, t, fx = null, particleScale = 1) {
      for (const s of shards) {
        const u = s.userData;
        const a = u.a + t * u.sp;
        s.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 2 + u.a * 3) * 0.035, Math.sin(a) * u.r * 0.7);
        s.rotation.y = a * 2;
        s.rotation.z = Math.sin(t + u.a) * 0.3;
      }
      ribbons.forEach((r, i) => { r.rotation.y = t * (i ? -1.7 : 2.1); r.material.uniforms.t.value = t + i; });
      if (halo) halo.rotation.z = t * 0.7;
      wings.forEach((wg, i) => { wg.rotation.z = Math.sin(t * 2.2) * 0.09 * (i ? 1 : -1); wg.material.opacity = 0.45 + 0.15 * Math.sin(t * 3 + i); });
      for (const s of spins) { s.rotation.y = t * 3; s.rotation.x = t * 1.7; }
      if (fx && effects && st.elements.length && (w.enchant || tier >= 2)) {
        emit += dt * (5 + tier * 6 + (w.enchant ? 10 : 0)) * particleScale;
        while (emit >= 1) {
          emit -= 1;
          const e = st.elements[(Math.random() * Math.min(3, st.elements.length)) | 0];
          const E = ELEMENTS[e.id];
          const y = rand(0.03, L);
          tmp.set(rand(-maxW, maxW), y, rand(-0.03, 0.03));
          group.localToWorld(tmp);
          const sc = group.getWorldScale(new THREE.Vector3()).x;
          if (e.id === 'storm' && Math.random() < 0.12) {
            const b = new THREE.Vector3(rand(-maxW, maxW) * 1.6, y + rand(-0.25, 0.25), rand(-0.05, 0.05));
            group.localToWorld(b);
            fx.lightning(tmp, b, E.color2, 0.1, 0.006 * sc, 7, 0.07 * sc);
          } else {
            const vy = e.id === 'fire' ? 0.45 : e.id === 'frost' ? -0.12 : e.id === 'void' ? 0.05 : 0.2;
            fx.glows.emit(tmp, { color: Math.random() < 0.3 ? E.color2 : E.color, intensity: 1.8, size: rand(0.02, 0.05) * sc, life: rand(0.4, 0.9), vel: { x: rand(-0.1, 0.1) * sc, y: vy * sc, z: rand(-0.1, 0.1) * sc } });
          }
        }
      }
    },
    dispose() {
      blade.dispose();
      for (const o of [...extras, ...ribbons]) { o.geometry.dispose(); o.material.dispose(); }
      group.removeFromParent();
    },
  };
  return api;
}

export function traitList(st, w) {
  const out = [];
  for (const t of st.mat.traits) out.push({ name: t.name, text: t.text });
  out.push({ name: st.cls.heavyName, text: st.cls.text });
  const P = w.parts || {};
  if (P.guard) out.push({ name: GUARDS[P.guard].name, text: GUARDS[P.guard].text });
  if (P.pommel) out.push({ name: POMMELS[P.pommel].name, text: POMMELS[P.pommel].text });
  if (st.resonance) out.push({ name: 'Gem resonance', text: `The ${GEMS[P.gem].name.toLowerCase()} amplifies its element.` });
  if (st.enchant) out.push({ name: st.enchant.name, text: st.enchant.text });
  return out;
}

export function matNames(ids) { return ids.map((i) => MATERIALS[i].name).join(' and '); }
