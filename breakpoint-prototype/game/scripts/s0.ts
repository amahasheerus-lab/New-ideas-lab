/**
 * Study S0, full run (COUNCIL_REVIEW.md section 8; PLAN.md Stage A gate).
 *
 * 1. Repeatability (the gate): each site's winning plans (3 stars, or within
 *    par with 2 or more stars on a site where none earns 3) re-run with 10 seeds
 *    at 30, 60 and 120 fps. A seed drives frame-time jitter (+-25%) and slow
 *    motion is on, as on a phone. Pass: >= 99% of re-runs keep the star count.
 *    The final state hash is compared too.
 * 1b. Repeatability of plans with timing and aim (item 7): the same rule and
 *    re-runs for the winning plans among golden/levers.jsonl.gz (each site's
 *    win defined as for the census), plus a stratified sample of the other
 *    lever plans. Reported in `levers`; the script fails if it does not pass.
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
import {existsSync} from 'node:fs';
import {readGolden, winningPlans, jobFor, goldenDiff, goldenSubset, siteOfEntry, entryLabel, LEVER_GOLDEN_FILE, SITE_GOLDEN_FILE, type GoldenEntry} from '../test/lib/golden.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {siteMeta} from '../test/lib/sites.ts';
import {parsePlanId} from '../test/lib/plans.ts';
import {ACCEPT_MIN, ACCEPT_RUNS, acceptanceSeeds} from './lib/solver.ts';
import {runPool, type PlanJob} from '../test/lib/pool.ts';
import {PROTOTYPE_LEVELS} from '../src/sim/levels.ts';

const {values: args} = parseArgs({options: {seeds: {type: 'string', default: '10'}, workers: {type: 'string'}}});
const SEEDS = +args.seeds!;
const workers = +(args.workers ?? availableParallelism());
const FPS = [30, 60, 120];

const golden = readGolden();
const wins = winningPlans(golden);
const t0 = Date.now();
const progress = (label: string, total: number) => (done: number) => {
  if (done % 2000 < 20) console.error(`  ${label}: ${done}/${total}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
};

// 1. Repeatability
const rep: {e: GoldenEntry; job: PlanJob}[] = [];
for (const e of wins) for (const fps of FPS) for (let seed = 1; seed <= SEEDS; seed++) rep.push({e, job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed, slowMotion: true})});
const repOut = await runPool(rep.map((r) => r.job), workers, progress('repeatability', rep.length));

// 1b. Repeatability of plans with timing and aim (item 7)
const leverGolden = existsSync(LEVER_GOLDEN_FILE) ? readGolden(LEVER_GOLDEN_FILE) : [];
const leverWins = winningPlans(leverGolden, (l) => golden.some((e) => e.l === l && e.s === 3));
const winSet = new Set(leverWins);
const leverOthers = goldenSubset(leverGolden.filter((e) => !winSet.has(e)), 4);
const leverPlans = [...leverWins, ...leverOthers];
const lrep: {e: GoldenEntry; win: boolean; job: PlanJob}[] = [];
for (const e of leverPlans) for (const fps of FPS) for (let seed = 1; seed <= SEEDS; seed++) lrep.push({e, win: winSet.has(e), job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed, slowMotion: true})});
const lrepOut = await runPool(lrep.map((r) => r.job), workers, progress('lever repeatability', lrep.length));
const leverBlock = (() => {
  const runs = lrep.map((r, i) => ({...r, o: lrepOut[i]}));
  const perPlan = leverPlans.map((e) => {
    const rs = runs.filter((r) => r.e === e);
    return {e, kept: rs.filter((r) => r.o.result?.stars === e.s).length / Math.max(1, rs.length), identical: rs.every((r) => goldenDiff(r.e, r.o).length === 0)};
  });
  const winsKept = runs.filter((r) => r.win && r.o.result?.stars === r.e.s).length;
  return {
    rule: 'as the gate, for the winning plans among the lever plans; every re-run of every lever plan must also end in the golden final state',
    plans: leverPlans.length,
    winningPlans: leverWins.length,
    winningPlansBySite: [0, 1, 2].map((l) => leverWins.filter((e) => e.l === l).length),
    otherPlans: leverOthers.length,
    reRuns: runs.length,
    winReRuns: runs.filter((r) => r.win).length,
    winReRunsKeptStars: winsKept,
    identicalFinalState: runs.filter((r) => goldenDiff(r.e, r.o).length === 0).length,
    winningPlansBelow99: perPlan.filter((p) => winSet.has(p.e) && p.kept < 0.99).length,
    pass: runs.length > 0 && perPlan.every((p) => p.identical && (!winSet.has(p.e) || p.kept >= 0.99)),
    examples: leverWins.slice(0, 5).map((e) => `site 0${e.l + 1} ${e.p} (${e.s} stars)`),
  };
})();

// 2. Robustness to physics noise
const rob: {e: GoldenEntry; job: PlanJob}[] = [];
for (const e of wins) for (let k = 0; k < SEEDS; k++) rob.push({e, job: jobFor(e, {noiseSeed: siteOfEntry(e).seed + 1 + k})});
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
    site: `0${l + 1} ${PROTOTYPE_LEVELS[l].name}`,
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

// 3. The sites the game plays (item 8): the same gate for their winning plans
// (golden/sites.jsonl.gz), and the owner's acceptance test for each intended par
// plan: it keeps its stars in at least 18 of 20 new physics-noise seeds.
const siteGolden = existsSync(SITE_GOLDEN_FILE) ? readGolden(SITE_GOLDEN_FILE) : [];
const siteWins = siteGolden.filter((e) => e.s === 3);
const srep: {e: GoldenEntry; job: PlanJob}[] = [];
for (const e of siteWins) for (const fps of FPS) for (let seed = 1; seed <= SEEDS; seed++) srep.push({e, job: jobFor(e, {fps, jitter: 0.25, jitterSeed: seed, slowMotion: true})});
const srepOut = await runPool(srep.map((r) => r.job), workers, progress('game sites repeatability', srep.length));
const accJobs = LEVELS.flatMap((L, l) => acceptanceSeeds(L).map((noiseSeed) => ({l, job: {level: l, plan: parsePlanId(siteMeta(L).plan, L), noiseSeed} as PlanJob})));
const accOut = await runPool(accJobs.map((a) => a.job), workers);
const gameSites = (() => {
  const perPlan = siteWins.map((e) => {
    const rs = srep.map((r, i) => ({...r, o: srepOut[i]})).filter((r) => r.e === e);
    return {e, kept: rs.filter((r) => r.o.result?.stars === e.s).length / Math.max(1, rs.length), identical: rs.every((r) => goldenDiff(r.e, r.o).length === 0)};
  });
  const acceptance = LEVELS.map((L, l) => {
    const rs = accOut.filter((_, i) => accJobs[i].l === l);
    const kept = rs.filter((o) => o.result?.stars === 3).length;
    return {site: `${String(l + 1).padStart(2, '0')} ${L.name}`, plan: siteMeta(L).plan, seeds: `${L.seed + 1}..${L.seed + ACCEPT_RUNS}`, kept, of: ACCEPT_RUNS, pass: kept >= ACCEPT_MIN};
  });
  return {
    rule: 'gate as above for every 3-star plan in golden/sites.jsonl.gz; acceptance: each intended par plan keeps 3 stars in at least 18 of 20 new noise seeds',
    winningPlans: siteWins.length,
    winningPlansBySite: LEVELS.map((_, l) => siteWins.filter((e) => e.l === l).length),
    reRuns: srep.length,
    keptStars: srep.filter((r, i) => srepOut[i].result?.stars === r.e.s).length,
    identicalFinalState: srep.filter((r, i) => goldenDiff(r.e, srepOut[i]).length === 0).length,
    plansBelow99: perPlan.filter((p) => p.kept < 0.99).length,
    examples: siteWins.slice(0, 4).map(entryLabel),
    acceptance,
    pass: siteGolden.length > 0 && perPlan.every((p) => p.identical && p.kept >= 0.99) && acceptance.every((a) => a.pass),
  };
})();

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
  levers: leverBlock,
  gameSites,
  sites,
  seconds: Math.round((Date.now() - t0) / 1000),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/s0.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
process.exitCode = summary.gate.pass && leverBlock.pass && gameSites.pass ? 0 : 1;
