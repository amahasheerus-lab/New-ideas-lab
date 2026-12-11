/** Golden results: the census output (golden/census.jsonl.gz) and checks against it. */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {parsePlanId} from './plans.ts';
import type {PlanOutcome, PlanJob} from './pool.ts';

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
}

export const GOLDEN_FILE = fileURLToPath(new URL('../../golden/census.jsonl.gz', import.meta.url));
/** Item 7: golden results of plans that set timing and aim (written by scripts/levers.ts). */
export const LEVER_GOLDEN_FILE = fileURLToPath(new URL('../../golden/levers.jsonl.gz', import.meta.url));

export function readGolden(file = GOLDEN_FILE): GoldenEntry[] {
  return gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

export function jobFor(e: GoldenEntry, extra: Partial<PlanJob> = {}): PlanJob {
  return {level: e.l, plan: parsePlanId(e.p, e.l), ...extra};
}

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
  for (let l = 0; l < 3; l++) {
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

/** Plans that earned the site's best result: 3 stars, or within par with 2 or more stars where no plan earns 3. */
export function winningPlans(all: GoldenEntry[], par: (level: number) => number, threeOn?: (level: number) => boolean): GoldenEntry[] {
  const out: GoldenEntry[] = [];
  for (let l = 0; l < 3; l++) {
    const site = all.filter((e) => e.l === l);
    const three = site.filter((e) => e.s === 3);
    // `threeOn` lets another plan set use the census's definition of a win for the site (item 7's lever plans).
    const useThree = threeOn ? threeOn(l) : three.length > 0;
    out.push(...(useThree ? three : site.filter((e) => e.s >= 2 && e.p.split('>').length <= par(l))));
  }
  return out;
}
