/**
 * Prozedurale Sounds über die Web Audio API – keine Audiodateien nötig.
 */
export type Sfx = 'place' | 'remove' | 'rotate' | 'error' | 'select' | 'toggle' | 'click' | 'start' | 'stop';

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private rollGain!: GainNode;
  private rollFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private vol = 0.8;
  private lastImpact = 0;

  constructor() {
    const unlock = () => {
      this.ensure();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  get volume(): number {
    return this.vol;
  }

  setVolume(v: number): void {
    this.vol = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(this.vol * 0.9, this.ctx.currentTime, 0.02);
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.vol * 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    // Rauschpuffer (für Rollen, Klicks, Booster)
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      // leicht rosa gefärbtes Rauschen
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
      d[i] = b * 6 + (Math.random() * 2 - 1) * 0.15;
    }

    // Dauerhafter Roll-Kanal
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 300;
    this.rollFilter.Q.value = 0.9;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    // Leichtes Rumpeln über einen LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 23;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.25;
    const am = ctx.createGain();
    am.gain.value = 0.75;
    lfo.connect(lfoGain).connect(am.gain);
    src.connect(this.rollFilter).connect(lp).connect(am).connect(this.rollGain).connect(this.master);
    src.start();
    lfo.start();
    return ctx;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(freq: number, dur: number, peak: number, type: OscillatorType = 'sine', endFreq?: number, delay = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = this.now() + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    this.env(g, t, peak, 0.005, dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(freq: number, q: number, dur: number, peak: number, type: BiquadFilterType = 'bandpass', endFreq?: number, delay = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = this.now() + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.003, dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  sfx(name: Sfx): void {
    switch (name) {
      case 'place':
        this.tone(660, 0.09, 0.25, 'sine', 330);
        this.burst(3200, 2, 0.03, 0.35);
        break;
      case 'remove':
        this.tone(420, 0.12, 0.2, 'triangle', 160);
        break;
      case 'rotate':
        this.burst(2400, 4, 0.04, 0.3);
        this.tone(980, 0.04, 0.08);
        break;
      case 'select':
        this.tone(1320, 0.05, 0.1);
        break;
      case 'toggle':
        this.burst(1800, 6, 0.05, 0.4);
        this.tone(740, 0.06, 0.12, 'square', 520);
        break;
      case 'error':
        this.tone(220, 0.09, 0.18, 'square');
        this.tone(180, 0.12, 0.18, 'square', undefined, 0.1);
        break;
      case 'click':
        this.burst(4000, 3, 0.02, 0.25);
        break;
      case 'start':
        this.tone(523, 0.08, 0.15, 'triangle', undefined, 0);
        this.tone(784, 0.12, 0.15, 'triangle', undefined, 0.07);
        break;
      case 'stop':
        this.tone(600, 0.1, 0.15, 'triangle', 380);
        break;
    }
  }

  /** Glocke/Xylophon: inharmonische Teiltöne mit schnellem Abklingen. */
  bell(note: number, volume: number): void {
    const f = PENTA[((note % PENTA.length) + PENTA.length) % PENTA.length];
    const v = 0.12 + 0.3 * Math.min(1, volume);
    this.tone(f, 1.3, v, 'sine');
    this.tone(f * 2.76, 0.5, v * 0.35, 'sine');
    this.tone(f * 5.4, 0.18, v * 0.2, 'sine');
    this.burst(f * 4, 8, 0.02, v * 0.6);
  }

  boost(volume = 1): void {
    this.burst(400, 1.5, 0.35, 0.35 * volume, 'bandpass', 3800);
    this.tone(220, 0.3, 0.12 * volume, 'sawtooth', 880);
  }

  teleport(): void {
    this.tone(300, 0.35, 0.2, 'sine', 1800);
    this.tone(1200, 0.25, 0.08, 'triangle', 2400, 0.08);
    this.burst(6000, 2, 0.3, 0.15, 'highpass');
  }

  bounce(volume = 1): void {
    this.tone(160, 0.28, 0.35 * volume, 'sine', 520);
  }

  impact(volume: number): void {
    const t = performance.now();
    if (t - this.lastImpact < 35) return;
    this.lastImpact = t;
    this.burst(1400 + Math.random() * 800, 3, 0.04, 0.5 * volume);
    this.tone(900 + Math.random() * 300, 0.04, 0.12 * volume);
  }

  crystal(): void {
    this.tone(1568, 0.15, 0.2, 'sine');
    this.tone(2093, 0.25, 0.18, 'sine', undefined, 0.07);
    this.tone(3136, 0.3, 0.08, 'sine', undefined, 0.12);
  }

  goal(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.5, 0.18, 'triangle', undefined, i * 0.08));
    this.burst(5000, 1, 0.6, 0.1, 'highpass', undefined, 0.3);
  }

  fail(): void {
    [392, 330, 262].forEach((f, i) => this.tone(f, 0.25, 0.15, 'triangle', undefined, i * 0.12));
  }

  win(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.9, 0.12, 'triangle', undefined, i * 0.11);
      this.tone(f * 2, 0.6, 0.05, 'sine', undefined, i * 0.11);
    });
  }

  star(i: number): void {
    this.tone(880 * Math.pow(1.26, i), 0.35, 0.18, 'triangle');
  }

  /** Rollgeräusch: Lautstärke und Klangfarbe folgen der Geschwindigkeit. */
  setRolling(speed: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, speed / 7);
    this.rollGain.gain.setTargetAtTime(speed > 0.05 ? 0.05 + s * 0.4 : 0, t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(180 + s * 1400, t, 0.05);
  }
}
