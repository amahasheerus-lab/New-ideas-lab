/**
 * Content spike: per geometry and answer label, the best exclusive candidate
 * (the intended default plan is the only default one-charge plan that wins at the
 * site seed), from the offline fit. Screening only.
 *
 *   node scripts/spike/survey.ts <geo id> ...
 */
import {loadGeo, candidates, zonesFor} from './fit.ts';

for (const id of process.argv.slice(2)) {
  const {g, runs} = loadGeo(id);
  const best = new Map<string, ReturnType<typeof candidates>[number]>();
  for (const [a, b] of zonesFor(g)) for (const c of candidates(g, runs, a, b, 18)) {
    if (c.chanceDef >= 0.1 || c.chanceLev >= 0.1) continue;
    if (c.chanceDef * 2 * c.riggable > 1.5) continue;
    const o = best.get(c.label);
    if (!o || c.acc > o.acc || (c.acc === o.acc && c.reinforced.length < o.reinforced.length)) best.set(c.label, c);
  }
  console.log(`${id}: ${[...best.values()].sort((x, y) => x.label.localeCompare(y.label)).map((c) => `${c.label} acc ${c.acc} r${c.reinforced.length} tool ${(100 * c.lessonTool).toFixed(0)}% [${c.zone}]`).join(' | ') || '-'}`);
}
