/**
 * Reads the collapse for presentation: how much is moving, and which pieces
 * just hit something (where, how hard, how big). It only reads body positions
 * and velocities after a tick, as the renderer does; it never writes to the
 * simulation and draws no random numbers, so it cannot change a result.
 */
import type {GameBody, Sim} from '../sim/sim.ts';
import {STEP_MS} from '../sim/sim.ts';

export interface Hit {
  x: number;
  y: number;
  /** 0..1 from the speed lost in the hit. */
  strength: number;
  /** 0..1 from the piece's area. */
  size: number;
  /** It touched the ground (rather than another piece or a neighbour). */
  ground: boolean;
}

/**
 * Speed lost in one tick, in world units per ms, below which nothing counts as a
 * hit, and the loss that counts as full strength. Measured on five collapses over
 * the four sites: of the ticks where a piece slows down, the median loss is 0.05,
 * the 90th percentile 0.13 to 0.21 and the largest 0.40 to 0.76.
 */
const HIT_MIN = 0.12, HIT_FULL = 0.45;
/** Square root of area (world units) that counts as full size: a whole slab is about 48 x 6, a column 10 x 30. */
const SIZE_FULL = 22;
/** Kinetic measure (area x speed^2, units/ms) that counts as everything moving at once. Measured: whole-building collapses peak at 470 to 750, a top-floor cut at 60. */
const LEVEL_FULL = 600;
/** Most hits reported per scan; the hardest are kept. */
const MAX_HITS = 4;

export class MotionWatch {
  private prev = new Map<number, {vx: number; vy: number}>();
  private lastTicks = -1;
  /** How much is moving now, 0..1, and the most so far this round. */
  level = 0;
  peak = 0;
  /** The settling patter has been played this round. */
  settled = false;

  reset(): void {
    this.prev.clear();
    this.lastTicks = -1;
    this.level = 0;
    this.peak = 0;
    this.settled = false;
  }

  /** Call once per drawn frame while the collapse runs. Returns the hits since the last tick seen (none if no tick ran). */
  scan(sim: Sim): Hit[] {
    if (sim.ticks === this.lastTicks) return [];
    this.lastTicks = sim.ticks;
    const hits: Hit[] = [];
    let energy = 0;
    for (const b of sim.bodies as GameBody[]) {
      if (b.isStatic || b.kind === 'ground') continue;
      const vx = b.velocity.x / STEP_MS, vy = b.velocity.y / STEP_MS, area = b.w * b.h;
      const sp = Math.hypot(vx, vy);
      if (b.tower) energy += area * sp * sp;
      const p = this.prev.get(b.id);
      if (p) {
        const was = Math.hypot(p.vx, p.vy), dv = Math.hypot(vx - p.vx, vy - p.vy);
        // A hit slows a piece down sharply; a blast speeds it up, and that is not a hit.
        if (dv > HIT_MIN && sp < was * 0.75) {
          hits.push({x: b.position.x, y: b.position.y, strength: Math.min(1, dv / HIT_FULL), size: Math.min(1, Math.sqrt(area) / SIZE_FULL), ground: b.bounds.max.y > -3});
        }
        p.vx = vx;
        p.vy = vy;
      } else this.prev.set(b.id, {vx, vy});
    }
    this.level = Math.min(1, Math.sqrt(energy / LEVEL_FULL));
    this.peak = Math.max(this.peak, this.level);
    hits.sort((a, b) => b.strength * (0.3 + b.size) - a.strength * (0.3 + a.size));
    return hits.slice(0, MAX_HITS);
  }

  /** True once, when a collapse that really moved has nearly come to rest: time for the debris to settle. */
  settling(): boolean {
    if (this.settled || this.peak < 0.5 || this.level > 0.12) return false;
    this.settled = true;
    return true;
  }
}
