/**
 * Item 8: field-by-field account of what retuning Sites 01 and 02 moved. Re-runs
 * the council's census plans of the prototype's Sites 01 and 02 (golden/census.jsonl.gz,
 * prototype rule) on the retuned sites (LEVELS, game rule), where the plan still
 * fits the new building, and counts per golden field how many results changed.
 * Writes reports/site-diff.json.
 *
 *   node scripts/site-diff.ts [--workers N]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {GAME_DIR} from './lib/chromium.ts';
import {LEVELS, PROTOTYPE_LEVELS} from '../src/sim/levels.ts';
import {readGolden, goldenDiff, type GoldenEntry} from '../test/lib/golden.ts';
import {runPool} from '../test/lib/pool.ts';
import {parsePlanId} from '../test/lib/plans.ts';

const {values: args} = parseArgs({options: {workers: {type: 'string'}}});
const old = readGolden().filter((e) => e.l < LEVELS.length && LEVELS[e.l].name === PROTOTYPE_LEVELS[e.l].name);
const fits = (e: GoldenEntry) => {
  try {
    const L = LEVELS[e.l];
    return parsePlanId(e.p, L).every(([f, c, t]) => f < L.floors && c <= L.bays) && parsePlanId(e.p, L).reduce((a, s) => a + (s[2] === 'kick' ? 900 : 500), 0) <= L.budget;
  } catch {
    return false;
  }
};
const kept = old.filter(fits);
const t0 = Date.now();
const out = await runPool(kept.map((e) => ({level: e.l, plan: parsePlanId(e.p, LEVELS[e.l])})), +(args.workers ?? availableParallelism()));
const FIELDS = ['stars', 'zone', 'standing', 'ok', 'neighbourHit', 'score', 'simT', 'ticks', 'hash'];
const sites = LEVELS.map((L, l) => {
  const idx = kept.map((e, i) => (e.l === l ? i : -1)).filter((i) => i >= 0);
  const moved = Object.fromEntries(FIELDS.map((f) => [f, idx.filter((i) => goldenDiff(kept[i], out[i]).some((d) => d.startsWith(f + ' '))).length]));
  const starsUp = idx.filter((i) => (out[i].result?.stars ?? 0) > kept[i].s).length, starsDown = idx.filter((i) => (out[i].result?.stars ?? 0) < kept[i].s).length;
  const pct = (k: number) => Math.round((1000 * k) / Math.max(1, idx.length)) / 10;
  return {
    site: `${String(l + 1).padStart(2, '0')} ${L.name}`,
    councilPlans: old.filter((e) => e.l === l).length,
    fitNewSite: idx.length,
    fieldsMoved: moved,
    starsUp,
    starsDown,
    old: {threeStar: pct(idx.filter((i) => kept[i].s === 3).length), oneOrMore: pct(idx.filter((i) => kept[i].s >= 1).length), neighbourHit: pct(idx.filter((i) => kept[i].n).length)},
    new: {threeStar: pct(idx.filter((i) => out[i].result?.stars === 3).length), oneOrMore: pct(idx.filter((i) => (out[i].result?.stars ?? 0) >= 1).length), neighbourHit: pct(idx.filter((i) => out[i].result?.neighborHit).length)},
  };
});
const summary = {
  date: new Date().toISOString().slice(0, 10),
  why: 'Every geometry field of Sites 01 and 02 changed (floors, bay, x0, zone, par, budget, neighbour position) and the neighbour-hit rule changed, so every result field is expected to move; this counts how many did. Plans that do not fit the new building (a floor it no longer has, or over budget) are left out.',
  sites,
  seconds: Math.round((Date.now() - t0) / 1000),
};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/site-diff.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
