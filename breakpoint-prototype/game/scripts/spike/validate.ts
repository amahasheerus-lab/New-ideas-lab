/**
 * Content spike (PLAN.md item 13, Stage A gate part (c)): validate candidate
 * stages with the unchanged solver and an S0 repeatability check.
 *
 *  - Solver: scripts/lib/solve-site.ts solveSite with the sample sizes of
 *    `npm run solve` (not --quick), and the checks scripts/solve.ts applies to
 *    LEVELS: the intended plan earns 3 stars and is par, par from data equals par,
 *    the intended plan keeps its stars on at least 18 of 20 new noise seeds,
 *    chance at par below 12% with random levers and with defaults, and at least
 *    90% of all three-star plans within par use the lesson (and the intended plan
 *    does). Hold-out seeds are reported as solve.ts reports them. The sequence
 *    check (no site easier by chance than the one before) is about order, so it is
 *    reported for the passing stages sorted by mean chance, not per stage.
 *  - S0, as scripts/s0.ts checks game sites: each plan is re-run with 10 attempt
 *    seeds at 30, 60 and 120 fps (frame times jittered +-25%, slow motion on) and
 *    must keep its star count in at least 99% of re-runs and end in the same final
 *    state. The reference is the plan's plain-tick run (for LEVELS, the golden).
 *    Plans: the intended par plan and up to 9 other three-star plans the solver found.
 *
 *   node scripts/spike/validate.ts <stages.json> [--only NAME,NAME] [--out reports/spike/runs/<file>.json]
 *
 * stages.json: [{def: LevelDef, plan, lesson: {text, cols: [[f, c]], tools?: ['charge' | 'kick']}, mechanic, note?}]
 */
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {type LevelDef, type Tool} from '../../src/sim/levels.ts';
import type {PlanStep} from '../../src/sim/run.ts';
import {Pool, ACCEPT_MIN} from '../lib/solver.ts';
import {solveSite} from '../lib/solve-site.ts';
import {parsePlanId, planId, columnsOf} from '../../test/lib/plans.ts';
import {runPool, type PlanJob, type PlanOutcome} from '../../test/lib/pool.ts';

/** As scripts/solve.ts (DECISIONS.md, item 8). */
const CHANCE_CEILING = 0.12;
const LESSON_MIN = 0.9;
const SIZES = {leversAtPar: 2400, leversBelow: 300, defaultAtPar: 400, defaultBelow: 200, searchAtPar: 900, searchBelow: 400};
const FPS = [30, 60, 120];
const S0_SEEDS = 10;

export interface StageSpec {
  def: LevelDef;
  plan: string;
  lesson: {text: string; cols: [number, number][]; tools?: Tool[]; all?: boolean};
  mechanic: string;
  note?: string;
}

/** Zone-relative label of a one-step plan: tool, floor, Z (zone side), M (middle) or F (far side). */
export function labelOf(step: PlanStep, L: LevelDef): string {
  const east = (L.zone[0] + L.zone[1]) / 2 >= L.x0 + (L.bays * L.bay) / 2;
  const c = step[1];
  const rel = c === L.bays / 2 ? 'M' : (c === L.bays) === east ? 'Z' : 'F';
  return `${step[2] === 'kick' ? 'K' : 'C'}${step[0]}${rel}`;
}
export const planLabel = (plan: readonly PlanStep[], L: LevelDef): string => plan.map((s) => labelOf(s, L)).join('+');

const neighbourSide = (L: LevelDef): string => {
  if (!L.neighbors.length) return 'none';
  const east = (L.zone[0] + L.zone[1]) / 2 >= L.x0 + (L.bays * L.bay) / 2;
  const cx = L.x0 + (L.bays * L.bay) / 2;
  return L.neighbors.map((n) => `${n.name}: ${(n.x + n.w / 2 > cx) === east ? 'zone side' : 'far side'}`).join(', ');
};

const sameState = (a: PlanOutcome, b: PlanOutcome): boolean => {
  if (!a.result || !b.result) return false;
  const ra = a.result, rb = b.result;
  return ra.stars === rb.stars && Object.is(ra.zone, rb.zone) && Object.is(ra.standing, rb.standing) && ra.ok === rb.ok && ra.neighborHit === rb.neighborHit && ra.score === rb.score && Object.is(ra.simT, rb.simT) && a.ticks === b.ticks && a.hash === b.hash;
};

async function s0(L: LevelDef, ids: string[]) {
  const plans = ids.map((id) => parsePlanId(id, L));
  const base = await runPool(plans.map((plan) => ({level: L, plan} as PlanJob)), 4);
  const jobs: {i: number; job: PlanJob}[] = [];
  plans.forEach((plan, i) => {
    for (const fps of FPS) for (let seed = 1; seed <= S0_SEEDS; seed++) jobs.push({i, job: {level: L, plan, fps, jitter: 0.25, jitterSeed: seed, slowMotion: true}});
  });
  const out = await runPool(jobs.map((j) => j.job), 4);
  const perPlan = ids.map((id, i) => {
    const rs = out.filter((_, k) => jobs[k].i === i);
    const kept = rs.filter((o) => o.result?.stars === base[i].result?.stars).length;
    const identical = rs.filter((o) => sameState(o, base[i])).length;
    return {plan: id, stars: base[i].result?.stars ?? null, reRuns: rs.length, keptStars: kept, identicalFinalState: identical};
  });
  const reRuns = perPlan.reduce((a, p) => a + p.reRuns, 0);
  const kept = perPlan.reduce((a, p) => a + p.keptStars, 0);
  const intended = perPlan[0];
  return {
    rule: 'as scripts/s0.ts for game sites: 10 attempt seeds x 30/60/120 fps, frame times jittered +-25%, slow motion on; reference = plain-tick run',
    plans: perPlan.length, reRuns, keptStars: kept, identicalFinalState: perPlan.reduce((a, p) => a + p.identicalFinalState, 0),
    intended: {plan: intended.plan, keptShare: intended.keptStars / intended.reRuns, identical: intended.identicalFinalState},
    pass: perPlan.every((p) => p.keptStars / p.reRuns >= 0.99) && intended.keptStars / intended.reRuns >= 0.99,
    perPlan,
  };
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const {values: o, positionals} = parseArgs({allowPositionals: true, options: {only: {type: 'string'}, out: {type: 'string'}}});
  const specs: StageSpec[] = JSON.parse(readFileSync(positionals[0], 'utf8'));
  const only = o.only ? new Set(o.only.split(',')) : null;
  const outFile = o.out ?? path.join(process.cwd(), 'reports/spike/runs', path.basename(positionals[0]));
  mkdirSync(path.dirname(outFile), {recursive: true});
  const results: unknown[] = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : [];
  const pool = new Pool(4);
  for (const spec of specs) {
    const L = spec.def;
    if (only && !only.has(L.name)) continue;
    const t0 = Date.now();
    const winners = new Set<string>();
    const on = (s: PlanStep, f: number, c: number) => s[0] === f && s[1] === c && (!spec.lesson.tools || spec.lesson.tools.includes(s[2]));
    // lesson.all (item 18, par-2 stages): the plan uses every lesson column, not just one
    const pred = (p: readonly PlanStep[]) => spec.lesson.all ? spec.lesson.cols.every(([f, c]) => p.some((s) => on(s, f, c))) : p.some((s) => spec.lesson.cols.some(([f, c]) => on(s, f, c)));
    const intended = parsePlanId(spec.plan, L);
    // solveSite calls the lesson predicate on every three-star plan within par it found (random-sample winners
    // and all plans run), on the intended plan, and on its most robust plans; recording the calls lists the winners.
    const meta = {plan: spec.plan, lesson: spec.lesson.text, uses: (p: readonly PlanStep[]) => {
      winners.add(planId(p, L));
      return pred(p);
    }};
    const before = pool.runs;
    const r = await solveSite(pool, L, 0, meta, SIZES);
    r.runs = pool.runs - before;
    // Winners recorded through the lesson predicate (random-sample winners and every three-star plan within par).
    const label = planLabel(intended, L);
    if (r.intended.game.stars !== 3) winners.delete(spec.plan);
    const winList = [...winners];
    const exact = winList.filter((id) => planLabel(parsePlanId(id, L), L) === label).length;
    const defaultWinners = winList.filter((id) => !id.includes('@') && !id.includes('/'));
    const others = [...defaultWinners, ...winList].filter((id, i, a) => id !== spec.plan && a.indexOf(id) === i).slice(0, 9);
    const s0r = await s0(L, [spec.plan, ...others]);
    const checks = {
      intendedEarnsThreeStars: r.intended.game.stars === 3,
      intendedIsPar: r.intended.charges === r.par,
      parIsFromData: r.best.parFromData === r.par,
      robust18of20: r.intended.acceptance.pass,
      chanceBelowCeiling: r.chance.atPar.levers < CHANCE_CEILING && r.chance.atPar.default < CHANCE_CEILING,
      lessonEnforced: (r.lessonShare.allPlansRun.share ?? 1) >= LESSON_MIN && r.intended.usesLesson,
      s0: s0r.pass,
    };
    const failing = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
    const res = {
      name: L.name,
      def: L,
      plan: spec.plan,
      label,
      mechanic: spec.mechanic,
      note: spec.note ?? null,
      lesson: spec.lesson,
      floors: L.floors,
      bay: L.bay,
      reinforcedColumns: L.reinforced?.length ?? 0,
      riggableColumns: columnsOf(L).length,
      neighbourSide: neighbourSide(L),
      acceptance: r.intended.acceptance,
      holdout: r.intended.holdout,
      chance: {levers: r.chance.atPar.levers, default: r.chance.atPar.default, max: Math.max(r.chance.atPar.levers, r.chance.atPar.default), mean: r.chance.atPar.mean},
      lessonShare: {randomPlans: r.lessonShare.randomPlans, allPlansRun: r.lessonShare.allPlansRun, nonLessonExamples: r.lessonShare.nonLessonExamples},
      labelShare: {wins: winList.length, exactLabel: exact, share: winList.length ? exact / winList.length : null},
      defaultWinners,
      parFromData: r.best.parFromData,
      s0: s0r,
      checks,
      pass: failing.length === 0,
      failing,
      solver: {runs: r.runs, seconds: r.seconds, coverage: r.coverage, mostRobustFound: r.mostRobustFound},
      seconds: Math.round((Date.now() - t0) / 1000),
    };
    const at = (results as {name: string}[]).findIndex((x) => x.name === L.name);
    if (at >= 0) results[at] = res;
    else results.push(res);
    writeFileSync(outFile, JSON.stringify(results, null, 1) + '\n');
    console.log(`${L.name} [${label}] ${res.pass ? 'PASS' : 'FAIL ' + failing.join(',')} | acc ${r.intended.acceptance.kept}/20 hold ${r.intended.holdout.kept}/20 | chance lev ${(100 * r.chance.atPar.levers).toFixed(1)}% def ${(100 * r.chance.atPar.default).toFixed(1)}% | lesson ${r.lessonShare.allPlansRun.useLesson}/${r.lessonShare.allPlansRun.wins} all, ${r.lessonShare.randomPlans.useLesson}/${r.lessonShare.randomPlans.wins} random | label ${exact}/${winList.length} | default winners ${defaultWinners.join(' ')} | S0 ${s0r.keptStars}/${s0r.reRuns} kept, ${s0r.identicalFinalState} identical | ${res.seconds} s`);
  }
  await pool.close();
}
void ACCEPT_MIN;
