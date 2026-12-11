/**
 * Prototype replay: runs the simulation the way the council's harness ran
 * index.html, to prove the port is faithful. Not used by the game.
 *
 * Reproducing a recorded run bit for bit needs everything the prototype did:
 *  - the engine's own Math.sin, Math.cos and Math.hypot (nativeMath);
 *  - one Math.random stream, seeded like the harness (init.js), from which the
 *    prototype also drew its visual effects, in the same order (prototypeDraws);
 *  - the harness clock (init.js, run.mjs): page time starts at 1000 ms, the
 *    detonate button is pressed before the first frame and held, each frame adds
 *    1000/fps ms, and the game's frame() turns that into dt and slow motion (L512-547).
 */
import {nativeMath} from '../sim/detmath.ts';
import {Mulberry32, type Rng} from '../sim/rng.ts';
import {Sim, PROTOTYPE_HIT_RULE, type CosmeticDraws, type FireRecord, type HitRecord, type SimResult} from '../sim/sim.ts';
import {resultText} from '../sim/scoring.ts';
import {PROTOTYPE_LEVELS, type Tool} from '../sim/levels.ts';

export type PlanStep = [floor: number, ci: number, tool: Tool];

export interface PrototypeJob {
  id?: string;
  /** Index into PROTOTYPE_LEVELS: the prototype's own sites, whatever the game now plays. */
  level: number;
  plan: PlanStep[];
  seed: number;
  fps: number;
  maxMs?: number;
}

export interface PrototypeOutcome {
  result: (SimResult & {tag: string; title: string; t: number}) | null;
  fires: (FireRecord & {t: number})[];
  hit: (HitRecord & {t: number}) | null;
  holdMs: number | null;
  watchMs: number | null;
  error?: string;
}

/** The prototype's visual-effect draws from the shared Math.random stream. */
export function prototypeDraws(rng: Rng): CosmeticDraws {
  const skip = (n: number) => {
    for (let i = 0; i < n; i++) rng.next();
  };
  return {
    bodyCreated: () => skip(12),
    blast: () => skip(26 * 4 + 14 * 3),
    split: () => skip(8 * 4 + 5 * 3),
    shatter: () => skip(14 * 6),
    landed: (inZone) => {
      if (inZone) rng.next();
    },
  };
}

export function runPrototypeJob(job: PrototypeJob): PrototypeOutcome {
  const rng = new Mulberry32(job.seed);
  const sim = new Sim({level: PROTOTYPE_LEVELS[job.level], rng, math: nativeMath, cosmeticDraws: prototypeDraws(rng), scoring: 'prototype', hitRule: PROTOTYPE_HIT_RULE});
  for (const [floor, ci, tool] of job.plan) {
    if (sim.toggle(floor, ci, tool) !== 'placed') return {result: null, fires: [], hit: null, holdMs: null, watchMs: null, error: 'placement mismatch'};
  }
  const maxMs = job.maxMs ?? 40000;
  const dtMs = 1000 / job.fps;
  let now = 1000;
  const t0 = now;
  let last = now;
  const holdStart = now;
  let holding = true;
  let slowUntil = 0;
  let tDet: number | null = null;
  let tEnd: number | null = null;
  let tHit: number | null = null;
  const fireT: number[] = [];
  while (sim.state !== 'done' && now - t0 < maxMs) {
    now += dtMs;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (holding && sim.state === 'plan') {
      const p = Math.min(1, (now - holdStart) / 600);
      if (p >= 1) {
        holding = false;
        sim.detonate();
      }
    }
    if (sim.state === 'blast' || sim.state === 'settle') {
      let ts = 1;
      if (sim.fired && now < slowUntil) ts = 0.33;
      else if (sim.fired && now < slowUntil + 600) ts = 0.33 + 0.67 * (now - slowUntil) / 600;
      const firedBefore = sim.fired;
      const hitBefore = sim.hit;
      sim.tick(dt, ts);
      for (let k = firedBefore; k < sim.fired; k++) fireT.push(now);
      if (firedBefore === 0 && sim.fired > 0) slowUntil = now + 1700;
      if (!hitBefore && sim.hit) tHit = now;
      if (tEnd === null && sim.result) tEnd = now;
    }
    if (tDet === null && sim.state !== 'plan') tDet = now;
  }
  const r = sim.result;
  return {
    result: r && tEnd !== null ? {...r, ...resultText(r), t: tEnd} : null,
    fires: sim.fireLog.map((f, k) => ({t: fireT[k], ...f})),
    hit: sim.hit && tHit !== null ? {t: tHit, ...sim.hit} : null,
    holdMs: tDet === null ? null : tDet - t0,
    watchMs: r && tDet !== null && tEnd !== null ? tEnd - tDet : null,
  };
}
