/**
 * Collateral you can see: which building pieces touch a neighbour, and the
 * damage a neighbour shows for the rest of the round. Presentation only.
 *
 * The simulation decides whether a neighbour was hit (`HIT_RULE`: a piece over
 * 60 sq units striking faster than 0.2 units/ms) and that decision is not
 * touched here. This module listens to the same Matter `collisionStart` events
 * with a listener of its own and only reads them, so the app can also show the
 * touches that the rule lets off ("spared"), and so a hit can leave its mark.
 * The listener changes no body, no event and no random stream: the simulation's
 * results are the same with or without it (test/collateral.test.ts runs plans both ways).
 *
 * Cosmetic randomness (where the cracks run) comes from the effects' generator,
 * never from the simulation's.
 */
import {HIT_RULE, STEP_MS, type GameBody, type HitRule, type Rng, type Sim} from '../sim/index.ts';
import {Matter} from '../sim/physics.ts';

/** A building piece in contact with a neighbour, as the listener saw it. */
export interface NeighbourTouch {
  /** The neighbour's body id and name. */
  id: number;
  name: string;
  /** Where the contact was (world units) and where the neighbour stood then. */
  x: number;
  y: number;
  nx: number;
  ny: number;
  /** Relative speed, units/ms, measured exactly as the simulation measures it. */
  ms: number;
  /** The piece's area, sq units. */
  area: number;
  /** Whether the hit rule counts this contact as a hit. */
  counted: boolean;
  simT: number;
}

/**
 * Whether a contact between `a` and `b` involves a neighbour and a piece of the
 * building, and whether the rule counts it. Pieces the rule could never count
 * (dust-sized, under `bigArea`, when small pieces never count) are ignored:
 * they are not what a player sees touching. Same arithmetic as Sim.onHit.
 */
export function classifyContact(sim: Sim, a: GameBody, b: GameBody, rule: HitRule = HIT_RULE): {nb: GameBody; other: GameBody; ms: number; counted: boolean} | null {
  const nb = a.kind === 'neighbor' ? a : b.kind === 'neighbor' ? b : null;
  if (!nb) return null;
  const other = nb === a ? b : a;
  if (!other.tower) return null;
  const big = other.w * other.h > rule.bigArea;
  if (!big && rule.smallSpeed === null) return null;
  const rel = sim.math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
  const ms = rel / (STEP_MS * sim.engine.timing.timeScale);
  return {nb, other, ms, counted: big ? ms > rule.bigSpeed : ms > rule.smallSpeed!};
}

/**
 * Adds a read-only `collisionStart` listener to the simulation's engine that
 * reports every contact between a neighbour and a building piece. Returns the
 * function that removes it.
 */
export function watchNeighbours(sim: Sim, on: (t: NeighbourTouch) => void, rule: HitRule = HIT_RULE): () => void {
  const fn = (ev: Matter.IEventCollision<Matter.Engine>) => {
    for (const pr of ev.pairs) {
      const c = classifyContact(sim, pr.bodyA as GameBody, pr.bodyB as GameBody, rule);
      if (!c) continue;
      const s = pr.collision?.supports?.[0];
      on({
        id: c.nb.id,
        name: c.nb.nname ?? 'neighbour',
        x: s ? s.x : c.other.position.x,
        y: s ? s.y : c.other.position.y,
        nx: c.nb.position.x,
        ny: c.nb.position.y,
        ms: c.ms,
        area: c.other.w * c.other.h,
        counted: c.counted,
        simT: sim.simT,
      });
    }
  };
  Matter.Events.on(sim.engine, 'collisionStart', fn);
  return () => Matter.Events.off(sim.engine, 'collisionStart', fn);
}

/** A crack: a polyline in the neighbour's own frame (units from its centre). */
export type Crack = {x: number; y: number}[];

/** What one neighbour shows. Lengths are world units in the neighbour's own frame. */
export interface NeighbourDamage {
  id: number;
  name: string;
  w: number;
  h: number;
  /** Took a hit the rule counts. */
  hit: boolean;
  /** Contacts that touched it without counting. */
  spared: number;
  /** The side that was struck first: -1 left, 1 right. */
  side: number;
  /** The jolt: a horizontal offset and its velocity (a damped spring back to 0). */
  bump: number;
  bumpV: number;
  /** A lean after a hit, radians, easing towards `tiltTo`. */
  tilt: number;
  tiltTo: number;
  cracks: Crack[];
  /** Where it was struck, and the dent's radius (0: none). */
  dent: {x: number; y: number; r: number};
  /** How much of the awning is torn, 0..1, from the struck side. */
  tear: number;
  /** Seed for the jagged shapes (broken window), fixed at the hit so they do not flicker. */
  seed: number[];
}

/** What a contact should look and sound like. */
export type TouchShow = 'hit' | 'hit-again' | 'spared' | null;

const SPRING = 220, DAMP = 14;

export class Collateral {
  readonly states = new Map<number, NeighbourDamage>();
  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  /** A new round: one clean state for each neighbour on the site. */
  reset(sim: Sim): void {
    this.states.clear();
    for (const b of sim.bodies)
      if (b.kind === 'neighbor')
        this.states.set(b.id, {id: b.id, name: b.nname ?? 'neighbour', w: b.w, h: b.h, hit: false, spared: 0, side: 1, bump: 0, bumpV: 0, tilt: 0, tiltTo: 0, cracks: [], dent: {x: 0, y: 0, r: 0}, tear: 0, seed: []});
  }

  of(b: {id: number}): NeighbourDamage | undefined {
    return this.states.get(b.id);
  }

  /** Whether any neighbour took a counted hit / was touched and spared, this round. */
  get anyHit(): boolean {
    for (const s of this.states.values()) if (s.hit) return true;
    return false;
  }
  get anySpared(): boolean {
    for (const s of this.states.values()) if (s.spared > 0) return true;
    return false;
  }

  /** Records a contact and says what to show for it. `angle` is the neighbour's current angle, to put the mark in its frame. */
  touch(t: NeighbourTouch, angle = 0): TouchShow {
    const d = this.states.get(t.id);
    if (!d) return null;
    const r = () => this.rng.next();
    // The contact point in the neighbour's frame, kept on the body.
    const c = Math.cos(-angle), s = Math.sin(-angle), dx = t.x - t.nx, dy = t.y - t.ny;
    const lx = Math.max(-d.w / 2, Math.min(d.w / 2, dx * c - dy * s));
    const ly = Math.max(-d.h / 2, Math.min(d.h / 2, dx * s + dy * c));
    const side = lx < 0 ? -1 : 1;
    // Pushed away from the contact; harder contacts jolt further.
    const push = Math.min(1, t.ms / HIT_RULE.bigSpeed);
    if (!t.counted) {
      d.spared++;
      d.bumpV += -side * (18 + 40 * push);
      return 'spared';
    }
    d.bumpV += -side * 90;
    if (d.hit) {
      if (d.cracks.length < 8) d.cracks.push(this.crack(lx, ly, d, r));
      return 'hit-again';
    }
    d.hit = true;
    d.side = side;
    d.dent = {x: lx, y: ly, r: 4 + r() * 3};
    d.tear = 0.55 + r() * 0.45;
    d.tiltTo = -side * (0.035 + r() * 0.035);
    d.seed = Array.from({length: 12}, () => r());
    const n = 3 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) d.cracks.push(this.crack(lx, ly, d, r));
    return 'hit';
  }

  /** A crack from a contact point, wandering inwards across the wall. */
  private crack(lx: number, ly: number, d: NeighbourDamage, r: () => number): Crack {
    const pts: Crack = [{x: lx, y: ly}];
    let x = lx, y = ly, a = Math.atan2(-ly, -lx) + (r() - 0.5) * 1.6;
    const segs = 4 + Math.floor(r() * 3);
    for (let k = 0; k < segs; k++) {
      const len = 3 + r() * 6;
      x = Math.max(-d.w / 2, Math.min(d.w / 2, x + Math.cos(a) * len));
      y = Math.max(-d.h / 2, Math.min(d.h / 2, y + Math.sin(a) * len));
      pts.push({x, y});
      a += (r() - 0.5) * 1.2;
    }
    return pts;
  }

  /** Advances the jolts and the lean by `dt` real seconds. */
  update(dt: number): void {
    if (dt <= 0) return;
    for (const d of this.states.values()) {
      // A damped spring, stepped in small slices so a long frame stays stable.
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        d.bumpV += (-SPRING * d.bump - DAMP * d.bumpV) * h;
        d.bump += d.bumpV * h;
      }
      d.tilt += (d.tiltTo - d.tilt) * Math.min(1, dt * 6);
    }
  }
}
