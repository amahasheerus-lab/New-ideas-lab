/**
 * Content spike (PLAN.md item 13): run one-charge plans on physical geometries
 * and cache each run's final state, so zones and reinforced-column patterns can
 * be scored offline (scripts/spike/fit.ts).
 *
 * Why offline scoring is valid: a site's zone enters the physics only through
 * its side (the direction blast fragments are thrown and the automatic Kicker
 * aim, src/sim/sim.ts), and reinforced columns are built like any other column
 * (they only stop a charge being placed). So for a fixed geometry (floors, bay,
 * x0, neighbours, zone side) one run per plan and seed serves every zone and
 * every reinforced pattern. Candidates are then validated with the unchanged
 * solver (scripts/spike/validate.ts).
 *
 *   node scripts/spike/explore.ts <geoms.json> [--holdout]
 *
 * geoms.json: [{id, floors, bay, x0, neighbors: [{x, w, h, name}], side: 1 | -1}]
 * Per geometry it runs, at the site seed (1): every one-charge Charge at each of
 * the 17 times, every one-charge Kicker at the even times (0, 0.25 .. 2 s) and 8
 * aims, and every default one-charge plan; and every default one-charge plan on
 * the 20 acceptance seeds (2..21), plus the 20 hold-out seeds with --holdout. With --design it
 * runs only the default one-charge plans on 20 design seeds (3001..3020), disjoint from the
 * site seed, the acceptance seeds (2..21), the solver's screening seeds (1001..1006) and the
 * hold-out seeds (5001..5020), so zones can be chosen without looking at the acceptance seeds.
 * Runs stop at a neighbour hit (a hit caps the round at one star).
 * Cache: out/spike/geo-<id>.jsonl, one line per run, resumable.
 */
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {readFileSync, writeFileSync, existsSync, appendFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {Sim, AIMS, MAX_TIME_STEPS} from '../../src/sim/sim.ts';
import {applyPlan} from '../../src/sim/run.ts';
import type {LevelDef, NeighbourDef} from '../../src/sim/levels.ts';
import {parsePlanId} from '../../test/lib/plans.ts';

export interface Geo {
  id: string;
  floors: number;
  bay: number;
  x0: number;
  neighbors: NeighbourDef[];
  side: 1 | -1;
}

/** Final state of one run: standing share, neighbour hit, and (when it came down cleanly) every tower body's x and area. */
export interface Fin {
  k: string;
  st: number;
  hit: string | null;
  /** Flattened [x, area, x, area, ...] of tower bodies; only when standing < 0.3 and no hit. */
  b?: number[];
  h?: string;
  t?: number;
}

/** A level for a geometry, with a placeholder zone far out on the scored side (only its side matters to the physics). */
export function levelOf(g: Geo): LevelDef {
  const cx = g.x0 + g.bay;
  const z0 = cx + g.side * 1000;
  return {name: 'SPIKE ' + g.id, floors: g.floors, bays: 2, bay: g.bay, x0: g.x0, zone: [Math.min(z0, z0 + 2 * g.side), Math.max(z0, z0 + 2 * g.side)], budget: 99999, par: 1, neighbors: g.neighbors, tip: '', seed: 1};
}

export const SIDES = 'LMR';
/** Seeds for choosing zones without the acceptance seeds (see --design). */
export const DESIGN_SEEDS = Array.from({length: 20}, (_, k) => 3001 + k);
export const KICK_TIMES = Array.from({length: MAX_TIME_STEPS / 2 + 1}, (_, i) => 2 * i);
/** With --allkicks (and SPIKE_KICKS=all in fit.ts): Kickers at all 17 times. */
export const ALL_TIMES = Array.from({length: MAX_TIME_STEPS + 1}, (_, i) => i);

/** Every plan id this explorer runs at the site seed, and the default ids it runs on more seeds. */
export function planIds(g: Geo, kickTimes: readonly number[] = KICK_TIMES): {lever: string[]; defaults: string[]} {
  const lever: string[] = [], defaults: string[] = [];
  for (let f = 0; f < g.floors; f++) for (let c = 0; c < 3; c++) {
    const col = `${f}${SIDES[c]}`;
    defaults.push('C' + col, 'K' + col);
    for (let t = 0; t <= MAX_TIME_STEPS; t++) lever.push(`C${col}@${t * 125}`);
    for (const t of kickTimes) for (const a of AIMS) lever.push(`K${col}@${t * 125}/${a}`);
  }
  return {lever, defaults};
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
  const geoms: Geo[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const holdout = process.argv.includes('--holdout');
  const design = process.argv.includes('--design');
  const allKicks = process.argv.includes('--allkicks');
  const dir = path.join(process.cwd(), 'out/spike');
  mkdirSync(dir, {recursive: true});
  const workers = Array.from({length: 4}, () => new Worker(new URL(import.meta.url)));
  for (const g of geoms) {
    const t0 = Date.now();
    const L = levelOf(g);
    const file = path.join(dir, `geo-${g.id}.jsonl`);
    const meta = path.join(dir, `geo-${g.id}.geo.json`);
    if (existsSync(meta) && readFileSync(meta, 'utf8') !== JSON.stringify(g)) throw new Error(`geometry ${g.id} changed; use a new id`);
    writeFileSync(meta, JSON.stringify(g));
    const done = new Set<string>();
    if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) if (line) done.add(JSON.parse(line).k);
    const {lever, defaults} = planIds(g, allKicks ? ALL_TIMES : KICK_TIMES);
    const seeds = design ? DESIGN_SEEDS : [1, ...Array.from({length: 20}, (_, k) => 2 + k), ...(holdout ? Array.from({length: 20}, (_, k) => 5001 + k) : [])];
    const jobs: [string, number][] = [];
    for (const id of defaults) for (const s of seeds) jobs.push([id, s]);
    if (!design) for (const id of lever) jobs.push([id, 1]);
    const todo = jobs.filter(([id, s]) => !done.has(id + '#' + s));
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
