/**
 * Item 7: what the new levers (charge timing, Kicker aim) change on the current
 * sites. Information for item 8, which retunes the sites with a solver; the
 * sites are not retuned here.
 *
 * For each site, a seeded sample of plans within par is taken from the golden
 * census (so each has a known default result). Each plan is re-run with its
 * columns, tools and placement order kept and:
 *   - timing: every charge given a random time (0 to 2 s in 1/8 s steps);
 *   - aim: every Kicker given a random direction (of 8), default timing;
 *   - both: random time and aim.
 * The runs use the game's rules (plain ticks, the site's own physics-noise seed).
 *
 * Writes reports/levers.json and golden/levers.jsonl.gz, the golden result of
 * every lever plan run here (checked by `npm run golden` and, a subset, by
 * `npm test`; S0 and the cross-engine check draw their lever plans from it).
 *
 *   node scripts/levers.ts [--plans 150,150,250] [--variants 4] [--workers N]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import {readGolden, type GoldenEntry} from '../test/lib/golden.ts';
import {runPool, type PlanJob} from '../test/lib/pool.ts';
import {parsePlanId, planId, withLevers, type Plan} from '../test/lib/plans.ts';
import {PROTOTYPE_LEVELS as LEVELS} from '../src/sim/levels.ts'; // item 7 measured the prototype's sites
import {AIMS, PROTOTYPE_HIT_RULE} from '../src/sim/sim.ts';
import {Mulberry32} from '../src/sim/rng.ts';
import type {CensusEntry} from './lib/census-sets.ts';

const {values: args} = parseArgs({options: {plans: {type: 'string', default: '150,150,250'}, variants: {type: 'string', default: '4'}, workers: {type: 'string'}}});
const PLANS = args.plans!.split(',').map(Number);
const K = +args.variants!;
const workers = +(args.workers ?? availableParallelism());
const KINDS = ['timing', 'aim', 'both'] as const;
type Kind = (typeof KINDS)[number];

const golden = readGolden();
const size = (e: GoldenEntry) => e.p.split('>').length;

interface Run {
  level: number;
  base: GoldenEntry;
  kind: Kind;
  plan: Plan;
}
const runs: Run[] = [];
const sampled: GoldenEntry[][] = [];
for (let l = 0; l < LEVELS.length; l++) {
  const rng = new Mulberry32(7000 + l);
  const pool = golden.filter((e) => e.l === l && size(e) <= LEVELS[l].par);
  // Seeded sample without replacement (partial Fisher-Yates).
  const a = [...pool];
  const n = Math.min(PLANS[l] ?? PLANS[0], a.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng.next() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  const picked = a.slice(0, n);
  sampled.push(picked);
  for (const base of picked) {
    const plan = parsePlanId(base.p, LEVELS[l]);
    const kicks = plan.some((s) => s[2] === 'kick');
    for (const kind of KINDS) {
      if (kind !== 'timing' && !kicks) continue;
      for (let k = 0; k < K; k++) runs.push({level: l, base, kind, plan: withLevers(plan, rng, kind)});
    }
  }
}
console.error(`${runs.length} lever runs over ${sampled.flat().length} plans`);
const t0 = Date.now();
const out = await runPool(runs.map((r): PlanJob => ({level: LEVELS[r.level], plan: r.plan, hitRule: PROTOTYPE_HIT_RULE})), workers, (done) => {
  if (done % 1000 < 20) console.error(`  ${done}/${runs.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
});
const errors = out.filter((o) => o.error);
if (errors.length) throw new Error(`${errors.length} runs failed, first: ${errors[0].error}`);

// Lever goldens
const entries: CensusEntry[] = runs.map((r, i) => {
  const res = out[i].result!;
  return {l: r.level, p: planId(r.plan, LEVELS[r.level]), s: res.stars, z: res.zone, st: res.standing, ok: res.ok, n: res.neighborHit, sc: res.score, t: res.simT, k: out[i].ticks, h: out[i].hash};
});
const seen = new Set<string>();
const unique = entries.filter((e) => !seen.has(e.l + '|' + e.p) && seen.add(e.l + '|' + e.p));
mkdirSync(path.join(GAME_DIR, 'golden'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'golden/levers.jsonl.gz'), gzipSync(unique.map((e) => JSON.stringify(e)).join('\n') + '\n', {level: 9}));

// Report
const pct = (k: number, n: number) => (n ? Math.round((1000 * k) / n) / 10 : null);
const shares = (rs: {stars: number; ok: boolean; neighborHit: boolean}[]) => ({
  runs: rs.length,
  threeStar: pct(rs.filter((r) => r.stars === 3).length, rs.length),
  twoStarOrMore: pct(rs.filter((r) => r.stars >= 2).length, rs.length),
  oneStarOrMore: pct(rs.filter((r) => r.stars >= 1).length, rs.length),
  leftStanding: pct(rs.filter((r) => !r.ok).length, rs.length),
  neighbourHit: pct(rs.filter((r) => r.neighborHit).length, rs.length),
});
const sites = LEVELS.map((L, l) => {
  const base = sampled[l];
  const idx = runs.map((r, i) => (r.level === l ? i : -1)).filter((i) => i >= 0);
  const byKind = Object.fromEntries(KINDS.map((kind) => [kind, shares(idx.filter((i) => runs[i].kind === kind).map((i) => out[i].result!))]));
  // Per plan: the best star count over its lever variants against its default.
  const perPlan = base.map((e) => {
    const mine = idx.filter((i) => runs[i].base === e);
    const best = Math.max(...mine.map((i) => out[i].result!.stars));
    return {e, best, n: mine.length};
  });
  const bestPlans = (stars: number) => idx.filter((i) => out[i].result!.stars === stars).map((i) => entries[i].p);
  const top = Math.max(...idx.map((i) => out[i].result!.stars), ...base.map((e) => e.s));
  // Neighbour hits by the Kickers' horizontal aim (aim-only runs whose Kickers all lean one way).
  const lean = (r: Run) => {
    const xs = r.plan.filter((s) => s[2] === 'kick').map((s) => Math.round(Math.cos(((s[4] ?? 0) * Math.PI) / 4) * 1000));
    return xs.every((x) => x > 0) ? 'east' : xs.every((x) => x < 0) ? 'west' : xs.every((x) => x === 0) ? 'vertical' : 'mixed';
  };
  const aimRuns = idx.filter((i) => runs[i].kind === 'aim');
  const byLean = Object.fromEntries(['east', 'west', 'vertical', 'mixed'].map((k) => [k, shares(aimRuns.filter((i) => lean(runs[i]) === k).map((i) => out[i].result!))]));
  const hitsByName: Record<string, Record<string, number>> = {};
  for (const i of aimRuns) {
    const h = out[i].hit;
    if (!h) continue;
    (hitsByName[lean(runs[i])] ??= {})[h] = ((hitsByName[lean(runs[i])] ??= {})[h] ?? 0) + 1;
  }
  return {
    site: `0${l + 1} ${L.name} (par ${L.par})`,
    plansSampled: base.length,
    plansWithAKicker: base.filter((e) => e.p.includes('K')).length,
    defaults: shares(base.map((e) => ({stars: e.s, ok: e.ok, neighborHit: e.n}))),
    withLevers: byKind,
    perPlan: {
      bestVariantBeatsDefault: perPlan.filter((p) => p.best > p.e.s).length,
      bestVariantWorseThanDefault: perPlan.filter((p) => p.best < p.e.s).length,
      reachThreeStars: {default: base.filter((e) => e.s === 3).length, someVariant: perPlan.filter((p) => p.best === 3).length},
      reachTwoStarsOrMore: {default: base.filter((e) => e.s >= 2).length, someVariant: perPlan.filter((p) => p.best >= 2).length},
    },
    bestStarsSeen: {default: Math.max(...base.map((e) => e.s)), withLevers: Math.max(...idx.map((i) => out[i].result!.stars))},
    leverPlansAtTheTop: {stars: top, count: bestPlans(top).length, examples: bestPlans(top).slice(0, 8)},
    aimOnlyByKickerLean: byLean,
    aimOnlyNeighbourHitsByLean: hitsByName,
  };
});
const summary = {
  date: new Date().toISOString().slice(0, 10),
  method: `Per site, a seeded sample of golden plans within par (${PLANS.join(', ')} plans), each re-run ${K} times per lever kind with its columns, tools and order kept: random times 0 to 2 s in 1/8 s steps for every charge (timing), random directions of ${AIMS.length} for every Kicker (aim, default timing), or both. Plans without a Kicker get timing runs only. Game rules, site noise seed.`,
  leverPlans: unique.length,
  sites,
  seconds: Math.round((Date.now() - t0) / 1000),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/levers.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
