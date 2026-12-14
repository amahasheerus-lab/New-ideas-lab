/**
 * Sound and vibration. Every sound is synthesised with WebAudio: no sample
 * files, nothing fetched. Randomness here is cosmetic and uses the effects'
 * generator, never the simulation's.
 *
 * `SoundEngine` builds the voices on any BaseAudioContext, so the same graph can
 * be rendered offline (OfflineAudioContext) to measure its peak level. Every
 * voice goes through one master bus: a compressor that glues stacked blasts
 * together, a limiter, and a soft clipper whose ceiling sits below -1 dBFS.
 */
import type {Rng} from '../sim/rng.ts';

/** Highest level the soft clipper lets out: 0.85 is -1.4 dBFS. */
export const CEILING = 0.85;

/** World x of the site's middle and the distance that pans fully to one side (presentation only). */
const PAN_MID = 200, PAN_SPAN = 260;

export class SoundEngine {
  readonly ctx: BaseAudioContext;
  /** Everything plays into this node. */
  readonly bus: GainNode;
  private readonly white: AudioBuffer;
  private readonly brown: AudioBuffer;
  private readonly rng: Rng;
  /** The collapse rumble: a looping low noise whose level and brightness follow how much is moving. */
  private rumbleSrc: AudioBufferSourceNode | null = null;
  private rumbleGain: GainNode | null = null;
  private rumbleLp: BiquadFilterNode | null = null;
  /** When the last thud started (context seconds), for spacing them out. */
  private lastThud = -1;
  private thudsInWindow = 0;

  constructor(ctx: BaseAudioContext, rng: Rng) {
    this.ctx = ctx;
    this.rng = rng;
    const sr = ctx.sampleRate;
    // Noise sources: 2 s white, 3 s brown (integrated white, for low rumble and boom tails).
    this.white = ctx.createBuffer(1, Math.round(sr * 2), sr);
    const w = this.white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = rng.next() * 2 - 1;
    this.brown = ctx.createBuffer(1, Math.round(sr * 3), sr);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < b.length; i++) {
      last = (last + 0.02 * (rng.next() * 2 - 1)) / 1.02;
      b[i] = last * 3.5;
    }
    // Master bus: glue compressor, make-up gain, limiter, soft clipper.
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.8;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20;
    glue.knee.value = 10;
    glue.ratio.value = 4;
    glue.attack.value = 0.004;
    glue.release.value = 0.25;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.6;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -6;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.12;
    // The limiter's attack lets a few milliseconds through; the clipper catches them smoothly (tanh), never above CEILING.
    const clip = ctx.createWaveShaper();
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = CEILING * Math.tanh((x * 1.25) / CEILING);
    }
    clip.curve = curve;
    clip.oversample = 'none';
    this.bus.connect(glue).connect(makeup).connect(limit).connect(clip).connect(ctx.destination);
  }

  private r(): number {
    return this.rng.next();
  }

  /** 1 +- `amount`, for small variations. */
  private vary(amount: number): number {
    return 1 + (this.r() * 2 - 1) * amount;
  }

  /** A panner for world x, feeding the bus. */
  private out(x: number | undefined, gain = 1): AudioNode {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = gain;
    if (x === undefined || typeof ctx.createStereoPanner !== 'function') {
      g.connect(this.bus);
      return g;
    }
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.7, Math.min(0.7, (x - PAN_MID) / PAN_SPAN));
    g.connect(p).connect(this.bus);
    return g;
  }

  /** A noise burst: source -> filter -> envelope (attack, then exponential decay) -> `dest`. */
  private noise(dest: AudioNode, t: number, o: {buf?: 'white' | 'brown'; type: BiquadFilterType; f0: number; f1?: number; q?: number; peak: number; attack?: number; decay: number; sweep?: number}): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const buf = o.buf === 'brown' ? this.brown : this.white;
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = o.type;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(o.f1, t + (o.sweep ?? o.decay));
    if (o.q !== undefined) f.Q.value = o.q;
    const g = ctx.createGain();
    const a = o.attack ?? 0.002;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
    src.connect(f).connect(g).connect(dest);
    const len = a + o.decay + 0.02;
    src.start(t, this.r() * Math.max(0, buf.duration - len - 0.05));
    src.stop(t + len);
  }

  /** A pitched body: an oscillator gliding from f0 to f1 with a decaying envelope. */
  private tone(dest: AudioNode, t: number, o: {type?: OscillatorType; f0: number; f1: number; glide: number; peak: number; attack?: number; decay: number}): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.glide);
    const g = ctx.createGain();
    const a = o.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + a + o.decay + 0.02);
  }

  /**
   * A charge fires: a sharp crack, a mid body and a low boom with a long tail.
   * `first` is the opening blast (bigger); `kick` is a Kicker (a heavier shove, less crack).
   */
  blast(x: number, first: boolean, kick: boolean, t = this.ctx.currentTime): void {
    const out = this.out(x, first ? 1 : 0.75);
    const v = this.vary(0.08);
    // crack: very short bright noise and a click
    this.noise(out, t, {type: 'highpass', f0: 2200 * v, q: 0.7, peak: kick ? 0.45 : 0.7, attack: 0.001, decay: 0.07});
    this.tone(out, t, {type: 'triangle', f0: 1400 * v, f1: 300, glide: 0.03, peak: 0.25, attack: 0.001, decay: 0.04});
    // body: band of noise sweeping down
    this.noise(out, t + 0.004, {type: 'bandpass', f0: 900 * v, f1: 160, q: 0.9, peak: 0.8, attack: 0.006, decay: 0.45, sweep: 0.35});
    // boom: a falling sine and a brown-noise tail through a closing low-pass
    this.tone(out, t + 0.006, {f0: 78 * v, f1: 30, glide: 0.7, peak: first ? 0.95 : 0.75, attack: 0.008, decay: 1.1});
    this.noise(out, t + 0.01, {buf: 'brown', type: 'lowpass', f0: 420, f1: 55, q: 0.5, peak: first ? 0.9 : 0.65, attack: 0.02, decay: first ? 2.4 : 1.6, sweep: 1.8});
  }

  /** A piece splits: a dry structural crack (a few quick snaps) and a short crunch. `big` is a column or slab rather than rubble. */
  crack(x: number, big: boolean, t = this.ctx.currentTime): void {
    const out = this.out(x, big ? 0.7 : 0.45);
    const snaps = 2 + Math.floor(this.r() * 3);
    let at = t;
    for (let k = 0; k < snaps; k++) {
      this.noise(out, at, {type: 'bandpass', f0: (1600 + this.r() * 2200), q: 4 + this.r() * 4, peak: 0.55 * this.vary(0.25), attack: 0.0008, decay: 0.025 + this.r() * 0.03});
      at += 0.008 + this.r() * 0.03;
    }
    this.noise(out, t + 0.01, {type: 'bandpass', f0: 380 * this.vary(0.3), f1: 180, q: 1.2, peak: big ? 0.6 : 0.35, attack: 0.003, decay: 0.22});
  }

  /**
   * Something heavy lands or strikes: a low thud whose loudness follows the
   * impact speed (0..1) and whose pitch and length follow the piece's size (0..1).
   */
  thud(x: number, speed: number, size: number, t = this.ctx.currentTime): void {
    // At most 6 thuds in any 0.12 s: a pile-up reads as one big hit, not a buzz.
    if (t - this.lastThud > 0.12) this.thudsInWindow = 0;
    if (this.thudsInWindow >= 6) return;
    this.thudsInWindow++;
    this.lastThud = t;
    const s = Math.max(0, Math.min(1, speed)), z = Math.max(0, Math.min(1, size));
    const loud = 0.12 + 0.75 * s * (0.35 + 0.65 * z);
    const out = this.out(x, loud);
    const v = this.vary(0.12);
    this.tone(out, t, {f0: (140 - 80 * z) * v, f1: (55 - 22 * z) * v, glide: 0.12 + 0.2 * z, peak: 0.9, attack: 0.003, decay: 0.12 + 0.35 * z});
    this.noise(out, t, {type: 'lowpass', f0: (900 - 500 * z) * v, f1: 120, q: 0.8, peak: 0.7, attack: 0.002, decay: 0.08 + 0.25 * z, sweep: 0.2});
    // grit on top for the harder hits
    if (s > 0.4) this.noise(out, t, {type: 'bandpass', f0: 1200 * v, q: 1.5, peak: 0.25 * s, attack: 0.001, decay: 0.05});
  }

  /** Glass from a facade breaking: a burst of bright pings spread over a moment, and a hiss. */
  glass(x: number, t = this.ctx.currentTime): void {
    const out = this.out(x, 0.32);
    this.noise(out, t, {type: 'highpass', f0: 4500, q: 0.7, peak: 0.5, attack: 0.001, decay: 0.18});
    const n = 6 + Math.floor(this.r() * 5);
    for (let k = 0; k < n; k++) {
      const at = t + Math.pow(this.r(), 1.6) * 0.45;
      const f = 2600 + this.r() * 4200;
      this.tone(out, at, {type: 'sine', f0: f, f1: f * 0.97, glide: 0.1, peak: 0.12 + this.r() * 0.18, attack: 0.001, decay: 0.05 + this.r() * 0.12});
    }
  }

  /** Debris settling at the end: a patter of small stones that thins out. */
  settle(x: number, t = this.ctx.currentTime): void {
    const out = this.out(x, 0.4);
    const n = 14 + Math.floor(this.r() * 8);
    for (let k = 0; k < n; k++) {
      const at = t + Math.pow(this.r(), 1.8) * 1.6;
      const late = (at - t) / 1.6;
      this.noise(out, at, {type: 'bandpass', f0: 700 + this.r() * 2600, q: 3 + this.r() * 3, peak: (0.25 + this.r() * 0.35) * (1 - 0.6 * late), attack: 0.001, decay: 0.02 + this.r() * 0.05});
    }
    this.noise(out, t, {buf: 'brown', type: 'lowpass', f0: 260, f1: 70, q: 0.5, peak: 0.35, attack: 0.05, decay: 1.4});
  }

  /** Sets the collapse rumble: `level` 0..1 is how much is moving. It starts on demand and fades out by itself at 0. */
  rumble(level: number, t = this.ctx.currentTime): void {
    const ctx = this.ctx, l = Math.max(0, Math.min(1, level));
    if (!this.rumbleSrc) {
      if (l < 0.02) return;
      const src = ctx.createBufferSource();
      src.buffer = this.brown;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 90;
      lp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(lp).connect(g).connect(this.bus);
      src.start(t, this.r() * 2);
      this.rumbleSrc = src;
      this.rumbleGain = g;
      this.rumbleLp = lp;
    }
    // Smoothed: about a tenth of a second to follow the motion.
    this.rumbleGain!.gain.setTargetAtTime(0.0001 + 1.1 * Math.pow(l, 0.8), t, 0.09);
    this.rumbleLp!.frequency.setTargetAtTime(70 + 260 * l, t, 0.12);
  }

  /** Stops the rumble (a new round, or the sound switched off). */
  stopRumble(t = this.ctx.currentTime): void {
    if (!this.rumbleSrc) return;
    this.rumbleGain!.gain.setTargetAtTime(0.0001, t, 0.15);
    this.rumbleSrc.stop(t + 1);
    this.rumbleSrc = null;
    this.rumbleGain = null;
    this.rumbleLp = null;
  }
}

/** One call to a SoundEngine voice, with when it happened (performance.now() ms); the measurement script replays them offline. */
export interface SoundCall {
  ms: number;
  voice: 'blast' | 'crack' | 'thud' | 'glass' | 'settle' | 'rumble' | 'stopRumble';
  args: number[] | [number, boolean, boolean] | [number, boolean];
}

export class Sfx {
  enabled = true;
  private ac: AudioContext | null = null;
  private engine: SoundEngine | null = null;
  /** Measurement only: when set, every voice played is also reported here. */
  record: ((c: SoundCall) => void) | null = null;

  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  /** Creates or resumes the audio context; call from a user gesture (L354-361). */
  audio(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ac) {
        const Ctor = window.AudioContext ?? (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
        this.ac = new Ctor();
        this.engine = new SoundEngine(this.ac, this.rng);
      }
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
    } catch {
      this.ac = null;
      this.engine = null;
    }
    return this.ac;
  }

  /** Holds or releases the audio clock, so sounds already playing stop while the game is paused. */
  setPaused(paused: boolean): void {
    if (!this.ac) return;
    (paused ? this.ac.suspend() : this.ac.resume()).catch(() => {});
  }

  /** The engine of the running context, or null: playing a sound never creates one (only a gesture does, through audio()). */
  private live(voice: SoundCall['voice'], args: SoundCall['args']): SoundEngine | null {
    if (!this.enabled || !this.engine) return null;
    this.record?.({ms: performance.now(), voice, args});
    return this.engine;
  }

  blast(x: number, first: boolean, kick: boolean): void {
    this.live('blast', [x, first, kick])?.blast(x, first, kick);
  }

  crack(x: number, big: boolean): void {
    this.live('crack', [x, big])?.crack(x, big);
  }

  thud(x: number, speed: number, size: number): void {
    this.live('thud', [x, speed, size])?.thud(x, speed, size);
  }

  glass(x: number): void {
    this.live('glass', [x])?.glass(x);
  }

  settle(x: number): void {
    this.live('settle', [x])?.settle(x);
  }

  rumble(level: number): void {
    this.live('rumble', [level])?.rumble(level);
  }

  stopRumble(): void {
    this.engine?.stopRumble();
    this.record?.({ms: performance.now(), voice: 'stopRumble', args: []});
  }

  /** Vibration in milliseconds (L379). Safari on iOS does not implement it. */
  vibrate(ms: number): void {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // not supported
    }
  }
}
