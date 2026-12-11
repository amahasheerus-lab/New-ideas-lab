/** Golden results: the census output (golden/census.jsonl.gz) and checks against it. */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {parsePlanId} from './plans.ts';
import type {PlanOutcome, PlanJob} from './pool.ts';
import {LEVELS, PROTOTYPE_LEVELS, type LevelDef} from '../../src/sim/levels.ts';
import {PROTOTYPE_HIT_RULE} from '../../src/sim/sim.ts';

/** One plan's golden result (compact keys; see scripts/lib/census-sets.ts). */
export interface GoldenEntry {
  l: number;
  p: string;
  s: number;
  z: number;
  st: number;
  ok: boolean;
  n: boolean;
  sc: number;
  t: number;
  k: number;
  h: string;
  /** The site definition `l` indexes, attached by readGolden (not stored in the file). */
  site?: LevelDef;
}

export const GOLDEN_FILE = fileURLToPath(new URL('../../golden/census.jsonl.gz', import.meta.url));
/** Item 7: golden results of plans that set timing and aim (written by scripts/levers.ts). */
export const LEVER_GOLDEN_FILE = fileURLToPath(new URL('../../golden/levers.jsonl.gz', import.meta.url));
/** Item 8: golden results on the sites the game plays (LEVELS), written by scripts/census.ts. */
export const SITE_GOLDEN_FILE = fileURLToPath(new URL('../../golden/sites.jsonl.gz', import.meta.url));

/**
 * The site list each golden file's `l` indexes. The census and lever goldens were
 * run on the prototype's three sites, which the game no longer plays (item 8), so
 * they keep checking the rules and physics on those sites.
 */
export function sitesOf(file: string): readonly LevelDef[] {
  return file === GOLDEN_FILE || file === LEVER_GOLDEN_FILE ? PROTOTYPE_LEVELS : LEVELS;
}

export function readGolden(file = GOLDEN_FILE): GoldenEntry[] {
  const sites = sitesOf(file);
  return gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean).map((l) => {
    const e = JSON.parse(l) as GoldenEntry;
    return {...e, site: sites[e.l]};
  });
}

/** The site definition of a golden entry. */
export const siteOfEntry = (e: GoldenEntry): LevelDef => e.site ?? LEVELS[e.l];

/**
 * The job that re-runs a golden entry. Entries on the prototype's sites keep the
 * prototype's neighbour-hit rule, which they were recorded with (item 8 changed
 * the game's rule); entries on the game's sites use the game's rule.
 */
export function jobFor(e: GoldenEntry, extra: Partial<PlanJob> = {}): PlanJob {
  const site = siteOfEntry(e);
  return {level: site, plan: parsePlanId(e.p, site), ...(PROTOTYPE_LEVELS.includes(site) ? {hitRule: PROTOTYPE_HIT_RULE} : {}), ...extra};
}

/** Label for reports: "site 01 C0L" (the site's number in its own list). */
export const entryLabel = (e: GoldenEntry): string => `site ${String(e.l + 1).padStart(2, '0')} ${e.p}`;

/** Differences between a golden entry and a re-run (empty when identical). */
export function goldenDiff(e: GoldenEntry, o: PlanOutcome): string[] {
  if (o.error || !o.result) return [`error: ${o.error ?? 'no result'}`];
  const r = o.result;
  const pairs: [string, unknown, unknown][] = [
    ['stars', e.s, r.stars], ['zone', e.z, r.zone], ['standing', e.st, r.standing], ['ok', e.ok, r.ok],
    ['neighbourHit', e.n, r.neighborHit], ['score', e.sc, r.score], ['simT', e.t, r.simT], ['ticks', e.k, o.ticks], ['hash', e.h, o.hash],
  ];
  return pairs.filter(([, a, b]) => !Object.is(a, b)).map(([k, a, b]) => `${k} ${a} -> ${b}`);
}

/**
 * A fixed, stratified subset for the quick test run: per site, every n-th plan
 * of each star count, so wins, near misses and failures are all covered.
 */
export function goldenSubset(all: GoldenEntry[], perGroup = 25): GoldenEntry[] {
  const out: GoldenEntry[] = [];
  for (const l of siteIndices(all)) {
    for (let s = 0; s <= 3; s++) {
      for (const n of [false, true]) {
        const g = all.filter((e) => e.l === l && e.s === s && e.n === n);
        const step = Math.max(1, Math.ceil(g.length / perGroup));
        for (let i = 0; i < g.length; i += step) out.push(g[i]);
      }
    }
  }
  return out;
}

/** The site indices present in a set of entries, in order. */
export function siteIndices(all: GoldenEntry[]): number[] {
  return [...new Set(all.map((e) => e.l))].sort((a, b) => a - b);
}

/** Plans that earned the site's best result: 3 stars, or within par with 2 or more stars where no plan earns 3. */
export function winningPlans(all: GoldenEntry[], threeOn?: (level: number) => boolean): GoldenEntry[] {
  const out: GoldenEntry[] = [];
  const par = (l: number) => siteOfEntry(all.find((e) => e.l === l)!).par;
  for (const l of siteIndices(all)) {
    const site = all.filter((e) => e.l === l);
    const three = site.filter((e) => e.s === 3);
    // `threeOn` lets another plan set use the census's definition of a win for the site (item 7's lever plans).
    const useThree = threeOn ? threeOn(l) : three.length > 0;
    out.push(...(useThree ? three : site.filter((e) => e.s >= 2 && e.p.split('>').length <= par(l))));
  }
  return out;
}
