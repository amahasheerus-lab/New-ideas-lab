/**
 * Census: runs the council's plan space (every plan in council-review/data
 * census + twincore) through the simulation as the game plays it (fixed ticks,
 * deterministic maths, the site's own noise seed). Writes:
 *
 *   golden/census.jsonl.gz   golden result for every plan (checked by scripts/golden.ts)
 *   reports/census.json      summary table, beside the council's prototype figures
 *
 *   node scripts/census.ts [--workers N]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import {readCouncilRows} from './lib/council.ts';
import {censusRows, type CensusEntry} from './lib/census-sets.ts';
import {runPool} from '../test/lib/pool.ts';
import {planId} from '../test/lib/plans.ts';
import {PROTOTYPE_LEVELS} from '../src/sim/levels.ts';
import {PROTOTYPE_HIT_RULE} from '../src/sim/sim.ts';

const {values: args} = parseArgs({options: {workers: {type: 'string'}}});
const workers = +(args.workers ?? availableParallelism());

const council = readCouncilRows().filter((r) => r.source === 'census' || r.source === 'twincore');
const seen = new Map<string, {level: number; plan: (typeof council)[number]['plan']}>();
for (const r of council) seen.set(`${r.level}|${planId(r.plan, PROTOTYPE_LEVELS[r.level])}`, {level: r.level, plan: r.plan});
const jobs = [...seen.values()];
console.error(`${jobs.length} distinct plans from the council's census and Twin Core runs`);

const t0 = Date.now();
const out = await runPool(jobs.map((j) => ({level: PROTOTYPE_LEVELS[j.level], plan: j.plan, hitRule: PROTOTYPE_HIT_RULE})), workers, (done) => {
  if (done % 1000 < 20) console.error(`  ${done}/${jobs.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
});
const errors = out.filter((o) => o.error);
if (errors.length) throw new Error(`${errors.length} runs failed, first: ${errors[0].error}`);

const entries: CensusEntry[] = jobs.map((j, i) => {
  const r = out[i].result!;
  return {l: j.level, p: planId(j.plan, PROTOTYPE_LEVELS[j.level]), s: r.stars, z: r.zone, st: r.standing, ok: r.ok, n: r.neighborHit, sc: r.score, t: r.simT, k: out[i].ticks, h: out[i].hash};
});
entries.sort((a, b) => a.l - b.l || a.p.length - b.p.length || (a.p < b.p ? -1 : a.p > b.p ? 1 : 0));
mkdirSync(path.join(GAME_DIR, 'golden'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'golden/census.jsonl.gz'), gzipSync(entries.map((e) => JSON.stringify(e)).join('\n') + '\n', {level: 9}));

// Council's prototype figures for the same plan sets (seed 1, 60 fps).
const councilEntries: CensusEntry[] = [];
const cseen = new Set<string>();
for (const r of council) {
  const key = `${r.level}|${planId(r.plan, PROTOTYPE_LEVELS[r.level])}`;
  if (cseen.has(key) || !r.result) continue;
  cseen.add(key);
  const res = r.result as {stars: number; zone: number; standing: number; ok: boolean; neighborHit: boolean; score: number; simT: number};
  councilEntries.push({l: r.level, p: planId(r.plan, PROTOTYPE_LEVELS[r.level]), s: res.stars, z: res.zone, st: res.standing, ok: res.ok, n: res.neighborHit, sc: res.score, t: res.simT, k: 0, h: ''});
}
const sample3 = new Set(council.filter((r) => /^census-L\d-s3-/.test(r.id)).map((r) => `${r.level}|${planId(r.plan, PROTOTYPE_LEVELS[r.level])}`));
const summary = {
  date: new Date().toISOString().slice(0, 10),
  plans: entries.length,
  seconds: Math.round((Date.now() - t0) / 1000),
  rows: censusRows(entries, councilEntries, sample3),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/census.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
