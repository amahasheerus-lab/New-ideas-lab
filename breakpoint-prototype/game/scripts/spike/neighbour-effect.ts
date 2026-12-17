/**
 * Content spike: how much a zone-side neighbour does on its own. For a neighbour
 * geometry and its twin without the neighbour (same building), and every zone
 * that clears the neighbour: the robust default plans, and how many columns
 * must be reinforced with and without the neighbour (fewer with it means the
 * neighbour, not steel, rules plans out).
 *
 *   node scripts/spike/neighbour-effect.ts <geo with neighbour> <twin without> [--top 12]
 */
import {parseArgs} from 'node:util';
import {loadGeo, candidates, zonesFor} from './fit.ts';

const {values: o, positionals} = parseArgs({allowPositionals: true, options: {top: {type: 'string', default: '12'}, minAcc: {type: 'string', default: '18'}}});
const A = loadGeo(positionals[0]), B = loadGeo(positionals[1]);
const rows: {label: string; zone: [number, number]; acc: number; accTwin: number; rWith: number; rWithout: number; chance: number; byNeighbour: string[]}[] = [];
for (const [a, b] of zonesFor(A.g)) {
  const ca = candidates(A.g, A.runs, a, b, +o.minAcc!);
  const cb = candidates(B.g, B.runs, a, b, 0);
  for (const c of ca) {
    const t = cb.find((x) => x.plan === c.plan);
    const rWithout = t ? t.reinforced.length : NaN;
    rows.push({label: c.label, zone: [a, b], acc: c.acc, accTwin: t?.acc ?? -1, rWith: c.reinforced.length, rWithout, chance: Math.max(c.chanceDef, c.chanceLev), byNeighbour: t ? t.otherWinCols.filter((x) => !c.otherWinCols.includes(x)) : []});
  }
}
rows.sort((x, y) => (y.rWithout - y.rWith) - (x.rWithout - x.rWith) || y.acc - x.acc);
for (const r of rows.slice(0, +o.top!)) console.log(`${r.label} zone [${r.zone}] acc ${r.acc}/20 (twin ${r.accTwin}) reinforced ${r.rWith} with the neighbour, ${r.rWithout} without; chance ${(100 * r.chance).toFixed(1)}%; columns the neighbour rules out: ${r.byNeighbour.join(' ') || '-'}`);
