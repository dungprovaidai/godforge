import { clamp, smooth, lerp, pick } from '../core/util.js';

export const MATERIALS = {
  iron: { name: 'Hearth Iron', color: 0xa9abb8, melt: 1540, lo: 880, hi: 1260, cool: 1.0, soft: 1.0, brittle: 0.18, damage: 1.0, weight: 1.0, durability: 1.0, edge: 0.9, arcane: 0.55, rank: 1, unlock: 0, trait: 'stagger', traitName: 'Stalwart', traitText: 'Blows stagger foes for longer.', blurb: 'Forgiving and honest. The best place to learn.' },
  bronze: { name: 'Sunbronze', color: 0xd9924e, melt: 1160, lo: 650, hi: 960, cool: 0.75, soft: 1.3, brittle: 0.08, damage: 0.92, weight: 1.12, durability: 1.3, edge: 0.75, arcane: 0.8, rank: 1, unlock: 0, trait: 'resonance', traitName: 'Resonant', traitText: 'Every third hit rings out a shockwave.', blurb: 'Soft and warm. Melts easily, so watch the fire.' },
  mithril: { name: 'Moonsilver', color: 0xcfe6ff, melt: 1750, lo: 1100, hi: 1460, cool: 1.55, soft: 0.82, brittle: 0.12, damage: 0.9, weight: 0.45, durability: 1.15, edge: 1.15, arcane: 1.1, rank: 2, unlock: 0, trait: 'echo', traitName: 'Echoing', traitText: 'An afterimage repeats part of every hit.', blurb: 'Feather light. Loses heat in a blink.' },
  orichalcum: { name: 'Orichalcum', color: 0xf5c75a, melt: 1520, lo: 950, hi: 1220, cool: 0.7, soft: 1.1, brittle: 0.2, damage: 1.05, weight: 1.05, durability: 1.0, edge: 0.95, arcane: 1.65, rank: 3, unlock: 0, trait: 'spellbolt', traitName: 'Spellwright', traitText: 'Swings loose homing bolts of magic.', blurb: 'The old gold of sorcerers. Drinks enchantment.' },
  nightiron: { name: 'Nightiron', color: 0x6a548f, melt: 1920, lo: 1300, hi: 1680, cool: 0.85, soft: 0.66, brittle: 0.42, damage: 1.45, weight: 1.45, durability: 1.3, edge: 1.1, arcane: 0.85, rank: 3, unlock: 0, trait: 'gravity', traitName: 'Crushing', traitText: 'Heavy attacks drag foes inward.', blurb: 'Dense and stubborn. Cracks if struck cold.' },
  dragonsteel: { name: 'Wyrmsteel', color: 0xcc4a40, melt: 2120, lo: 1380, hi: 1800, cool: 0.8, soft: 0.64, brittle: 0.22, damage: 1.38, weight: 1.05, durability: 1.5, edge: 1.25, arcane: 1.15, rank: 4, unlock: 1, trait: 'wyrmfire', traitName: 'Wyrmfire', traitText: 'Every hit smoulders. Burning foes erupt.', blurb: 'Dragon scale folded into steel. Needs a roaring fire.' },
  starmetal: { name: 'Starfall Ore', color: 0x86f0e4, melt: 2320, lo: 1550, hi: 2000, cool: 1.15, soft: 0.68, brittle: 0.25, damage: 1.55, weight: 0.8, durability: 1.6, edge: 1.4, arcane: 1.8, rank: 5, unlock: 2, trait: 'starfall', traitName: 'Starfall', traitText: 'Heavy attacks call down falling stars.', blurb: 'Metal from the sky. Only the bellows can wake it.' },
};

export const ALLOYS = {
  'iron+mithril': { name: 'Skysteel', bonus: { speed: 1.12, edge: 1.15 }, text: 'Swift and keen.' },
  'bronze+iron': { name: 'Bellmetal', bonus: { durability: 1.3, damage: 1.06 }, text: 'Nearly unbreakable.' },
  'mithril+orichalcum': { name: 'Seraph Silver', bonus: { arcane: 1.35 }, text: 'Sings with magic.' },
  'dragonsteel+nightiron': { name: 'Abyssal Wyrmsteel', bonus: { damage: 1.2, durability: 1.1 }, text: 'Brutal weight, burning heart.' },
  'dragonsteel+orichalcum': { name: 'Sunfire Gold', bonus: { arcane: 1.15, damage: 1.12 }, text: 'Radiant fire in metal.', affinity: 'fire' },
  'mithril+starmetal': { name: 'Astral Argent', bonus: { speed: 1.18, arcane: 1.15 }, text: 'Light as a comet tail.' },
  'nightiron+orichalcum': { name: 'Eclipse Bronze', bonus: { damage: 1.1, arcane: 1.2 }, text: 'Gold that swallows light.', affinity: 'void' },
  'dragonsteel+iron': { name: 'Emberforged Steel', bonus: { durability: 1.15, damage: 1.08 }, text: 'A veteran soldier\'s dream.' },
  'bronze+orichalcum': { name: 'Dawnbrass', bonus: { arcane: 1.15, durability: 1.1 }, text: 'Warm, humming brass.', affinity: 'radiant' },
  'mithril+nightiron': { name: 'Twilight Steel', bonus: { speed: 1.1, edge: 1.15 }, text: 'Weight without burden.' },
  'nightiron+starmetal': { name: 'Singularity Iron', bonus: { damage: 1.22 }, text: 'The heaviest night.', affinity: 'void' },
  'dragonsteel+starmetal': { name: 'Godsteel', bonus: { damage: 1.18, arcane: 1.18, durability: 1.15 }, text: 'The metal of legends.', affinity: 'radiant' },
};

export const alloyKey = (ids) => [...ids].sort().join('+');

export function mixMaterial(ids) {
  const a = MATERIALS[ids[0]];
  if (ids.length < 2 || ids[0] === ids[1]) {
    return { ...a, ids: [ids[0]], name: a.name, traits: [{ id: a.trait, strength: 1, name: a.traitName, text: a.traitText }], bonus: {}, color2: a.color, alloy: null };
  }
  const b = MATERIALS[ids[1]];
  const m = {};
  for (const k of ['cool', 'soft', 'brittle', 'damage', 'weight', 'durability', 'edge', 'arcane']) m[k] = (a[k] + b[k]) / 2;
  m.melt = Math.round(Math.min(a.melt, b.melt) * 0.65 + Math.max(a.melt, b.melt) * 0.35);
  let lo = (a.lo + b.lo) / 2, hi = Math.min((a.hi + b.hi) / 2, m.melt - 60);
  if (hi - lo < 180) lo = hi - 180;
  m.lo = Math.round(lo); m.hi = Math.round(hi);
  m.rank = (a.rank + b.rank) / 2 + 0.5;
  const key = alloyKey(ids);
  const alloy = ALLOYS[key] || null;
  m.name = alloy ? alloy.name : `${a.name.split(' ')[0]}-${b.name.split(' ')[0]} Weld`;
  m.bonus = alloy ? alloy.bonus : {};
  if (alloy) for (const [k, v] of Object.entries(alloy.bonus)) if (k !== 'speed') m[k] *= v;
  m.color = a.color; m.color2 = b.color;
  m.ids = [ids[0], ids[1]];
  m.traits = [a, b].map((x) => ({ id: x.trait, strength: alloy ? 0.75 : 0.55, name: x.traitName, text: x.traitText }));
  m.alloy = alloy;
  m.affinity = alloy?.affinity || null;
  return m;
}

export const QUENCH = {
  water: { name: 'Spring Water', color: 0x3fa8e8, hardness: 1.18, tough: 0.9, crack: 0.4, rate: 1.0, arcane: 1, element: null, text: 'Very hard edge. Brittle metals may crack.' },
  oil: { name: 'Forge Oil', color: 0xc8852a, hardness: 1.1, tough: 1.16, crack: 0.03, rate: 0.62, arcane: 1, element: null, text: 'Slow and safe. Hard and tough.' },
  brine: { name: 'Frost Brine', color: 0xa5ecff, hardness: 1.28, tough: 0.84, crack: 0.55, rate: 1.4, arcane: 1.05, element: 'frost', text: 'Hardest of all, with a chill. Risky.' },
  blood: { name: "Drake's Blood", color: 0xd0222f, hardness: 1.14, tough: 1.04, crack: 0.14, rate: 0.75, arcane: 1.08, element: 'fire', text: 'Leaves a lingering fire in the steel.' },
  moon: { name: 'Moonwell', color: 0xa77bff, hardness: 1.06, tough: 1.02, crack: 0.08, rate: 0.8, arcane: 1.35, element: 'radiant', text: 'Gentle temper that deepens magic.' },
};

export const GUARDS = {
  bar: { name: 'Warden Bar', text: 'Blows knock foes back.', durability: 1.15, knock: 1.7 },
  wings: { name: 'Seraph Wings', text: 'Faster, and heavy attacks lunge far.', speed: 1.1, lunge: 2.2 },
  crescent: { name: 'Crescent Moon', text: 'Heavy attacks loose a flying crescent.', arcane: 1.1, crescent: true },
  maw: { name: 'Wyrm Maw', text: 'Hits harder and drinks life.', damage: 1.12, speed: 0.95, leech: 0.06 },
  star: { name: 'Starburst', text: 'Critical hits explode into starlight.', crit: 0.08, starburst: true },
};
export const GRIPS = {
  leather: { name: 'Oxhide Wrap', text: 'Steady and durable.', durability: 1.08, damage: 1.03, color: '#8a4a2c' },
  silk: { name: 'Cloudsilk Cord', text: 'Quicker attacks.', speed: 1.14, color: '#3a5fb0' },
  hide: { name: 'Drakehide', text: 'More damage.', damage: 1.12, color: '#8e2130' },
  crystal: { name: 'Crystal Spine', text: 'Channels much more magic.', arcane: 1.25, color: '#6a4fb8' },
};
export const POMMELS = {
  orb: { name: 'Counterweight', text: 'Balances the swing. Speed up.', speed: 1.08, knock: 1.15 },
  spike: { name: 'Spur Spike', text: 'More critical hits.', crit: 0.11 },
  ring: { name: 'Tempo Ring', text: 'Each combo hit quickens the next.', tempo: true },
  cage: { name: 'Soul Cage', text: 'The weapon evolves twice as fast.', xp: 2, arcane: 1.08 },
};
export const GEMS = {
  ruby: { name: 'Ruby', element: 'fire', color: 0xff3a4a },
  sapphire: { name: 'Sapphire', element: 'frost', color: 0x3f8cff },
  topaz: { name: 'Topaz', element: 'storm', color: 0xffc52a },
  amethyst: { name: 'Amethyst', element: 'void', color: 0xb14dff },
  emerald: { name: 'Emerald', element: 'nature', color: 0x2fd672 },
  diamond: { name: 'Sunstone', element: 'radiant', color: 0xfff0c0 },
};

export const ELEMENTS = {
  fire: { name: 'Ember', color: 0xff5a14, color2: 0xffc83a, css: '#ff7a2a', status: 'burn', text: 'Sets foes burning.' },
  frost: { name: 'Rime', color: 0x45cfff, color2: 0xe4fbff, css: '#6fd8ff', status: 'freeze', text: 'Slows, then freezes solid.' },
  storm: { name: 'Volt', color: 0xffd21f, color2: 0xa8dcff, css: '#ffe14a', status: 'chain', text: 'Lightning leaps between foes.' },
  void: { name: 'Umbra', color: 0x8a35ff, color2: 0xff4fd8, css: '#b57bff', status: 'pull', text: 'Drags foes together and weakens them.' },
  nature: { name: 'Verdant', color: 0x45d63a, color2: 0xd4ff66, css: '#7ee85a', status: 'root', text: 'Vines root and poison.' },
  radiant: { name: 'Solar', color: 0xffd877, color2: 0xffffff, css: '#ffe9a8', status: 'smite', text: 'Calls smiting light on crits and kills.' },
};
export const ELEMENT_IDS = Object.keys(ELEMENTS);

const PAIRS = {
  'fire+frost': ['Steamburst', 'Scalding geysers erupt under every foe.'],
  'fire+storm': ['Plasma Tempest', 'A plasma storm arcs through the arena.'],
  'fire+void': ['Hellflame', 'Black fire that devours and spreads.'],
  'fire+nature': ['Wildfire Bloom', 'Burning blossoms burst in a ring.'],
  'fire+radiant': ['Solar Flare', 'A miniature sun detonates.'],
  'frost+storm': ['Glacial Thunder', 'Freeze, then shatter with thunder.'],
  'frost+void': ['Absolute Zero', 'A frozen singularity stops all motion.'],
  'frost+nature': ['Winterthorn', 'Thorns of ice erupt from the ground.'],
  'frost+radiant': ['Aurora Veil', 'Aurora waves sweep the field.'],
  'storm+void': ['Black Lightning', 'Violet bolts with savage criticals.'],
  'nature+storm': ['Verdant Cyclone', 'A cyclone of leaves and sparks.'],
  'radiant+storm': ["Heaven's Verdict", 'Pillars of lightning fall from the sky.'],
  'nature+void': ['Blightroot', 'Rotting roots drag foes under.'],
  'radiant+void': ['Eclipse', 'A black sun gathers, then bursts.'],
  'nature+radiant': ['World Tree Grace', 'Light blooms that smite and heal.'],
};
const TRIPLES = {
  'fire+frost+storm': ['Primordial Trinity', 'All three ancient storms at once.'],
  'radiant+storm+void': ['Ragnarok', 'The sky itself comes apart.'],
  'fire+radiant+void': ['Phoenix Eclipse', 'A phoenix born from a black sun.'],
  'frost+nature+radiant': ['Eternal Spring', 'Ice and blossom, endlessly renewing.'],
};
const PRIMAL = { fire: 'Primal Inferno', frost: 'Primal Winter', storm: 'Primal Tempest', void: 'Primal Abyss', nature: 'Primal Wildwood', radiant: 'Primal Dawn' };

export function enchantInfo(essences) {
  if (!essences || !essences.length) return null;
  const uniq = [...new Set(essences)].sort();
  let name, text, key, rarity;
  if (uniq.length === 1) {
    const e = ELEMENTS[uniq[0]];
    const n = essences.length;
    name = n === 1 ? `${e.name} Edge` : n === 2 ? `Greater ${e.name}` : PRIMAL[uniq[0]];
    text = e.text; key = null; rarity = n;
  } else if (uniq.length === 2) {
    key = uniq.join('+');
    [name, text] = PAIRS[key];
    if (essences.length === 3) name = `Greater ${name}`;
    rarity = essences.length + 0.5;
  } else {
    key = uniq.join('+');
    if (TRIPLES[key]) { [name, text] = TRIPLES[key]; rarity = 4.5; }
    else {
      const p = PAIRS[uniq.slice(0, 2).join('+')];
      name = `${p[0]} of ${ELEMENTS[uniq[2]].name}`; text = `${p[1]} ${ELEMENTS[uniq[2]].text}`; rarity = 3.8;
    }
  }
  return { name, text, key, rarity, elements: uniq, count: essences.length };
}
export const DISCOVERIES = { alloys: Object.keys(ALLOYS).length, combos: Object.keys(PAIRS).length + Object.keys(TRIPLES).length };
export const comboName = (key) => (PAIRS[key] || TRIPLES[key] || [key])[0];

export const CLASSES = {
  club: { name: 'Crude Bar', damage: 0.7, speed: 0.85, reach: 2.0, combo: ['chopR', 'chopL'], heavy: 'slam', heavyName: 'Big Bonk', text: 'Barely shaped. Hammer it more.' },
  longsword: { name: 'Longsword', damage: 1.0, speed: 1.0, reach: 2.5, combo: ['slashR', 'slashL', 'overhead'], heavy: 'spin', heavyName: 'Whirl Slash', text: 'Three-cut combo and a spinning finisher.' },
  greatsword: { name: 'Greatsword', damage: 1.7, speed: 0.66, reach: 3.1, combo: ['sweepR', 'sweepL'], heavy: 'leap', heavyName: 'Titan Cleave', twoHand: true, text: 'Huge sweeps and a leaping cleave.' },
  katana: { name: 'Katana', damage: 0.95, speed: 1.3, reach: 2.6, combo: ['slashR', 'slashL', 'slashR', 'rising'], heavy: 'iai', heavyName: 'Flash Draw', text: 'Quick cuts and a dash that slices through.' },
  scimitar: { name: 'Scimitar', damage: 0.95, speed: 1.2, reach: 2.3, combo: ['slashR', 'slashL', 'spin'], heavy: 'boomerang', heavyName: 'Crescent Dance', text: 'Whirling cuts and a returning throw.' },
  dagger: { name: 'Dagger', damage: 0.55, speed: 1.8, reach: 1.9, combo: ['stab', 'slashR', 'slashL', 'stab', 'rising'], heavy: 'blink', heavyName: 'Shadow Step', text: 'Flurry of cuts; blinks behind foes.' },
  rapier: { name: 'Rapier', damage: 0.72, speed: 1.55, reach: 2.8, combo: ['stab', 'stab', 'slashR'], heavy: 'flurry', heavyName: 'Thousand Needles', text: 'Rapid thrusts and a storm of them.' },
  spear: { name: 'Spear', damage: 1.05, speed: 1.0, reach: 3.7, combo: ['stab', 'stab', 'sweepR'], heavy: 'javelin', heavyName: 'Skypiercer', polearm: true, text: 'Long reach; thrown to pierce a line.' },
  axe: { name: 'Battle Axe', damage: 1.42, speed: 0.82, reach: 2.6, combo: ['chopR', 'chopL', 'overhead'], heavy: 'boomerang', heavyName: 'Reaping Throw', polearm: true, text: 'Cleaving chops and a spinning throw.' },
  hammer: { name: 'Warhammer', damage: 1.85, speed: 0.62, reach: 2.5, combo: ['chopR', 'overhead'], heavy: 'slam', heavyName: 'Worldbreaker', polearm: true, twoHand: true, text: 'Slow, shattering blows and ground slams.' },
  cleaver: { name: 'Great Cleaver', damage: 1.35, speed: 0.85, reach: 2.2, combo: ['chopR', 'chopL', 'overhead'], heavy: 'wave', heavyName: 'Earthsplitter', text: 'Meaty chops that send waves along the ground.' },
  glaive: { name: 'Glaive', damage: 1.25, speed: 0.9, reach: 3.5, combo: ['sweepR', 'sweepL', 'stab'], heavy: 'spin', heavyName: 'Moon Wheel', polearm: true, twoHand: true, text: 'Wide arcs from a long haft.' },
};

// Blueprint profiles. u: 0 at the tang, 1 at the tip. a = front edge, b = back edge.
const tip = (u, from, w, end = 0.012) => (u < from ? w : lerp(w, end, smooth(from, 1, u)));
export const PATTERNS = {
  longsword: { name: 'Longsword', L: 1.42, a: (u) => tip(u, 0.78, 0.078 - 0.008 * u), b: (u) => tip(u, 0.78, 0.078 - 0.008 * u), t: (u) => 0.038 - 0.012 * u, c: () => 0 },
  katana: { name: 'Katana', L: 1.45, a: (u) => tip(u, 0.86, 0.056), b: (u) => tip(u, 0.9, 0.054), t: (u) => 0.044 - 0.012 * u, c: (u) => -0.17 * u * u },
  greatsword: { name: 'Greatsword', L: 1.68, a: (u) => tip(u, 0.8, 0.128 - 0.02 * u), b: (u) => tip(u, 0.8, 0.128 - 0.02 * u), t: () => 0.028, c: () => 0 },
  dagger: { name: 'Dagger', L: 0.9, a: (u) => tip(u, 0.6, 0.068 + 0.028 * Math.sin(Math.PI * Math.min(1, u * 1.25))), b: (u) => tip(u, 0.6, 0.068 + 0.028 * Math.sin(Math.PI * Math.min(1, u * 1.25))), t: () => 0.05, c: () => 0 },
  rapier: { name: 'Rapier', L: 1.55, a: (u) => tip(u, 0.88, 0.037 - 0.006 * u), b: (u) => tip(u, 0.88, 0.037 - 0.006 * u), t: (u) => 0.045 - 0.016 * u, c: () => 0 },
  scimitar: { name: 'Scimitar', L: 1.22, a: (u) => tip(u, 0.82, 0.075 + 0.055 * u, 0.02), b: (u) => tip(u, 0.75, 0.07 + 0.02 * u), t: () => 0.034, c: (u) => -0.18 * u * u },
  spear: { name: 'Spear', L: 1.55, a: (u) => (u < 0.62 ? 0.034 : tip(u, 0.8, 0.034 + 0.072 * smooth(0.62, 0.78, u))), b: (u) => (u < 0.62 ? 0.034 : tip(u, 0.8, 0.034 + 0.072 * smooth(0.62, 0.78, u))), t: (u) => 0.05 - 0.018 * u, c: () => 0 },
  axe: { name: 'Battle Axe', L: 1.15, a: (u) => 0.042 + 0.17 * smooth(0.58, 0.72, u) * (1 - 0.35 * smooth(0.94, 1, u)), b: (u) => 0.042 + 0.012 * smooth(0.58, 0.75, u), t: (u) => lerp(0.07, 0.032, smooth(0.55, 0.75, u)), c: () => 0 },
  hammer: { name: 'Warhammer', L: 1.02, a: (u) => 0.04 + 0.09 * smooth(0.6, 0.68, u), b: (u) => 0.04 + 0.09 * smooth(0.6, 0.68, u), t: (u) => lerp(0.055, 0.115, smooth(0.58, 0.68, u)), c: () => 0 },
  cleaver: { name: 'Great Cleaver', L: 1.12, a: (u) => 0.135 + 0.025 * u, b: (u) => 0.1 + 0.012 * u, t: () => 0.032, c: () => 0 },
  glaive: { name: 'Glaive', L: 1.72, a: (u) => (u < 0.56 ? 0.034 : tip(u, 0.86, 0.034 + 0.11 * smooth(0.56, 0.7, u))), b: (u) => (u < 0.56 ? 0.034 : tip(u, 0.86, 0.045)), t: (u) => lerp(0.055, 0.03, smooth(0.5, 0.7, u)), c: (u) => -0.09 * smooth(0.55, 1, u) },
};

export const TIERS = [
  { name: 'Mortal', min: 0, css: '#c9c3d6', color: 0xc9c3d6 },
  { name: 'Tempered', min: 44, css: '#7fe0a4', color: 0x6fe0a0 },
  { name: 'Heroic', min: 68, css: '#7fb4ff', color: 0x5fa0ff },
  { name: 'Mythic', min: 94, css: '#d59bff', color: 0xc06bff },
  { name: 'Godforged', min: 124, css: '#ffd76a', color: 0xffc83a },
];
export const tierOf = (score) => { let t = 0; for (let i = 0; i < TIERS.length; i++) if (score >= TIERS[i].min) t = i; return t; };

const PREFIX = {
  fire: ['Ember', 'Cinder', 'Pyre'], frost: ['Rime', 'Winter', 'Glacier'], storm: ['Tempest', 'Thunder', 'Gale'],
  void: ['Umbral', 'Night', 'Abyss'], nature: ['Thorn', 'Briar', 'Verdant'], radiant: ['Dawn', 'Sol', 'Seraph'],
  iron: ['Hearth', 'Grey'], bronze: ['Bell', 'Sun'], mithril: ['Moon', 'Silver'], orichalcum: ['Gilded', 'Spell'],
  nightiron: ['Dusk', 'Black'], dragonsteel: ['Wyrm', 'Drake'], starmetal: ['Star', 'Comet'],
};
const SUFFIX = {
  club: ['lump', 'stick'], longsword: ['brand', 'fang', 'oath'], greatsword: ['ruin', 'titan', 'fall'], katana: ['petal', 'whisper', 'mist'],
  scimitar: ['crescent', 'dancer'], dagger: ['sting', 'tooth'], rapier: ['needle', 'quill'], spear: ['piercer', 'lance'],
  axe: ['reaver', 'splitter'], hammer: ['breaker', 'maul'], cleaver: ['render', 'cleaver'], glaive: ['reach', 'wheel'],
};
export function forgeName(cls, ids, essences) {
  const key = essences?.length ? essences[0] : ids[0];
  return pick(PREFIX[key]) + pick(SUFFIX[cls]);
}
