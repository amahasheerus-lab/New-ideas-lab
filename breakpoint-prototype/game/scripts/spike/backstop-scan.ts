/**
 * Content spike: look for zone-side neighbour stages where the neighbour works as
 * a backstop: the intended plan keeps its stars on more seeds with the neighbour
 * than in the twin geometry without it (same zone and steel), or the neighbour
 * removes another default winner. Screening only, from the exploration caches;
 * candidates still go through scripts/spike/validate.ts.
 *
 *   SPIKE_SEEDS=design SPIKE_KICKS=all SPIKE_MIN_OFFSET=39.5 node scripts/spike/backstop-scan.ts <geo with neighbour> <twin without> [--top 10]
 */
import {parseArgs} from 'node:util';
import {loadGeo, candidates, zonesFor, wins, FIT_SEEDS} from './fit.ts';

const {values: o, positionals} = parseArgs({allowPositionals: true, options: {top: {type: 'string', default: '10'}}});
const G = loadGeo(positionals[0]), T = loadGeo(positionals[1]);
const rows: {label: string; plan: string; zone: [number, number]; offset: number; accWith: number; accWithout: number; reinforced: number; chance: string; defWith: string[]; defWithout: string[]}[] = [];
const cx = G.g.x0 + G.g.bay;
for (const [a, b] of zonesFor(G.g)) for (const c of candidates(G.g, G.runs, a, b, 18)) {
  if (c.chanceDef >= 0.1 || c.chanceLev >= 0.1 || c.chanceDef * 2 * c.riggable > 1.5 || c.lessonTool < 0.95) continue;
  const rig = (k: string) => {
    const m = /^[CK](\d)([LMR])/.exec(k)!;
    return !c.reinforced.some(([f, cc]) => f === +m[1] && cc === 'LMR'.indexOf(m[2]));
  };
  const defaults = (R: typeof G) => [...R.runs.keys()].filter((k) => k.endsWith('#1') && !k.includes('@') && rig(k) && wins(R.runs.get(k), a, b)).map((k) => k.slice(0, -2));
  const accWithout = FIT_SEEDS.filter((s) => wins(T.runs.get(`${c.plan}#${s}`), a, b)).length;
  rows.push({label: c.label, plan: c.plan, zone: c.zone, offset: Math.abs((a + b) / 2 - cx), accWith: c.acc, accWithout, reinforced: c.reinforced.length, chance: `${(100 * c.chanceDef).toFixed(1)}/${(100 * c.chanceLev).toFixed(1)}`, defWith: defaults(G), defWithout: defaults(T)});
}
const gain = (r: (typeof rows)[number]) => r.accWith - r.accWithout + 20 * r.defWithout.filter((d) => !r.defWith.includes(d)).length;
rows.sort((x, y) => gain(y) - gain(x) || y.accWith - x.accWith || y.offset - x.offset);
console.log(`${positionals[0]} vs ${positionals[1]}: ${rows.length} robust exclusive candidates on seeds ${FIT_SEEDS[0]}..${FIT_SEEDS[FIT_SEEDS.length - 1]}`);
for (const r of rows.slice(0, +o.top!)) console.log(`${r.label} ${r.plan} zone [${r.zone}] offset ${r.offset} acc ${r.accWith} without ${r.accWithout} steel ${r.reinforced} chance def/lev ${r.chance} defaults ${r.defWith.join(' ')} | without ${r.defWithout.join(' ')}`);
