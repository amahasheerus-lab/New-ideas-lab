/**
 * Golden results per plan: a fixed subset of the census plan space must give
 * exactly the recorded result (stars, shares, score, ticks and final state hash).
 * `npm run golden` checks every plan; `npm run census` regenerates the goldens
 * after an intended change to the rules or physics.
 */
import {describe, expect, it} from 'vitest';
import {readGolden, goldenSubset, goldenDiff, jobFor, entryLabel, LEVER_GOLDEN_FILE, SITE_GOLDEN_FILE} from './lib/golden.ts';
import {runPool} from './lib/pool.ts';

describe('golden results', () => {
  const subset = goldenSubset(readGolden());

  it(`reproduces ${subset.length} recorded plans exactly`, async () => {
    const out = await runPool(subset.map((e) => jobFor(e)));
    const diffs = subset.map((e, i) => ({plan: `site 0${e.l + 1} ${e.p}`, diff: goldenDiff(e, out[i])})).filter((d) => d.diff.length);
    expect(diffs).toEqual([]);
  });

  // Item 7: plans that set charge timing and aim Kickers.
  const levers = goldenSubset(readGolden(LEVER_GOLDEN_FILE), 5);
  it(`reproduces ${levers.length} recorded plans with timing and aim exactly`, async () => {
    const out = await runPool(levers.map((e) => jobFor(e)));
    const diffs = levers.map((e, i) => ({plan: `site 0${e.l + 1} ${e.p}`, diff: goldenDiff(e, out[i])})).filter((d) => d.diff.length);
    expect(diffs).toEqual([]);
  });

  // Item 8: the sites the game plays (golden/sites.jsonl.gz, written by npm run census:sites).
  const sites = goldenSubset(readGolden(SITE_GOLDEN_FILE), 12);
  it(`reproduces ${sites.length} recorded plans on the game's sites exactly`, async () => {
    const out = await runPool(sites.map((e) => jobFor(e)));
    const diffs = sites.map((e, i) => ({plan: entryLabel(e), diff: goldenDiff(e, out[i])})).filter((d) => d.diff.length);
    expect(diffs).toEqual([]);
  });
});
