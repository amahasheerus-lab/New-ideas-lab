/** Item 8: the per-site solver run behind scripts/solve.ts (see there for what it reports). */
import {createHash} from 'node:crypto';
import {DEFAULT_TOOLS, type LevelDef} from '../../src/sim/levels.ts';
import {AIMS} from '../../src/sim/sim.ts';
import {scoreRound} from '../../src/sim/scoring.ts';
import {columnsOf, parsePlanId, planId, type Plan} from '../../test/lib/plans.ts';
import {HOLDOUT_SEEDS, type SiteMeta} from '../../test/lib/sites.ts';
import {
  Pool, samplePlans, allDefaultPlans, evaluate, localSearch, spaceSize, starsIgnoringPar, value, wilson, keyOf, canonical,
  acceptanceSeeds, ACCEPT_MIN, ACCEPT_RUNS, SCREEN_SEEDS, type Found, type Run,
} from './solver.ts';

/** A sample seed from the site's name, so a site's measures do not depend on its place in the sequence. */
const nameSeed = (L: LevelDef): number => parseInt(createHash('sha1').update(L.name).digest('hex').slice(0, 6), 16) * 100;

export interface SolveSizes {leversAtPar: number; leversBelow: number; defaultAtPar: number; defaultBelow: number; searchAtPar: number; searchBelow: number}

/** Stars with the site's par, from a run. */
export const starsOf = (L: LevelDef, r: Run, charges: number): number =>
  r.stopped ? 0 : scoreRound({zone: r.zone, standing: r.standing, neighborHit: r.hit, charges, par: L.par}).stars;

/** The hash of a site definition, so a report can be matched to the level data it was run on. */
export const siteHash = (L: LevelDef): string => createHash('sha1').update(JSON.stringify(L)).digest('hex').slice(0, 12);

export async function solveSite(pool: Pool, L: LevelDef, index: number, meta: SiteMeta, SIZES: SolveSizes) {
  const t0 = Date.now();
  const found = new Map<string, Found>();
  const record = (plans: Plan[], runs: Run[][]) => plans.forEach((p, i) => {
    const k = keyOf(L, p);
    if (!found.has(k)) found.set(k, {plan: canonical(p), key: k, game: runs[i][0], robust: null});
  });
  const coverage: Record<string, {exhaustive: number; random: number; search: number; spaceLevers: number; spaceDefault: number}> = {};
  const cov = (n: number) => (coverage[n] ??= {exhaustive: 0, random: 0, search: 0, spaceLevers: spaceSize(L, n, 'levers'), spaceDefault: spaceSize(L, n, 'default')});
  const maxN = L.par;

  // 1. Exhaustive: every default one-charge plan, and every one-charge plan fired at 0 s with every aim.
  // Only the tools the site offers (item 18: sites with the Charge alone); for the default tools the list is unchanged.
  const tools = L.tools ?? DEFAULT_TOOLS;
  const ex1: Plan[] = [...allDefaultPlans(L, 1)];
  for (const [f, c] of columnsOf(L)) {
    if (tools.includes('charge')) ex1.push([[f, c, 'charge', 0, null]]);
    if (tools.includes('kick')) for (let a = 0; a < AIMS.length; a++) ex1.push([[f, c, 'kick', 0, a]]);
  }
  record(ex1, await evaluate(pool, L, ex1));
  cov(1).exhaustive = ex1.length;

  // 2. Uniform random plans for each size within par: chance rates.
  const rates: Record<string, unknown> = {};
  const sampleWins: {mode: string; id: string; uses: boolean}[] = [];
  for (let n = 1; n <= maxN; n++) {
    for (const mode of ['levers', 'default'] as const) {
      const count = mode === 'levers' ? (n === maxN ? SIZES.leversAtPar : SIZES.leversBelow) : n === maxN ? SIZES.defaultAtPar : SIZES.defaultBelow;
      const plans = mode === 'default' && n === 1 ? allDefaultPlans(L, 1) : samplePlans(L, n, count, nameSeed(L) + 10 * n + (mode === 'levers' ? 1 : 2), mode);
      const runs = await evaluate(pool, L, plans);
      record(plans, runs);
      cov(n).random += plans.length;
      const stars = runs.map((r) => starsOf(L, r[0], n));
      const hist = [0, 1, 2, 3].map((s) => stars.filter((x) => x === s).length);
      const k3 = hist[3];
      rates[`${mode}:${n}`] = {
        plans: plans.length,
        exhaustive: mode === 'default' && n === 1,
        stars: {0: hist[0], 1: hist[1], 2: hist[2], 3: hist[3]},
        threeStar: k3 / plans.length,
        threeStarCI95: wilson(k3, plans.length),
        twoOrMore: (hist[2] + hist[3]) / plans.length,
        oneOrMore: (hist[1] + hist[2] + hist[3]) / plans.length,
        leftStanding: runs.filter((r) => !r[0].ok).length / plans.length,
        neighbourHit: runs.filter((r) => r[0].hit).length / plans.length,
      };
      plans.forEach((p, i) => stars[i] === 3 && sampleWins.push({mode, id: planId(p, L), uses: meta.uses(p, L)}));
    }
  }

  // 3. Local search at par and one below, from the best plans found (and the intended plan).
  const search: Record<string, unknown> = {};
  const intended = parsePlanId(meta.plan, L);
  for (const n of [maxN, maxN - 1].filter((x) => x >= 1)) {
    const pool0 = [...found.values()].filter((f) => f.plan.length === n).sort((a, b) => value(b.game) - value(a.game));
    const starts = [...(n === intended.length ? [intended] : []), ...pool0.slice(0, 8).map((f) => f.plan)];
    const before = found.size;
    const st = await localSearch(pool, L, starts, {target: 3, steps: 30, width: 36, maxPlans: n === maxN ? SIZES.searchAtPar : SIZES.searchBelow, seed: 77 + n}, found);
    cov(n).search += found.size - before;
    search[n] = {starts: starts.length, ...st};
  }

  // 4. Best result and par from data (stars ignoring par, at the site's own seed).
  const all = [...found.values()];
  const best = Math.max(...all.map((f) => starsIgnoringPar(f.game)));
  const reaching = all.filter((f) => starsIgnoringPar(f.game) === best);
  const parFromData = Math.min(...reaching.map((f) => f.plan.length));
  const atPar = reaching.filter((f) => f.plan.length === parFromData);

  // 5. Robustness: the intended plan on the 20 acceptance seeds and the 20 hold-out seeds; the solver's most robust plans too.
  const acc = acceptanceSeeds(L);
  const [ir] = await evaluate(pool, L, [intended], [L.seed, ...acc, ...HOLDOUT_SEEDS]);
  const game = ir[0];
  const kept = (rs: Run[]) => rs.filter((r) => starsOf(L, r, intended.length) >= starsOf(L, game, intended.length)).length;
  const intendedStars = starsOf(L, game, intended.length);
  const accKept = kept(ir.slice(1, 1 + ACCEPT_RUNS));
  const holdKept = kept(ir.slice(1 + ACCEPT_RUNS));
  const topRobust = atPar.filter((f) => f.robust !== null).sort((a, b) => (b.robust ?? 0) - (a.robust ?? 0) || value(b.game) - value(a.game)).slice(0, 5);
  const topAcc = topRobust.length ? await evaluate(pool, L, topRobust.map((f) => f.plan), acc) : [];

  // 6. Lesson: share of three-star plans within par that use it.
  const solverWins = all.filter((f) => f.plan.length <= L.par && starsOf(L, f.game, f.plan.length) === 3);
  const share = (xs: {uses: boolean}[]) => ({wins: xs.length, useLesson: xs.filter((x) => x.uses).length, share: xs.length ? xs.filter((x) => x.uses).length / xs.length : null});
  const lessonRandom = share(sampleWins);
  const lessonAll = share(solverWins.map((f) => ({uses: meta.uses(f.plan, L)})));

  const parRate = (mode: string) => (rates[`${mode}:${L.par}`] as {threeStar: number}).threeStar;
  return {
    site: `${String(index + 1).padStart(2, '0')} ${L.name}`,
    hash: siteHash(L),
    par: L.par,
    seed: L.seed,
    lesson: meta.lesson,
    tip: L.tip,
    best: {starsIgnoringPar: best, plansReachingIt: reaching.length, parFromData, examples: atPar.slice(0, 6).map((f) => f.key)},
    intended: {
      plan: meta.plan,
      charges: intended.length,
      game: {stars: intendedStars, zone: game.zone, standing: game.standing, neighbourHit: game.hit},
      usesLesson: meta.uses(intended, L),
      acceptance: {seeds: `${acc[0]}..${acc[acc.length - 1]}`, kept: accKept, of: ACCEPT_RUNS, pass: intendedStars === 3 && accKept >= ACCEPT_MIN},
      holdout: {seeds: `${HOLDOUT_SEEDS[0]}..${HOLDOUT_SEEDS[HOLDOUT_SEEDS.length - 1]}`, kept: holdKept, of: HOLDOUT_SEEDS.length},
    },
    mostRobustFound: topRobust.map((f, i) => ({plan: f.key, screening: `${f.robust}/${SCREEN_SEEDS.length}`, acceptance: `${topAcc[i].filter((r) => starsIgnoringPar(r) >= best).length}/${ACCEPT_RUNS}`, usesLesson: meta.uses(f.plan, L)})),
    chance: {atPar: {levers: parRate('levers'), default: parRate('default'), mean: (parRate('levers') + parRate('default')) / 2}, bySize: rates},
    lessonShare: {randomPlans: lessonRandom, allPlansRun: lessonAll, nonLessonExamples: solverWins.filter((f) => !meta.uses(f.plan, L)).slice(0, 6).map((f) => f.key)},
    search,
    coverage: Object.fromEntries(Object.entries(coverage).map(([n, c]) => [n, {...c, plansRun: c.exhaustive + c.random + c.search, shareOfLeverSpace: (c.exhaustive + c.random + c.search) / c.spaceLevers}])),
    runs: pool.runs,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

