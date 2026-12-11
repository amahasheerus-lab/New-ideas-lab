/**
 * Real-time playback of a simulation.
 *
 * The prototype stepped physics a fixed amount per drawn frame and slowed the
 * physics itself for slow motion (L513-521), so a 120 Hz screen and a 30 Hz
 * screen played different collapses. Here the simulation only ever advances in
 * whole ticks of simulated time. Playback decides how many ticks to run for each
 * drawn frame: slow motion just runs them less often. The ticks, and so the
 * outcome, are the same at any frame rate.
 */
import {TICK, type Sim} from './sim.ts';

export interface SlowMotion {
  /** Playback speed during slow motion. */
  rate: number;
  /** Real seconds at that speed after the first blast. */
  hold: number;
  /** Real seconds to ramp back to full speed. */
  ramp: number;
}

/** The prototype's slow motion: 0.33x for 1.7 s after the first blast, back to 1x over 0.6 s (L299, L517). */
export const PROTOTYPE_SLOW_MOTION: SlowMotion = {rate: 0.33, hold: 1.7, ramp: 0.6};

/** Longest frame time honoured, in seconds, as in the prototype (L513). */
export const MAX_FRAME_DT = 0.05;

export class Playback {
  /** Simulated seconds owed to the simulation. */
  private owed = 0;
  /** Real seconds since the first blast; negative before it. */
  private sinceBlast = -1;

  readonly sim: Sim;
  readonly slowMotion: SlowMotion | null;
  /**
   * Called just before every tick. Presentation only: the renderer uses it to
   * remember the previous pose of each body so it can draw between two ticks.
   */
  private readonly beforeTick: (() => void) | null;

  constructor(sim: Sim, slowMotion: SlowMotion | null = PROTOTYPE_SLOW_MOTION, beforeTick: (() => void) | null = null) {
    this.sim = sim;
    this.slowMotion = slowMotion;
    this.beforeTick = beforeTick;
  }

  /** Current playback speed (1 = real time). */
  get rate(): number {
    const s = this.slowMotion;
    if (!s || this.sinceBlast < 0) return 1;
    if (this.sinceBlast < s.hold) return s.rate;
    if (this.sinceBlast < s.hold + s.ramp) return s.rate + (1 - s.rate) * (this.sinceBlast - s.hold) / s.ramp;
    return 1;
  }

  /**
   * Advances playback by one drawn frame that took `realDt` seconds. Returns the
   * ticks run and `alpha`, how far playback is between the last tick and the
   * next (0..1), for drawing interpolated positions.
   */
  frame(realDt: number): {ticks: number; alpha: number} {
    const dt = Math.min(MAX_FRAME_DT, Math.max(0, realDt));
    const sim = this.sim;
    if (sim.state !== 'blast' && sim.state !== 'settle') return {ticks: 0, alpha: 0};
    this.owed += dt * this.rate;
    if (this.sinceBlast >= 0) this.sinceBlast += dt;
    let ticks = 0;
    while (this.owed >= TICK && (sim.state === 'blast' || sim.state === 'settle')) {
      this.beforeTick?.();
      sim.tick();
      this.owed -= TICK;
      ticks++;
      if (this.sinceBlast < 0 && sim.fired > 0) this.sinceBlast = 0;
    }
    return {ticks, alpha: Math.min(1, this.owed / TICK)};
  }
}
