/**
 * 20-stage build (PLAN.md item 18): par-2 stages. Runs every two-charge plan
 * with default settings (two distinct columns, each a Charge or a site-aimed
 * Kicker, fired in placement order 0.25 s apart) on a geometry the content spike
 * explored (out/spike/geo-<id>.geo.json), and caches each final state as
 * explore.ts does, so zones and steel patterns can be scored offline
 * (scripts/spike/fit-pairs.ts). As in explore.ts, the zone reaches the physics
 * only through its side, and steel only refuses a charge.
 *
 *   node scripts/spike/explore-pairs.ts <geo id>...               every default pair at the site seed
 *   node scripts/spike/explore-pairs.ts <geo id> --ids a,b --design   the given plans on the design seeds 3001..3020
 *
 * Cache: out/spike/pairs-<id>.jsonl, resumable.
 */
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {readFileSync, existsSync, appendFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {Sim} from '../../src/sim/sim.ts';
import {applyPlan} from '../../src/sim/run.ts';
import type {LevelDef} from '../../src/sim/levels.ts';
import {parsePlanId} from '../../test/lib/plans.ts';
import {type Geo, type Fin, levelOf, SIDES, DESIGN_SEEDS} from './explore.ts';

/** Every default two-charge plan id on a geometry, in placement order. */
export function pairIds(g: Geo): string[] {
  const cols: string[] = [];
  for (let f = 0; f < g.floors; f++) for (let c = 0; c < 3; c++) cols.push(`${f}${SIDES[c]}`);
  const out: string[] = [];
  for (const a of cols) for (const b of cols) if (a !== b) for (const ta of 'CK') for (const tb of 'CK') out.push(`${ta}${a}>${tb}${b}`);
  return out;
}

function runOne(L: LevelDef, id: string, seed: number): Fin {
  const sim = new Sim({level: L, noiseSeed: seed});
  applyPlan(sim, parsePlanId(id, L));
  sim.detonate();
  while (sim.state !== 'done') {
    sim.tick();
    if (sim.hit) return {k: id + '#' + seed, st: 1, hit: sim.hit.nb, t: sim.ticks};
  }
  const r = sim.result!;
  const out: Fin = {k: id + '#' + seed, st: r.standing, hit: null, h: sim.stateHash(), t: sim.ticks};
  if (r.standing < 0.3) {
    const b: number[] = [];
    for (const x of sim.bodies) if (x.tower) b.push(Math.round(x.position.x * 1000) / 1000, Math.round(x.w * x.h * 1000) / 1000);
    out.b = b;
  }
  return out;
}

if (!isMainThread) {
  parentPort!.on('message', ({L, jobs}: {L: LevelDef; jobs: [string, number][]}) => parentPort!.postMessage(jobs.map(([id, s]) => runOne(L, id, s))));
} else if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const {values: o, positionals} = parseArgs({allowPositionals: true, options: {ids: {type: 'string'}, design: {type: 'boolean', default: false}, seeds: {type: 'string'}}});
  const dir = path.join(process.cwd(), 'out/spike');
  const workers = Array.from({length: 4}, () => new Worker(new URL(import.meta.url)));
  for (const id of positionals) {
    const t0 = Date.now();
    const g: Geo = JSON.parse(readFileSync(path.join(dir, `geo-${id}.geo.json`), 'utf8'));
    const L = levelOf(g);
    const file = path.join(dir, `pairs-${g.id}.jsonl`);
    const done = new Set<string>();
    if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) if (line) done.add(JSON.parse(line).k);
    const ids = o.ids ? o.ids.split(',') : pairIds(g);
    const seeds = o.seeds ? o.seeds.split(',').map(Number) : o.design ? DESIGN_SEEDS : [1];
    const jobs: [string, number][] = [];
    for (const p of ids) for (const s of seeds) jobs.push([p, s]);
    const todo = jobs.filter(([p, s]) => !done.has(p + '#' + s));
    let next = 0, ran = 0;
    await Promise.all(workers.map((w) => (async () => {
      while (next < todo.length) {
        const batch = todo.slice(next, next + 12);
        next += batch.length;
        const res: Fin[] = await new Promise((ok) => {
          w.once('message', ok);
          w.postMessage({L, jobs: batch});
        });
        appendFileSync(file, res.map((r) => JSON.stringify(r)).join('\n') + '\n');
        ran += res.length;
        if (ran % 600 < 12) console.error(`  ${g.id}: ${ran}/${todo.length} ${Math.round((Date.now() - t0) / 1000)} s`);
      }
    })()));
    console.error(`${g.id}: ${todo.length} runs (${jobs.length - todo.length} cached) in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  await Promise.all(workers.map((w) => w.terminate()));
}
