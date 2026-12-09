// Every sound is synthesised, so the game ships with no audio files.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.fireLevel = 0.3; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.reverb = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 1.4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const x = ir.getChannelData(ch);
      for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2);
    }
    this.reverb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.22;
    this.reverb.connect(wet); wet.connect(this.master);
    this.startAmbient();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, attack = 0.004, slide = 0, delay = 0, wet = false } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    if (wet) g.connect(this.reverb);
    o.start(t); o.stop(t + dur + 0.05);
  }

  burst(dur, { vol = 0.2, type = 'bandpass', freq = 1000, q = 1, slide = 0, delay = 0, attack = 0.005, wet = false } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    if (wet) g.connect(this.reverb);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  hammer(power = 1, hot = 0.7, perfect = false) {
    const base = 820 + (1 - hot) * 420 + Math.random() * 30;
    const ring = 0.16 + (1 - hot) * 0.55;
    [1, 2.32, 3.87, 5.4].forEach((m, i) => this.tone(base * m, ring / (1 + i * 0.5), { type: i ? 'sine' : 'triangle', vol: (0.2 / (i + 1)) * (0.6 + power * 0.4), wet: true }));
    this.burst(0.07, { vol: 0.35 * power, freq: 2600 - hot * 1600, q: 0.7 });
    this.tone(120, 0.16, { vol: 0.34 * power, slide: 0.45 });
    if (hot > 0.5) this.burst(0.22, { vol: 0.05, type: 'highpass', freq: 5200 });
    if (perfect) { this.tone(1760, 0.5, { vol: 0.09, wet: true }); this.tone(2637, 0.6, { vol: 0.07, delay: 0.04, wet: true }); }
  }
  clink(p = 1) { [1900, 3150, 4600].forEach((f, i) => this.tone(f * p, 0.18 / (i + 1), { vol: 0.09 / (i + 1), wet: true })); }
  thud(v = 0.4) { this.tone(95, 0.25, { vol: v, slide: 0.4 }); this.burst(0.12, { vol: v * 0.6, type: 'lowpass', freq: 600 }); }
  bellows() { this.burst(0.55, { vol: 0.3, type: 'lowpass', freq: 300, slide: 3.4, attack: 0.18 }); this.burst(0.5, { vol: 0.08, freq: 900, q: 2, attack: 0.15 }); }
  hiss(dur = 1.8, vol = 0.3) { this.burst(dur, { vol, type: 'highpass', freq: 2600, slide: 1.8, attack: 0.02, wet: true }); this.burst(dur * 0.7, { vol: vol * 0.5, freq: 900, q: 0.6 }); }
  bubble() { this.tone(180 + Math.random() * 320, 0.09, { vol: 0.07, slide: 2.2 }); }
  sizzle() { this.burst(0.25, { vol: 0.07, type: 'highpass', freq: 4000 }); }
  chime(base = 660, n = 4, vol = 0.12) { [1, 1.25, 1.5, 2, 2.5, 3].slice(0, n).forEach((m, i) => this.tone(base * m, 0.9, { vol, delay: i * 0.07, wet: true })); }
  swell(base = 220, dur = 2.2) { [1, 1.5, 2, 3.01].forEach((m, i) => this.tone(base * m, dur, { type: i % 2 ? 'sine' : 'triangle', vol: 0.08, attack: dur * 0.5, slide: 1.5, wet: true })); this.burst(dur, { vol: 0.08, freq: 600, slide: 6, q: 3, attack: dur * 0.7 }); }
  fanfare() { const n = [392, 523, 659, 784, 1047]; n.forEach((f, i) => { this.tone(f, 1.0, { type: 'triangle', vol: 0.13, delay: i * 0.1, wet: true }); this.tone(f * 2, 0.7, { vol: 0.05, delay: i * 0.1, wet: true }); }); this.thud(0.5); }
  ui() { this.tone(1180, 0.07, { type: 'triangle', vol: 0.06 }); }
  deny() { this.tone(200, 0.14, { type: 'square', vol: 0.05 }); this.tone(150, 0.2, { type: 'square', vol: 0.05, delay: 0.08 }); }
  whoosh(p = 1) { this.burst(0.28 / Math.sqrt(p), { vol: 0.2, freq: 500 * p, slide: 3.2, q: 1.6, attack: 0.07 }); }
  impact(p = 1) { this.thud(0.3 * p); this.burst(0.09, { vol: 0.28 * p, freq: 1800, q: 0.8 }); this.tone(640, 0.1, { type: 'triangle', vol: 0.08 * p, slide: 0.5 }); }
  element(id, v = 1) {
    if (id === 'fire') { this.burst(0.6, { vol: 0.22 * v, type: 'lowpass', freq: 1400, slide: 0.2, wet: true }); }
    else if (id === 'frost') { for (let i = 0; i < 5; i++) this.tone(2200 + Math.random() * 2600, 0.12, { vol: 0.045 * v, delay: i * 0.025, wet: true }); this.burst(0.2, { vol: 0.09 * v, type: 'highpass', freq: 6000 }); }
    else if (id === 'storm') { for (let i = 0; i < 6; i++) this.burst(0.04, { vol: 0.2 * v, freq: 1500 + Math.random() * 4000, q: 4, delay: i * 0.022 }); this.tone(90, 0.3, { type: 'sawtooth', vol: 0.12 * v, slide: 0.5 }); }
    else if (id === 'void') { this.tone(70, 0.8, { type: 'sawtooth', vol: 0.12 * v, slide: 2.4, wet: true }); this.tone(140, 0.7, { vol: 0.12 * v, slide: 0.4 }); }
    else if (id === 'nature') { this.burst(0.35, { vol: 0.14 * v, freq: 450, slide: 2.5, q: 3 }); this.tone(330, 0.4, { type: 'triangle', vol: 0.07 * v, slide: 1.6, wet: true }); }
    else if (id === 'radiant') { this.chime(880, 4, 0.06 * v); }
  }

  startAmbient() {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    this.fireGain = c.createGain(); this.fireGain.gain.value = 0.05;
    s.connect(f); f.connect(this.fireGain); this.fireGain.connect(this.master); s.start();
    // slow modal arpeggio
    const notes = [146.8, 220, 293.7, 349.2, 440, 392, 329.6, 261.6];
    let step = 0;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || document.hidden) return;
      const n = notes[(step * 3 + (step % 5 === 0 ? 1 : 0)) % notes.length];
      this.tone(n * 2, 2.4, { type: 'triangle', vol: 0.022, attack: 0.03, wet: true });
      if (step % 8 === 0) { const root = step % 16 === 0 ? 73.4 : 87.3; this.tone(root, 5.5, { vol: 0.07, attack: 1.2 }); this.tone(root * 1.5, 5.5, { vol: 0.035, attack: 1.6 }); }
      step++;
    }, 620);
    this.crackleTimer = setInterval(() => {
      if (!this.ctx || this.muted || document.hidden) return;
      if (Math.random() < 0.25 + this.fireLevel * 0.6) this.burst(0.025, { vol: 0.02 + this.fireLevel * 0.07 * Math.random(), type: 'highpass', freq: 1500 + Math.random() * 3000 });
    }, 110);
  }

  setFire(level) {
    this.fireLevel = level;
    if (this.fireGain) this.fireGain.gain.setTargetAtTime(0.03 + level * 0.14, this.ctx.currentTime, 0.2);
  }
}
