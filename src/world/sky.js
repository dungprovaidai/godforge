// Painted sky dome, floating islands, crystal citadel and waterfalls.
import * as THREE from 'three';
import { mulberry, TAU } from '../core/util.js';
import { toon, mesh, crystal, glow, mergeStatic } from '../core/toon.js';

export const skyTime = { value: 0 };

export function buildSky({ top = 0x2f63c8, mid = 0x6fb0f2, low = 0xd8f0ff, warm = 0xffd9b0 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, low: { value: new THREE.Color(low) }, warm: { value: new THREE.Color(warm) }, time: skyTime },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p; }',
    fragmentShader: /* glsl */`
      uniform vec3 top, mid, low, warm; uniform float time; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*n(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vD);
        float y = d.y;
        vec3 col = mix(low, mid, smoothstep(-0.02, 0.2, y));
        col = mix(col, top, smoothstep(0.18, 0.75, y));
        vec2 uv = vec2(atan(d.x, -d.z) * 2.2 + time * 0.006, y * 7.0);
        float c = fbm(uv * 1.25 + vec2(0.0, fbm(uv * 2.4) * 0.8));
        float band = smoothstep(-0.12, 0.02, y) * (1.0 - smoothstep(0.3, 0.55, y));
        float cl = smoothstep(0.5, 0.535, c) * band;
        float lit = smoothstep(0.58, 0.61, c);
        vec3 cloud = mix(vec3(0.66, 0.74, 0.97), vec3(1.0, 0.97, 0.93), lit);
        col = mix(col, cloud, cl);
        float below = smoothstep(0.02, -0.35, y);
        float c2 = fbm(vec2(d.x, d.z) / max(0.12, -y) * 1.4 + time * 0.01);
        col = mix(col, mix(vec3(0.55,0.68,0.95), vec3(0.96,0.95,1.0), smoothstep(0.45, 0.6, c2)), below);
        float sun = max(0.0, dot(d, normalize(vec3(0.45, 0.42, -0.8))));
        col += warm * (pow(sun, 28.0) * 0.5 + pow(sun, 420.0) * 2.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

export function fallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: skyTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform float time; varying vec2 vUv;
      void main(){
        float s = sin(vUv.x * 31.0 + sin(vUv.x * 13.0) * 3.0);
        float f = fract(vUv.y * 2.4 + time * 0.55 + s * 0.23);
        float streak = smoothstep(0.35, 0.5, f) * (1.0 - smoothstep(0.7, 0.9, f));
        vec3 col = mix(vec3(0.55, 0.78, 1.0), vec3(1.1, 1.12, 1.2), streak);
        float a = smoothstep(0.0, 0.5, vUv.y) * smoothstep(0.5, 0.25, abs(vUv.x - 0.5)) * 0.92;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

let M = null;
function mats() {
  if (M) return M;
  const far = (c, e) => toon(c, { emissive: new THREE.Color(e), rim: 0 });
  M = {
    rock: far(0x8a7390, 0x1c2548), rock2: far(0x6d5878, 0x1c2548), grass: far(0x6fbf5a, 0x10283a), leaf: far(0x3f9a62, 0x0c2038),
    pink: far(0xf5a8d0, 0x3a1840), wall: far(0xe8e0ff, 0x353a70), roof: far(0x8b6fe8, 0x241a66), trunk: far(0x6a4a3a, 0x101830),
  };
  return M;
}

export function island(r, depth, seed, { trees = 5, castle = false, fall = false } = {}) {
  const m = mats();
  const rnd = mulberry(seed);
  const g = new THREE.Group();
  const top = new THREE.CylinderGeometry(r, r * 0.9, r * 0.16, 11);
  mesh(top, m.grass, 0, 0, 0, g);
  const cone = new THREE.ConeGeometry(r * 0.92, depth, 11, 4);
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < depth / 2 - 0.01 && y > -depth / 2 + 0.01) {
      const k = 1 + (Math.sin(p.getX(i) * 7.3 + y * 3.1 + seed) * 0.18);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
  }
  cone.computeVertexNormals();
  const cg = mesh(cone.toNonIndexed(), m.rock, 0, -depth / 2 - r * 0.06, 0, g);
  cg.geometry.computeVertexNormals();
  cg.rotation.x = Math.PI;
  for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU;
    const c = mesh(new THREE.ConeGeometry(r * (0.18 + rnd() * 0.16), depth * (0.35 + rnd() * 0.4), 6).toNonIndexed(), m.rock2, Math.cos(a) * r * 0.45, -depth * 0.35, Math.sin(a) * r * 0.45, g);
    c.rotation.x = Math.PI;
  }
  for (let i = 0; i < trees; i++) {
    const a = rnd() * TAU, d = r * (0.3 + rnd() * 0.6), s = r * (0.07 + rnd() * 0.07);
    mesh(new THREE.CylinderGeometry(s * 0.18, s * 0.28, s * 1.6, 5), m.trunk, Math.cos(a) * d, s * 0.9, Math.sin(a) * d, g);
    mesh(new THREE.IcosahedronGeometry(s, 1), rnd() > 0.75 ? m.pink : m.leaf, Math.cos(a) * d, s * 2.1, Math.sin(a) * d, g);
  }
  if (castle) {
    const spire = (x, z, h, w) => {
      mesh(new THREE.CylinderGeometry(w, w * 1.15, h, 8), m.wall, x, h / 2, z, g);
      mesh(new THREE.ConeGeometry(w * 1.45, h * 0.62, 8), m.roof, x, h + h * 0.31, z, g);
      mesh(new THREE.OctahedronGeometry(w * 0.4), glow(0xaee8ff, 1.8), x, h * 1.7, z, g);
    };
    spire(0, 0, r * 1.15, r * 0.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      spire(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * (0.5 + rnd() * 0.35), r * 0.08);
    }
    mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.6, r * 0.28, 12), m.wall, 0, r * 0.14, 0, g);
    for (let i = 0; i < 5; i++) {
      const c = mesh(crystal(r * 0.07, r * (0.4 + rnd() * 0.3), 5), glow(0x9fd0ff, 1.25), (rnd() - 0.5) * r * 1.5, 0, (rnd() - 0.5) * r * 1.5, g);
      c.rotation.z = (rnd() - 0.5) * 0.4;
    }
  }
  mergeStatic(g);
  if (fall) {
    const f = mesh(new THREE.PlaneGeometry(r * 0.42, depth * 2.1, 1, 8), fallMaterial(), r * 0.1, -depth * 1.05, r * 0.94, g);
    f.userData.noOutline = true;
  }
  return g;
}
