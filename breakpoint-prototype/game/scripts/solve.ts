/**
 * Item 8: the site solver. For every site the game plays (LEVELS), it searches
 * the plan space (with timing and aim) and reports:
 *
 *  - the best result found and the fewest charges that reach it (par from data);
 *  - the site's intended par plan (test/lib/sites.ts): its result, and whether it
 *    keeps its stars in at least 18 of 20 new physics-noise seeds (the owner's
 *    acceptance test), plus 20 hold-out seeds that nothing was tuned on;
 *  - how often random plans within par earn each star count (chance rates);
 *  - what share of winning plans use the site's lesson;
 *  - how much of the plan space each stage ran.
 *
 * Search strategy (DECISIONS.md, item 8): exhaustive where the space is small
 * (every default plan of one charge; every one-charge plan with its time at 0 s
 * and every aim), uniformly random plans for unbiased rates, then a local search
 * from the best plans found that climbs on robustness. No best plan is claimed
 * beyond the plans run: the report gives counts and the share of the space.
 *
 *   node scripts/solve.ts [--site 1] [--quick] [--workers N]
 *
 * Writes reports/solve.json (all sites only). --quick shrinks the samples, for a look.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {siteMeta} from '../test/lib/sites.ts';
import {Pool, ACCEPT_MIN, ACCEPT_RUNS} from './lib/solver.ts';
import {solveSite} from './lib/solve-site.ts';

const {values: args} = parseArgs({options: {site: {type: 'string'}, quick: {type: 'boolean', default: false}, workers: {type: 'string'}}});
const Q = args.quick;
/**
 * Thresholds (DECISIONS.md, item 8). Chance: random plans with par charges earn
 * 3 stars less often than this, with levers set at random and with defaults
 * (about half the council's 23% on the old Site 01). Lesson: at least this share
 * of three-star plans within par use the site's lesson. Steady: no site is easier
 * by chance than the one before it, give or take this much sampling slack.
 */
const CHANCE_CEILING = 0.12;
const LESSON_MIN = 0.9;
const STEADY_SLACK = 0.01;
const SIZES = {leversAtPar: Q ? 120 : 2400, leversBelow: Q ? 60 : 300, defaultAtPar: Q ? 80 : 400, defaultBelow: Q ? 60 : 200, searchAtPar: Q ? 150 : 900, searchBelow: Q ? 80 : 400};

const pool = new Pool(+(args.workers ?? availableParallelism()));
const which = args.site ? [+args.site - 1] : LEVELS.map((_, i) => i);
const sites: Awaited<ReturnType<typeof solveSite>>[] = [];
for (const i of which) {
  const before = pool.runs;
  const r = await solveSite(pool, LEVELS[i], i, siteMeta(LEVELS[i]), SIZES);
  r.runs = pool.runs - before;
  console.error(`site ${r.site}: best ${r.best.starsIgnoringPar}* par from data ${r.best.parFromData} (par ${r.par}); intended ${r.intended.plan} ${r.intended.game.stars}* acceptance ${r.intended.acceptance.kept}/20 holdout ${r.intended.holdout.kept}/20; chance at par ${(100 * r.chance.atPar.levers).toFixed(1)}% levers, ${(100 * r.chance.atPar.default).toFixed(1)}% default; lesson ${r.lessonShare.randomPlans.useLesson}/${r.lessonShare.randomPlans.wins} random wins, ${r.lessonShare.allPlansRun.useLesson}/${r.lessonShare.allPlansRun.wins} all; ${r.runs} runs, ${r.seconds} s`);
  sites.push(r);
}
await pool.close();

// Acceptance across the sequence (DECISIONS.md, item 8).
const checks = sites.map((s, k) => {
  const prev = k > 0 ? sites[k - 1] : null;
  return {
    site: s.site,
    intendedEarnsThreeStars: s.intended.game.stars === 3,
    intendedIsPar: s.intended.charges === s.par,
    parIsFromData: s.best.parFromData === s.par,
    robust18of20: s.intended.acceptance.pass,
    chanceBelowCouncilSite01: s.chance.atPar.levers < CHANCE_CEILING && s.chance.atPar.default < CHANCE_CEILING,
    lessonEnforced: (s.lessonShare.allPlansRun.share ?? 1) >= LESSON_MIN && s.intended.usesLesson,
    noHarderThanNext: prev === null || s.chance.atPar.mean <= prev.chance.atPar.mean + STEADY_SLACK,
  };
});
const summary = {
  date: new Date().toISOString().slice(0, 10),
  method: 'scripts/solve.ts; measures defined in DECISIONS.md (item 8)',
  thresholds: {acceptance: `${ACCEPT_MIN} of ${ACCEPT_RUNS} new noise seeds`, chanceCeiling: CHANCE_CEILING, lessonMin: LESSON_MIN, steadySlack: STEADY_SLACK},
  sizes: SIZES,
  quick: Q,
  pass: !args.site && !Q && checks.every((c) => Object.values(c).every((v) => v === true || typeof v === 'string')),
  checks,
  sites,
};
if (!args.site && !Q) {
  mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
  writeFileSync(path.join(GAME_DIR, 'reports/solve.json'), JSON.stringify(summary, null, 2) + '\n');
}
console.log(JSON.stringify({pass: summary.pass, checks}, null, 2));
process.exitCode = summary.pass || args.site || Q ? 0 : 1;
