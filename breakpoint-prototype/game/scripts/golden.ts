/**
 * Full golden check: re-runs every plan in golden/census.jsonl.gz and, since
 * item 7, golden/levers.jsonl.gz (plans with timing and aim), and reports any
 * that differ. (`npm test` checks a fixed subset of each.)
 *
 *   node scripts/golden.ts [--workers N]
 */
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {existsSync} from 'node:fs';
import {readGolden, goldenDiff, jobFor, GOLDEN_FILE, LEVER_GOLDEN_FILE, SITE_GOLDEN_FILE} from '../test/lib/golden.ts';
import {runPool} from '../test/lib/pool.ts';

const {values: args} = parseArgs({options: {workers: {type: 'string'}}});
const census = readGolden(GOLDEN_FILE);
const levers = existsSync(LEVER_GOLDEN_FILE) ? readGolden(LEVER_GOLDEN_FILE) : [];
const sites = existsSync(SITE_GOLDEN_FILE) ? readGolden(SITE_GOLDEN_FILE) : [];
const golden = [...census, ...levers, ...sites];
const t0 = Date.now();
const out = await runPool(golden.map((e) => jobFor(e)), +(args.workers ?? availableParallelism()), (done) => {
  if (done % 2000 < 20) console.error(`  ${done}/${golden.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
});
const diffs = golden.map((e, i) => ({plan: `site 0${e.l + 1} ${e.p}`, diff: goldenDiff(e, out[i])})).filter((d) => d.diff.length);
console.log(JSON.stringify({plans: golden.length, census: census.length, leverPlans: levers.length, sitePlans: sites.length, identical: golden.length - diffs.length, differing: diffs.length, first: diffs.slice(0, 10), seconds: Math.round((Date.now() - t0) / 1000)}, null, 2));
process.exitCode = diffs.length ? 1 : 0;
