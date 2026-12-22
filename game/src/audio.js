// Tiny WebAudio synth: no audio files, everything is oscillators + noise.
// Sounds: countdown beeps, GO horn, pickup chime, boost whoosh, shell launch,
// spin-out slide, thunder crack, lap jingle and the finish fanfare.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Gentle engine hum whose pitch follows the player's speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.engineGain) this.engineGain.gain.value = 0;
  }

  engine(speedRatio, racing) {
    if (!this.ctx || !this.engineGain) return;
    const target = this.muted || !racing ? 0 : 0.016 + Math.abs(speedRatio) * 0.02;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + Math.abs(speedRatio) * 130, this.ctx.currentTime, 0.08);
  }

  tone(freq, dur, { type = 'sine', vol = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { vol = 0.14, from = 1200, to = 300, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t0);
  }

  click() { this.tone(660, 0.07, { type: 'triangle', vol: 0.1 }); }
  countBeep(final) {
    if (final) { this.tone(880, 0.42, { type: 'square', vol: 0.12 }); this.tone(1320, 0.42, { type: 'triangle', vol: 0.1 }); }
    else this.tone(440, 0.16, { type: 'square', vol: 0.1 });
  }
  pickup() { this.tone(880, 0.1, { type: 'triangle' }); this.tone(1318, 0.16, { type: 'triangle', delay: 0.07 }); }
  boost() { this.noise(0.5, { vol: 0.16, from: 500, to: 2400 }); this.tone(220, 0.45, { type: 'sawtooth', vol: 0.05, slideTo: 660 }); }
  shieldUp() { this.tone(520, 0.25, { type: 'sine', slideTo: 1040, vol: 0.12 }); }
  drop() { this.tone(500, 0.14, { type: 'triangle', slideTo: 240 }); }
  launch() { this.noise(0.35, { vol: 0.12, from: 900, to: 2600 }); }
  hit() { this.noise(0.3, { vol: 0.2, from: 700, to: 120 }); this.tone(180, 0.3, { type: 'square', vol: 0.1, slideTo: 70 }); }
  spin() { this.tone(900, 0.55, { type: 'triangle', vol: 0.12, slideTo: 160 }); }
  thunder() { this.noise(0.55, { vol: 0.22, from: 3000, to: 90 }); this.tone(90, 0.5, { type: 'sawtooth', vol: 0.12, slideTo: 45 }); }
  starJingle() { [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', delay: i * 0.07 })); }
  lap() { this.tone(784, 0.12, { type: 'triangle' }); this.tone(1046, 0.2, { type: 'triangle', delay: 0.1 }); }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.15, delay: i * 0.14 }));
  }
}
