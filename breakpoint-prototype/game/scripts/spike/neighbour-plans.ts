/**
 * Content spike: what a stage's neighbour does, plan by plan. For a stage built on
 * a neighbour geometry, and the same building without the neighbour (its twin),
 * over every cached plan on the stage's riggable columns at the site seed and the
 * default plans on seeds 2..21: how many hit the neighbour, and how many of those
 * would earn three stars (par 1) in the twin with the same zone.
 *
 *   node scripts/spike/neighbour-plans.ts <stages.json> <stage name> <geo> <twin geo>
 */
import {readFileSync} from 'node:fs';
import {loadGeo, wins} from './fit.ts';
import type {StageSpec} from './validate.ts';

const [file, name, gid, tid] = process.argv.slice(2);
const spec = (JSON.parse(readFileSync(file, 'utf8')) as StageSpec[]).find((s) => s.def.name === name)!;
const G = loadGeo(gid), T = loadGeo(tid);
const [a, b] = spec.def.zone;
const rig = (k: string) => {
  const m = /^[CK](\d)([LMR])/.exec(k)!;
  return !spec.def.reinforced?.some(([f, c]) => f === +m[1] && c === 'LMR'.indexOf(m[2]));
};
let plans = 0, hits = 0, hitWouldWin = 0, winsG = 0, winsT = 0;
const ex: string[] = [];
for (const [k, r] of G.runs) {
  if (!k.endsWith('#1') || !rig(k)) continue;
  plans++;
  const t = T.runs.get(k);
  if (wins(r, a, b)) winsG++;
  if (wins(t, a, b)) winsT++;
  if (r.hit) {
    hits++;
    if (wins(t, a, b)) {
      hitWouldWin++;
      if (ex.length < 8) ex.push(k.replace('#1', ''));
    }
  }
}
let accHits = 0, accG = 0, accT = 0;
for (let s = 2; s <= 21; s++) {
  if (G.runs.get(`${spec.plan}#${s}`)?.hit) accHits++;
  if (wins(G.runs.get(`${spec.plan}#${s}`), a, b)) accG++;
  if (wins(T.runs.get(`${spec.plan}#${s}`), a, b)) accT++;
}
console.log(JSON.stringify({stage: name, zone: spec.def.zone, riggablePlansAtSiteSeed: plans, hitNeighbour: hits, hitButWouldWinWithoutIt: hitWouldWin, winsWithNeighbour: winsG, winsWithoutNeighbour: winsT, examples: ex, intendedHitsOnAcceptanceSeeds: accHits, intendedKeepsStarsOnAcceptanceSeeds: {withNeighbour: accG, withoutNeighbour: accT}}));
