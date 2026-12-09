// The forge hall. Static scenery is merged; stations are anchor groups with camera poses.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry, TAU, rand, damp } from '../core/util.js';
import { toon, glow, mesh, box, extrude, starShape, crystal, taperTube, outlineAll, mergeStatic, addOutline } from '../core/toon.js';
import { flagstones, bricks, wood, banner, magicCircle, glowDot } from '../core/textures.js';
import { MATERIALS, QUENCH, ELEMENTS } from '../data/content.js';
import { buildSky, island, skyTime } from './sky.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function lavaMaterial(speed = 0.35, scale = 3) {
  return new THREE.ShaderMaterial({
    uniforms: { time: skyTime, power: { value: 1 }, speed: { value: speed }, sc: { value: scale } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform float time, power, speed, sc; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = vUv * sc;
        p.y += time * speed * sc;
        float a = n(p * vec2(2.0, 0.7)) * 0.65 + n(p * vec2(5.0, 1.8) + 3.1) * 0.35;
        vec3 col = vec3(0.75, 0.1, 0.01);
        col = mix(col, vec3(1.7, 0.45, 0.02), smoothstep(0.34, 0.4, a));
        col = mix(col, vec3(2.4, 1.15, 0.12), smoothstep(0.55, 0.6, a));
        col = mix(col, vec3(2.8, 2.1, 0.7), smoothstep(0.72, 0.76, a));
        gl_FragColor = vec4(col * (0.42 + 0.3 * power), 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

function flameMaterial(power) {
  return new THREE.ShaderMaterial({
    uniforms: { time: skyTime, power, seed: { value: Math.random() * 10 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform float time, power, seed; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 uv = vUv;
        float t = time * (1.8 + power);
        float w = n(vec2(uv.x * 4.0 + seed, uv.y * 3.0 - t * 1.7)) * 0.7 + n(vec2(uv.x * 9.0 - seed, uv.y * 7.0 - t * 3.0)) * 0.3;
        float shape = (1.0 - abs(uv.x - 0.5) * 2.0) * (1.0 - uv.y);
        float f = shape + (w - 0.5) * 0.85 - (1.0 - power) * 0.18;
        float a = smoothstep(0.17, 0.2, f);
        if (a < 0.01) discard;
        vec3 col = mix(vec3(1.3, 0.2, 0.01), vec3(2.2, 0.8, 0.05), smoothstep(0.33, 0.36, f));
        col = mix(col, vec3(2.6, 2.0, 0.65), smoothstep(0.55, 0.58, f));
        if (power > 0.78) col = mix(col, vec3(2.4, 2.6, 3.0), smoothstep(0.62, 0.7, f) * (power - 0.78) * 4.0);
        gl_FragColor = vec4(col * 0.78, a * 0.62);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export function liquidMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: skyTime, color: { value: new THREE.Color(0x3fa8e8) }, boil: { value: 0 } },
    vertexShader: /* glsl */`
      uniform float time, boil; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position;
        p.z += sin(p.x * 22.0 + time * 3.0) * 0.004 + sin(p.y * 31.0 - time * 4.0) * 0.003 + boil * 0.014 * sin(p.x * 70.0 + time * 23.0) * sin(p.y * 60.0 - time * 19.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
    fragmentShader: /* glsl */`
      uniform float time, boil; uniform vec3 color; varying vec2 vUv;
      void main(){
        float w = sin(vUv.x * 38.0 + time * 1.6 + sin(vUv.y * 19.0 + time) * 2.0) * sin(vUv.y * 17.0 - time * 1.3 + sin(vUv.x * 11.0) * 2.0);
        vec3 col = color * (0.55 + 0.25 * vUv.y) + color * step(0.62, w) * 0.65 + vec3(step(0.9, w)) * 0.5;
        col += vec3(boil * 0.35 * step(0.4, sin(vUv.x * 130.0 + time * 17.0) * sin(vUv.y * 40.0 - time * 21.0)));
        gl_FragColor = vec4(col, 0.9);
      }`,
    transparent: true,
  });
}

export function buildWorkshop(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const stat = new THREE.Group();
  root.add(stat);

  const floorTex = flagstones(3); floorTex.repeat.set(1, 1);
  const wallTex = bricks(8);
  const woodTex = wood(5);
  const woodDarkTex = wood(9, '#573222');
  const M = {
    floor: toon(0xffffff, { map: floorTex, rim: 0 }),
    wall: toon(0xffffff, { map: wallTex, rim: 0 }),
    stone: toon(0xa88e86, { map: wallTex, rim: 0.2 }),
    stonePlain: toon(0x7c6670, { rim: 0.25 }),
    stoneDark: toon(0x4e3c4c, { rim: 0.25 }),
    stoneLight: toon(0xb49c92, { rim: 0.25 }),
    wood: toon(0xffffff, { map: woodTex }),
    woodDark: toon(0xffffff, { map: woodDarkTex }),
    gold: toon(0xeab04a, { rim: 0.6, rimColor: 0xfff0c0 }),
    iron: toon(0x59506a, { rim: 0.4, rimColor: 0xb8a8ff }),
    anvil: toon(0x5d4c74, { rim: 0.6, rimColor: 0x9fc8ff }),
    anvilTop: toon(0x7d6b97, { rim: 0.4, rimColor: 0xc8e0ff }),
    red: toon(0x9c2438),
    leather: toon(0x6e3a2a),
    black: toon(0x1d1218, { rim: 0 }),
    green: toon(0x4f9a46),
    wisteria: toon(0xb48cf0, { emissive: new THREE.Color(0x2a1450) }),
    wisteria2: toon(0xe2b8ff, { emissive: new THREE.Color(0x35185a) }),
    paper: toon(0xeee0bc),
    scale: toon(0x9a8a84),
  };
  const shadows = (g, cast = true, recv = true) => g.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = recv; } });
  const rnd = mulberry(42);
  const anchors = {};
  const anchor = (name, x, z, ry, cam, look, fov = 60) => {
    const a = new THREE.Group();
    a.position.set(x, 0, z);
    a.rotation.y = ry;
    a.userData = { cam: V(...cam), look: V(...look), fov };
    root.add(a);
    anchors[name] = a;
    return a;
  };
  const colliders = [];
  const updaters = [];

  // ---------------- sky and distant world --------------------------------
  const sky = buildSky();
  scene.add(sky);
  const isles = [
    [island(9, 12, 3, { castle: true, trees: 14, fall: true }), 9, 4, -78],
    [island(3.4, 5, 7, { trees: 7, fall: true }), -13, 3.4, -46],
    [island(2.2, 3.4, 11, { trees: 5 }), 22, 9, -55],
    [island(1.5, 2.8, 13, { trees: 3 }), -4, 9.5, -62],
    [island(5, 7, 19, { trees: 12, fall: true }), -34, -4, -66],
    [island(4, 6, 23, { trees: 9 }), 34, -5, -60],
    [island(1.1, 2, 29, { trees: 2 }), 5, -1.5, -30],
    [island(7, 9, 31, { trees: 16 }), 2, -24, -70],
  ];
  isles.forEach(([g, x, y, z], i) => {
    g.position.set(x, y, z);
    scene.add(g);
    updaters.push((dt, t) => { g.position.y = y + Math.sin(t * 0.35 + i * 1.7) * 0.35; });
  });

  // ---------------- floor, walls, arches ----------------------------------
  {
    const fg = box(10.9, 0.4, 10.2, 0.42);
    mesh(fg, M.floor, 0, -0.2, -0.9, stat).receiveShadow = true;
    mesh(box(10.9, 0.5, 0.35, 0.5), M.stoneDark, 0, -0.45, -6.05, stat);
    const wallH = 4.6;
    mesh(box(0.4, wallH, 10.4, 0.6), M.wall, -5.5, wallH / 2, -0.9, stat);
    mesh(box(0.4, wallH, 10.4, 0.6), M.wall, 5.5, wallH / 2, -0.9, stat);
    mesh(box(11.4, wallH, 0.4, 0.6), M.wall, 0, wallH / 2, 4.2, stat);
    // arcade across the back
    const pillarX = [-5.1, -2.5, 0.1, 2.8, 5.1];
    for (const x of pillarX) {
      mesh(box(0.46, 0.22, 0.46, 1), M.stoneDark, x, 0.11, -5.8, stat);
      mesh(new THREE.CylinderGeometry(0.15, 0.18, 2.2, 8), M.stoneLight, x, 1.3, -5.8, stat);
      mesh(box(0.42, 0.16, 0.42, 1), M.stoneLight, x, 2.46, -5.8, stat);
      mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 8).rotateX(Math.PI / 2), M.gold, x, 2.32, -5.8, stat);
    }
    for (let i = 0; i < pillarX.length - 1; i++) {
      const a = pillarX[i], b = pillarX[i + 1], cx = (a + b) / 2, r = (b - a) / 2;
      const n = 11;
      for (let k = 0; k < n; k++) {
        const th = Math.PI * ((k + 0.5) / n);
        const s = mesh(box(0.2, (Math.PI * r) / n + 0.03, 0.34, 1), k % 2 ? M.stoneLight : M.stonePlain, cx - Math.cos(th) * r, 2.52 + Math.sin(th) * r * 0.62, -5.8, stat);
        s.rotation.z = Math.atan2(Math.cos(th), Math.sin(th) * 1.6) + Math.PI / 2;
      }
    }
    mesh(box(10.9, 0.5, 0.45, 0.8), M.stoneDark, 0, 4.4, -5.8, stat);
    // balcony railing
    mesh(box(10.4, 0.1, 0.2, 1), M.woodDark, 0, 0.86, -5.82, stat);
    mesh(box(10.4, 0.08, 0.16, 1), M.woodDark, 0, 0.14, -5.82, stat);
    for (let x = -4.8; x <= 4.8; x += 0.36) {
      mesh(box(0.07, 0.74, 0.07, 1), M.wood, x, 0.5, -5.82, stat);
      if (Math.round(x * 10) % 4 === 0) mesh(new THREE.SphereGeometry(0.06, 8, 6), M.gold, x, 0.97, -5.82, stat);
    }
    // timber frame
    for (const x of [-5.22, 5.22]) for (const z of [-4.6, -0.2, 3.2]) {
      mesh(box(0.22, 4.6, 0.26, 1), M.woodDark, x, 2.3, z, stat);
      mesh(box(0.26, 0.1, 0.3, 1), M.gold, x, 1.4, z, stat);
      mesh(box(0.26, 0.1, 0.3, 1), M.gold, x, 3.2, z, stat);
    }
    for (const z of [-4.4, -0.4, 3]) mesh(box(10.8, 0.24, 0.24, 1), M.woodDark, 0, 4.25, z, stat);
    for (const x of [-3.9, 3.9]) mesh(box(0.2, 0.2, 10, 1), M.woodDark, x, 4.45, -0.9, stat);
  }
  // floor sigil around the anvil
  const circleTex = magicCircle(11);
  const sigil = mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ map: circleTex, color: new THREE.Color(0xffa040).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.006, 0, root);
  sigil.rotation.x = -Math.PI / 2;
  updaters.push((dt) => { sigil.rotation.z += dt * 0.05; });

  // ---------------- anvil ---------------------------------------------------
  const anvil = anchor('anvil', 0, 0, 0, [0.08, 1.99, 1.24], [-0.07, 1.1, -0.5], 62);
  colliders.push([0, 0, 0.85]);
  {
    const g = new THREE.Group();
    anvil.add(g);
    mesh(new RoundedBoxGeometry(1.36, 0.2, 0.52, 2, 0.03), M.anvil, -0.01, 0.89, 0, g);
    mesh(box(1.28, 0.012, 0.45, 1), M.anvilTop, -0.01, 0.994, 0, g);
    const horn = mesh(new THREE.ConeGeometry(0.1, 0.5, 8), M.anvil, -0.93, 0.89, 0, g);
    horn.rotation.z = Math.PI / 2;
    horn.scale.set(1, 1, 2.2);
    mesh(new RoundedBoxGeometry(0.16, 0.13, 0.38, 2, 0.02), M.anvil, 0.74, 0.91, 0, g);
    const waist = new THREE.Shape();
    waist.moveTo(-0.46, 0.8); waist.quadraticCurveTo(-0.2, 0.7, -0.24, 0.45); waist.lineTo(-0.5, 0.26); waist.lineTo(0.54, 0.26); waist.lineTo(0.28, 0.45);
    waist.quadraticCurveTo(0.24, 0.7, 0.52, 0.8); waist.closePath();
    mesh(extrude(waist, 0.34, 0.02), M.anvil, 0, 0, 0, g);
    mesh(new RoundedBoxGeometry(1.14, 0.1, 0.52, 2, 0.02), M.iron, 0.02, 0.22, 0, g);
    mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.18, 8), M.stoneDark, 0.02, 0.09, 0, g).scale.z = 0.62;
    // trim and emblem
    for (const z of [-0.262, 0.262]) {
      mesh(box(1.2, 0.022, 0.012, 1), M.gold, -0.01, 0.825, z, g);
      mesh(box(1.04, 0.025, 0.012, 1), M.gold, 0.02, 0.255, z, g);
    }
    const star = mesh(extrude(starShape(0.15, 0.2, 4), 0.025, 0.006), glow(0xffb52e, 1.7), 0.02, 0.57, 0.205, g);
    star.userData.noOutline = true;
    const star2 = mesh(extrude(starShape(0.075, 0.35, 4), 0.02, 0.004), M.gold, 0.02, 0.57, 0.215, g);
    star2.rotation.z = Math.PI / 4;
    for (const side of [-1, 1]) {
      const claw = taperTube(new THREE.CatmullRomCurve3([V(side * 0.12, 0.75, 0.2), V(side * 0.3, 0.62, 0.25), V(side * 0.34, 0.4, 0.27), V(side * 0.5, 0.3, 0.28)]), 0.028, 0.012, 14, 6);
      mesh(claw, M.gold, 0.02, 0, 0, g);
    }
    outlineAll(g, 2.4);
    shadows(g);
    // crystals in gilded cages
    const crystalMat = toon(0x7fe6ff, { emissive: new THREE.Color(0x1f9fd8), emissiveIntensity: 1.2, rim: 1, rimColor: 0xffffff });
    for (const [x, z, s] of [[-0.55, 0.36, 1], [0.62, 0.34, 0.8], [-0.68, -0.28, 0.7]]) {
      const c = new THREE.Group();
      c.position.set(x, 0.02, z);
      mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 6), M.gold, 0, 0.02, 0, c);
      mesh(crystal(0.055, 0.27), crystalMat, 0, 0.03, 0, c);
      mesh(crystal(0.03, 0.16), crystalMat, 0.055, 0.03, 0.02, c).rotation.z = -0.35;
      mesh(crystal(0.028, 0.14), crystalMat, -0.052, 0.03, -0.01, c).rotation.z = 0.38;
      c.scale.setScalar(s * 1.05);
      outlineAll(c, 1.8);
      anvil.add(c);
    }
  }
  const anvilCircle = mesh(new THREE.PlaneGeometry(0.44, 0.44), new THREE.MeshBasicMaterial({ map: circleTex, color: new THREE.Color(0x45d8ff).multiplyScalar(1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), -0.05, 1.003, 0, anvil);
  anvilCircle.rotation.x = -Math.PI / 2;

  // ---------------- dragon furnace ------------------------------------------
  const furnace = anchor('furnace', -3.3, -3.0, 0.66, [0.06, 2.0, 1.62], [0, 1.12, -0.25], 60);
  colliders.push([-3.3, -3.0, 1.45]);
  const firePower = { value: 0.3 };
  const bellows = {};
  {
    const g = new THREE.Group();
    furnace.add(g);
    // hearth bench with coal trough
    mesh(box(2.3, 0.66, 0.78, 0.9), M.stone, 0, 0.33, 0, g);
    mesh(box(2.42, 0.1, 0.12, 1), M.stoneDark, 0, 0.76, 0.37, g);
    mesh(box(2.42, 0.18, 0.12, 1), M.stoneDark, 0, 0.8, -0.37, g);
    for (const x of [-1.16, 1.16]) mesh(box(0.14, 0.1, 0.66, 1), M.stoneDark, x, 0.76, 0, g);
    mesh(box(2.2, 0.06, 0.66, 1), M.black, 0, 0.69, 0, g);
    for (const x of [-0.95, 0.95]) {
      mesh(new THREE.OctahedronGeometry(0.08), M.gold, x, 0.4, 0.4, g).scale.set(1, 1.5, 0.4);
    }
    mesh(box(2.36, 0.06, 0.04, 1), M.gold, 0, 0.62, 0.4, g);
    // back structure with arch
    mesh(box(0.55, 2.3, 0.7, 0.9), M.stone, -0.98, 1.15, -0.76, g);
    mesh(box(0.55, 2.3, 0.7, 0.9), M.stone, 0.98, 1.15, -0.76, g);
    mesh(box(1.5, 0.75, 0.7, 0.9), M.stone, 0, 2.0, -0.8, g);
    mesh(box(1.5, 0.8, 0.7, 0.9), M.stone, 0, 0.4, -0.76, g);
    for (let k = 0; k < 11; k++) {
      const a = (k + 0.5) / 11 * Math.PI;
      const s = mesh(box(0.25, 0.22, 0.28, 1.4), k % 2 ? M.stoneLight : M.stonePlain, -Math.cos(a) * 0.72, 1.12 + Math.sin(a) * 0.6, -0.4, g);
      s.rotation.z = Math.PI / 2 - a;
    }
    for (const x of [-0.73, 0.73]) {
      mesh(box(0.22, 0.36, 0.28, 1.4), M.stonePlain, x, 0.98, -0.4, g);
      mesh(box(0.26, 0.07, 0.32, 1), M.gold, x, 1.18, -0.4, g);
    }
    // chimney
    mesh(box(1.3, 1.6, 0.6, 0.9), M.stone, 0, 3.15, -0.9, g);
    mesh(box(2.2, 0.2, 0.8, 1), M.stoneDark, 0, 2.38, -0.76, g);
    shadows(g);
    mergeStatic(g);

    // interior glow
    const inner = mesh(new THREE.PlaneGeometry(1.4, 1.0), lavaMaterial(0.08, 2.2), 0, 1.22, -1.07, furnace);
    inner.userData.noOutline = true;
    // dragon head
    const head = new THREE.Group();
    head.position.set(0, 1.98, -0.28);
    furnace.add(head);
    const dm = toon(0x6e5470, { rim: 0.6, rimColor: 0xff9040 });
    const dm2 = toon(0x4c3854, { rim: 0.55, rimColor: 0xff9040 });
    mesh(new THREE.DodecahedronGeometry(0.34), dm, 0, 0.12, -0.08, head).scale.set(1.25, 0.9, 0.9);
    const snout = new THREE.CylinderGeometry(0.12, 0.26, 0.48, 6);
    snout.rotateX(Math.PI / 2 + 0.28);
    mesh(snout, dm, 0, 0.02, 0.22, head).scale.set(1.2, 0.8, 1);
    mesh(new THREE.DodecahedronGeometry(0.1), dm2, 0, -0.01, 0.46, head).scale.set(1.45, 0.75, 0.9);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.03, 6, 5), M.black, s * 0.07, 0.03, 0.53, head);
      const brow = mesh(new RoundedBoxGeometry(0.28, 0.09, 0.2, 1, 0.02), dm2, s * 0.18, 0.25, 0.12, head);
      brow.rotation.set(0.15, -s * 0.2, s * 0.42);
      const eye = mesh(new THREE.OctahedronGeometry(0.062), glow(0xffa01e, 3), s * 0.17, 0.155, 0.2, head);
      eye.scale.set(1.3, 0.65, 0.7);
      eye.rotation.z = s * 0.38;
      eye.userData.noOutline = true;
      const horn = new THREE.CatmullRomCurve3([V(s * 0.24, 0.3, -0.08), V(s * 0.5, 0.52, -0.18), V(s * 0.72, 0.56, -0.12), V(s * 0.86, 0.76, 0.02)]);
      mesh(taperTube(horn, 0.1, 0.008, 18, 7), M.stoneLight, 0, 0, 0, head);
      const horn2 = new THREE.CatmullRomCurve3([V(s * 0.34, 0.12, -0.1), V(s * 0.58, 0.18, -0.16), V(s * 0.74, 0.32, -0.1)]);
      mesh(taperTube(horn2, 0.07, 0.006, 12, 6), M.stoneLight, 0, 0, 0, head);
      for (let i = 0; i < 3; i++) {
        const fr = mesh(new THREE.ConeGeometry(0.07, 0.3 - i * 0.05, 4), dm2, s * (0.38 + i * 0.02), -0.04 - i * 0.12, -0.06, head);
        fr.rotation.z = -s * (1.9 + i * 0.18);
      }
      const jaw = new THREE.CatmullRomCurve3([V(s * 0.28, -0.08, -0.05), V(s * 0.24, -0.24, 0.16), V(s * 0.09, -0.27, 0.36)]);
      mesh(taperTube(jaw, 0.08, 0.04, 12, 6), dm, 0, 0, 0, head);
      for (let i = 0; i < 4; i++) {
        const t = mesh(new THREE.ConeGeometry(0.028, 0.11 - i * 0.012, 5), M.paper, s * (0.06 + i * 0.055), -0.1 - i * 0.004, 0.42 - i * 0.07, head);
        t.rotation.x = Math.PI;
        if (i < 3) mesh(new THREE.ConeGeometry(0.022, 0.07, 5), M.paper, s * (0.07 + i * 0.058), -0.23, 0.34 - i * 0.08, head);
      }
    }
    for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(0.055, 0.2 - i * 0.025, 4), M.gold, 0, 0.45 - i * 0.015, 0.06 - i * 0.14, head).rotation.x = -0.4 - i * 0.2;
    outlineAll(head, 2.4);
    shadows(head, true, true);
    const mouthGlow = mesh(new THREE.SphereGeometry(0.1, 10, 8), glow(0xff8a1a, 2.4), 0, -0.14, 0.2, head);
    mouthGlow.scale.set(1.5, 0.6, 1);
    mouthGlow.userData.noOutline = true;
    // lava pouring from the maw
    const stream = new THREE.PlaneGeometry(0.34, 1.06, 6, 16);
    const sp = stream.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const y = sp.getY(i) / 1.06 + 0.5;
      sp.setX(i, sp.getX(i) * (0.72 + (1 - y) * 0.45));
      sp.setZ(i, Math.pow(y, 3) * 0.22 + Math.cos(sp.getX(i) * 9) * 0.03);
    }
    mesh(stream, lavaMaterial(0.75, 1.6), 0, 1.32, -0.42, furnace).userData.noOutline = true;
    // side crucibles
    for (const [x, z] of [[-1.55, 0.05], [1.52, -0.45]]) {
      const c = new THREE.Group();
      c.position.set(x, 0, z);
      mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.42, 10, 1, true), toon(0x4a3a4c, { side: THREE.DoubleSide }), 0, 0.5, 0, c);
      mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20).rotateX(Math.PI / 2), M.iron, 0, 0.71, 0, c);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        mesh(box(0.05, 0.34, 0.05, 1), M.iron, Math.cos(a) * 0.2, 0.16, Math.sin(a) * 0.2, c);
      }
      outlineAll(c, 2);
      mesh(new THREE.CircleGeometry(0.28, 20).rotateX(-Math.PI / 2), lavaMaterial(0.05, 2), 0, 0.68, 0, c).userData.noOutline = true;
      furnace.add(c);
    }
    // coal bed
    const coalGeo = new THREE.DodecahedronGeometry(0.052);
    const dark = new THREE.InstancedMesh(coalGeo, toon(0x2c1c22, { rim: 0 }), 90);
    const hot = new THREE.InstancedMesh(coalGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 80);
    const d = new THREE.Object3D(), col = new THREE.Color();
    const hotData = [];
    const place = (inst, i, x, z, s) => { d.position.set(x, 0.735 + rnd() * 0.03, z); d.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); d.scale.setScalar(s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); };
    for (let i = 0; i < 90; i++) place(dark, i, (rnd() - 0.5) * 2.14, (rnd() - 0.5) * 0.56, 0.6 + rnd() * 0.7);
    for (let i = 0; i < 80; i++) {
      const x = (rnd() - 0.5) * 1.9 * (0.5 + rnd() * 0.5), z = (rnd() - 0.5) * 0.5;
      place(hot, i, x, z, 0.4 + rnd() * 0.65);
      hot.setColorAt(i, col.setRGB(1, 0.3, 0));
      hotData.push({ x, ph: rnd() * 9, k: 0.5 + rnd() });
    }
    furnace.add(dark, hot);
    const flames = [];
    for (let i = 0; i < 9; i++) {
      const x = -0.82 + (i / 8) * 1.64;
      const f = mesh(new THREE.PlaneGeometry(0.34, 0.5), flameMaterial(firePower), x, 0.96, -0.16 + (i % 3) * 0.1, furnace);
      f.userData = { noOutline: true, x };
      flames.push(f);
    }
    // bellows
    const bg = new THREE.Group();
    bg.position.set(1.42, 0.82, 0.22);
    bg.rotation.y = -0.35;
    furnace.add(bg);
    mesh(box(0.14, 0.75, 0.14, 1), M.woodDark, 0.15, -0.46, 0, bg);
    const paddle = new THREE.Shape();
    paddle.moveTo(-0.3, -0.03); paddle.quadraticCurveTo(-0.05, -0.22, 0.22, -0.2); paddle.quadraticCurveTo(0.42, 0, 0.22, 0.2); paddle.quadraticCurveTo(-0.05, 0.22, -0.3, 0.03); paddle.closePath();
    const bottom = mesh(extrude(paddle, 0.035, 0.008), M.wood, 0, -0.07, 0, bg);
    bottom.rotation.x = Math.PI / 2;
    const folds = new THREE.Group();
    folds.position.y = -0.06;
    bg.add(folds);
    for (let i = 0; i < 4; i++) {
      const t = mesh(new THREE.TorusGeometry(0.13 - i * 0.006, 0.032, 6, 18).rotateX(Math.PI / 2), M.leather, 0.08, 0.02 + i * 0.05, 0, folds);
      t.scale.x = 1.5;
    }
    const topP = new THREE.Group();
    bg.add(topP);
    const tb = mesh(extrude(paddle, 0.035, 0.008), M.wood, 0, 0, 0, topP);
    tb.rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), M.woodDark, 0.34, 0.12, 0, topP);
    mesh(new THREE.SphereGeometry(0.055, 10, 8), M.red, 0.34, 0.27, 0, topP);
    mesh(extrude(starShape(0.09, 0.22, 4), 0.01, 0), M.gold, 0.08, 0.03, 0, topP).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.26, 8), M.gold, -0.4, -0.03, 0, bg).rotation.z = Math.PI / 2;
    outlineAll(bg, 2);
    let squash = 0, vel = 0;
    bellows.group = bg;
    bellows.pump = () => { vel = -9; };
    updaters.push((dt, t) => {
      vel += (-squash * 60 - vel * 9) * dt;
      squash = Math.max(-1, Math.min(0.3, squash + vel * dt));
      topP.position.y = 0.17 + squash * 0.12;
      topP.rotation.z = -(0.17 + squash * 0.12) * 0.5 + 0.05;
      folds.scale.y = Math.max(0.2, 1 + squash * 0.7);
      const p = firePower.value;
      for (let i = 0; i < 80; i++) {
        const q = hotData[i];
        const flick = 0.6 + 0.4 * Math.sin(t * (2 + q.k * 3) + q.ph);
        const center = Math.exp(-(q.x * q.x) / 0.45);
        const k = (0.35 + p * 2.4) * flick * (0.35 + center * 0.65);
        hot.setColorAt(i, col.setRGB(Math.min(3, 1.1 * k), Math.min(2.4, 0.3 * k * k * 0.7), 0.04 * k * k * p));
      }
      hot.instanceColor.needsUpdate = true;
      flames.forEach((f, i) => {
        const center = Math.exp(-(f.userData.x * f.userData.x) / 0.4);
        const s = (0.35 + p * 1.05) * (0.45 + 0.55 * center) * (0.9 + 0.1 * Math.sin(t * 9 + i));
        f.scale.set(0.8 + p * 0.3, s, 1);
        f.position.y = 0.76 + 0.25 * s;
      });
      mouthGlow.scale.y = 0.55 + 0.08 * Math.sin(t * 7);
    });
  }

  // ---------------- ingot table ---------------------------------------------
  const ingots = anchor('ingots', -2.75, -0.1, 0.92, [0, 2.02, 1.02], [0, 0.82, -0.08], 58);
  colliders.push([-2.75, -0.1, 0.8]);
  const ingotStacks = {};
  {
    const g = new THREE.Group();
    ingots.add(g);
    mesh(box(1.66, 0.1, 0.84, 1.2), M.wood, 0, 0.8, 0, g);
    for (const x of [-0.74, 0.74]) for (const z of [-0.34, 0.34]) mesh(box(0.11, 0.76, 0.11, 1), M.woodDark, x, 0.38, z, g);
    mesh(box(1.5, 0.08, 0.7, 1), M.woodDark, 0, 0.24, 0, g);
    for (const x of [-0.8, 0.8]) mesh(box(0.07, 0.115, 0.86, 1), M.gold, x, 0.8, 0, g);
    mesh(box(0.34, 0.006, 0.86, 1), M.red, -0.58, 0.854, 0, g);
    shadows(g);
    mergeStatic(g);
    const bar = new THREE.Shape();
    bar.moveTo(-0.065, 0); bar.lineTo(0.065, 0); bar.lineTo(0.046, 0.056); bar.lineTo(-0.046, 0.056); bar.closePath();
    const barGeo = extrude(bar, 0.19, 0.006);
    const ids = Object.keys(MATERIALS);
    ids.forEach((id, i) => {
      const back = i < 4;
      const x = back ? -0.57 + i * 0.38 : -0.38 + (i - 4) * 0.38;
      const z = back ? -0.19 : 0.17;
      const s = new THREE.Group();
      s.position.set(x, 0.852, z);
      const m = toon(MATERIALS[id].color, { rim: 0.8, rimColor: 0xffffff, emissive: new THREE.Color(MATERIALS[id].color).multiplyScalar(id === 'starmetal' ? 0.22 : id === 'dragonsteel' ? 0.14 : 0.04) });
      const locked = toon(0x4a4048, { rim: 0.1 });
      const bars = [];
      [[-0.072, 0, 0], [0.072, 0, 0], [0, 0.058, 0]].forEach(([bx, by, bz]) => {
        const b = mesh(barGeo, m, bx, by, bz, s);
        b.castShadow = true;
        bars.push(b);
      });
      outlineAll(s, 2);
      const hit = mesh(new THREE.BoxGeometry(0.32, 0.18, 0.28), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.07, 0, s);
      hit.userData = { pick: 'ingot', id };
      ingots.add(s);
      ingotStacks[id] = { group: s, hit, bars, mat: m, locked, setLocked(v) { bars.forEach((b) => { b.material = v ? locked : m; }); } };
    });
  }

  // ---------------- quench trough -------------------------------------------
  const quench = anchor('quench', 2.35, -1.35, -0.78, [0, 2.08, 1.4], [0, 0.98, -0.15], 58);
  colliders.push([2.35, -1.35, 1.0]);
  const flasks = {};
  const liquid = mesh(new THREE.PlaneGeometry(1.94, 0.36, 60, 12), liquidMaterial(), 0, 0.8, 0, quench);
  liquid.rotation.x = -Math.PI / 2;
  liquid.userData.noOutline = true;
  {
    const g = new THREE.Group();
    quench.add(g);
    mesh(box(2.1, 0.5, 0.08, 1.2), M.wood, 0, 0.6, 0.22, g);
    mesh(box(2.1, 0.5, 0.08, 1.2), M.wood, 0, 0.6, -0.22, g);
    for (const x of [-1.02, 1.02]) mesh(box(0.09, 0.52, 0.5, 1.2), M.wood, x, 0.6, 0, g);
    mesh(box(2.05, 0.06, 0.44, 1), M.woodDark, 0, 0.37, 0, g);
    for (const x of [-0.78, 0, 0.78]) mesh(box(0.14, 0.34, 0.5, 1), M.stoneDark, x, 0.17, 0, g);
    for (const x of [-0.7, 0.7]) for (const z of [-0.265, 0.265]) mesh(box(0.07, 0.52, 0.02, 1), M.iron, x, 0.6, z, g);
    mesh(box(2.16, 0.04, 0.1, 1), M.gold, 0, 0.865, 0.22, g);
    mesh(box(2.16, 0.04, 0.1, 1), M.gold, 0, 0.865, -0.22, g);
    // shelf of quenchants
    mesh(box(1.75, 0.06, 0.26, 1), M.woodDark, 0, 1.0, -0.58, g);
    for (const x of [-0.82, 0.82]) mesh(box(0.08, 1.0, 0.08, 1), M.woodDark, x, 0.5, -0.58, g);
    shadows(g);
    mergeStatic(g);
    const flaskPts = [[0.001, 0], [0.09, 0.01], [0.115, 0.07], [0.105, 0.14], [0.045, 0.2], [0.035, 0.27], [0.048, 0.285]].map(([x, y]) => new THREE.Vector2(x, y));
    const flaskGeo = new THREE.LatheGeometry(flaskPts, 12);
    Object.keys(QUENCH).forEach((id, i) => {
      const f = new THREE.Group();
      f.position.set(-0.68 + i * 0.34, 1.03, -0.58);
      const col = QUENCH[id].color;
      const body = mesh(flaskGeo, toon(col, { emissive: new THREE.Color(col).multiplyScalar(0.4), rim: 1, rimColor: 0xffffff }), 0, 0, 0, f);
      mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.05, 8), M.leather, 0, 0.305, 0, f);
      mesh(new THREE.TorusGeometry(0.05, 0.009, 5, 14).rotateX(Math.PI / 2), M.gold, 0, 0.215, 0, f);
      outlineAll(f, 2);
      const hit = mesh(new THREE.BoxGeometry(0.28, 0.38, 0.24), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.17, 0, f);
      hit.userData = { pick: 'flask', id };
      quench.add(f);
      flasks[id] = { group: f, hit, body };
    });
  }

  // ---------------- assembly bench ------------------------------------------
  const bench = anchor('bench', 0.95, -4.2, -0.06, [0, 2.18, 1.04], [0, 0.88, 0.04], 58);
  colliders.push([0.95, -4.2, 1.15]);
  {
    const g = new THREE.Group();
    bench.add(g);
    mesh(box(2.3, 0.11, 1.05, 1.2), M.wood, 0, 0.84, 0, g);
    for (const x of [-1.05, 1.05]) for (const z of [-0.43, 0.43]) mesh(box(0.13, 0.8, 0.13, 1), M.woodDark, x, 0.4, z, g);
    mesh(box(2.1, 0.07, 0.9, 1), M.woodDark, 0, 0.25, 0, g);
    mesh(box(2.0, 0.008, 0.42, 1), M.red, 0, 0.899, -0.2, g);
    mesh(box(2.0, 0.009, 0.015, 1), M.gold, 0, 0.901, -0.4, g);
    mesh(box(2.0, 0.009, 0.015, 1), M.gold, 0, 0.901, 0.0, g);
    mesh(box(1.8, 0.01, 0.34, 1), M.stoneDark, 0, 0.9, 0.28, g);
    for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), M.paper, -0.98 + i * 0.03, 0.94 + (i === 2 ? 0.055 : 0), -0.43 + i * 0.02, g).rotation.z = Math.PI / 2;
    shadows(g);
    mergeStatic(g);
    const potion = (x, z, col, s = 1) => {
      const pts = [[0.001, 0], [0.06, 0.01], [0.07, 0.07], [0.025, 0.13], [0.022, 0.18]].map(([a, b]) => new THREE.Vector2(a, b));
      const p = mesh(new THREE.LatheGeometry(pts, 10), toon(col, { emissive: new THREE.Color(col).multiplyScalar(0.5), rim: 1 }), x, 0.895, z, bench);
      p.scale.setScalar(s);
      addOutline(p, 1.8);
    };
    potion(-0.72, -0.45, 0xa05cff); potion(-0.58, -0.47, 0x5cc8ff, 0.8); potion(-0.46, -0.44, 0xa05cff, 0.9); potion(1.02, -0.42, 0xff5c8a, 0.85);
    // brass orrery
    const orr = new THREE.Group();
    orr.position.set(0.72, 1.18, -0.43);
    bench.add(orr);
    const rings = [];
    for (let i = 0; i < 3; i++) { const r = mesh(new THREE.TorusGeometry(0.17 - i * 0.012, 0.01, 6, 36), M.gold, 0, 0, 0, orr); rings.push(r); }
    mesh(new THREE.IcosahedronGeometry(0.04, 1), glow(0xffd070, 2), 0, 0, 0, orr);
    mesh(new THREE.CylinderGeometry(0.015, 0.06, 0.14, 8), M.gold, 0, -0.22, 0, orr);
    updaters.push((dt, t) => { rings[0].rotation.set(t * 0.5, t * 0.3, 0); rings[1].rotation.set(1.57, t * 0.45, t * 0.2); rings[2].rotation.set(0.7, 0, t * 0.6); });
  }

  // ---------------- enchanting altar ----------------------------------------
  const altar = anchor('altar', -1.85, -4.3, 0.2, [0, 2.04, 2.05], [0, 1.42, 0], 52);
  colliders.push([-1.85, -4.3, 1.05]);
  const pedestals = {};
  // the glowing reliquary behind the altar steps aside while a weapon floats there
  const reliquary = new THREE.Group();
  altar.add(reliquary);
  const altarCircle = mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: circleTex, color: new THREE.Color(0x7fb0ff).multiplyScalar(1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.805, 0, altar);
  altarCircle.rotation.x = -Math.PI / 2;
  {
    const g = new THREE.Group();
    altar.add(g);
    mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.14, 12), M.stoneDark, 0, 0.07, 0, g);
    mesh(new THREE.CylinderGeometry(0.4, 0.48, 0.52, 12), M.stonePlain, 0, 0.4, 0, g);
    mesh(new THREE.CylinderGeometry(0.66, 0.5, 0.14, 12), M.stoneDark, 0, 0.73, 0, g);
    mesh(new THREE.TorusGeometry(0.66, 0.028, 6, 36).rotateX(Math.PI / 2), M.gold, 0, 0.8, 0, g);
    mesh(new THREE.TorusGeometry(0.46, 0.025, 6, 30).rotateX(Math.PI / 2), M.gold, 0, 0.18, 0, g);
    shadows(g);
    mergeStatic(g);
    // reliquary column behind
    mesh(new THREE.CylinderGeometry(0.26, 0.34, 1.0, 8), M.woodDark, 0, 0.5, -0.95, reliquary);
    mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.1, 8), M.gold, 0, 1.03, -0.95, reliquary);
    mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.14, 8), M.gold, 0, 2.2, -0.95, reliquary);
    mesh(new THREE.ConeGeometry(0.12, 0.34, 8), M.gold, 0, 2.42, -0.95, reliquary);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      mesh(taperTube(new THREE.CatmullRomCurve3([V(Math.cos(a) * 0.28, 1.06, -0.95 + Math.sin(a) * 0.28), V(Math.cos(a) * 0.52, 1.6, -0.95 + Math.sin(a) * 0.52), V(Math.cos(a) * 0.18, 2.18, -0.95 + Math.sin(a) * 0.18)]), 0.035, 0.03, 16, 6), M.gold, 0, 0, 0, reliquary);
    }
    shadows(reliquary);
    mergeStatic(reliquary);
    const orb = mesh(new THREE.IcosahedronGeometry(0.31, 1), toon(0x6a5cff, { emissive: new THREE.Color(0x2c1c9a), rim: 1.4, rimColor: 0x9fe0ff, transparent: true, opacity: 0.82 }), 0, 1.58, -0.95, reliquary);
    const core = mesh(crystal(0.09, 0.34, 6), glow(0x8fe0ff, 2.3), 0, 1.41, -0.95, reliquary);
    const rings = [];
    for (let i = 0; i < 3; i++) rings.push(mesh(new THREE.TorusGeometry(0.48 - i * 0.04, 0.012, 6, 48), M.gold, 0, 1.58, -0.95, reliquary));
    updaters.push((dt, t) => {
      orb.rotation.y = t * 0.3; core.rotation.y = -t;
      core.position.y = 1.41 + Math.sin(t * 1.4) * 0.03;
      rings[0].rotation.set(t * 0.4, t * 0.2, 0.3); rings[1].rotation.set(1.2, t * 0.5, t * 0.15); rings[2].rotation.set(t * 0.25, 1.4, t * 0.35);
      altarCircle.rotation.z = t * 0.22;
    });
    const ids = Object.keys(ELEMENTS);
    const dot = glowDot();
    ids.forEach((id, i) => {
      const a = -1.2 + (i / (ids.length - 1)) * 2.4;
      const p = new THREE.Group();
      p.position.set(Math.sin(a) * 0.98, 0, Math.cos(a) * 0.62 + 0.12);
      altar.add(p);
      mesh(new THREE.CylinderGeometry(0.05, 0.085, 0.84, 6), M.stoneDark, 0, 0.42, 0, p);
      mesh(new THREE.CylinderGeometry(0.1, 0.055, 0.07, 6), M.gold, 0, 0.87, 0, p);
      outlineAll(p, 2);
      const E = ELEMENTS[id];
      const o = new THREE.Group();
      o.position.y = 1.0;
      p.add(o);
      const ball = mesh(new THREE.IcosahedronGeometry(0.072, 1), toon(E.color, { emissive: new THREE.Color(E.color), emissiveIntensity: 1.25, rim: 1, rimColor: 0xffffff }), 0, 0, 0, o);
      addOutline(ball, 2);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: new THREE.Color(E.color).multiplyScalar(1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      halo.scale.setScalar(0.34);
      o.add(halo);
      const hit = mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ visible: false }), 0, 0, 0, o);
      hit.userData = { pick: 'essence', id };
      pedestals[id] = { group: p, orb: o, hit, ball };
      updaters.push((dt, t) => { ball.position.y = Math.sin(t * 2 + i) * 0.015; ball.rotation.y = t + i; halo.material.opacity = 0.7 + 0.3 * Math.sin(t * 3 + i * 2); });
    });
  }

  // ---------------- weapon rack ---------------------------------------------
  const rack = anchor('rack', 5.12, -2.45, -Math.PI / 2, [0, 1.78, 2.55], [0, 1.58, 0], 60);
  colliders.push([4.95, -2.45, 0.9]);
  const rackSlots = [];
  {
    const g = new THREE.Group();
    rack.add(g);
    mesh(box(2.7, 2.7, 0.08, 1), M.woodDark, 0, 1.65, -0.12, g);
    for (const y of [0.42, 1.0, 1.72, 2.3, 3.0]) {
      mesh(box(2.82, 0.09, 0.14, 1), M.wood, 0, y, -0.04, g);
      for (const x of [-1.38, 1.38]) mesh(new THREE.OctahedronGeometry(0.055), M.gold, x, y, 0.04, g);
    }
    for (const x of [-1.4, 1.4]) mesh(box(0.12, 3.1, 0.16, 1), M.wood, x, 1.55, -0.04, g);
    shadows(g, false, true);
    mergeStatic(g);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) rackSlots.push(V(-0.99 + c * 0.66, r === 0 ? 1.85 : 0.52, 0.09));
  }
  // heraldry on the right wall
  {
    const shield = new THREE.Shape();
    shield.moveTo(-0.34, 0.4); shield.lineTo(0.34, 0.4); shield.quadraticCurveTo(0.36, -0.15, 0, -0.45); shield.quadraticCurveTo(-0.36, -0.15, -0.34, 0.4);
    const g = new THREE.Group();
    g.position.set(5.22, 2.0, 0.55);
    g.rotation.y = -Math.PI / 2;
    root.add(g);
    mesh(extrude(shield, 0.07, 0.03), M.gold, 0, 0, 0, g);
    mesh(extrude(shield, 0.05, 0.01), toon(0x3a3f7a), 0, 0.01, 0.045, g).scale.setScalar(0.84);
    mesh(extrude(starShape(0.26, 0.2, 4), 0.03, 0.008), M.gold, 0, 0.03, 0.09, g);
    outlineAll(g, 2);
  }

  // ---------------- props ------------------------------------------------------
  {
    const g = new THREE.Group();
    root.add(g);
    const barrelPts = [[0.001, 0], [0.24, 0], [0.29, 0.22], [0.3, 0.36], [0.29, 0.5], [0.24, 0.72], [0.001, 0.72]].map(([x, y]) => new THREE.Vector2(x, y));
    const barrelGeo = new THREE.LatheGeometry(barrelPts, 12);
    for (const [x, z, s] of [[4.7, -4.9, 1], [4.1, -5.2, 0.85], [4.75, 0.35, 1.05], [-4.7, 1.6, 1], [-4.65, 2.4, 0.85], [4.75, 1.15, 0.8]]) {
      const b = new THREE.Group();
      b.position.set(x, 0, z);
      b.scale.setScalar(s);
      mesh(barrelGeo, M.wood, 0, 0, 0, b);
      for (const [y, r] of [[0.14, 0.282], [0.58, 0.282], [0.71, 0.245]]) mesh(new THREE.TorusGeometry(r, 0.018, 5, 20).rotateX(Math.PI / 2), M.iron, 0, y, 0, b);
      g.add(b);
      colliders.push([x, z, 0.35 * s]);
    }
    for (const [x, z, s, ry] of [[-4.65, -4.9, 0.7, 0.3], [-4.1, -5.2, 0.5, -0.2], [4.55, 2.4, 0.75, 0.5]]) {
      const c = new THREE.Group();
      c.position.set(x, s / 2, z);
      c.rotation.y = ry;
      mesh(box(s, s, s, 1.5), M.wood, 0, 0, 0, c);
      for (const a of [-1, 1]) { mesh(box(0.06, s + 0.02, 0.06, 1), M.iron, a * s / 2, 0, s / 2, c); mesh(box(s + 0.02, 0.06, 0.06, 1), M.iron, 0, a * s / 2, s / 2, c); }
      g.add(c);
    }
    // tongs rack and quarry stone by the furnace
    for (let i = 0; i < 4; i++) {
      mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 6), M.iron, -5.24, 1.7, 0.9 + i * 0.16, g);
      mesh(new THREE.TorusGeometry(0.06, 0.014, 5, 10, Math.PI * 1.4), M.iron, -5.24, 1.26, 0.9 + i * 0.16, g).rotation.y = Math.PI / 2;
    }
    mesh(box(0.08, 0.08, 0.9, 1), M.woodDark, -5.26, 2.12, 1.14, g);
    shadows(g);
    mergeStatic(g);
  }
  // wisteria and vines
  {
    const n = 900;
    const leaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.055, 0), M.green, n);
    const bloom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.045, 0), M.wisteria, n);
    const bloom2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.035, 0), M.wisteria2, n);
    const d = new THREE.Object3D();
    let li = 0, bi = 0, b2 = 0;
    const put = (inst, i, x, y, z, s) => { d.position.set(x, y, z); d.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); d.scale.set(s, s * 0.8, s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); };
    const cluster = (cx, cy, cz, spreadX, count) => {
      for (let i = 0; i < count && li < n; i++) put(leaf, li++, cx + (rnd() - 0.5) * spreadX, cy + (rnd() - 0.5) * 0.28, cz + (rnd() - 0.5) * 0.3, 0.8 + rnd());
    };
    const drape = (x, y, z, len) => {
      const m = Math.round(len / 0.055);
      for (let i = 0; i < m && bi < n && b2 < n; i++) {
        const k = 1 - i / m;
        for (let j = 0; j < 2; j++) {
          const target = rnd() > 0.35;
          if (target) put(bloom, bi++, x + (rnd() - 0.5) * 0.14 * k, y - i * 0.055, z + (rnd() - 0.5) * 0.1 * k, 0.35 + k * 0.8);
          else put(bloom2, b2++, x + (rnd() - 0.5) * 0.14 * k, y - i * 0.055, z + (rnd() - 0.5) * 0.1 * k, 0.35 + k * 0.8);
        }
      }
    };
    for (const [cx, w] of [[-1.2, 1.7], [-3.9, 1.2], [4.0, 1.4], [1.5, 0.8]]) {
      cluster(cx, 3.5, -5.6, w, 90);
      for (let i = 0; i < Math.round(w * 4); i++) drape(cx + (rnd() - 0.5) * w, 3.42, -5.55 + rnd() * 0.15, 0.25 + rnd() * 0.65);
    }
    cluster(5.15, 3.6, -4.4, 0.5, 60); cluster(-5.15, 3.7, -0.5, 0.5, 50);
    leaf.count = li; bloom.count = bi; bloom2.count = b2;
    root.add(leaf, bloom, bloom2);
  }
  // banners
  const bannerTex = banner();
  const banners = [];
  for (const [x, y, z, ry, w] of [[5.18, 2.75, -4.6, -Math.PI / 2, 0.72], [-5.18, 2.75, 0.2, Math.PI / 2, 0.72], [-5.18, 2.75, -1.6, Math.PI / 2, 0.72], [2.8, 3.05, -5.52, 0, 0.6]]) {
    const geo = new THREE.PlaneGeometry(w, w * 2.1, 6, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -w * 1.04) p.setY(i, p.getY(i) + (1 - Math.abs(p.getX(i)) / (w / 2)) * -0.14 + 0.07);
    const b = mesh(geo, toon(0xffffff, { map: bannerTex, side: THREE.DoubleSide, rim: 0 }), x, y, z, root);
    b.rotation.y = ry;
    b.userData.base = p.array.slice();
    banners.push(b);
    const rod = mesh(new THREE.CylinderGeometry(0.025, 0.025, w + 0.16, 8), M.gold, x, y + w * 1.07, z, root);
    rod.rotation.set(0, ry, Math.PI / 2, 'YXZ');
  }
  updaters.push((dt, t) => {
    banners.forEach((b, k) => {
      const p = b.geometry.attributes.position, base = b.userData.base;
      for (let i = 0; i < p.count; i++) {
        const y = base[i * 3 + 1];
        const f = Math.max(0, 0.7 - y) * 0.035;
        p.setZ(i, Math.sin(base[i * 3] * 7 + t * 1.6 + k + y * 2) * f);
      }
      p.needsUpdate = true;
    });
  });
  // lanterns
  const lanternGlass = glow(0xffc060, 2.1);
  for (const [x, y, z] of [[-2.5, 2.75, -5.55], [4.65, 2.9, -0.7], [0.1, 2.15, -5.62], [-5.05, 2.7, -4.7]]) {
    const l = new THREE.Group();
    l.position.set(x, y, z);
    mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.24, 6), lanternGlass, 0, 0, 0, l).userData.noOutline = true;
    mesh(new THREE.ConeGeometry(0.17, 0.12, 6), M.iron, 0, 0.18, 0, l);
    mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 6), M.gold, 0, -0.145, 0, l);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; mesh(box(0.016, 0.26, 0.016, 1), M.iron, Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1, l); }
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4), M.iron, 0, 0.42, 0, l);
    outlineAll(l, 1.8);
    root.add(l);
  }
  // light shafts through the arches
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { time: skyTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float time; varying vec2 vUv; void main(){ float a = smoothstep(0.0,0.3,vUv.x)*smoothstep(1.0,0.7,vUv.x)*smoothstep(0.0,0.6,vUv.y)*smoothstep(1.0,0.8,vUv.y); a *= 0.8 + 0.2*sin(vUv.x*17.0 + time*0.4); gl_FragColor = vec4(1.0,0.9,0.68, a*0.085); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const shafts = new THREE.Group();
  root.add(shafts);
  for (const [x, w] of [[1.5, 0.9], [-1.1, 0.6]]) {
    const s = mesh(new THREE.PlaneGeometry(w, 4.8), shaftMat, x - 0.7, 1.8, -4.4, shafts);
    s.rotation.set(-0.7, 0, -0.35);
  }

  // ---------------- lights --------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xc4dcff, 0x7a4636, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d4, 1.7);
  sun.position.set(3.5, 7.5, 2.2);
  sun.target.position.set(-0.5, 0, -1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 20 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  const back = new THREE.DirectionalLight(0x9fc4ff, 0.9);
  back.position.set(-2, 3, -8);
  scene.add(back);
  const fireLight = new THREE.PointLight(0xff7a24, 2, 10, 1.4);
  fireLight.position.set(0, 1.25, 0.65);
  furnace.add(fireLight);
  const anvilLight = new THREE.PointLight(0x4fd4ff, 1.4, 2.6, 1.5);
  anvilLight.position.set(-0.4, 0.45, 0.65);
  anvil.add(anvilLight);
  const lanternLight = new THREE.PointLight(0xffb060, 7, 7, 1.5);
  lanternLight.position.set(4.2, 2.7, -0.9);
  scene.add(lanternLight);
  const altarLight = new THREE.PointLight(0x8f7cff, 4, 4.5, 1.5);
  altarLight.position.set(0, 1.7, -0.3);
  altar.add(altarLight);

  mergeStatic(stat);
  stat.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });

  // clickable station volumes for walking around
  const stationVolumes = [];
  const vol = (name, parent, x, y, z, w, h, d) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }), x, y, z, parent);
    m.userData = { pick: 'station', id: name };
    stationVolumes.push(m);
  };
  vol('anvil', anvil, -0.05, 0.6, 0, 1.8, 1.0, 0.7);
  vol('furnace', furnace, 0, 1.4, -0.2, 2.6, 2.4, 1.2);
  vol('ingots', ingots, 0, 0.7, 0, 1.7, 0.6, 0.9);
  vol('quench', quench, 0, 0.9, -0.2, 2.2, 1.2, 1.0);
  vol('assembly', bench, 0, 0.8, 0, 2.3, 0.7, 1.1);
  vol('altar', altar, 0, 1.3, -0.4, 1.7, 2.0, 1.5);
  vol('rack', rack, 0, 1.6, 0, 2.8, 2.8, 0.3);

  const camDir = new THREE.Vector3();
  let fireTarget = 0.3;
  return {
    root, anchors, bellows, ingotStacks, flasks, liquid, pedestals, rackSlots, colliders, stationVolumes,
    anvilCircle, altarCircle, reliquary, shafts, fireLight, sun,
    setFire(v) { fireTarget = v; },
    update(dt, t) {
      firePower.value = damp(firePower.value, fireTarget, 5, dt);
      const p = firePower.value;
      fireLight.intensity = (1.1 + p * 1.9) * (0.92 + 0.08 * Math.sin(t * 13) * Math.sin(t * 7.3) + rand(-0.02, 0.02));
      fireLight.color.setHSL(0.058 + p * 0.025, 1, 0.52 + p * 0.06);
      for (const u of updaters) u(dt, t);
    },
    furnaceEmbers(fx, dt, t) {
      if (Math.random() < dt * (4 + firePower.value * 30)) {
        camDir.set(rand(-0.8, 0.8), 0.85, rand(-0.22, 0.2));
        furnace.localToWorld(camDir);
        fx.sparks.emit(camDir.x, camDir.y, camDir.z, rand(-0.15, 0.15), rand(0.4, 1.4), rand(-0.15, 0.15), 0xff8a20, 3, 0.008, rand(0.5, 1.4), -0.4, 0.8);
      }
    },
  };
}
