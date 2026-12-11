/**
 * Repeatability (study S0, the architecture half): the same plan must give the
 * same result, to the last bit, however and wherever it is played.
 */
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Sim, type SimEvent} from '../src/sim/sim.ts';
import {Playback, PROTOTYPE_SLOW_MOTION} from '../src/sim/clock.ts';
import {Mulberry32} from '../src/sim/rng.ts';
import {runJob} from './lib/run-job.ts';
import {parsePlanId, planId} from './lib/plans.ts';
import {applyPlan, type PlanStep} from '../src/sim/run.ts';
import {PROTOTYPE_LEVELS as P} from '../src/sim/levels.ts';

// Rules, not sites: these run on the prototype's three sites (PROTOTYPE_LEVELS), which item 8 left as they were.
// One plan per site with a busy collapse (splits, landings, a neighbour hit on 02 and 03).
const PLANS: [number, PlanStep[]][] = [
  [0, parsePlanId('C0L>K1R', P[0])],
  [1, parsePlanId('K0L>C0M>C1L', P[1])],
  [2, parsePlanId('C0l>K0L>C1L', P[2])],
  // Item 7: plans that set timing (same-tick firing included) and aim Kickers off the horizontal.
  [0, parsePlanId('C0L@375>K1R@0/NW', P[0])],
  [1, parsePlanId('K0L@250/W>C0M@0>C1L@0', P[1])],
  [2, parsePlanId('C0l@0>K0R@0/W>K1L@625/N', P[2])],
];

function play(level: number, plan: readonly PlanStep[], frame?: {fps: number; jitter?: number; seed?: number; slow?: boolean}) {
  const sim = new Sim({level: P[level]});
  applyPlan(sim, plan);
  sim.detonate();
  const events: SimEvent[] = [];
  if (!frame) {
    while (sim.state !== 'done') {
      sim.tick();
      events.push(...sim.drainEvents());
    }
  } else {
    const pb = new Playback(sim, frame.slow === false ? null : PROTOTYPE_SLOW_MOTION);
    const jr = new Mulberry32(frame.seed ?? 1);
    while (sim.state !== 'done') {
      pb.frame((1 / frame.fps) * (1 + (jr.next() * 2 - 1) * (frame.jitter ?? 0)));
      events.push(...sim.drainEvents());
    }
  }
  return {result: sim.result, hash: sim.stateHash(), ticks: sim.ticks, events};
}

describe('same plan, same result', () => {
  afterEach(() => vi.restoreAllMocks());

  for (const [level, plan] of PLANS) {
    describe(`site 0${level + 1} ${planId(plan, P[level])}`, () => {
      const ref = play(level, plan);

      it('twice in a row, and after other sites have run', () => {
        expect(play(level, plan)).toEqual(ref);
        for (const [l2, p2] of PLANS) play(l2, p2);
        expect(play(level, plan)).toEqual(ref);
      });

      it('at 30, 60 and 120 fps, with and without slow motion', () => {
        for (const fps of [30, 60, 120]) {
          for (const slow of [true, false]) expect(play(level, plan, {fps, slow})).toEqual(ref);
        }
      });

      it('with frame times jittered by up to +-50%', () => {
        for (const fps of [30, 60, 120]) for (const seed of [1, 2, 3]) expect(play(level, plan, {fps, jitter: 0.5, seed})).toEqual(ref);
      });

      it('whatever randomness presentation draws (stand-in for particles, shake, sound)', () => {
        for (const attemptSeed of [1, 2, 3, 99]) {
          const sim = new Sim({level: P[level]});
          applyPlan(sim, plan);
          sim.detonate();
          const fx = new Mulberry32(attemptSeed);
          const pb = new Playback(sim);
          const particles: number[] = [];
          while (sim.state !== 'done') {
            pb.frame(1 / 60);
            for (const ev of sim.drainEvents()) for (let k = 0; k < (ev.type === 'blast' ? 146 : 12); k++) particles.push(fx.next());
            if (fx.next() < 0.5) particles.push(fx.next()); // screen shake
          }
          expect({result: sim.result, hash: sim.stateHash(), ticks: sim.ticks}).toEqual({result: ref.result, hash: ref.hash, ticks: ref.ticks});
        }
      });

      it('never calls Math.random and ignores the clocks', () => {
        vi.spyOn(Math, 'random').mockImplementation(() => {
          throw new Error('the simulation must not call Math.random');
        });
        let fake = 5e12;
        vi.spyOn(Date, 'now').mockImplementation(() => (fake += 7919.5));
        vi.spyOn(performance, 'now').mockImplementation(() => (fake += 104729.25));
        expect(play(level, plan)).toEqual(ref);
      });
    });
  }

  it('the physics noise seed does reach the physics (so robustness runs measure something)', () => {
    const [level, plan] = PLANS[1];
    const a = runJob({level: P[level], plan, noiseSeed: 1});
    const b = runJob({level: P[level], plan, noiseSeed: 2});
    expect(a.hash).not.toBe(b.hash);
  });
});

describe('the simulation module has no DOM, clock, global randomness or engine-dependent maths', () => {
  const dir = fileURLToPath(new URL('../src/sim', import.meta.url));
  const forbidden = /\b(document|window|navigator|localStorage|requestAnimationFrame|setTimeout|setInterval|performance|Date|AudioContext)\b|Math\.random/;
  // Engines may round these differently (measured for sin, cos, atan2, exp and log
  // between Node 22 and Chromium); only detmath.ts may name them, for its native control.
  const engineMaths = /Math\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|cbrt|hypot)\b|\*\*/;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    it(file, () => {
      const code = readFileSync(path.join(dir, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(code.match(forbidden)?.[0] ?? null).toBeNull();
      if (file !== 'detmath.ts') expect(code.match(engineMaths)?.[0] ?? null).toBeNull();
    });
  }
});
