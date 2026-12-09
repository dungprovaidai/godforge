// Hand-painted style textures, generated on canvas.
import * as THREE from 'three';
import { mulberry, TAU } from './util.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function blob(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function flagstones(seed = 3, base = ['#8d7468', '#7d6a72', '#9a7f6a', '#77636a'], grout = '#2f2028') {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry(seed);
  g.fillStyle = grout; g.fillRect(0, 0, 512, 512);
  const n = 5, s = 512 / n;
  const pt = [];
  for (let y = 0; y <= n; y++) {
    pt.push([]);
    for (let x = 0; x <= n; x++) {
      const jx = x === 0 || x === n ? 0 : (rnd() - 0.5) * s * 0.5;
      const jy = y === 0 || y === n ? 0 : (rnd() - 0.5) * s * 0.5;
      pt[y].push([x * s + jx, y * s + jy]);
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = [pt[y][x], pt[y][x + 1], pt[y + 1][x + 1], pt[y + 1][x]];
    const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
    const inset = q.map(([px, py]) => [px + (cx - px) * 0.07, py + (cy - py) * 0.07]);
    const col = base[(rnd() * base.length) | 0];
    blob(g, inset, shade(col, 1.18));
    blob(g, inset.map(([px, py]) => [px + 2, py + 5]), col);
    g.save(); g.beginPath(); inset.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.clip();
    for (let k = 0; k < 6; k++) {
      g.globalAlpha = 0.18;
      blob(g, [[cx + (rnd() - 0.5) * s, cy + (rnd() - 0.5) * s], [cx + (rnd() - 0.5) * s, cy + (rnd() - 0.5) * s], [cx + (rnd() - 0.5) * s, cy + (rnd() - 0.5) * s]], shade(col, rnd() > 0.5 ? 1.35 : 0.7));
    }
    g.globalAlpha = 1;
    if (rnd() > 0.55) {
      g.strokeStyle = shade(col, 0.5); g.lineWidth = 2.5; g.beginPath();
      let lx = inset[0][0], ly = inset[0][1]; g.moveTo(lx, ly);
      for (let k = 0; k < 3; k++) { lx += (cx - lx) * 0.4 + (rnd() - 0.5) * 20; ly += (cy - ly) * 0.4 + (rnd() - 0.5) * 20; g.lineTo(lx, ly); }
      g.stroke();
    }
    g.restore();
  }
  return tex(c);
}

export function bricks(seed = 8, base = ['#7a625c', '#6e5561', '#85685a', '#665158'], grout = '#2a1a22') {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry(seed);
  g.fillStyle = grout; g.fillRect(0, 0, 512, 512);
  const rows = 6, h = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -50 : 0;
    while (x < 512) {
      const w = 90 + rnd() * 70;
      const col = base[(rnd() * base.length) | 0];
      const draw = (ox) => {
        g.fillStyle = shade(col, 1.22); g.beginPath(); g.roundRect(ox + 3, r * h + 3, w - 6, h - 6, 10); g.fill();
        g.fillStyle = col; g.beginPath(); g.roundRect(ox + 6, r * h + 8, w - 9, h - 11, 8); g.fill();
        g.fillStyle = shade(col, 0.74); g.fillRect(ox + 10, r * h + h - 14, w - 18, 6);
      };
      draw(x); if (x < 0) draw(x + 512);
      if (rnd() > 0.6) { g.strokeStyle = shade(col, 0.55); g.lineWidth = 2; g.beginPath(); g.moveTo(x + w * rnd(), r * h + 4); g.lineTo(x + w * rnd(), r * h + h * 0.6); g.stroke(); }
      x += w;
    }
  }
  return tex(c);
}

export function wood(seed = 5, base = '#7b4a2c') {
  const [c, g] = canvas(256, 256);
  const rnd = mulberry(seed);
  for (let p = 0; p < 4; p++) {
    const col = shade(base, 0.85 + rnd() * 0.35);
    g.fillStyle = col; g.fillRect(0, p * 64, 256, 64);
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = shade(base, rnd() > 0.5 ? 0.62 : 1.35); g.globalAlpha = 0.55; g.lineWidth = 1 + rnd() * 2;
      const y = p * 64 + 6 + rnd() * 52;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + (rnd() - 0.5) * 14, 170, y + (rnd() - 0.5) * 14, 256, y); g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#251319'; g.fillRect(0, p * 64, 256, 3);
    g.fillStyle = shade(base, 1.45); g.fillRect(0, p * 64 + 3, 256, 2);
  }
  return tex(c);
}

export function leatherWrap(col = '#7a2530') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = col; g.fillRect(0, 0, 128, 128);
  for (let i = -4; i < 8; i++) {
    g.strokeStyle = shade(col.startsWith('#') ? col : '#7a2530', 0.55); g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, i * 32); g.lineTo(128, i * 32 + 64); g.stroke();
    g.strokeStyle = shade(col, 1.45); g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, i * 32 + 6); g.lineTo(128, i * 32 + 70); g.stroke();
  }
  return tex(c);
}

export function banner(col = '#8e2033', trim = '#e9b64a') {
  const [c, g] = canvas(256, 512);
  const grd = g.createLinearGradient(0, 0, 256, 0);
  grd.addColorStop(0, shade(col, 0.8)); grd.addColorStop(0.35, shade(col, 1.2)); grd.addColorStop(0.65, shade(col, 0.85)); grd.addColorStop(1, shade(col, 1.1));
  g.fillStyle = grd; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = trim; g.lineWidth = 10; g.strokeRect(16, -20, 224, 508);
  g.lineWidth = 3; g.strokeRect(30, -20, 196, 492);
  g.save(); g.translate(128, 220);
  g.fillStyle = trim;
  const star = (r, inner, pts, rot = 0) => {
    g.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const a = (i / (pts * 2)) * TAU - Math.PI / 2 + rot, rr = i % 2 ? r * inner : r;
      i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 1.2) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 1.2);
    }
    g.closePath(); g.fill();
  };
  star(86, 0.18, 4); star(54, 0.2, 4, Math.PI / 4);
  g.strokeStyle = trim; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.stroke();
  g.fillStyle = '#fff0b8'; star(30, 0.28, 4);
  g.restore();
  return tex(c, false);
}

function runeGlyph(g, rnd, s) {
  g.beginPath();
  g.moveTo(0, -s); g.lineTo(0, s);
  const n = 2 + ((rnd() * 2) | 0);
  for (let i = 0; i < n; i++) {
    const y = -s + rnd() * s * 2, dx = (rnd() > 0.5 ? 1 : -1) * s * (0.4 + rnd() * 0.3);
    g.moveTo(0, y); g.lineTo(dx, y + (rnd() - 0.5) * s);
  }
  g.stroke();
}

export function magicCircle(seed = 11) {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry(seed);
  g.translate(256, 256);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  ring(246, 6); ring(232, 2); ring(188, 3); ring(120, 2); ring(108, 5); ring(46, 3);
  for (let i = 0; i < 28; i++) {
    g.save(); g.rotate((i / 28) * TAU); g.translate(0, -210); g.lineWidth = 3.5; runeGlyph(g, rnd, 13); g.restore();
  }
  for (let k = 0; k < 2; k++) {
    g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 3; i++) { const a = (i / 3) * TAU + k * Math.PI / 3 - Math.PI / 2; const x = Math.cos(a) * 186, y = Math.sin(a) * 186; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2;
    g.lineWidth = 3; g.beginPath(); g.arc(Math.cos(a) * 150, Math.sin(a) * 150, 22, 0, TAU); g.stroke();
    g.save(); g.translate(Math.cos(a) * 150, Math.sin(a) * 150); runeGlyph(g, rnd, 11); g.restore();
  }
  for (let i = 0; i < 12; i++) { g.save(); g.rotate((i / 12) * TAU); g.lineWidth = 2; g.beginPath(); g.moveTo(0, -46); g.lineTo(0, -106); g.stroke(); g.restore(); }
  return tex(c, false, false);
}

export function runeStrip(seed = 21, count = 8) {
  const [c, g] = canvas(64, 512);
  const rnd = mulberry(seed);
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    g.save(); g.translate(32, 32 + i * (448 / (count - 1))); runeGlyph(g, rnd, 19); g.restore();
  }
  return tex(c, false, false);
}

export function glowDot() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.65)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.14)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return tex(c, false, false);
}

export function softDisc() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.82)'); grd.addColorStop(0.78, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return tex(c, false, false);
}

export function impactStar() {
  const [c, g] = canvas(256, 256);
  g.translate(128, 128);
  g.fillStyle = '#fff';
  const rnd = mulberry(77);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rnd() * 0.2, len = 60 + rnd() * 66, w = 0.07 + rnd() * 0.05;
    g.beginPath(); g.moveTo(Math.cos(a - w) * 22, Math.sin(a - w) * 22); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.lineTo(Math.cos(a + w) * 22, Math.sin(a + w) * 22); g.fill();
  }
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 48);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 48, 0, TAU); g.fill();
  return tex(c, false, false);
}
