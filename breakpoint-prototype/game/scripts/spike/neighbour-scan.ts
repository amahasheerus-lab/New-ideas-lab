/**
 * Content spike: look for zone-side neighbour stages where the neighbour, not
 * only the steel, decides. For every zone (SPIKE_OVERLAP=1 lets the zone contain
 * the neighbour) and every robust exclusive candidate on a neighbour geometry, it
 * counts the plans on the stage's riggable columns at the site seed that hit the
 * neighbour but would earn three stars in the twin without it (default plans and
 * lever plans separately). Screening only.
 *
 *   node scripts/spike/neighbour-scan.ts <geo with neighbour> <twin without> [--top 10]
 */
import {parseArgs} from 'node:util';
import {loadGeo, candidates, zonesFor, wins} from './fit.ts';

const {values: o, positionals} = parseArgs({allowPositionals: true, options: {top: {type: 'string', default: '10'}}});
const G = loadGeo(positionals[0]), T = loadGeo(positionals[1]);
const rows: {label: string; zone: [number, number]; acc: number; reinforced: number; chance: number; defElim: string[]; levElim: number; hitsAll: number}[] = [];
for (const [a, b] of zonesFor(G.g)) for (const c of candidates(G.g, G.runs, a, b, 18)) {
  if (c.chanceDef >= 0.1 || c.chanceLev >= 0.1 || c.chanceDef * 2 * c.riggable > 1.5 || c.lessonTool < 0.95) continue;
  const rig = (k: string) => {
    const m = /^[CK](\d)([LMR])/.exec(k)!;
    return !c.reinforced.some(([f, cc]) => f === +m[1] && cc === 'LMR'.indexOf(m[2]));
  };
  const defElim: string[] = [];
  let levElim = 0, hitsAll = 0;
  for (const [k, r] of G.runs) {
    if (!k.endsWith('#1') || !rig(k)) continue;
    if (r.hit) hitsAll++;
    if (r.hit && wins(T.runs.get(k), a, b)) {
      if (k.includes('@')) levElim++;
      else defElim.push(k.replace('#1', ''));
    }
  }
  rows.push({label: c.label, zone: [a, b], acc: c.acc, reinforced: c.reinforced.length, chance: Math.max(c.chanceDef, c.chanceLev), defElim, levElim, hitsAll});
}
rows.sort((x, y) => y.defElim.length - x.defElim.length || y.levElim - x.levElim || y.acc - x.acc);
for (const r of rows.slice(0, +o.top!)) console.log(`${r.label} zone [${r.zone}] acc ${r.acc} reinforced ${r.reinforced} chance ${(100 * r.chance).toFixed(1)}% | the neighbour stops default winners: ${r.defElim.join(' ') || '-'}; lever winners: ${r.levElim}; plans hitting it: ${r.hitsAll}`);
