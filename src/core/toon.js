// Cel materials, rim light and inverted-hull ink outlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

let GRAD = null;
export function gradientMap() {
  if (GRAD) return GRAD;
  const steps = [70, 70, 78, 88, 150, 168, 232, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { data.set([v, v, v, 255], i * 4); });
  GRAD = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  GRAD.minFilter = GRAD.magFilter = THREE.LinearFilter;
  GRAD.needsUpdate = true;
  return GRAD;
}

export function toon(color, opts = {}) {
  const { rim = 0.35, rimColor = 0xffd2a0, ...rest } = opts;
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...rest });
  if (rim > 0) {
    const u = { rimColor: { value: new THREE.Color(rimColor) }, rimAmt: { value: rim } };
    m.userData.rim = u;
    m.onBeforeCompile = (s) => {
      s.uniforms.rimColor = u.rimColor;
      s.uniforms.rimAmt = u.rimAmt;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimAmt;')
        .replace('#include <opaque_fragment>', `
          float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
          outgoingLight += rimColor * rimAmt * smoothstep(0.62, 0.74, rimF) * (diffuseColor.rgb * 0.8 + 0.12);
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'rimToon';
  }
  return m;
}

export function glow(color, intensity = 2, opts = {}) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, ...opts });
}

// --- outlines ---------------------------------------------------------------

export function smoothNormals(geo) {
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  const map = new Map();
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    keys[i] = k;
    let v = map.get(k);
    if (!v) { v = [0, 0, 0]; map.set(k, v); }
    v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = map.get(keys[i]);
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    out[i * 3] = v[0] / l; out[i * 3 + 1] = v[1] / l; out[i * 3 + 2] = v[2] / l;
  }
  geo.setAttribute('onormal', new THREE.BufferAttribute(out, 3));
  return geo;
}

export const outlineRes = { value: new THREE.Vector2(1280, 720) };
const outlineCache = new Map();

export function outlineMaterial(color = 0x1a0b14, px = 2.2) {
  const key = `${color}_${px}`;
  if (outlineCache.has(key)) return outlineCache.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, px: { value: px }, res: outlineRes },
    vertexShader: /* glsl */`
      attribute vec3 onormal; uniform float px; uniform vec2 res;
      void main(){
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * onormal);
        vec2 d = n.xy; float l = length(d);
        d = l > 0.0001 ? d / l : vec2(0.0);
        float scale = px * res.y / 800.0;
        clip.xy += d * (2.0 * scale / res) * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }',
    side: THREE.BackSide,
  });
  outlineCache.set(key, m);
  return m;
}

export function addOutline(mesh, px = 2.2, color = 0x1a0b14) {
  if (!mesh.geometry.attributes.onormal) smoothNormals(mesh.geometry);
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(color, px));
  o.userData.isOutline = true;
  o.raycast = () => {};
  mesh.add(o);
  mesh.userData.outline = o;
  return o;
}

export function outlineAll(obj, px = 2.2, color = 0x1a0b14) {
  const meshes = [];
  obj.traverse((c) => {
    if (c.isMesh && !c.userData.isOutline && !c.userData.noOutline && !c.userData.outline && !c.material.transparent) meshes.push(c);
  });
  meshes.forEach((m) => addOutline(m, px, color));
  return obj;
}

export function setHighlight(obj, on) {
  obj.traverse((c) => {
    if (c.userData.isOutline) {
      if (!c.userData.base) c.userData.base = c.material;
      c.material = on ? outlineMaterial(0xffd45a, 4.2) : c.userData.base;
    }
  });
}

// --- geometry helpers --------------------------------------------------------

export function box(w, h, d, tex = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] * tex, uv.getY(i) * dims[f][1] * tex);
    }
  }
  return g;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

export function starShape(r = 1, inner = 0.3, points = 4) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

export function extrude(shape, depth, bevel = 0.01, seg = 1) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function crystal(r = 0.08, h = 0.3, sides = 6) {
  const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(r * 0.7, h * 0.08), new THREE.Vector2(r, h * 0.7), new THREE.Vector2(0.001, h)];
  const g = new THREE.LatheGeometry(pts, sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

// Tapered tube following a curve (horns, vines, claws).
export function taperTube(curve, r0, r1, segs = 16, radial = 7) {
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.attributes.position;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const r = r0 + (r1 - r0) * (i / segs);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// Merge all static meshes under a group by material to keep draw calls low.
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const remove = [];
  const walk = (o) => {
    if (o.userData.dynamic) return;
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.userData.isOutline && o.children.length === 0) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
      if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] });
      groups.get(key).list.push(g);
      remove.push(o);
      return;
    }
    o.children.slice().forEach(walk);
  };
  walk(root);
  remove.forEach((o) => o.removeFromParent());
  for (const { mat, cast, recv, list } of groups.values()) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = cast; m.receiveShadow = recv;
    root.add(m);
  }
}
