/**
 * Option (b) of the item 8 pivot, measured: does less physics noise make wins depend
 * on the plan, or does the collapse amplify any small difference (chaos)?
 *
 * The noise is scaled without touching the simulation: every physics draw goes
 * through the Sim's `rng` option, and every use of a draw u in fire() and split()
 * is affine in u (sizes, offsets, velocities, spin), so returning 0.5 + s * (u - 0.5)
 * moves every random quantity to mean + s * (value - mean). s = 1 is the game's noise
 * (bit-identical), s = 0 is no noise. The same seed gives the same draws at every s
 * (common random numbers).
 *
 * For each site, plan and scale it runs 20 seeds and records stars, zone share,
 * standing share, neighbour hits and where the debris ended up (area-weighted
 * 5th, 50th and 95th percentiles and centroid of the building's pieces along x).
 * Sites and plans are from item 8's searches (DECISIONS.md, item 8 rows), with the
 * game's neighbour-hit rule from fb213bc passed explicitly.
 *
 * Usage: node scripts/noise-scale.ts [--workers 4] [--out reports/noise-scale.json]
 */
import {writeFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {Mulberry32, type Rng} from '../src/sim/rng.ts';
import {runPlan} from '../src/sim/run.ts';
import type {LevelDef} from '../src/sim/levels.ts';
import type {HitRule} from '../src/sim/sim.ts';
import {parsePlanId} from '../test/lib/plans.ts';

const HIT: HitRule = {bigArea: 60, bigSpeed: 0.2, smallSpeed: null};
const SCALES = [1, 0.5, 0.25, 0.1, 0.03, 0.01, 0.001, 0];
const SEEDS = Array.from({length: 20}, (_, i) => 101 + i);

const site = (name: string, d: Partial<LevelDef>): LevelDef => ({name, budget: 4000, tip: '', seed: 1, neighbors: [], par: 2, ...d}) as LevelDef;
/** Each site with its plans; `pairs` are [lever plan, the same plan with default timing and aim]. */
const CASES: {L: LevelDef; plans: string[]; pairs: [string, string][]}[] = [
  {
    L: site('6x2, no neighbours', {floors: 6, bays: 2, bay: 48, x0: 120, zone: [105, 390], par: 1}),
    plans: ['C0R', 'C0R@500', 'C0R@1000', 'K0R', 'K0R@0/E', 'K0R@0/NE'],
    pairs: [['C0R@500', 'C0R'], ['C0R@1000', 'C0R'], ['K0R@0/NE', 'K0R']],
  },
  {
    L: site('6x2, bakery', {floors: 6, bays: 2, bay: 48, x0: 130, zone: [105, 370], par: 1, neighbors: [{x: 24, w: 56, h: 44, name: 'bakery'}]}),
    plans: ['K0R@0/NE', 'K0R', 'C0R', 'C1R'],
    pairs: [['K0R@0/NE', 'K0R']],
  },
  {
    L: site('7x3, bakery', {floors: 7, bays: 3, bay: 42, x0: 120, zone: [95, 400], par: 2, neighbors: [{x: 25, w: 50, h: 40, name: 'bakery'}]}),
    plans: ['C0R@0>K2l@1625/NE', 'C0R>K2l', 'C2r@625>K0R@1000/E', 'C2r>K0R', 'C0R>C0r'],
    pairs: [['C0R@0>K2l@1625/NE', 'C0R>K2l'], ['C2r@625>K0R@1000/E', 'C2r>K0R']],
  },
];

class ScaledRng implements Rng {
  private readonly u: Mulberry32;
  private readonly s: number;
  constructor(seed: number, s: number) {
    this.u = new Mulberry32(seed);
    this.s = s;
  }
  next(): number {
    return 0.5 + this.s * (this.u.next() - 0.5);
  }
}

interface Job {c: number; plan: string; s: number; seed: number}
interface Out {stars: number; zone: number; standing: number; hit: boolean; q05: number; q50: number; q95: number; cx: number}

function run(j: Job): Out {
  const L = CASES[j.c].L;
  const {sim, result} = runPlan(L, parsePlanId(j.plan, L), {rng: new ScaledRng(j.seed, j.s), hitRule: HIT});
  const pieces = sim.bodies.filter((b) => b.tower).map((b) => ({x: b.position.x, a: b.w * b.h})).sort((p, q) => p.x - q.x);
  const total = pieces.reduce((t, p) => t + p.a, 0);
  const q = (f: number) => {
    let acc = 0;
    for (const p of pieces) if ((acc += p.a) >= f * total) return p.x;
    return pieces[pieces.length - 1].x;
  };
  const cx = pieces.reduce((t, p) => t + p.x * p.a, 0) / total;
  return {stars: result.stars, zone: result.zone, standing: result.standing, hit: result.neighborHit, q05: q(0.05), q50: q(0.5), q95: q(0.95), cx};
}

if (!isMainThread) {
  parentPort!.on('message', (j: Job | null) => {
    if (j === null) process.exit(0);
    parentPort!.postMessage(run(j));
  });
} else {
  const arg = (k: string, d: string) => {
    const i = process.argv.indexOf(k);
    return i > 0 ? process.argv[i + 1] : d;
  };
  const workers = Number(arg('--workers', String(Math.min(4, availableParallelism()))));
  const outPath = arg('--out', 'reports/noise-scale.json');
  const jobs: Job[] = [];
  CASES.forEach((k, c) => k.plans.forEach((plan) => SCALES.forEach((s) => SEEDS.forEach((seed) => jobs.push({c, plan, s, seed})))));
  const results = new Array<Out>(jobs.length);
  const t0 = Date.now();
  let next = 0;
  await Promise.all(
    Array.from({length: workers}, () => {
      const w = new Worker(new URL(import.meta.url));
      return new Promise<void>((done, fail) => {
        let at = -1;
        const feed = () => {
          if (next >= jobs.length) return w.postMessage(null);
          at = next++;
          w.postMessage(jobs[at]);
        };
        w.on('message', (o: Out) => {
          results[at] = o;
          feed();
        });
        w.on('error', fail);
        w.on('exit', () => done());
        feed();
      });
    }),
  );

  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const sd = (v: number[]) => {
    const m = mean(v);
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  };
  const r1 = (x: number) => Math.round(x * 10) / 10, r3 = (x: number) => Math.round(x * 1000) / 1000;
  const cell = (c: number, plan: string, s: number) => results.filter((_, i) => jobs[i].c === c && jobs[i].plan === plan && jobs[i].s === s);
  const stats = (o: Out[]) => ({
    threeStars: o.filter((x) => x.stars === 3).length,
    stars: [0, 1, 2, 3].map((n) => o.filter((x) => x.stars === n).length),
    hits: o.filter((x) => x.hit).length,
    zone: {mean: r3(mean(o.map((x) => x.zone))), sd: r3(sd(o.map((x) => x.zone)))},
    standing: {mean: r3(mean(o.map((x) => x.standing))), sd: r3(sd(o.map((x) => x.standing)))},
    debris: Object.fromEntries((['q05', 'q50', 'q95', 'cx'] as const).map((k) => [k, {mean: r1(mean(o.map((x) => x[k]))), sd: r1(sd(o.map((x) => x[k])))}])),
  });
  const sites = CASES.map((k, c) => ({
    site: k.L.name,
    level: {floors: k.L.floors, bays: k.L.bays, bay: k.L.bay, x0: k.L.x0, zone: k.L.zone, par: k.L.par, neighbors: k.L.neighbors},
    plans: Object.fromEntries(k.plans.map((plan) => [plan, Object.fromEntries(SCALES.map((s) => [String(s), stats(cell(c, plan, s))]))])),
    /** Mean shift of the debris (lever plan minus its default version) against the spread across seeds. */
    leverEffect: k.pairs.map(([lv, df]) => ({
      lever: lv,
      default: df,
      byScale: Object.fromEntries(
        SCALES.map((s) => {
          const a = cell(c, lv, s), b = cell(c, df, s);
          const shift = mean(a.map((x) => x.cx)) - mean(b.map((x) => x.cx));
          const spread = Math.sqrt((sd(a.map((x) => x.cx)) ** 2 + sd(b.map((x) => x.cx)) ** 2) / 2);
          return [String(s), {centroidShift: r1(shift), spreadSd: r1(spread), ratio: spread > 0 ? r1(Math.abs(shift) / spread) : null}];
        }),
      ),
    })),
  }));
  /** One line per scale: the spread across seeds, relative to s = 1, as the median over every site and plan. */
  const median = (v: number[]) => {
    const w = [...v].sort((a, b) => a - b);
    return w.length % 2 ? w[(w.length - 1) / 2] : (w[w.length / 2 - 1] + w[w.length / 2]) / 2;
  };
  const curve = Object.fromEntries(
    SCALES.map((s) => {
      const rel = (k: (o: Out) => number) =>
        median(
          CASES.flatMap((kk, c) =>
            kk.plans.map((plan) => {
              const base = sd(cell(c, plan, 1).map(k));
              return base > 0 ? sd(cell(c, plan, s).map(k)) / base : NaN;
            }),
          ).filter((x) => !Number.isNaN(x)),
        );
      return [String(s), {centroidSd: r3(rel((o) => o.cx)), zoneShareSd: r3(rel((o) => o.zone)), edge95Sd: r3(rel((o) => o.q95))}];
    }),
  );
  const report = {
    date: new Date().toISOString().slice(0, 10),
    question: 'Option (b): does scaling down the physics noise make results depend on the plan, or does the collapse amplify any small difference?',
    method:
      'Every physics draw u becomes 0.5 + s * (u - 0.5) through the Sim rng option (all uses are affine in u, so each random quantity becomes mean + s * deviation; s = 1 is the game, bit for bit). 20 seeds (101-120) per site, plan and scale; the game neighbour-hit rule (pieces over 60 sq units above 0.2 units/ms, dust ignored). Debris: area-weighted percentiles and centroid of the building pieces along x at the end. scripts/noise-scale.ts',
    scales: SCALES,
    seeds: SEEDS,
    spreadRelativeToFullNoise: curve,
    sites,
    runs: jobs.length,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({spreadRelativeToFullNoise: curve, runs: jobs.length, seconds: report.seconds}));
}
