// Free first-person walk around the forge hall.
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { Station } from './common.js';

const NAMES = { anvil: 'the rune anvil', furnace: 'the dragon furnace', ingots: 'the ingot table', quench: 'the quench trough', assembly: 'the assembly bench', altar: 'the enchanting altar', rack: 'the weapon rack' };

export class RoamStation extends Station {
  constructor(game) {
    super(game);
    this.pos = new THREE.Vector3(0.1, 1.72, 2.4);
    this.yaw = 0;
    this.pitch = -0.2;
    this.drag = null;
    this.pointer = null;
    this.target = null;
    this.quat = new THREE.Quaternion();
    this.bob = 0;
  }

  enter() {
    const g = this.game;
    g.hud.title('Walk the forge', 'WASD to move, drag to look around. Click a station, or face it and press E.');
    g.hud.cross.classList.remove('hidden');
    this.drag = null;
    this.pointer = null;
  }

  exit() {
    this.game.hud.cross.classList.add('hidden');
    this.game.hud.prompt(null);
    this.game.canvas.style.cursor = '';
  }

  cameraPose() {
    this.quat.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const p = this.pos.clone();
    p.y += Math.sin(this.bob * 2) * 0.02;
    return { pos: p, quat: this.quat, fov: 68 };
  }

  update(dt) {
    const g = this.game, k = g.keys;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let mx = 0, mz = 0;
    if (k.KeyW || k.ArrowUp) { mx += fx; mz += fz; }
    if (k.KeyS || k.ArrowDown) { mx -= fx; mz -= fz; }
    if (k.KeyD) { mx -= fz; mz += fx; }
    if (k.KeyA) { mx += fz; mz -= fx; }
    if (k.ArrowLeft) this.yaw += dt * 2.2;
    if (k.ArrowRight) this.yaw -= dt * 2.2;
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      const sp = (k.ShiftLeft || k.ShiftRight ? 4.4 : 2.6) * dt / len;
      this.pos.x += mx * sp;
      this.pos.z += mz * sp;
      this.bob += dt * 5;
    }
    for (const [x, z, r] of g.world.colliders) {
      const dx = this.pos.x - x, dz = this.pos.z - z, d = Math.hypot(dx, dz), min = r + 0.2;
      if (d < min && d > 0.001) { this.pos.x = x + (dx / d) * min; this.pos.z = z + (dz / d) * min; }
    }
    this.pos.x = clamp(this.pos.x, -4.7, 4.7);
    this.pos.z = clamp(this.pos.z, -5.35, 3.4);

    const aim = this.pointer && !this.drag ? this.pointer : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    this.target = this.pickStation(aim) || this.pickStation({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    g.hud.prompt(this.target ? `E or click: use ${NAMES[this.target]}` : null);
  }

  pickStation(p) {
    const hits = this.game.pick(p, this.game.world.stationVolumes);
    return hits.length && hits[0].distance < 4.6 ? hits[0].object.userData.id : null;
  }

  down(e) { this.drag = { x: e.x, y: e.y, moved: 0 }; }
  move(e) {
    this.pointer = { x: e.x, y: e.y };
    if (this.drag) {
      const dx = e.x - this.drag.x, dy = e.y - this.drag.y;
      this.drag.x = e.x; this.drag.y = e.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.yaw += dx * 0.004;
      this.pitch = clamp(this.pitch + dy * 0.0035, -1.0, 0.8);
      this.game.canvas.style.cursor = 'grabbing';
    } else this.game.canvas.style.cursor = this.pickStation(this.pointer) ? 'pointer' : 'grab';
  }
  up(e) {
    const d = this.drag;
    this.drag = null;
    if (d && d.moved < 6) {
      const id = this.pickStation(e);
      if (id) { this.game.sound.ui(); this.game.go(id); }
    }
  }
  key(code) { if (code === 'KeyE' && this.target) { this.game.sound.ui(); this.game.go(this.target); } }
}
