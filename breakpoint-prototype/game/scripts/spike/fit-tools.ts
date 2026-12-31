/**
 * 20-stage build (PLAN.md item 18): screen stages that offer one tool only
 * (tools ['charge'] or ['kick']), from the content spike's cached runs
 * (scripts/spike/explore.ts). Without the other tool, a column on which only the
 * other tool wins needs no steel, so other answers may pass. For a zone and a
 * default one-charge plan X of that tool that wins at the site seed and keeps its
 * stars on at least minAcc fit seeds, every other column on which that tool wins
 * (any time; for the Kicker, any cached time and aim) is made steel. Zones are
 * kept to the shipped sites' widths (--maxWidth) and, with --minOffset, clearly
 * to one side. Estimates only, for screening: the solver (scripts/spike/validate.ts) decides.
 *
 *   SPIKE_SEEDS=design node scripts/spike/fit-tools.ts <geo id>... [--tool C|K] [--minAcc 18] [--maxChance 0.11] [--maxWidth 320] [--minOffset 0] [--json out.json]
 */
import {writeFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {MAX_TIME_STEPS} from '../../src/sim/sim.ts';
import {SIDES} from './explore.ts';
import {loadGeo, colStats, zonesFor, rel, levWins} from './fit.ts';

export interface ChargeCand {geo: string; label: string; plan: string; zone: [number, number]; acc: number; chanceDef: number; chanceLev: number; riggable: number; reinforced: [number, number][]; offset: number}

const {values: o, positionals} = parseArgs({allowPositionals: true, options: {tool: {type: 'string', default: 'C'}, maxWidth: {type: 'string', default: '320'}, minOffset: {type: 'string', default: '0'}, minAcc: {type: 'string', default: '18'}, maxChance: {type: 'string', default: '0.11'}, json: {type: 'string'}, top: {type: 'string', default: '3'}}});
const all: ChargeCand[] = [];
for (const id of positionals) {
  if (!existsSync(path.join(process.cwd(), `out/spike/geo-${id}.jsonl`))) continue;
  const {g, runs} = loadGeo(id);
  const found: ChargeCand[] = [];
  const K = o.tool === 'K';
  for (const [a, b] of zonesFor(g)) {
    if (b - a > +o.maxWidth! || Math.abs((a + b) / 2 - (g.x0 + g.bay)) < +o.minOffset!) continue;
    const st = colStats(g, runs, a, b);
    for (const x of st) {
      const def = K ? x.defK : x.defC, acc = K ? x.accK : x.accC;
      if (!def || acc < +o.minAcc!) continue;
      const rig = st.filter((s) => s === x || !(K ? s.defK || s.levK > 0 : s.defC || s.levC > 0));
      const n = rig.length;
      // levers: 17 Charge times per column; for the Kicker, 17 times x 8 aims (levWins weights the cached times to all 17)
      const lev = K ? (levWins({...x, levC: 0}) + (x.defK ? 1 : 0)) / ((MAX_TIME_STEPS + 1) * 8 * n) : x.levC / ((MAX_TIME_STEPS + 1) * n);
      found.push({
        geo: g.id, label: `${o.tool}${x.f}${rel(g, x.c)}`, plan: `${o.tool}${x.f}${SIDES[x.c]}`, zone: [a, b], acc,
        chanceDef: 1 / n, chanceLev: lev, riggable: n,
        reinforced: st.filter((s) => !rig.includes(s)).map((s) => [s.f, s.c] as [number, number]),
        offset: Math.abs((a + b) / 2 - (g.x0 + g.bay)),
      });
    }
  }
  const ok = found.filter((c) => c.chanceDef < +o.maxChance! && c.chanceLev < +o.maxChance!);
  const byLabel = new Map<string, ChargeCand[]>();
  for (const c of ok) byLabel.set(c.label, [...(byLabel.get(c.label) ?? []), c]);
  console.log(`${id} (${g.floors} floors, bay ${g.bay}, neighbours ${g.neighbors.map((n) => `${n.name} ${n.x}/${n.w}x${n.h}`).join(' ') || '-'}): ${found.length} robust (zone, plan) pairs, ${ok.length} under chance ${o.maxChance}`);
  for (const [label, cs] of [...byLabel.entries()].sort()) {
    cs.sort((p, q) => q.acc - p.acc || q.riggable - p.riggable || q.offset - p.offset);
    for (const c of cs.slice(0, +o.top!)) console.log(`  ${label} ${c.plan} zone [${c.zone}] offset ${c.offset} acc ${c.acc}/20 chance def ${(100 * c.chanceDef).toFixed(1)}% lev ${(100 * c.chanceLev).toFixed(1)}% | riggable ${c.riggable}, steel ${c.reinforced.length}`);
    console.log(`    (${cs.length} zones)`);
  }
  all.push(...ok);
}
if (o.json) writeFileSync(o.json, JSON.stringify(all));
