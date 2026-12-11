/**
 * Golden results per plan: a fixed subset of the census plan space must give
 * exactly the recorded result (stars, shares, score, ticks and final state hash).
 * `npm run golden` checks every plan; `npm run census` regenerates the goldens
 * after an intended change to the rules or physics.
 */
import {describe, expect, it} from 'vitest';
import {readGolden, goldenSubset, goldenDiff, jobFor} from './lib/golden.ts';
import {runPool} from './lib/pool.ts';

describe('golden results', () => {
  const subset = goldenSubset(readGolden());

  it(`reproduces ${subset.length} recorded plans exactly`, async () => {
    const out = await runPool(subset.map((e) => jobFor(e)));
    const diffs = subset.map((e, i) => ({plan: `site 0${e.l + 1} ${e.p}`, diff: goldenDiff(e, out[i])})).filter((d) => d.diff.length);
    expect(diffs).toEqual([]);
  });
});
