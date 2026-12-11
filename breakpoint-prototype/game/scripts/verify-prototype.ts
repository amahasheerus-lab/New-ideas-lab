/**
 * Proves the TypeScript port is faithful: replays the council's recorded runs of
 * index.html (council-review/data) with the port, inside headless Chromium (the
 * engine that recorded them), and compares every recorded field bit for bit.
 *
 *   node scripts/verify-prototype.ts [--sample N] [--workers N] [--out file.json]
 *
 * Without --sample it replays all 13,155 runs.
 */
import {writeFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {bundle, loadPlaywright, GAME_DIR} from './lib/chromium.ts';
import {readCouncilRows, type CouncilRow} from './lib/council.ts';
import type {PrototypeJob, PrototypeOutcome} from '../src/compat/prototype.ts';

const {values: args} = parseArgs({options: {sample: {type: 'string'}, workers: {type: 'string', default: '4'}, out: {type: 'string'}}});

const RESULT_KEYS = ['stars', 'zone', 'standing', 'ok', 'neighborHit', 'score', 'left', 'liveScore', 'simT', 'charges', 'bodies', 'tag', 'title', 't'];

/** Lists every recorded field that differs (empty when the replay is identical). */
export function compareRun(rec: CouncilRow, got: PrototypeOutcome): string[] {
  const diffs: string[] = [];
  if (!rec.result || !got.result) {
    if (!!rec.result !== !!got.result) diffs.push('result');
    return diffs;
  }
  const g = got.result as unknown as Record<string, unknown>;
  for (const k of RESULT_KEYS) if (!Object.is(rec.result[k], g[k])) diffs.push('result.' + k);
  if (JSON.stringify(rec.fires) !== JSON.stringify(got.fires)) diffs.push('fires');
  if (JSON.stringify(rec.hit) !== JSON.stringify(got.hit)) diffs.push('hit');
  if (!Object.is(rec.holdMs, got.holdMs)) diffs.push('holdMs');
  if (!Object.is(rec.watchMs, got.watchMs)) diffs.push('watchMs');
  return diffs;
}

async function main() {
  let rows = readCouncilRows();
  const errors = rows.filter((r) => r.error || !r.result).length;
  if (args.sample) {
    // Deterministic stratified sample: every k-th row of each source and frame rate.
    const n = +args.sample;
    const k = Math.max(1, Math.floor(rows.length / n));
    rows = rows.filter((_, i) => i % k === 0).slice(0, n);
  }
  const script = await bundle('src/compat/browser.ts');
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch();
  const workers = Math.max(1, +args.workers!);
  const queue = rows.map((r, i) => i);
  const outcomes: PrototypeOutcome[] = new Array(rows.length);
  const t0 = Date.now();
  let done = 0;
  await Promise.all(
    Array.from({length: workers}, async () => {
      const page = await browser.newPage();
      await page.addScriptTag({content: script});
      while (queue.length) {
        const batch = queue.splice(0, 25);
        const jobs: PrototypeJob[] = batch.map((i) => ({level: rows[i].level, plan: rows[i].plan, seed: rows[i].seed, fps: rows[i].fps}));
        const res = await page.evaluate((js: PrototypeJob[]) => js.map((j) => (globalThis as any).BP.runPrototypeJob(j)), jobs);
        batch.forEach((i, k) => (outcomes[i] = res[k]));
        done += batch.length;
        if (done % 1000 < 25) process.stderr.write(`  ${done}/${rows.length} replayed, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
      }
      await page.close();
    }),
  );
  const chromeVersion = browser.version();
  await browser.close();

  const bySource: Record<string, {runs: number; identical: number}> = {};
  const mismatches: {id: string; source: string; fps: number; diffs: string[]}[] = [];
  rows.forEach((r, i) => {
    const key = `${r.source} @ ${r.fps} fps`;
    const s = (bySource[key] ??= {runs: 0, identical: 0});
    s.runs++;
    const diffs = compareRun(r, outcomes[i]);
    if (diffs.length) mismatches.push({id: r.id, source: r.source, fps: r.fps, diffs});
    else s.identical++;
  });
  const summary = {
    date: new Date().toISOString().slice(0, 10),
    chromium: chromeVersion,
    recordedRuns: rows.length,
    recordedWithoutResult: errors,
    identical: rows.length - mismatches.length,
    mismatched: mismatches.length,
    bySource,
    firstMismatches: mismatches.slice(0, 20),
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (args.out) {
    mkdirSync(path.dirname(path.resolve(GAME_DIR, args.out)), {recursive: true});
    writeFileSync(path.resolve(GAME_DIR, args.out), JSON.stringify(summary, null, 2) + '\n');
  }
  process.exitCode = mismatches.length ? 1 : 0;
}

await main();
