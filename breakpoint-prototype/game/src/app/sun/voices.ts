/**
 * Sound for the "Let the sun in" design (the owner's design, version 1797371882-65e8, 2026-12-15).
 *
 * Two sources, one output. The destruction (blasts, cracks, thuds, glass, the rumble, the bakery's
 * crash and alarm) is the game's own sound engine, unchanged: the owner heard it in the P05 session
 * and found it better, apart from glass, whose voice is still the owner's choice on the sound check
 * page. Everything else comes from the design's own synthesised voices, ported here as written:
 * the button's beeps, the blast doors, the cable, a tap, the stars, the sun's chord, the groans.
 * They play into the game's master bus, so one compressor and one ceiling hold both.
 */
import type {Sfx} from '../sfx.ts';

/**
 * Level of the design's voices into the game's bus. In the design they ran through a gain of 0.8,
 * a compressor, a gain of 0.5 and a tanh shaper with a slope of 1.08 at rest: 0.43 below the
 * compressor's threshold. The game's bus has a gain of 0.8, make-up of 1.6 and a clipper with a
 * slope of 1.25: 1.6. 0.43 / 1.6 = 0.27 keeps a quiet voice as loud as it was in the design.
 * Computed from the two chains, not measured by ear.
 */
export const DESIGN_LEVEL = 0.27;

export type Voice = 'touch' | 'clack' | 'off' | 'wire' | 'doors' | 'beep' | 'full' | 'fizz' | 'thud' | 'pluck' | 'star' | 'miss' | 'sun' | 'held' | 'wipe' | 'next' | 'groan';

export class SunSound {
  private readonly sfx: Sfx;
  private c: AudioContext | null = null;
  private out: GainNode | null = null;
  private nb: AudioBuffer | null = null;
  /** The bus the output feeds; when the game's engine is rebuilt the output is too. */
  private bus: AudioNode | null = null;

  constructor(sfx: Sfx) {
    this.sfx = sfx;
  }

  get on(): boolean {
    return this.sfx.enabled;
  }

  /** Unlocks audio (call inside a touch) and builds the design's output on the game's bus. */
  wake(): void {
    const c = this.sfx.audio();
    const bus = this.sfx.bus;
    if (!c || !bus) return;
    if (this.c !== c || this.bus !== bus) {
      this.c = c;
      this.bus = bus;
      this.out = c.createGain();
      this.out.gain.value = DESIGN_LEVEL;
      this.out.connect(bus);
      // The design's noise: 2 s from its own generator (16807, seed 1).
      const n = c.sampleRate * 2, b = (this.nb = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0);
      let s = 1;
      for (let i = 0; i < n; i++) {
        s = (s * 16807) % 2147483647;
        d[i] = s / 1073741824 - 1;
      }
    }
  }

  private get ok(): boolean {
    return this.sfx.enabled && !!this.c && !!this.out && this.c.state !== 'closed';
  }

  /** One of the design's voices; `v` is its argument (strength, fill, index). Sound is never load-bearing. */
  play(k: Voice, v?: number): void {
    if (!this.ok) return;
    try {
      this.voice(k, v === undefined ? 1 : v);
    } catch {
      // never stops the game
    }
  }

  // ---------- the game's destruction sounds ----------
  blast(x: number, first: boolean, kick: boolean): void {
    this.sfx.blast(x, first, kick);
  }
  crack(x: number, big: boolean): void {
    this.sfx.crack(x, big);
  }
  thud(x: number, speed: number, size: number): void {
    this.sfx.thud(x, speed, size);
  }
  glass(x: number): void {
    this.sfx.glass(x);
  }
  /** The design measured a rumble here; the game's own rumble follows its motion watch instead, so only the stop is used. */
  roar(v: number): void {
    if (v === 0) this.sfx.stopRumble();
  }
  slow(on: boolean): void {
    this.sfx.slow(on);
  }
  set(on: boolean): void {
    if (!on) this.sfx.stopRumble();
    this.sfx.enabled = on;
    if (on) this.wake();
  }
  close(): void {
    this.sfx.stopRumble();
  }

  // ---------- the design's voices, as written ----------
  private tone(f0: number, f1: number, dur: number, peak: number, type?: OscillatorType, at?: number, glide?: number): void {
    const c = this.c!, t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + (glide || dur));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(type: BiquadFilterType, f0: number, f1: number, q: number, dur: number, peak: number, at?: number, att?: number): void {
    const c = this.c!, t = c.currentTime + (at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (att || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t, Math.random() * 1.4);
    s.stop(t + dur + 0.03);
  }

  private voice(k: Voice, p: number): void {
    switch (k) {
      case 'touch':
        return this.tone(520, 430, 0.05, 0.1, 'triangle');
      case 'clack':
        this.noise('bandpass', 2600, 900, 2.4, 0.07, 0.5);
        this.tone(210, 92, 0.13, 0.5, 'triangle');
        return this.tone(1480, 1180, 0.05, 0.09, 'square', 0.004);
      case 'off':
        return this.tone(340, 190, 0.11, 0.22, 'triangle');
      case 'wire':
        return this.noise('bandpass', 700, 4200, 5, 0.26, 0.1);
      case 'doors':
        this.noise('lowpass', 1500, 240, 1, 0.1, 0.5);
        this.tone(132, 64, 0.16, 0.55, 'triangle');
        this.tone(880, 1320, 0.12, 0.08, 'triangle', 0.09);
        return this.tone(1320, 1320, 0.2, 0.08, 'triangle', 0.17);
      case 'beep': {
        const f = 560 * Math.pow(2, p * 1.15);
        this.tone(f, f * 1.01, 0.075, 0.17, 'square');
        return this.tone(f / 2, f / 2, 0.09, 0.13, 'triangle');
      }
      case 'full':
        this.tone(1244, 1244, 0.16, 0.2, 'square');
        return this.tone(1865, 1865, 0.22, 0.1, 'triangle', 0.02);
      case 'fizz':
        this.noise('bandpass', 3800, 500, 3, 0.28, 0.12);
        return this.tone(420, 150, 0.24, 0.12, 'triangle');
      case 'thud':
        this.noise('lowpass', 620 + 700 * p, 70, 0.9, 0.24 + 0.34 * p, 0.16 + 0.5 * p);
        return this.tone(92, 34, 0.22 + 0.26 * p, 0.22 + 0.5 * p, 'sine');
      case 'pluck': {
        const sc = [0, 2, 4, 7, 9], f = 261.6 * Math.pow(2, (sc[p % 5] + 12 * Math.floor(p / 5)) / 12);
        this.tone(f, f, 0.34, 0.17, 'triangle');
        return this.tone(f * 2, f * 2, 0.18, 0.06, 'sine');
      }
      case 'star': {
        const f = [523.3, 659.3, 784][p], g = [1046.5, 1318.5, 1568][p];
        this.noise('bandpass', 1800, 600, 1.6, 0.09, 0.4);
        this.tone(110, 58, 0.2, 0.5, 'sine');
        for (const [a, b] of [[f, 0.2], [f * 1.5, 0.1], [g, 0.12]]) this.tone(a, a, 0.6, b, 'triangle', 0.012);
        return;
      }
      case 'miss':
        return this.tone(196, 185, 0.22, 0.16, 'triangle');
      case 'sun': {
        const c = this.c!, t = c.currentTime;
        for (const [f, g] of [[130.8, 0.16], [196, 0.12], [261.6, 0.12], [329.6, 0.1], [392, 0.08], [523.3, 0.05]]) {
          const o = c.createOscillator(), a = c.createGain(), l = c.createBiquadFilter();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = Math.random() * 12 - 6;
          l.type = 'lowpass';
          l.frequency.setValueAtTime(260, t);
          l.frequency.exponentialRampToValueAtTime(2600, t + 0.9);
          l.frequency.exponentialRampToValueAtTime(500, t + 3);
          a.gain.setValueAtTime(0.0001, t);
          a.gain.exponentialRampToValueAtTime(g * 0.7, t + 0.55);
          a.gain.exponentialRampToValueAtTime(0.0001, t + 3.1);
          o.connect(l).connect(a).connect(this.out!);
          o.start(t);
          o.stop(t + 3.2);
        }
        return;
      }
      case 'held':
        this.tone(98, 92, 0.5, 0.3, 'sawtooth');
        this.noise('bandpass', 420, 180, 6, 0.7, 0.22);
        return this.tone(147, 98, 0.6, 0.22, 'triangle', 0.16);
      case 'wipe':
        return this.noise('lowpass', 260, 1500, 0.7, 0.6, 0.22, 0, 0.25);
      case 'next':
        this.tone(392, 392, 0.1, 0.16, 'triangle');
        return this.tone(587.3, 587.3, 0.18, 0.18, 'triangle', 0.07);
      case 'groan': {
        const c = this.c!, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(74, t);
        o.frequency.linearRampToValueAtTime(58, t + 0.35);
        o.frequency.linearRampToValueAtTime(66, t + 0.55);
        o.frequency.linearRampToValueAtTime(47, t + 1);
        f.type = 'bandpass';
        f.Q.value = 5;
        f.frequency.setValueAtTime(300, t);
        f.frequency.linearRampToValueAtTime(520, t + 0.4);
        f.frequency.linearRampToValueAtTime(240, t + 1);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.42, t + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
        o.connect(f).connect(g).connect(this.out!);
        o.start(t);
        o.stop(t + 1.1);
        return;
      }
    }
  }
}
