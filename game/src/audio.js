// audio.js — tiny WebAudio synth for GRAVITY FORGE: thuds, pops, booms.
// No audio files; everything is oscillators + filtered noise.
export class Synth {
  constructor() {
    this.ctx = null;
    this.lastThud = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.3, cutoff = 800) {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  thud(strength) {
    const now = performance.now();
    if (now - this.lastThud < 70) return; // rate-limit impact spam
    this.lastThud = now;
    const v = Math.min(0.35, strength / 1400);
    if (v < 0.02) return;
    this.tone(90 + Math.random() * 40, 0.12, 'triangle', v, 45);
    this.noise(0.07, v * 0.6, 500);
  }

  pop() { this.tone(520, 0.09, 'sine', 0.18, 180); }
  click() { this.tone(880, 0.05, 'square', 0.07); }
  boom() {
    this.noise(0.7, 0.55, 420);
    this.tone(120, 0.55, 'sine', 0.5, 32);
  }
  springBoing() { this.tone(240, 0.22, 'sine', 0.16, 520); }
}
