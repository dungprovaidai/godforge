// Modular hilt parts. Local frame: blade rises along +Y from the origin.
import * as THREE from 'three';
import { toon, glow, mesh, extrude, starShape, crystal, taperTube, outlineAll } from '../core/toon.js';
import { leatherWrap } from '../core/textures.js';
import { GRIPS, GEMS } from '../data/content.js';

let MATS = null;
export function partMats() {
  if (MATS) return MATS;
  MATS = {
    gold: toon(0xf0b846, { rim: 0.55, rimColor: 0xfff0c0 }),
    dark: toon(0x4b3a5c, { rim: 0.45, rimColor: 0xc0a0ff }),
    silver: toon(0xcfd6e6, { rim: 0.5 }),
    bone: toon(0xe8dcc4),
    wood: toon(0x6b3d26),
    red: toon(0x9c2736),
  };
  return MATS;
}

const wraps = {};
function wrapMat(kind, repeat) {
  const key = kind + repeat;
  if (!wraps[key]) {
    const t = leatherWrap(GRIPS[kind].color);
    t.repeat.set(2, repeat);
    wraps[key] = toon(0xffffff, { map: t });
  }
  return wraps[key];
}

function guardCore(g, M, w = 0.1) {
  mesh(new THREE.CylinderGeometry(w * 0.55, w * 0.55, 0.085, 6).rotateY(Math.PI / 6), M.gold, 0, 0, 0, g).scale.z = 0.55;
}

export function buildGuard(id, span = 0.34) {
  const M = partMats();
  const g = new THREE.Group();
  const s = span / 0.34;
  if (id === 'bar') {
    const sh = new THREE.Shape();
    sh.moveTo(-0.19, 0); sh.lineTo(-0.15, 0.03); sh.lineTo(0.15, 0.03); sh.lineTo(0.19, 0); sh.lineTo(0.15, -0.03); sh.lineTo(-0.15, -0.03); sh.closePath();
    mesh(extrude(sh, 0.05, 0.012), M.dark, 0, 0, 0, g);
    for (const x of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.032, 10, 8), M.gold, x * 0.2, 0, 0, g);
      mesh(new THREE.BoxGeometry(0.018, 0.074, 0.074), M.gold, x * 0.13, 0, 0, g);
    }
    guardCore(g, M, 0.11);
  } else if (id === 'wings') {
    for (const side of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.035);
      sh.quadraticCurveTo(0.1, 0.05, 0.17, 0.09);
      sh.lineTo(0.27, 0.16); sh.lineTo(0.215, 0.085); sh.lineTo(0.27, 0.085); sh.lineTo(0.19, 0.035); sh.lineTo(0.225, 0.015); sh.lineTo(0.13, -0.015);
      sh.quadraticCurveTo(0.07, -0.05, 0, -0.04);
      sh.closePath();
      const m = mesh(extrude(sh, 0.032, 0.008), M.gold, 0, 0, 0, g);
      m.scale.x = side;
      if (side < 0) m.geometry = flipped(m.geometry), m.scale.x = 1;
      const f = mesh(new THREE.BoxGeometry(0.11, 0.012, 0.06), M.silver, side * 0.1, 0.012, 0, g);
      f.rotation.z = side * 0.42;
    }
    guardCore(g, M);
  } else if (id === 'crescent') {
    const sh = new THREE.Shape();
    sh.absarc(0, 0.17, 0.215, Math.PI * 1.13, Math.PI * 1.87, false);
    sh.lineTo(0.205, 0.165);
    sh.quadraticCurveTo(0.1, 0.0, 0, 0.02);
    sh.quadraticCurveTo(-0.1, 0.0, -0.205, 0.165);
    sh.closePath();
    mesh(extrude(sh, 0.036, 0.01), M.silver, 0, 0.005, 0, g);
    for (const x of [-1, 1]) mesh(new THREE.OctahedronGeometry(0.022), M.gold, x * 0.205, 0.178, 0, g).scale.y = 1.8;
    guardCore(g, M);
  } else if (id === 'maw') {
    for (const side of [-1, 1]) {
      const horn = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.03, -0.01, 0), new THREE.Vector3(side * 0.13, -0.02, 0), new THREE.Vector3(side * 0.185, 0.05, 0), new THREE.Vector3(side * 0.15, 0.16, 0),
      ]);
      mesh(taperTube(horn, 0.042, 0.004, 18, 7), M.gold, 0, 0, 0, g);
      const jaw = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.04, -0.015, 0), new THREE.Vector3(side * 0.11, -0.06, 0), new THREE.Vector3(side * 0.2, -0.045, 0),
      ]);
      mesh(taperTube(jaw, 0.022, 0.003, 10, 6), M.red, 0, 0, 0, g);
      for (let i = 0; i < 3; i++) {
        const t = mesh(new THREE.ConeGeometry(0.011, 0.045, 5), M.bone, side * (0.09 + i * 0.027), 0.02 + i * 0.012, 0, g);
        t.rotation.z = side * 0.3;
      }
    }
    mesh(new THREE.DodecahedronGeometry(0.062), M.red, 0, 0, 0, g).scale.set(1.25, 0.9, 0.8);
    for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(new THREE.SphereGeometry(0.011, 6, 5), glow(0xffc030, 2.4), x * 0.046, 0.022, z * 0.045, g).userData.noOutline = true;
  } else if (id === 'star') {
    const big = mesh(extrude(starShape(0.2, 0.2, 4), 0.03, 0.008), M.gold, 0, 0, 0, g);
    big.rotation.z = Math.PI / 2;
    big.scale.set(0.82, 1, 1);
    const sm = mesh(extrude(starShape(0.13, 0.28, 4), 0.046, 0.006), M.silver, 0, 0, 0, g);
    sm.rotation.z = Math.PI / 4;
    const ring = mesh(new THREE.TorusGeometry(0.068, 0.011, 6, 24), M.gold, 0, 0, 0, g);
    ring.userData.noOutline = true;
    guardCore(g, M, 0.09);
  }
  g.scale.set(s, Math.min(1.25, Math.max(0.9, s)), 1);
  outlineAll(g, 2.0);
  return g;
}

// mirror a geometry on X while keeping its winding correct
function flipped(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], n = a.itemSize;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const t = a.array[(i + 1) * n + k];
        a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
        a.array[(i + 2) * n + k] = t;
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

export function buildCollar() {
  const M = partMats();
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 8), M.gold, 0, -0.01, 0, g);
  mesh(new THREE.TorusGeometry(0.05, 0.013, 6, 16).rotateX(Math.PI / 2), M.dark, 0, 0.045, 0, g);
  mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 16).rotateX(Math.PI / 2), M.dark, 0, -0.065, 0, g);
  outlineAll(g, 2.0);
  return g;
}

// grip spans y = 0 (top) down to -len
export function buildGrip(id, len = 0.3, polearm = false) {
  const M = partMats();
  const g = new THREE.Group();
  const wrapLen = polearm ? 0.36 : len;
  const wrapY = polearm ? -len + wrapLen / 2 + 0.02 : -len / 2;
  if (polearm) {
    mesh(new THREE.CylinderGeometry(0.027, 0.027, len, 8), M.wood, 0, -len / 2, 0, g);
    for (let i = 1; i < 4; i++) mesh(new THREE.TorusGeometry(0.029, 0.008, 5, 14).rotateX(Math.PI / 2), M.gold, 0, -len * i * 0.17, 0, g);
  }
  if (id === 'crystal') {
    const m = toon(0x9f86ff, { emissive: new THREE.Color(0x3a1f8a), rim: 0.8, rimColor: 0xd8c8ff });
    mesh(new THREE.CylinderGeometry(0.033, 0.029, wrapLen, 6).toNonIndexed(), m, 0, wrapY, 0, g);
    for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.034, 0.0065, 5, 6).rotateX(Math.PI / 2), M.gold, 0, wrapY - wrapLen / 2 + (i + 0.5) * (wrapLen / 4), 0, g);
  } else {
    mesh(new THREE.CylinderGeometry(0.031, 0.028, wrapLen, 10), wrapMat(id, Math.round(wrapLen * 9)), 0, wrapY, 0, g);
    if (id === 'silk') {
      for (const dir of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40, a = dir * t * Math.PI * 6;
          pts.push(new THREE.Vector3(Math.cos(a) * 0.033, wrapY + wrapLen / 2 - t * wrapLen, Math.sin(a) * 0.033));
        }
        mesh(taperTube(new THREE.CatmullRomCurve3(pts), 0.0055, 0.0055, 60, 4), M.silver, 0, 0, 0, g).userData.noOutline = true;
      }
    }
    if (id === 'hide') {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const a = (j / 3) * Math.PI * 2 + i * 0.7;
        const s = mesh(new THREE.OctahedronGeometry(0.012), M.red, Math.cos(a) * 0.031, wrapY - wrapLen / 2 + (i + 0.5) * (wrapLen / 5), Math.sin(a) * 0.031, g);
        s.userData.noOutline = true;
      }
    }
  }
  mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.022, 10), M.gold, 0, wrapY + wrapLen / 2, 0, g);
  mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 10), M.gold, 0, wrapY - wrapLen / 2, 0, g);
  outlineAll(g, 1.8);
  return g;
}

export function buildPommel(id) {
  const M = partMats();
  const g = new THREE.Group();
  if (id === 'orb') {
    mesh(new THREE.SphereGeometry(0.052, 14, 10), M.gold, 0, -0.045, 0, g);
    mesh(new THREE.TorusGeometry(0.052, 0.01, 6, 18).rotateX(Math.PI / 2), M.dark, 0, -0.045, 0, g);
  } else if (id === 'spike') {
    mesh(new THREE.CylinderGeometry(0.046, 0.034, 0.035, 6), M.gold, 0, -0.016, 0, g);
    mesh(new THREE.ConeGeometry(0.032, 0.13, 6).rotateX(Math.PI), M.silver, 0, -0.095, 0, g);
    for (let i = 0; i < 4; i++) {
      const c = mesh(new THREE.ConeGeometry(0.012, 0.055, 4), M.silver, 0, -0.02, 0, g);
      const a = (i / 4) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.055, -0.02, Math.sin(a) * 0.055);
      c.rotation.set(Math.sin(a) * Math.PI / 2, 0, -Math.cos(a) * Math.PI / 2);
    }
  } else if (id === 'ring') {
    mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.04, 8), M.dark, 0, -0.018, 0, g);
    mesh(new THREE.TorusGeometry(0.056, 0.016, 8, 22), M.gold, 0, -0.09, 0, g);
  } else if (id === 'cage') {
    const core = mesh(new THREE.OctahedronGeometry(0.03), glow(0x7fe8ff, 2.2), 0, -0.07, 0, g);
    core.userData.noOutline = true;
    core.userData.spin = true;
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.055, 0.0065, 5, 20), M.gold, 0, -0.07, 0, g).rotation.y = (i / 3) * Math.PI;
    mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.028, 8), M.gold, 0, -0.012, 0, g);
  }
  outlineAll(g, 1.8);
  return g;
}

export function buildGem(id) {
  const M = partMats();
  const g = new THREE.Group();
  const col = GEMS[id].color;
  const gm = toon(col, { emissive: new THREE.Color(col), emissiveIntensity: 0.75, rim: 1, rimColor: 0xffffff });
  const stone = mesh(new THREE.OctahedronGeometry(0.043, 0), gm, 0, 0, 0, g);
  stone.scale.set(0.9, 1.15, 1.85);
  const bezel = mesh(new THREE.TorusGeometry(0.041, 0.009, 6, 8), M.gold, 0, 0, 0, g);
  bezel.scale.y = 1.2;
  for (const z of [-1, 1]) {
    const b = bezel.clone();
    b.position.z = z * 0.036;
    g.add(b);
  }
  bezel.removeFromParent();
  const glint = mesh(new THREE.OctahedronGeometry(0.012), glow(0xffffff, 1.8), 0.012, 0.016, 0.07, g);
  glint.userData.noOutline = true;
  outlineAll(g, 1.6);
  return g;
}

export function buildFloatingShard(color) {
  const m = toon(color, { emissive: new THREE.Color(color), emissiveIntensity: 0.9, rim: 0.9, rimColor: 0xffffff });
  const g = new THREE.Group();
  const a = mesh(crystal(0.02, 0.075, 5), m, 0, 0, 0, g);
  const b = mesh(crystal(0.02, 0.045, 5), m, 0, 0, 0, g);
  b.rotation.x = Math.PI;
  outlineAll(g, 1.4);
  a.castShadow = false;
  return g;
}
