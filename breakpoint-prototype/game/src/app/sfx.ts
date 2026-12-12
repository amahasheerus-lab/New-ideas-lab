/** Sound and vibration, ported from index.html (L352-379). Randomness here is cosmetic and uses the renderer's generator. */
import type {Rng} from '../sim/rng.ts';

export class Sfx {
  enabled = true;
  private ac: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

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
        const n = this.ac.sampleRate * 1.4;
        this.noise = this.ac.createBuffer(1, n, this.ac.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = this.rng.next() * 2 - 1;
      }
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
    } catch {
      this.ac = null;
    }
    return this.ac;
  }

  /** Holds or releases the audio clock, so sounds already playing stop while the game is paused. */
  setPaused(paused: boolean): void {
    if (!this.ac) return;
    (paused ? this.ac.suspend() : this.ac.resume()).catch(() => {});
  }

  /** The running context, or null: playing a sound never creates one (only a gesture does, through audio()). */
  private live(): AudioContext | null {
    return this.enabled ? this.ac : null;
  }

  boom(big: boolean): void {
    const a = this.live();
    if (!a || !this.noise) return;
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = this.noise;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 1.1);
    const g = a.createGain();
    g.gain.setValueAtTime(big ? 0.9 : 0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    src.connect(lp).connect(g).connect(a.destination);
    src.start(t);
    src.stop(t + 1.4);
    const o = a.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    const og = a.createGain();
    og.gain.setValueAtTime(0.9, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(og).connect(a.destination);
    o.start(t);
    o.stop(t + 0.7);
  }

  crunch(v: number): void {
    const a = this.ac;
    if (!a || !this.enabled || !this.noise) return;
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = this.noise;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 300 + this.rng.next() * 700;
    bp.Q.value = 1.2;
    const g = a.createGain();
    g.gain.setValueAtTime(0.25 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp).connect(g).connect(a.destination);
    src.start(t, this.rng.next());
    src.stop(t + 0.2);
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
