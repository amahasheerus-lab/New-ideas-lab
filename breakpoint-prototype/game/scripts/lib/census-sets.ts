/** Census entries and the plan sets of the council's census table (COUNCIL_REVIEW.md 4.4). */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';
import {GAME_DIR} from './chromium.ts';
import {PROTOTYPE_LEVELS as LEVELS} from '../../src/sim/levels.ts'; // the council's census ran on the prototype's sites
import {parsePlanId} from '../../test/lib/plans.ts';

/** One plan's golden result: compact keys keep the file small. */
export interface CensusEntry {
  /** site index */
  l: number;
  /** plan id (test/lib/plans.ts planId) */
  p: string;
  /** stars */
  s: number;
  /** share of rubble in the zone */
  z: number;
  /** share still standing */
  st: number;
  /** came down */
  ok: boolean;
  /** neighbour hit */
  n: boolean;
  /** score */
  sc: number;
  /** simulated seconds to the result */
  t: number;
  /** ticks run */
  k: number;
  /** final state hash */
  h: string;
}

export const CENSUS_FILE = path.join(GAME_DIR, 'golden/census.jsonl.gz');

export function readCensus(file = CENSUS_FILE): CensusEntry[] {
  return gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const size = (e: CensusEntry) => e.p.split('>').length;
const maxFloor = (e: CensusEntry) => Math.max(...parsePlanId(e.p, LEVELS[e.l]).map(([f]) => f));

/**
 * The rows of the council's census table, as predicates over the plan space.
 * `sample3` holds "level|plan" keys of the council's random 3-charge samples
 * (run ids census-L1-s3-* and census-L2-s3-*).
 */
export function censusSets(sample3: Set<string>): {site: number; label: string; test: (e: CensusEntry) => boolean}[] {
  const inSample = (e: CensusEntry) => sample3.has(`${e.l}|${e.p}`);
  return [
    {site: 0, label: '1 (all)', test: (e) => size(e) === 1},
    {site: 0, label: '2 (all)', test: (e) => size(e) === 2},
    {site: 1, label: '1 (all)', test: (e) => size(e) === 1},
    {site: 1, label: '2 (all)', test: (e) => size(e) === 2},
    {site: 1, label: '3 (random sample)', test: (e) => size(e) === 3 && inSample(e)},
    {site: 2, label: '1 (all)', test: (e) => size(e) === 1},
    {site: 2, label: '2 (all)', test: (e) => size(e) === 2},
    {site: 2, label: '3 (random sample)', test: (e) => size(e) === 3 && inSample(e)},
    {site: 2, label: '3, all using only the two lowest floors', test: (e) => size(e) === 3 && maxFloor(e) <= 1},
    {site: 2, label: '4, all ground-floor columns (over par)', test: (e) => size(e) === 4},
  ];
}

export interface SetStats {
  plans: number;
  threeStar: number;
  oneStarOrMore: number;
  leftStanding: number;
  neighbourHit: number;
}

function stats(es: CensusEntry[]): SetStats {
  const n = es.length || 1;
  const pct = (k: number) => Math.round((1000 * k) / n) / 10;
  return {
    plans: es.length,
    threeStar: pct(es.filter((e) => e.s === 3).length),
    oneStarOrMore: pct(es.filter((e) => e.s >= 1).length),
    leftStanding: pct(es.filter((e) => !e.ok).length),
    neighbourHit: pct(es.filter((e) => e.n).length),
  };
}

export function censusRows(entries: CensusEntry[], council: CensusEntry[], sample3: Set<string>) {
  return censusSets(sample3).map((set) => ({
    site: `0${set.site + 1} ${LEVELS[set.site].name} (par ${LEVELS[set.site].par})`,
    charges: set.label,
    sim: stats(entries.filter((e) => e.l === set.site && set.test(e))),
    prototype: stats(council.filter((e) => e.l === set.site && set.test(e))),
  }));
}
