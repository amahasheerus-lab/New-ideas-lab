/**
 * Item 7: editable charge timing and the aimed Kicker, in the simulation.
 * Defaults must reproduce the game before item 7 bit for bit (the goldens check
 * that over 11,262 plans); these tests pin the rules of the new levers.
 */
import {describe, expect, it} from 'vitest';
import {Sim, AIMS, FIRE_INTERVAL, MAX_TIME_STEPS, TIME_STEP} from '../src/sim/sim.ts';
import {aimVectors, detCos, detSin} from '../src/sim/detmath.ts';
// Rules, not sites: these run on the prototype's three sites (PROTOTYPE_LEVELS), which item 8 left as they were.
import {PROTOTYPE_LEVELS as P} from '../src/sim/levels.ts';
import {runPlan, type PlanStep} from '../src/sim/run.ts';
import {parsePlanId, planId} from './lib/plans.ts';

const run = (level: number, plan: readonly PlanStep[]) => {
  const {sim, result} = runPlan(P[level], plan);
  return {result, hash: sim.stateHash(), ticks: sim.ticks, fires: sim.fireLog.map((f) => [f.i, f.simT])};
};

describe('defaults are the game before item 7', () => {
  it('unset timing fires in placement order, 0.25 s apart, and unset aim is the automatic push', () => {
    for (let l = 0; l < P.length; l++) {
      const sim = new Sim({level: P[l]});
      sim.toggle(0, 0, 'kick');
      sim.toggle(0, 1, 'charge');
      sim.toggle(1, 0, 'kick');
      expect(sim.charges.map((c) => [c.at, c.aim])).toEqual([[null, null], [null, null], [null, null]]);
      expect([0, 1, 2].map((i) => sim.fireTime(i))).toEqual([0, 0.25, 0.5]);
      expect([0, 1, 2].map((i) => sim.fireStep(i))).toEqual([0, 2, 4]);
      expect(sim.firingOrder()).toEqual([0, 1, 2]);
      // All three sites push east: Sites 01 and 02 have the zone to the right, Twin Core's is centred and `dir || 1` is east.
      expect(sim.autoAim).toBe(0);
      expect(sim.aimOf(0)).toBe(0);
    }
  });

  it('a time or aim set to the default value gives the same bits as leaving it unset', () => {
    const base = parsePlanId('K0L>C0M>C1L', P[1]);
    const ref = run(1, base);
    const pinned = base.map(([f, c, t], i) => [f, c, t, (i * FIRE_INTERVAL) / TIME_STEP, t === 'kick' ? 0 : null] as const);
    expect(run(1, pinned)).toEqual(ref);
  });

  it('every step is exact in binary, and step 2i is exactly i * 0.25 s', () => {
    for (let s = 0; s <= MAX_TIME_STEPS; s++) expect(s * TIME_STEP).toBe(s / 8);
    for (let i = 0; i <= 8; i++) expect(2 * i * TIME_STEP).toBe(i * FIRE_INTERVAL);
  });
});

describe('timing', () => {
  it('a charge fires on the first tick at or after its time, and timing changes the outcome', () => {
    const base = parsePlanId('C0L>K1R', P[0]);
    const ref = run(0, base);
    const late = run(0, [base[0], [base[1][0], base[1][1], base[1][2], 7]]); // 0.875 s instead of 0.25 s
    expect(late.fires[1][0]).toBe(1);
    expect(late.fires[1][1]).toBeGreaterThanOrEqual(0.875);
    expect(late.fires[1][1] - 1 / 60).toBeLessThan(0.875);
    expect(late.hash).not.toBe(ref.hash);
  });

  it('a later charge can fire first; markers and events follow firing order', () => {
    const sim = new Sim({level: P[0]});
    sim.toggle(0, 0, 'charge');
    sim.toggle(0, 2, 'kick');
    expect(sim.setTiming(0, 0, 4)).toBe(true); // 0.5 s
    expect(sim.setTiming(0, 2, 0)).toBe(true);
    expect(sim.firingOrder()).toEqual([1, 0]);
    sim.detonate();
    const blasts = [];
    while (sim.state !== 'done') {
      sim.tick();
      for (const e of sim.drainEvents()) if (e.type === 'blast') blasts.push([e.index, e.order, e.aim]);
    }
    expect(blasts).toEqual([[1, 0, 0], [0, 1, null]]);
  });

  it('charges due on the same tick fire in placement order', () => {
    const a = run(0, [[0, 0, 'charge', 2], [0, 2, 'kick', 2]]);
    const b = run(0, [[0, 2, 'kick', 2], [0, 0, 'charge', 2]]);
    expect(a.fires.map((f) => f[0])).toEqual([0, 1]);
    expect(a.fires[0][1]).toBe(a.fires[1][1]);
    expect(b.fires.map((f) => f[0])).toEqual([0, 1]);
    // the same columns and times placed in the other order fire the other way round, which changes the world
    expect(a.hash).not.toBe(b.hash);
  });

  it('accepts whole steps from 0 to MAX_TIME_STEPS only, while planning, on a rigged column', () => {
    const sim = new Sim({level: P[0]});
    sim.toggle(0, 0, 'charge');
    for (const bad of [-1, MAX_TIME_STEPS + 1, 0.5, NaN, Infinity]) expect(sim.setTiming(0, 0, bad)).toBe(false);
    expect(sim.setTiming(1, 1, 3)).toBe(false); // no charge there
    expect(sim.setTiming(0, 0, MAX_TIME_STEPS)).toBe(true);
    expect(sim.fireTime(0)).toBe(2);
    expect(sim.setTiming(0, 0, null)).toBe(true);
    expect(sim.fireTime(0)).toBe(0);
    sim.detonate();
    expect(sim.setTiming(0, 0, 1)).toBe(false);
  });

  it('an unset charge keeps its place in the order when an earlier one is removed; a set one keeps its time', () => {
    const sim = new Sim({level: P[1]});
    sim.toggle(0, 0, 'charge');
    sim.toggle(0, 1, 'charge');
    sim.toggle(0, 2, 'charge');
    sim.setTiming(0, 2, 3);
    sim.toggle(0, 0, 'charge'); // removes the first
    expect([0, 1].map((i) => sim.fireTime(i))).toEqual([0, 0.375]);
  });
});

describe('aim', () => {
  it('eight directions, made from the portable maths, exact on the axes', () => {
    const v = aimVectors(8);
    expect(AIMS).toEqual(['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']);
    expect(v[0]).toEqual({x: 1, y: 0});
    expect(v[2]).toEqual({x: 0, y: 1});
    expect(v[4]).toEqual({x: -1, y: 0});
    expect(v[6]).toEqual({x: 0, y: -1});
    expect(v[1]).toEqual({x: detCos(Math.PI / 4), y: detSin(Math.PI / 4)});
    for (const u of v) expect(Math.abs(Math.sqrt(u.x * u.x + u.y * u.y) - 1)).toBeLessThan(1e-15);
    // Pinned bits, so every engine is held to the same vectors (cross-engine runs these plans too).
    const f = new Float64Array(v.flatMap((u) => [u.x, u.y]));
    expect(Buffer.from(f.buffer).toString('hex')).toMatchInlineSnapshot(`"000000000000f03f0000000000000000cd3b7f669ea0e63fcc3b7f669ea0e63f0000000000000000000000000000f03fcc3b7f669ea0e6bfcd3b7f669ea0e63f000000000000f0bf0000000000000000ce3b7f669ea0e6bfcc3b7f669ea0e6bf0000000000000000000000000000f0bfcb3b7f669ea0e63fce3b7f669ea0e6bf"`);
  });

  it('only a Kicker can be aimed, in one of the eight directions, while planning', () => {
    const sim = new Sim({level: P[2]});
    sim.toggle(0, 0, 'charge');
    sim.toggle(0, 3, 'kick');
    expect(sim.setAim(0, 0, 4)).toBe(false);
    for (const bad of [-1, 8, 1.5]) expect(sim.setAim(0, 3, bad)).toBe(false);
    expect(sim.setAim(0, 3, 4)).toBe(true);
    expect(sim.aimOf(1)).toBe(4);
    expect(sim.setAim(0, 3, null)).toBe(true);
    expect(sim.aimOf(1)).toBe(0);
    sim.detonate();
    expect(sim.setAim(0, 3, 4)).toBe(false);
  });

  it('every direction gives a different collapse', () => {
    const hashes = new Set(AIMS.map((_, a) => run(2, [[0, 1, 'kick', null, a], [0, 2, 'charge']]).hash));
    expect(hashes.size).toBe(8);
  });
});

describe('plan ids', () => {
  it('ids from before item 7 parse to the same plans as before', () => {
    expect(parsePlanId('C0L>K1R', P[0])).toEqual([[0, 0, 'charge'], [1, 2, 'kick']]);
    expect(parsePlanId('K0L>C0M>C1L', P[1])).toEqual([[0, 0, 'kick'], [0, 1, 'charge'], [1, 0, 'charge']]);
    expect(planId(parsePlanId('C0l>K0L>C1L', P[2]), P[2])).toBe('C0l>K0L>C1L');
  });

  it('timing in milliseconds and a compass aim round-trip', () => {
    const id = 'C0L@0>K1R@875/NW>K2M/S';
    const p = parsePlanId(id, P[1]);
    expect(p).toEqual([[0, 0, 'charge', 0, null], [1, 2, 'kick', 7, 5], [2, 1, 'kick', null, 2]]);
    expect(planId(p, P[1])).toBe(id);
  });

  it('rejects times off the step, unknown aims and aimed charges', () => {
    expect(() => parsePlanId('C0L@100', P[0])).toThrow(/multiple of 125/);
    expect(() => parsePlanId('K0L/X', P[0])).toThrow();
    expect(() => parsePlanId('C0L/E', P[0])).toThrow(/only a Kicker/);
    expect(() => parsePlanId('C0Q', P[0])).toThrow(/bad column/);
  });
});
