/**
 * Study S0, quick run: every site's winning plans re-run at 30, 60 and 120 fps,
 * with jittered frame times and slow motion, must keep their stars. Because the
 * simulation runs on simulated time, the whole final state must in fact match
 * to the last bit. `npm run s0` runs the full study and writes reports/s0.json.
 */
import {describe, expect, it} from 'vitest';
import {readGolden, goldenDiff, jobFor, winningPlans, entryLabel, LEVER_GOLDEN_FILE, SITE_GOLDEN_FILE} from './lib/golden.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {siteMeta} from './lib/sites.ts';
import {parsePlanId} from './lib/plans.ts';
import {ACCEPT_MIN, ACCEPT_RUNS, acceptanceSeeds} from '../scripts/lib/solver.ts';
import {runPool} from './lib/pool.ts';

describe('S0 repeatability (quick)', () => {
  const wins = winningPlans(readGolden());
  // Up to 6 winning plans per site, spread across the list.
  const picked = [0, 1, 2].flatMap((l) => {
    const w = wins.filter((e) => e.l === l);
    const step = Math.max(1, Math.floor(w.length / 6));
    return w.filter((_, i) => i % step === 0).slice(0, 6);
  });

  it(`${picked.length} winning plans x 3 frame rates x 3 jitter seeds keep their stars and final state`, async () => {
    const jobs = picked.flatMap((e) => [30, 60, 120].flatMap((fps) => [1, 2, 3].map((seed) => ({e, job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed})}))));
    const out = await runPool(jobs.map((j) => j.job));
    const failures = jobs.map((j, i) => ({run: `site 0${j.e.l + 1} ${j.e.p} @ ${j.job.fps} fps seed ${j.job.jitterSeed}`, diff: goldenDiff(j.e, out[i])})).filter((f) => f.diff.length);
    expect(failures).toEqual([]);
  });

  // Item 7: plans with timing and aim, 2 winning plans per site.
  const golden = readGolden();
  const leverWins = winningPlans(readGolden(LEVER_GOLDEN_FILE), (l) => golden.some((e) => e.l === l && e.s === 3));
  const leverPicked = [0, 1, 2].flatMap((l) => leverWins.filter((e) => e.l === l).slice(0, 2));
  it(`${leverPicked.length} winning plans with timing and aim x 3 frame rates x 3 jitter seeds keep their stars and final state`, async () => {
    expect(leverPicked.length).toBeGreaterThan(0);
    const jobs = leverPicked.flatMap((e) => [30, 60, 120].flatMap((fps) => [1, 2, 3].map((seed) => ({e, job: jobFor(e, {fps, jitter: 0.5, jitterSeed: seed})}))));
    const out = await runPool(jobs.map((j) => j.job));
    const failures = jobs.map((j, i) => ({run: `site 0${j.e.l + 1} ${j.e.p} @ ${j.job.fps} fps seed ${j.job.jitterSeed}`, diff: goldenDiff(j.e, out[i])})).filter((f) => f.diff.length);
    expect(failures).toEqual([]);
  });

  // Item 8: the sites the game plays.
  const siteWins = readGolden(SITE_GOLDEN_FILE).filter((e) => e.s === 3);
  const sitePicked = LEVELS.flatMap((_, l) => siteWins.filter((e) => e.l === l).slice(0, 2));
  it(`${sitePicked.length} winning plans on the game's sites x 3 frame rates x 2 jitter seeds keep their stars and final state`, async () => {
    expect(sitePicked.length).toBeGreaterThanOrEqual(LEVELS.length);
    const jobs = sitePicked.flatMap((e) => [30, 60, 120].flatMap((fps) => [1, 2].map((seed) => ({e, job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed})}))));
    const out = await runPool(jobs.map((j) => j.job));
    const failures = jobs.map((j, i) => ({run: `${entryLabel(j.e)} @ ${j.job.fps} fps seed ${j.job.jitterSeed}`, diff: goldenDiff(j.e, out[i])})).filter((f) => f.diff.length);
    expect(failures).toEqual([]);
  });

  // The owner's acceptance test (2026-12-11): each site's intended par plan keeps its stars in at least 18 of 20 new noise seeds.
  for (const [l, L] of LEVELS.entries()) {
    it(`site ${String(l + 1).padStart(2, '0')} ${L.name}: intended plan ${siteMeta(L).plan} keeps 3 stars in at least ${ACCEPT_MIN} of ${ACCEPT_RUNS} new noise seeds`, async () => {
      const plan = parsePlanId(siteMeta(L).plan, L);
      expect(plan.length).toBe(L.par);
      const out = await runPool(acceptanceSeeds(L).map((noiseSeed) => ({level: l, plan, noiseSeed})));
      expect(out.filter((o) => o.result?.stars === 3).length).toBeGreaterThanOrEqual(ACCEPT_MIN);
    });
  }
});
