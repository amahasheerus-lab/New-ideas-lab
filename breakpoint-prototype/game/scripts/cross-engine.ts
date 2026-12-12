/**
 * Cross-engine check: runs the same plans in Node (V8), headless Chromium (a
 * newer V8) and, if available, Bun (JavaScriptCore, the engine family of iOS
 * web views), and compares results to the last bit. Each plan also runs with
 * the engines' own Math.sin/cos/atan2/hypot as a control, to measure what the
 * deterministic maths prevents. Bun on Linux stands in for iOS but is not a
 * copy of it: an engine's own maths can differ between builds (Node 22 and
 * Chromium 158 do), whereas the deterministic maths uses only basic IEEE
 * operations, which every engine must round the same way.
 *
 *   BUN_PATH=/path/to/bun node scripts/cross-engine.ts [--plans N]
 *
 * N is the number of golden plans per site, star count and neighbour-hit group
 * (default 25). Writes reports/cross-engine.json. Bun is skipped, with a note
 * in the report, if not found.
 */
import {execFile} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {parseArgs, promisify} from 'node:util';
import {bundle, loadPlaywright, GAME_DIR} from './lib/chromium.ts';
import {readGolden, goldenSubset, jobFor, LEVER_GOLDEN_FILE, SITE_GOLDEN_FILE} from '../test/lib/golden.ts';
import {runPool, type PlanJob, type PlanOutcome} from '../test/lib/pool.ts';
import {mathChecksums} from '../test/lib/mathsum.ts';

const execFileAsync = promisify(execFile);
const {values: args} = parseArgs({options: {plans: {type: 'string', default: '25'}}});
// Census plans, then (item 7) plans with timing and aim from golden/levers.jsonl.gz, sampled the same way.
const censusPlans = goldenSubset(readGolden(), +args.plans!);
const leverPlans = goldenSubset(readGolden(LEVER_GOLDEN_FILE), +args.plans!);
// Item 8: the sites the game plays (golden/sites.jsonl.gz), sampled the same way.
const sitePlans = goldenSubset(readGolden(SITE_GOLDEN_FILE), +args.plans!);
const plans = [...censusPlans, ...leverPlans, ...sitePlans];
const jobs: PlanJob[] = plans.flatMap((e) => [jobFor(e, {math: 'det'}), jobFor(e, {math: 'native'})]);
console.error(`${plans.length} plans (${leverPlans.length} with timing and aim, ${sitePlans.length} on the game's sites) x 2 (deterministic maths, engine maths) in each engine`);

type EngineRun = {engine: string; checksums: Record<string, string>; outcomes: PlanOutcome[]};
const runs: EngineRun[] = [];

// Node
runs.push({engine: `Node ${process.version} (V8 ${process.versions.v8})`, checksums: mathChecksums(), outcomes: await runPool(jobs)});

// Chromium
{
  const script = await bundle('scripts/lib/engine-entry.ts');
  const browser = await loadPlaywright().chromium.launch();
  const pages = await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await browser.newPage();
    await p.addScriptTag({content: script});
    return p;
  }));
  const outcomes: PlanOutcome[] = new Array(jobs.length);
  const queue = jobs.map((_, i) => i);
  await Promise.all(pages.map(async (page) => {
    while (queue.length) {
      const batch = queue.splice(0, 10);
      const res = await page.evaluate((js: PlanJob[]) => js.map((j) => (globalThis as any).BP.runJob(j)), batch.map((i) => jobs[i]));
      batch.forEach((i, k) => (outcomes[i] = res[k]));
    }
  }));
  const checksums = await pages[0].evaluate(() => (globalThis as any).BP.mathChecksums());
  runs.push({engine: `Chromium ${browser.version()}`, checksums, outcomes});
  await browser.close();
}

// Bun (JavaScriptCore): one process per core, each on a slice of the jobs.
let bunNote = '';
{
  const bun = process.env.BUN_PATH || 'bun';
  try {
    const n = availableParallelism();
    const size = Math.ceil(jobs.length / n);
    mkdirSync(path.join(GAME_DIR, 'out'), {recursive: true});
    const parts = await Promise.all(Array.from({length: n}, async (_, k) => {
      const file = path.join(GAME_DIR, `out/cross-engine-jobs-${k}.json`);
      writeFileSync(file, JSON.stringify(jobs.slice(k * size, (k + 1) * size)));
      const {stdout} = await execFileAsync(bun, [path.join(GAME_DIR, 'scripts/lib/bun-runner.ts'), file], {maxBuffer: 1 << 28, cwd: GAME_DIR});
      return JSON.parse(stdout) as EngineRun;
    }));
    runs.push({engine: parts[0].engine, checksums: parts[0].checksums, outcomes: parts.flatMap((p) => p.outcomes)});
  } catch (e) {
    bunNote = `Bun not run (${String(e).split('\n')[0]}); set BUN_PATH to a Bun binary`;
    console.error(bunNote);
  }
}

const ref = runs[0];
const groupOf = (i: number) => (Math.floor(i / 2) < censusPlans.length ? 'census' : Math.floor(i / 2) < censusPlans.length + leverPlans.length ? 'levers' : 'sites');
const compare = (math: 'det' | 'native', only?: boolean | 'sites') => {
  const idx = jobs.map((j, i) => (j.math === math && (only === undefined || (only === 'sites' ? groupOf(i) === 'sites' : (groupOf(i) === 'levers') === only && groupOf(i) !== 'sites')) ? i : -1)).filter((i) => i >= 0);
  return runs.slice(1).map((r) => ({
    engine: r.engine,
    plans: idx.length,
    sameFinalState: idx.filter((i) => r.outcomes[i].hash === ref.outcomes[i].hash).length,
    sameStars: idx.filter((i) => r.outcomes[i].result?.stars === ref.outcomes[i].result?.stars).length,
    errors: idx.filter((i) => r.outcomes[i].error).length,
  }));
};
const summary = {
  date: new Date().toISOString().slice(0, 10),
  reference: ref.engine,
  engines: runs.map((r) => r.engine),
  note: bunNote || undefined,
  mathChecksumsAgree: runs.every((r) => JSON.stringify(r.checksums) === JSON.stringify(ref.checksums)),
  checksums: Object.fromEntries(runs.map((r) => [r.engine, r.checksums])),
  deterministicMaths: compare('det'),
  deterministicMathsLeverPlans: compare('det', true),
  engineMathsControl: compare('native'),
  engineMathsControlLeverPlans: compare('native', true),
  deterministicMathsGameSites: compare('det', 'sites'),
  engineMathsControlGameSites: compare('native', 'sites'),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/cross-engine.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
process.exitCode = summary.mathChecksumsAgree && summary.deterministicMaths.every((c) => c.sameFinalState === c.plans) ? 0 : 1;
