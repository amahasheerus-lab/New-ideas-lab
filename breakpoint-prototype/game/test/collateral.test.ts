/**
 * Collateral you can see (app side): the app's own `collisionStart` listener
 * only reads the physics. Plans run with and without it give the same result,
 * the same final state (hash) and the same tick count as the goldens; and the
 * listener's own reading of the hit rule agrees with the simulation's.
 */
import {describe, expect, it} from 'vitest';
import {Sim} from '../src/sim/sim.ts';
import {applyPlan} from '../src/sim/run.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {Mulberry32} from '../src/sim/rng.ts';
import {Collateral, watchNeighbours, type NeighbourTouch} from '../src/app/collateral.ts';
import {readGolden, SITE_GOLDEN_FILE} from './lib/golden.ts';
import {parsePlanId} from './lib/plans.ts';

const PARKSIDE = LEVELS.findIndex((L, i) => i === 3 && L.name === 'PARKSIDE TOWER');

function run(level: number, id: string, listen: boolean) {
  const sim = new Sim({level});
  applyPlan(sim, parsePlanId(id, level));
  const touches: NeighbourTouch[] = [];
  const off = listen ? watchNeighbours(sim, (t) => touches.push(t)) : null;
  const result = sim.runToEnd();
  off?.();
  return {sim, result, hash: sim.stateHash(), ticks: sim.ticks, touches};
}

describe('collateral listener', () => {
  it('site index 3 is Parkside Tower, with the bakery', () => {
    expect(PARKSIDE).toBe(3);
    expect(LEVELS[3].neighbors.map((n) => n.name)).toEqual(['bakery']);
  });

  it('changes no result: plans on every site with a neighbour (Parkside Tower), with and without it, match each other and the golden', () => {
    const golden = readGolden(SITE_GOLDEN_FILE).filter((e) => LEVELS[e.l].neighbors.length > 0);
    // Every 25th plan of each site with a neighbour, plus every plan that counts a hit among the first 400, and the three named plans.
    const picked = golden.filter((e, i) => i % 25 === 0 || (e.n && i < 400));
    for (const id of ['K0L', 'K1L', 'C0R']) picked.push(golden.find((e) => e.l === 3 && e.p === id)!);
    expect(picked.length).toBeGreaterThan(80);
    let hits = 0;
    for (const e of picked) {
      const a = run(e.l, e.p, false), b = run(e.l, e.p, true);
      expect(b.result).toEqual(a.result);
      expect(b.hash).toBe(a.hash);
      expect(b.ticks).toBe(a.ticks);
      expect(b.sim.fireLog).toEqual(a.sim.fireLog);
      expect(b.sim.hit).toEqual(a.sim.hit);
      expect([b.result.stars, b.result.neighborHit, b.result.score, b.hash, b.ticks]).toEqual([e.s, e.n, e.sc, e.h, e.k]);
      // The listener's reading of the rule: it sees a counted contact exactly when the simulation counts a hit, at the same moment.
      const counted = b.touches.filter((t) => t.counted);
      expect(counted.length > 0).toBe(b.result.neighborHit);
      if (b.sim.hit) {
        expect(counted[0].simT).toBe(b.sim.hit.simT);
        expect(+counted[0].ms.toFixed(3)).toBe(b.sim.hit.ms);
        expect(counted[0].name).toBe(b.sim.hit.nb);
      }
      if (b.result.neighborHit) hits++;
    }
    expect(hits).toBeGreaterThan(5);
  }, 600_000);

  it('K0L on Parkside Tower counts a hit; C0R only touches the bakery, under the rule (spared)', () => {
    const k = run(3, 'K0L', true), c = run(3, 'C0R', true);
    expect(k.result.neighborHit).toBe(true);
    expect(k.touches.some((t) => t.counted)).toBe(true);
    expect(c.result.neighborHit).toBe(false);
    expect(c.result.stars).toBe(3);
    expect(c.touches.length).toBeGreaterThan(0);
    expect(c.touches.every((t) => !t.counted && t.ms <= 0.2 && t.area > 60)).toBe(true);
  });

  it('turns touches into damage that stays: a counted hit marks the neighbour; a spared touch only jolts it', () => {
    const rng = new Mulberry32(1);
    const k = run(3, 'K0L', true);
    const col = new Collateral(rng);
    col.reset(k.sim);
    const shows = k.touches.map((t) => col.touch(t));
    expect(shows).toContain('hit');
    expect(shows.filter((s) => s === 'hit')).toHaveLength(1);
    const d = [...col.states.values()][0];
    expect(d.hit).toBe(true);
    expect(d.cracks.length).toBeGreaterThanOrEqual(3);
    expect(d.dent.r).toBeGreaterThan(0);
    expect(Math.abs(d.tiltTo)).toBeGreaterThan(0.03);
    // the lean settles and stays; the jolt dies away
    for (let i = 0; i < 300; i++) col.update(1 / 60);
    expect(d.tilt).toBeCloseTo(d.tiltTo, 3);
    expect(Math.abs(d.bump)).toBeLessThan(0.01);
    expect(col.anyHit).toBe(true);

    const c = run(3, 'C0R', true);
    const col2 = new Collateral(rng);
    col2.reset(c.sim);
    const shows2 = c.touches.map((t) => col2.touch(t));
    expect(shows2.every((s) => s === 'spared')).toBe(true);
    const d2 = [...col2.states.values()][0];
    expect(d2.hit).toBe(false);
    expect(d2.spared).toBe(c.touches.length);
    expect(Math.abs(d2.bumpV)).toBeGreaterThan(0);
    expect(col2.anySpared && !col2.anyHit).toBe(true);
  });

  it('the listener comes off', () => {
    const sim = new Sim({level: 3});
    applyPlan(sim, parsePlanId('K0L', 3));
    const seen: NeighbourTouch[] = [];
    const off = watchNeighbours(sim, (t) => seen.push(t));
    off();
    sim.runToEnd();
    expect(seen).toEqual([]);
  });
});
