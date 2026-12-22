import { save } from './save.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);

// Original waltz in D written for this game. Each bar: [beat, note, length].
const TUNE = [[[0, 78, 2], [2, 76, 1]], [[0, 73, 2], [2, 69, 1]], [[0, 71, 1], [1, 74, 1], [2, 79, 1]], [[0, 76, 3]], [[0, 74, 1], [1, 78, 1], [2, 83, 1]], [[0, 81, 1.5], [1.5, 79, 0.5], [2, 74, 1]], [[0, 76, 1], [1, 79, 1], [2, 78, 1]], [[0, 76, 2], [2, 73, 1]],
  [[0, 78, 1], [1, 81, 2]], [[0, 81, 1], [1, 78, 1], [2, 73, 1]], [[0, 79, 1], [1, 78, 1], [2, 74, 1]], [[0, 82, 1], [1, 79, 1], [2, 74, 1]], [[0, 81, 2], [2, 78, 1]], [[0, 74, 1], [1, 76, 1], [2, 78, 1]], [[0, 79, 1], [1, 76, 1], [2, 73, 1]], [[0, 74, 3]]];
const CHORDS = [[50, 62, 66, 69], [54, 61, 66, 69], [55, 62, 67, 71], [57, 61, 64, 69], [47, 62, 66, 71], [55, 62, 67, 71], [52, 64, 67, 71], [57, 61, 64, 67], [50, 62, 66, 69], [54, 61, 66, 69], [55, 62, 67, 71], [55, 62, 67, 70], [57, 62, 66, 69], [47, 62, 66, 71], [57, 64, 67, 73], [50, 62, 66, 69]];
const BEAT = 60 / 126;

export class Audio {
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.held) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C()), out = c.createDynamicsCompressor(); out.connect(c.destination);
    this.music = c.createGain(); this.sfx = c.createGain(); this.music.connect(out); this.sfx.connect(out);
    // Short synthetic reverb for warmth
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.music);
    this.layers = {}; for (const n of ['bells', 'piano', 'bass', 'strings', 'shaker']) { const g = c.createGain(); g.gain.value = 0; g.connect(this.music); g.connect(this.verb); this.layers[n] = g; }
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    const loop = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(this.sfx); s.start(); return { b, g }; };
    this.skate = loop('bandpass', 2600, 1.1); this.scrape = loop('highpass', 4200, 0.7); this.windN = loop('lowpass', 420, 1.5); this.chat = loop('bandpass', 520, 5);
    this.step = 0; this.next = c.currentTime + 0.1; this.progress = 0; this.volumes(); this.setProgress(0); this.timer = setInterval(() => this.schedule(), 50);
  }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(save.settings.music * 0.55, t, 0.05); this.sfx.gain.setTargetAtTime(save.settings.sfx, t, 0.05); }
  hold(on) { this.held = on; if (!this.ctx) return; on ? this.ctx.suspend() : this.ctx.resume(); }
  setProgress(p) { this.progress = p; if (!this.ctx) return; const t = this.ctx.currentTime, on = (n, v) => this.layers[n].gain.setTargetAtTime(v, t, 1.2); on('bells', 0.5); on('piano', p > 0.12 ? 0.55 : 0.18); on('bass', p > 0.3 ? 0.6 : 0); on('strings', p > 0.5 ? 0.5 : 0); on('shaker', p > 0.72 ? 0.5 : 0); }

  tone(f, t, len, o = {}) {
    const c = this.ctx, s = c.createOscillator(), g = c.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + (o.a ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let n = s; if (o.lp) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = o.lp; s.connect(b); n = b; } n.connect(g); g.connect(o.out || this.sfx); s.start(t); s.stop(t + len + 0.05);
  }
  hiss(t, len, f, v, type = 'bandpass', out = this.sfx, to) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len); }
  schedule() {
    const c = this.ctx; if (c.state !== 'running') return; if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.25) {
      const bar = Math.floor(this.step / 3) % 16, beat = this.step % 3, t = this.next, ch = CHORDS[bar], L = this.layers;
      for (const [b, n, l] of TUNE[bar]) if (Math.floor(b) === beat) { const at = t + (b % 1) * BEAT; this.tone(hz(n + 12), at, 1.5, { v: 0.13, out: L.bells }); this.tone(hz(n + 12) * 2.76, at, 0.5, { v: 0.035, out: L.bells }); this.tone(hz(n), at, l * BEAT * 1.4, { type: 'triangle', v: 0.09, lp: 2200, out: L.piano }); }
      if (beat) for (const n of ch.slice(1)) this.tone(hz(n), t, 0.5, { type: 'triangle', v: 0.05, lp: 1500, out: L.piano });
      if (!beat) { this.tone(hz(ch[0] - 12), t, BEAT * 2.4, { type: 'triangle', v: 0.26, a: 0.02, lp: 500, out: L.bass }); for (const n of ch.slice(1)) for (const e of [-4, 4]) this.tone(hz(n) * 2 ** (e / 1200), t, BEAT * 3.4, { type: 'sawtooth', v: 0.022, a: 0.35, lp: 1300, out: L.strings }); }
      this.hiss(t, 0.09, 8200, beat ? 0.05 : 0.1, 'bandpass', L.shaker); this.hiss(t + BEAT / 2, 0.06, 9000, 0.035, 'bandpass', L.shaker);
      this.step++; this.next += BEAT;
    }
  }
  ambient(speed, drift, ground, wind, crowd) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = Math.min(1, speed / 14), set = (p, v) => p.setTargetAtTime(v, t, 0.07);
    set(this.skate.g.gain, ground ? k * 0.11 : 0); set(this.skate.b.frequency, 1500 + k * 2200 + drift * 160); set(this.scrape.g.gain, ground ? Math.min(0.16, drift * 0.035) : 0);
    set(this.windN.g.gain, 0.05 + wind * 0.22 + k * 0.05); set(this.windN.b.frequency, 320 + wind * 500 + k * 200);
    const w = performance.now() / 1000; set(this.chat.g.gain, crowd * 0.09 * (0.4 + 0.6 * Math.abs(Math.sin(w * 5.3) * Math.sin(w * 3.1 + 1)))); set(this.chat.b.frequency, 420 + 260 * Math.sin(w * 7.7) * Math.sin(w * 2.3));
  }
  silence() { if (this.ctx) for (const l of [this.skate, this.scrape, this.chat]) l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
  play(name, o) {
    if (!this.ctx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime, T = (f, d, l, x) => this.tone(f, t + d, l, x);
    ({
      pickup: () => { const b = o === 'gold' ? 1.335 : 1; [880, 1175, 1480].forEach((f, i) => T(f * b, i * 0.06, 0.45, { v: 0.13 })); },
      deliver: () => { T(392, 0, 2.4, { v: 0.26 }); T(784, 0, 1.8, { v: 0.12 }); T(1081, 0, 1.2, { v: 0.09 }); T(2130, 0, 0.5, { v: 0.05 }); },
      jump: () => { this.hiss(t, 0.18, 1200, 0.2, 'bandpass', this.sfx, 3800); T(260, 0, 0.18, { to: 520, v: 0.07 }); }, land: () => { this.hiss(t, 0.16, 900, 0.3); T(120, 0, 0.14, { to: 60, v: 0.2 }); },
      spin: () => this.hiss(t, 0.28, 700, 0.18, 'bandpass', this.sfx, 2600), trick: () => [659, 880, 1109].forEach((f, i) => T(f, i * 0.07, 0.3, { type: 'triangle', v: 0.13 })),
      fall: () => { this.hiss(t, 0.9, 2600, 0.22, 'bandpass', this.sfx, 700); T(520, 0, 0.7, { type: 'triangle', to: 170, v: 0.14 }); }, hit: () => { this.hiss(t, 0.25, 500, 0.5, 'lowpass'); T(170, 0, 0.25, { to: 70, v: 0.3 }); }, thud: () => { this.hiss(t, 0.22, 380, 0.4, 'lowpass'); T(110, 0, 0.16, { to: 55, v: 0.22 }); }, bump: () => T(190, 0, 0.12, { to: 120, v: 0.14 }),
      cocoa: () => [523, 659, 784].forEach((f, i) => T(f, i * 0.09, 0.5, { type: 'triangle', v: 0.13 })), candy: () => [784, 988, 1175, 1568].forEach((f, i) => T(f, i * 0.05, 0.3, { type: 'triangle', v: 0.1 })),
      full: () => [587, 740, 880, 1175].forEach((f, i) => T(f, i * 0.08, 0.8, { v: 0.12 })), boost: () => { this.hiss(t, 1, 500, 0.35, 'bandpass', this.sfx, 4200); T(300, 0, 0.7, { type: 'triangle', to: 1200, v: 0.1 }); },
      bark: () => [0, 0.17].forEach(d => { T(520, d, 0.11, { type: 'sawtooth', to: 230, v: 0.13 * (o ?? 1), lp: 1500 }); this.hiss(t + d, 0.08, 1100, 0.09 * (o ?? 1)); }), santa: () => { for (let i = 0; i < 26; i++) { this.hiss(t + i * 0.2, 0.09, 7600, 0.12 * Math.sin((i / 26) * Math.PI)); T(2637, i * 0.2, 0.12, { v: 0.022 }); } },
      gust: () => this.hiss(t, 2.6, 300, 0.3, 'bandpass', this.sfx, 1000), tick: () => T(988, 0, 0.09, { type: 'triangle', v: 0.12 }), firework: () => { this.hiss(t, 0.9, 700, 0.35, 'lowpass', this.sfx, 90); for (let i = 0; i < 8; i++) this.hiss(t + 0.25 + Math.random() * 0.7, 0.04, 6000, 0.09); },
      win: () => { [587, 740, 880, 1175, 1480].forEach((f, i) => T(f, i * 0.13, 1.6, { v: 0.15 })); T(294, 0, 3, { v: 0.25 }); }, lose: () => [587, 523, 440, 392].forEach((f, i) => T(f, i * 0.22, 0.7, { type: 'triangle', v: 0.13 })), click: () => T(1175, 0, 0.08, { type: 'triangle', v: 0.08 }),
    })[name]?.();
  }
}
