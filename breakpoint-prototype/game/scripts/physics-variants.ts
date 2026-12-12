/**
 * Can a physics change let timing and aim carry a lesson? Measured, not adopted.
 *
 * Item 8 found that timing and aim move the debris less than the collapse's spread
 * across seeds, and scripts/noise-scale.ts showed the spread is chaos: it stays even
 * at 1/1000 of the noise. Two changes could alter that ratio:
 * - no splitting: a piece that hits hard no longer breaks in two. Whether it splits
 *   is a threshold on impact speed, so a tiny difference can flip it;
 * - a stronger Kicker: its push (1.6 in fire()) times 2 or 3, so aim moves more.
 * Both are applied from outside the game code: splitting by replacing split() with a
 * no-op on the instance, the Kicker by scaling its aim vectors, which fire() uses
 * only to push (k * vector). Variant 'game' is the game unchanged.
 *
 * For each variant, site and plan it runs 20 seeds at full noise and at 1/1000 of it
 * (the chaos check), and reports for each pair [lever plan, the same plan with
 * default timing and aim] the shift of the debris over the spread across seeds.
 * A pair can carry a lesson if some zone edge separates the two plans' debris on at
 * least 90% of seeds each, which needs a shift of about 2.6 spreads (normal
 * approximation: 2 x 1.28).
 *
 * Usage: node scripts/physics-variants.ts [--workers 4] [--out reports/physics-variants.json]
 */
import {writeFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {Mulberry32, type Rng} from '../src/sim/rng.ts';
import {applyPlan} from '../src/sim/run.ts';
import type {LevelDef} from '../src/sim/levels.ts';
import {Sim, type HitRule, type SimOptions} from '../src/sim/sim.ts';
import {parsePlanId} from '../test/lib/plans.ts';

type Any = any;
const HIT: HitRule = {bigArea: 60, bigSpeed: 0.2, smallSpeed: null};
const SCALES = [1, 0.001];
const SEEDS = Array.from({length: 20}, (_, i) => 101 + i);
const VARIANTS: Record<string, {kick: number; splits: boolean}> = {
  game: {kick: 1, splits: true},
  noSplit: {kick: 1, splits: false},
  kick2: {kick: 2, splits: true},
  kick3: {kick: 3, splits: true},
  noSplitKick3: {kick: 3, splits: false},
};

const site = (name: string, d: Partial<LevelDef>): LevelDef => ({name, budget: 4000, tip: '', seed: 1, neighbors: [], par: 2, ...d}) as LevelDef;
const CASES: {L: LevelDef; pairs: [string, string][]}[] = [
  {
    L: site('6x2, no neighbours', {floors: 6, bays: 2, bay: 48, x0: 120, zone: [105, 390], par: 1}),
    pairs: [['K0R@0/NE', 'K0R'], ['K0R@0/W', 'K0R'], ['K2R@0/E', 'K2R'], ['K3M@0/E', 'K3M'], ['C0R>K3L@500/E', 'C0R>K3L'], ['C0R>C0M@500', 'C0R>C0M']],
  },
  {
    L: site('6x2, bakery', {floors: 6, bays: 2, bay: 48, x0: 130, zone: [105, 370], par: 1, neighbors: [{x: 24, w: 56, h: 44, name: 'bakery'}]}),
    pairs: [['K0R@0/NE', 'K0R'], ['K0L@0/E', 'K0L'], ['C0L>K3L@500/E', 'C0L>K3L']],
  },
  {
    L: site('7x3, bakery', {floors: 7, bays: 3, bay: 42, x0: 120, zone: [95, 400], par: 2, neighbors: [{x: 25, w: 50, h: 40, name: 'bakery'}]}),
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

class VariantSim extends Sim {
  constructor(opts: SimOptions, v: {kick: number; splits: boolean}) {
    super(opts);
    const self = this as Any;
    if (v.kick !== 1) self.aimVec = self.aimVec.map((a: {x: number; y: number}) => ({x: a.x * v.kick, y: a.y * v.kick}));
    if (!v.splits) self.split = () => {};
  }
}

interface Job {v: string; c: number; plan: string; s: number; seed: number}
interface Out {stars: number; zone: number; standing: number; hit: boolean; q05: number; q95: number; cx: number}

function run(j: Job): Out {
  const L = CASES[j.c].L;
  const sim = new VariantSim({level: L, rng: new ScaledRng(j.seed, j.s), hitRule: HIT}, VARIANTS[j.v]);
  applyPlan(sim, parsePlanId(j.plan, L));
  const result = sim.runToEnd();
  const pieces = sim.bodies.filter((b) => b.tower).map((b) => ({x: b.position.x, a: b.w * b.h})).sort((p, q) => p.x - q.x);
  const total = pieces.reduce((t, p) => t + p.a, 0);
  const q = (f: number) => {
    let acc = 0;
    for (const p of pieces) if ((acc += p.a) >= f * total) return p.x;
    return pieces[pieces.length - 1].x;
  };
  return {stars: result.stars, zone: result.zone, standing: result.standing, hit: result.neighborHit, q05: q(0.05), q95: q(0.95), cx: pieces.reduce((t, p) => t + p.x * p.a, 0) / total};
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
  const outPath = arg('--out', 'reports/physics-variants.json');
  const jobs: Job[] = [];
  for (const v of Object.keys(VARIANTS))
    CASES.forEach((k, c) => {
      const plans = [...new Set(k.pairs.flat())];
      for (const plan of plans) for (const s of SCALES) for (const seed of SEEDS) jobs.push({v, c, plan, s, seed});
    });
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
  const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;
  const cell = (v: string, c: number, plan: string, s: number) => results.filter((_, i) => jobs[i].v === v && jobs[i].c === c && jobs[i].plan === plan && jobs[i].s === s);
  const KEYS = ['cx', 'q05', 'q95'] as const;
  const report = {
    date: new Date().toISOString().slice(0, 10),
    question: 'Can a physics change (no splitting, a stronger Kicker) make timing and aim move the debris by more than the spread across seeds?',
    method:
      'Variants applied from outside the game code (split() replaced by a no-op; Kicker aim vectors scaled). 20 seeds (101-120) per variant, site and plan, at full noise and at 1/1000 of it; the game neighbour-hit rule. For each pair [lever plan, default plan]: the shift of the debris centroid and of its 5th and 95th area percentiles, over the pooled spread across seeds. A shift of about 2.6 spreads lets a zone edge separate the two plans on 90% of seeds each. scripts/physics-variants.ts',
    variants: VARIANTS,
    results: Object.fromEntries(
      Object.keys(VARIANTS).map((v) => [
        v,
        CASES.map((k, c) => ({
          site: k.L.name,
          pairs: k.pairs.map(([lv, df]) => {
            const a = cell(v, c, lv, 1), b = cell(v, c, df, 1);
            const sep = Object.fromEntries(
              KEYS.map((key) => {
                const shift = mean(a.map((x) => x[key])) - mean(b.map((x) => x[key]));
                const spread = Math.sqrt((sd(a.map((x) => x[key])) ** 2 + sd(b.map((x) => x[key])) ** 2) / 2);
                return [key, {shift: r1(shift), spread: r1(spread), ratio: spread > 0 ? r2(Math.abs(shift) / spread) : null}];
              }),
            );
            const chaos = (plan: string) => {
              const full = sd(cell(v, c, plan, 1).map((x) => x.cx)), tiny = sd(cell(v, c, plan, 0.001).map((x) => x.cx));
              return full > 0 ? r2(tiny / full) : null;
            };
            const summary = (o: Out[]) => ({threeStars: o.filter((x) => x.stars === 3).length, zone: r2(mean(o.map((x) => x.zone))), standing: r2(mean(o.map((x) => x.standing))), hits: o.filter((x) => x.hit).length});
            return {
              lever: lv,
              default: df,
              bestRatio: Math.max(...KEYS.map((key) => sep[key].ratio ?? 0)),
              separation: sep,
              leverPlan: summary(a),
              defaultPlan: summary(b),
              chaosRatio: {lever: chaos(lv), default: chaos(df)},
            };
          }),
        })),
      ]),
    ),
    runs: jobs.length,
    seconds: 0,
  };
  report.seconds = Math.round((Date.now() - t0) / 1000);
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
  for (const v of Object.keys(VARIANTS))
    for (const s of report.results[v])
      for (const p of s.pairs)
        console.log(`${v.padEnd(13)} ${s.site.padEnd(19)} ${(p.lever + ' vs ' + p.default).padEnd(38)} best ${String(p.bestRatio).padStart(5)} | 3* ${p.leverPlan.threeStars}/${p.defaultPlan.threeStars} standing ${p.leverPlan.standing}/${p.defaultPlan.standing} | chaos ${p.chaosRatio.lever}/${p.chaosRatio.default}`);
  console.log(JSON.stringify({runs: jobs.length, seconds: report.seconds}));
}
