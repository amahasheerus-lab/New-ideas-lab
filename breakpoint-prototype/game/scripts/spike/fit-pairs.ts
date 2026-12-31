/**
 * 20-stage build (PLAN.md item 18): screen par-2 stages offline from the cached
 * one-charge runs (explore.ts, with every Kicker time) and two-charge runs
 * (explore-pairs.ts). For a zone, every column on which some one-charge plan wins
 * (any time, any aim) is made steel, so par from data is 2. Then, for each pair
 * of columns {P, Q} with a winning default two-charge plan, more steel removes
 * every other winning pair (greedily, never P or Q), so every default winner uses
 * both P and Q. Estimates only, for screening: the solver (validate.ts) decides,
 * after the intended plan is run on the design seeds (explore-pairs.ts --design).
 *
 *   SPIKE_KICKS=all node scripts/spike/fit-pairs.ts <geo id>... [--maxWidth 320] [--minOffset 20] [--maxChance 0.11] [--json out.json]
 */
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {SIDES, type Fin} from './explore.ts';
import {loadGeo, colStats, zonesFor, rel, wins, type Run} from './fit.ts';
import {pairIds} from './explore-pairs.ts';

export function loadPairs(id: string): Map<string, Run> {
  const runs = new Map<string, Run>();
  const file = path.join(process.cwd(), `out/spike/pairs-${id}.jsonl`);
  if (!existsSync(file)) return runs;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const f: Fin = JSON.parse(line);
    const r: Run = {st: f.st, hit: f.hit};
    if (f.b) {
      const n = f.b.length / 2;
      const idx = Array.from({length: n}, (_, i) => i).sort((p, q) => f.b![2 * p] - f.b![2 * q]);
      r.xs = new Float64Array(n);
      r.cum = new Float64Array(n + 1);
      idx.forEach((i, k) => {
        r.xs![k] = f.b![2 * i];
        r.cum![k + 1] = r.cum![k] + f.b![2 * i + 1];
      });
      r.total = r.cum[n];
    }
    runs.set(f.k, r);
  }
  return runs;
}

export interface PairCand {
  geo: string; label: string; cols: [string, string]; winners: string[]; zone: [number, number]; offset: number;
  steel: string[]; riggable: number; chanceDef: number; defaultWinners: number; bothOrders: boolean;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const {values: o, positionals} = parseArgs({allowPositionals: true, options: {maxWidth: {type: 'string', default: '320'}, minOffset: {type: 'string', default: '20'}, maxChance: {type: 'string', default: '0.11'}, json: {type: 'string'}, top: {type: 'string', default: '2'}}});
  const out: PairCand[] = [];
  for (const id of positionals) {
    const {g, runs} = loadGeo(id);
    const pr = loadPairs(id);
    if (!pr.size) continue;
    const ids = pairIds(g).map((p) => {
      const [x, y] = p.split('>');
      return {p, a: x.slice(1), b: y.slice(1)};
    });
    const lab = (col: string) => `${+col[0]}${rel(g, SIDES.indexOf(col[1]))}`;
    const found: PairCand[] = [];
    for (const [za, zb] of zonesFor(g)) {
      const cx = g.x0 + g.bay, offset = Math.abs((za + zb) / 2 - cx);
      if (zb - za > +o.maxWidth! || offset < +o.minOffset!) continue;
      const st = colStats(g, runs, za, zb);
      const single = new Set(st.filter((s) => s.defC || s.defK || s.levC > 0 || s.levK > 0).map((s) => `${s.f}${SIDES[s.c]}`));
      const free = st.map((s) => `${s.f}${SIDES[s.c]}`).filter((c) => !single.has(c));
      const W = ids.filter((x) => !single.has(x.a) && !single.has(x.b) && wins(pr.get(x.p + '#1'), za, zb));
      if (!W.length) continue;
      const keys = new Set(W.map((x) => [x.a, x.b].sort().join('|')));
      for (const k of keys) {
        const [P, Q] = k.split('|');
        // greedy: steel columns (never P or Q) until every default winner uses both P and Q
        const steel: string[] = [];
        let rest = W.filter((x) => [x.a, x.b].sort().join('|') !== k);
        while (rest.length) {
          const count = new Map<string, number>();
          for (const x of rest) for (const c of [x.a, x.b]) if (c !== P && c !== Q) count.set(c, (count.get(c) ?? 0) + 1);
          const [best] = [...count.entries()].sort((u, v) => v[1] - u[1]);
          steel.push(best[0]);
          rest = rest.filter((x) => x.a !== best[0] && x.b !== best[0]);
        }
        const rig = free.filter((c) => !steel.includes(c));
        const mine = W.filter((x) => [x.a, x.b].sort().join('|') === k);
        const n = rig.length;
        const chanceDef = mine.length / (n * (n - 1) * 4);
        const bothOrders = mine.some((x) => x.a === P) && mine.some((x) => x.a === Q);
        found.push({
          geo: id, label: [lab(P), lab(Q)].join('+'), cols: [P, Q], winners: mine.map((x) => x.p), zone: [za, zb], offset,
          steel: [...single, ...steel], riggable: n, chanceDef, defaultWinners: mine.length, bothOrders,
        });
      }
    }
    const ok = found.filter((c) => c.chanceDef < +o.maxChance!);
    const byLabel = new Map<string, PairCand[]>();
    for (const c of ok) byLabel.set(c.label, [...(byLabel.get(c.label) ?? []), c]);
    console.log(`${id} (${g.floors} floors, bay ${g.bay}): ${found.length} (zone, pair) candidates, ${byLabel.size} pair labels`);
    for (const [label, cs] of [...byLabel.entries()].sort()) {
      cs.sort((p, q) => Number(q.bothOrders) - Number(p.bothOrders) || q.defaultWinners - p.defaultWinners || q.riggable - p.riggable || q.offset - p.offset);
      for (const c of cs.slice(0, +o.top!)) console.log(`  ${label} [${c.cols}] zone [${c.zone}] offset ${c.offset} | winners ${c.winners.join(' ')} | both orders ${c.bothOrders} | riggable ${c.riggable}, steel ${c.steel.length} | chance def ${(100 * c.chanceDef).toFixed(2)}%`);
      console.log(`    (${cs.length} zones)`);
      out.push(...cs.slice(0, 6));
    }
  }
  if (o.json) writeFileSync(o.json, JSON.stringify(out));
}
