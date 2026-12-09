import * as THREE from 'three';
import { h, css } from '../ui/hud.js';
import { ELEMENTS, TIERS } from '../data/content.js';
import { traitList } from '../craft/weapon.js';

// blade laid flat: local +Y (toward tip) -> +X, front edge -> toward the smith, thickness -> up
export const FLAT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)),
);

export class Station {
  constructor(game) { this.game = game; }
  enter() {}
  exit() {}
  update() {}
  down() {}
  move() {}
  up() {}
  wheel() {}
  key() {}
  keyUp() {}
  refresh() {}
}

export function statRow(label, frac, value) {
  return h('div', { class: 'stat' }, h('span', {}, label), h('div', { class: 'bar' }, h('i', { style: `width:${Math.max(3, Math.min(100, frac * 100))}%` })), h('span', {}, value));
}

export function weaponSummary(st, w) {
  const tier = TIERS[st.tier];
  const next = TIERS[st.tier + 1];
  return [
    h('div', { class: 'tags' },
      h('span', { class: 'tag', style: `color:${tier.css}` }, `Tier ${st.tier + 1}: ${tier.name}`),
      h('span', { class: 'tag', style: 'color:#fcefe2' }, st.cls.name),
      h('span', { class: 'tag', style: `color:${css(st.mat.color)}` }, st.mat.name),
      st.elements.slice(0, 3).map((e) => h('span', { class: 'tag', style: `color:${ELEMENTS[e.id].css}` }, ELEMENTS[e.id].name))),
    statRow('Damage', st.damage / 230, st.damage),
    statRow('Speed', st.speed / 2.2, st.speed.toFixed(2)),
    statRow('Reach', st.reach / 4.5, `${st.reach.toFixed(1)}m`),
    statRow('Critical', st.crit / 0.6, `${Math.round(st.crit * 100)}%`),
    statRow('Magic', st.arcane / 2.8, st.arcane.toFixed(1)),
    statRow('Durability', st.durability / 220, st.durability),
    statRow('Craft', st.q, `${Math.round(st.q * 100)}%`),
    h('p', {}, next ? `Forge power ${st.score}. ${next.name} begins at ${next.min}.` : `Forge power ${st.score}. The highest tier.`),
    h('h3', {}, 'Powers'),
    traitList(st, w).map((t) => h('div', { class: 'trait' }, h('b', {}, `${t.name}. `), t.text)),
  ];
}

export function needPiece(game, title) {
  game.hud.title(title, 'There is no billet in your tongs yet.');
  game.hud.panel(
    h('h2', {}, 'Nothing to work'),
    h('p', {}, 'Pick a metal from the ingot table to start a new weapon.'),
    h('button', { class: 'btn primary', onclick: () => game.go('ingots') }, 'Go to the ingot table'),
  );
}
