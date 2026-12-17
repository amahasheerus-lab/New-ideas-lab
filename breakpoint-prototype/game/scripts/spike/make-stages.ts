/**
 * Content spike: turn picks (geometry, answer label) into stage definitions for
 * scripts/spike/validate.ts, using the offline fit (scripts/spike/fit.ts).
 *
 *   node scripts/spike/make-stages.ts <picks.json> <stages.json>
 *
 * picks.json: [{geo, label, name, tip?, lesson?: 'tool' | 'column', zone?: [a, b]}]
 * For each pick: among the fitted candidates with that label, the most robust on
 * the acceptance seeds (2..21), then the zone whose neighbours (zone edges moved by
 * up to 10 units) keep it robust, then the fewest reinforced columns, then the
 * lowest chance. The hold-out seeds are never run here. The lesson is fixed before
 * validation: 'tool' (default) = the intended tool on the intended column;
 * 'column' = either tool on that column.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {loadGeo, candidates, zonesFor, colStats, type Cand} from './fit.ts';
import type {StageSpec} from './validate.ts';

const picks: {geo: string; label: string; name: string; tip?: string; lesson?: 'tool' | 'column'; zone?: [number, number]; maxChance?: number; exclusive?: boolean}[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out: StageSpec[] = [];
const cache = new Map<string, ReturnType<typeof loadGeo>>();
for (const p of picks) {
  if (!cache.has(p.geo)) cache.set(p.geo, loadGeo(p.geo));
  const {g, runs} = cache.get(p.geo)!;
  const zones = p.zone ? [p.zone] : zonesFor(g);
  const maxChance = p.maxChance ?? 0.1;
  const cands: (Cand & {stab: number})[] = [];
  const accAt = new Map<string, number>();
  const accOf = (a: number, b: number, plan: string): number => {
    const key = `${a},${b},${plan}`;
    if (!accAt.has(key)) {
      const st = colStats(g, runs, a, b);
      for (const s of st) for (const t of ['C', 'K']) accAt.set(`${a},${b},${t}${s.f}${'LMR'[s.c]}`, t === 'C' ? s.accC : s.accK);
    }
    return accAt.get(key)!;
  };
  for (const [a, b] of zones) for (const c of candidates(g, runs, a, b, 18)) {
    if (c.label !== p.label || c.chanceDef >= maxChance || c.chanceLev >= maxChance) continue;
    if ((p.lesson ?? 'tool') === 'tool' && c.lessonTool < 0.95) continue;
    // Exclusive (default): the intended plan is the only default one-charge plan that wins, so the label is the answer a player can find.
    if ((p.exclusive ?? true) && c.chanceDef * 2 * c.riggable > 1.5) continue;
    let stab = 0;
    for (const da of [-10, -5, 0, 5, 10]) for (const db of [-10, -5, 0, 5, 10]) if (accOf(a + da, b + db, c.plan) >= 18) stab++;
    cands.push({...c, stab});
  }
  cands.sort((x, y) => y.acc - x.acc || y.stab - x.stab || x.reinforced.length - y.reinforced.length || Math.max(x.chanceDef, x.chanceLev) - Math.max(y.chanceDef, y.chanceLev));
  const c = cands[0];
  if (!c) {
    console.error(`${p.name}: no candidate for ${p.label} on ${p.geo}`);
    continue;
  }
  const col = c.plan.slice(1);
  const f = +col[0], ci = 'LMR'.indexOf(col[1]);
  const tool = c.plan[0] === 'K' ? 'kick' : 'charge';
  out.push({
    def: {
      name: p.name, floors: g.floors, bays: 2, bay: g.bay, x0: g.x0, zone: c.zone, budget: 2800, par: 1, neighbors: g.neighbors,
      tip: p.tip ?? 'Bring it down in the zone.', seed: 1, ...(c.reinforced.length ? {reinforced: c.reinforced} : {}),
    },
    plan: c.plan,
    lesson: (p.lesson ?? 'tool') === 'tool'
      ? {text: `a ${tool === 'kick' ? 'Kicker' : 'Charge'} on floor ${f}, ${c.label[2] === 'Z' ? 'zone-side' : c.label[2] === 'M' ? 'middle' : 'far-side'} column`, cols: [[f, ci]], tools: [tool]}
      : {text: `either tool on floor ${f}, ${c.label[2] === 'Z' ? 'zone-side' : c.label[2] === 'M' ? 'middle' : 'far-side'} column`, cols: [[f, ci]]},
    mechanic: g.neighbors.length ? `neighbour on the ${g.neighbors.some((n) => n.x > g.x0 + g.bay) === (g.side === 1) ? 'zone' : 'far'} side${c.reinforced.length ? ', reinforced columns' : ''}` : c.reinforced.length ? 'reinforced columns' : 'none',
    note: `fit: geometry ${g.id}, robust on ${c.acc}/20 ${process.env.SPIKE_SEEDS === 'design' ? 'design seeds 3001..3020 (acceptance seeds not used to choose)' : 'acceptance seeds 2..21 (in sample, as item 8)'}, zone stability ${c.stab}/25, est. chance default ${(100 * c.chanceDef).toFixed(1)}% levers ${(100 * c.chanceLev).toFixed(1)}%, est. tool share ${(100 * c.lessonTool).toFixed(0)}%`,
  });
  console.error(`${p.name}: ${c.plan} zone [${c.zone}] acc ${c.acc} stab ${c.stab} reinforced ${c.reinforced.length} chance ${(100 * c.chanceDef).toFixed(1)}/${(100 * c.chanceLev).toFixed(1)} tool ${(100 * c.lessonTool).toFixed(0)}%`);
}
writeFileSync(process.argv[3], JSON.stringify(out, null, 1) + '\n');
