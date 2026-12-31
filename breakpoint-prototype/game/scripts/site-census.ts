/**
 * Item 8: census of the sites the game plays (LEVELS), as scripts/census.ts is of
 * the prototype's. Per site it runs, with the game's rules and the site's seed:
 *   - every default plan of one charge and of two charges (every order and tool mix);
 *   - every one-charge plan fired at 0 s, with every aim for a Kicker;
 *   - a seeded sample of plans with timing and aim set (100 of one charge, 300 of two);
 *   - the intended par plan (test/lib/sites.ts).
 * Writes:
 *   golden/sites.jsonl.gz   golden result for every plan (checked by npm test and npm run golden)
 *   reports/site-census.json summary per site and plan set
 *
 *   node scripts/site-census.ts [--workers N]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import type {CensusEntry} from './lib/census-sets.ts';
import {DEFAULT_TOOLS, LEVELS} from '../src/sim/levels.ts';
import {AIMS} from '../src/sim/sim.ts';
import {runPool, type PlanJob} from '../test/lib/pool.ts';
import {columnsOf, parsePlanId, planId, type Plan} from '../test/lib/plans.ts';
import {siteMeta} from '../test/lib/sites.ts';
import {allDefaultPlans, samplePlans} from './lib/solver.ts';

const {values: args} = parseArgs({options: {workers: {type: 'string'}}});
const workers = +(args.workers ?? availableParallelism());

interface Job {l: number; set: string; plan: Plan}
const jobs: Job[] = [];
LEVELS.forEach((L, l) => {
  const seen = new Set<string>();
  const add = (set: string, plan: Plan) => {
    const id = planId(plan, L);
    if (seen.has(id)) return;
    seen.add(id);
    jobs.push({l, set, plan});
  };
  for (const p of allDefaultPlans(L, 1)) add('1 (all, default levers)', p);
  // only the tools the site offers (item 18: sites with the Charge alone); for the default tools the list is unchanged
  const tools = L.tools ?? DEFAULT_TOOLS;
  for (const [f, c] of columnsOf(L)) {
    if (tools.includes('charge')) add('1 at 0 s (all, every aim)', [[f, c, 'charge', 0, null]]);
    if (tools.includes('kick')) for (let a = 0; a < AIMS.length; a++) add('1 at 0 s (all, every aim)', [[f, c, 'kick', 0, a]]);
  }
  for (const p of allDefaultPlans(L, 2)) add('2 (all, default levers)', p);
  for (const p of samplePlans(L, 1, 100, 7100 + l, 'levers')) add('1 (random levers)', p);
  for (const p of samplePlans(L, 2, 300, 7200 + l, 'levers')) add('2 (random levers)', p);
  add('intended', parsePlanId(siteMeta(L).plan, L));
});
console.error(`${jobs.length} plans on ${LEVELS.length} sites`);
const t0 = Date.now();
const out = await runPool(jobs.map((j): PlanJob => ({level: j.l, plan: j.plan})), workers, (done) => {
  if (done % 500 < 20) console.error(`  ${done}/${jobs.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
});
const errors = out.filter((o) => o.error);
if (errors.length) throw new Error(`${errors.length} runs failed, first: ${errors[0].error}`);
const entries: (CensusEntry & {set: string})[] = jobs.map((j, i) => {
  const r = out[i].result!;
  return {l: j.l, p: planId(j.plan, LEVELS[j.l]), s: r.stars, z: r.zone, st: r.standing, ok: r.ok, n: r.neighborHit, sc: r.score, t: r.simT, k: out[i].ticks, h: out[i].hash, set: j.set};
});
mkdirSync(path.join(GAME_DIR, 'golden'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'golden/sites.jsonl.gz'), gzipSync(entries.map(({set: _set, ...e}) => JSON.stringify(e)).join('\n') + '\n', {level: 9}));

const pct = (k: number, n: number) => (n ? Math.round((1000 * k) / n) / 10 : null);
const summary = {
  date: new Date().toISOString().slice(0, 10),
  plans: entries.length,
  seconds: Math.round((Date.now() - t0) / 1000),
  rows: LEVELS.flatMap((L, l) =>
    [...new Set(entries.filter((e) => e.l === l).map((e) => e.set))].map((set) => {
      const es = entries.filter((e) => e.l === l && e.set === set);
      return {
        site: `${String(l + 1).padStart(2, '0')} ${L.name} (par ${L.par})`,
        plans: set,
        count: es.length,
        threeStar: pct(es.filter((e) => e.s === 3).length, es.length),
        twoOrMore: pct(es.filter((e) => e.s >= 2).length, es.length),
        oneOrMore: pct(es.filter((e) => e.s >= 1).length, es.length),
        leftStanding: pct(es.filter((e) => !e.ok).length, es.length),
        neighbourHit: pct(es.filter((e) => e.n).length, es.length),
      };
    }),
  ),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/site-census.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
