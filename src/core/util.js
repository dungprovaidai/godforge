export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const avg = (arr) => arr.reduce((s, v) => s + v, 0) / (arr.length || 1);

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

export class Tweens {
  constructor() { this.list = []; }
  add(dur, update, opts = {}) {
    const tw = { t: -(opts.delay || 0), dur: Math.max(dur, 0.0001), update, ease: opts.ease || ease.linear, done: opts.done, tag: opts.tag, dead: false };
    this.list.push(tw);
    return tw;
  }
  wait(delay, done, tag) { return this.add(0.0001, () => {}, { delay, done, tag }); }
  kill(tag) { for (const tw of this.list) if (tw.tag === tag) tw.dead = true; }
  update(dt) {
    const cur = this.list.slice();
    for (const tw of cur) {
      if (tw.dead) continue;
      tw.t += dt;
      if (tw.t < 0) continue;
      const k = Math.min(1, tw.t / tw.dur);
      tw.update(tw.ease(k), k);
      if (k >= 1) { tw.dead = true; if (tw.done) tw.done(); }
    }
    this.list = this.list.filter((tw) => !tw.dead);
  }
}
