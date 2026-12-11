/**
 * Study S0, full run (COUNCIL_REVIEW.md section 8; PLAN.md Stage A gate).
 *
 * 1. Repeatability (the gate): each site's winning plans (3 stars, or within
 *    par with 2 or more stars on a site where none earns 3) re-run with 10 seeds
 *    at 30, 60 and 120 fps. A seed drives frame-time jitter (+-25%) and slow
 *    motion is on, as on a phone. Pass: >= 99% of re-runs keep the star count.
 *    The final state hash is compared too.
 * 2. Robustness (information for the solver, backlog item 8): the same plans
 *    with 10 other physics-noise seeds, the council's own re-run method
 *    (gen_followup.py rel3). It measures how much a win depends on the exact
 *    fragments a blast throws, which the game fixes per site.
 *
 *   node scripts/s0.ts [--seeds 10] [--workers N]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import {readGolden, winningPlans, jobFor, goldenDiff, type GoldenEntry} from '../test/lib/golden.ts';
import {runPool, type PlanJob} from '../test/lib/pool.ts';
import {LEVELS} from '../src/sim/levels.ts';

const {values: args} = parseArgs({options: {seeds: {type: 'string', default: '10'}, workers: {type: 'string'}}});
const SEEDS = +args.seeds!;
const workers = +(args.workers ?? availableParallelism());
const FPS = [30, 60, 120];

const golden = readGolden();
const wins = winningPlans(golden, (l) => LEVELS[l].par);
const t0 = Date.now();
const progress = (label: string, total: number) => (done: number) => {
  if (done % 2000 < 20) console.error(`  ${label}: ${done}/${total}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
};

// 1. Repeatability
const rep: {e: GoldenEntry; job: PlanJob}[] = [];
for (const e of wins) for (const fps of FPS) for (let seed = 1; seed <= SEEDS; seed++) rep.push({e, job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed, slowMotion: true})});
const repOut = await runPool(rep.map((r) => r.job), workers, progress('repeatability', rep.length));

// 2. Robustness to physics noise
const rob: {e: GoldenEntry; job: PlanJob}[] = [];
for (const e of wins) for (let k = 0; k < SEEDS; k++) rob.push({e, job: jobFor(e, {noiseSeed: LEVELS[e.l].seed + 1 + k})});
const robOut = await runPool(rob.map((r) => r.job), workers, progress('robustness', rob.length));

const sites = [0, 1, 2].map((l) => {
  const plans = wins.filter((e) => e.l === l);
  const repRuns = rep.map((r, i) => ({...r, o: repOut[i]})).filter((r) => r.e.l === l);
  const kept = repRuns.filter((r) => r.o.result?.stars === r.e.s).length;
  const identical = repRuns.filter((r) => goldenDiff(r.e, r.o).length === 0).length;
  const perPlanRep = plans.map((e) => {
    const rs = repRuns.filter((r) => r.e === e);
    return rs.filter((r) => r.o.result?.stars === e.s).length / Math.max(1, rs.length);
  });
  const robRuns = rob.map((r, i) => ({...r, o: robOut[i]})).filter((r) => r.e.l === l);
  const perPlanRob = plans.map((e) => {
    const rs = robRuns.filter((r) => r.e === e);
    return rs.filter((r) => r.o.result?.stars === e.s).length / Math.max(1, rs.length);
  });
  const sorted = [...perPlanRob].sort((a, b) => a - b);
  const robKept = robRuns.filter((r) => r.o.result?.stars === r.e.s).length;
  const starMix: Record<number, number> = {};
  for (const r of robRuns) starMix[r.o.result?.stars ?? -1] = (starMix[r.o.result?.stars ?? -1] ?? 0) + 1;
  return {
    site: `0${l + 1} ${LEVELS[l].name}`,
    winningPlans: plans.length,
    winsAre: plans.length ? `${Math.min(...plans.map((e) => e.s))}+ stars` : 'none',
    repeatability: {
      reRuns: repRuns.length,
      keptStars: kept,
      keptShare: repRuns.length ? kept / repRuns.length : null,
      identicalFinalState: identical,
      plansBelow99: perPlanRep.filter((x) => x < 0.99).length,
    },
    robustness: {
      reRuns: robRuns.length,
      keptStars: robKept,
      keptShare: robRuns.length ? robKept / robRuns.length : null,
      starMix,
      plansKeepingAll: perPlanRob.filter((x) => x === 1).length,
      plansKeepingAtLeast90: perPlanRob.filter((x) => x >= 0.9).length,
      medianPlanKeeps: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null,
      worstPlanKeeps: sorted.length ? sorted[0] : null,
    },
  };
});

const allRep = rep.length;
const allKept = rep.filter((r, i) => repOut[i].result?.stars === r.e.s).length;
const perPlanAll = wins.map((e) => {
  const idx = rep.map((r, i) => (r.e === e ? i : -1)).filter((i) => i >= 0);
  return idx.filter((i) => repOut[i].result?.stars === e.s).length / idx.length;
});
const summary = {
  date: new Date().toISOString().slice(0, 10),
  seedsPerPlan: SEEDS,
  frameRates: FPS,
  method: 'Repeatability: Playback at each frame rate, frame times jittered +-25% by the seed, prototype slow motion on. Robustness: plain ticks with physics-noise seeds site.seed+1 .. site.seed+N.',
  gate: {
    rule: '>= 99% of re-runs keep the star count, for every winning plan',
    reRuns: allRep,
    keptStars: allKept,
    keptShare: allRep ? allKept / allRep : null,
    plansBelow99: perPlanAll.filter((x) => x < 0.99).length,
    pass: allRep > 0 && perPlanAll.every((x) => x >= 0.99),
  },
  sites,
  seconds: Math.round((Date.now() - t0) / 1000),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/s0.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
process.exitCode = summary.gate.pass ? 0 : 1;
