/**
 * Content spike: score cached runs (scripts/spike/explore.ts) for every zone and
 * find stage candidates offline. For a zone and an intended default one-charge
 * plan X (a Charge or a Kicker on one column, the site aiming the Kicker), the
 * candidate reinforces every column on which some plan wins at the site seed,
 * except X's own column, and leaves every other column riggable. This is an
 * estimate for screening only: the numbers that count come from the unchanged
 * solver (scripts/spike/validate.ts).
 *
 *   node scripts/spike/fit.ts <geo id> [--label C2Z] [--top 3] [--minAcc 18] [--json out.json]
 *
 * Estimates per candidate: acceptance (default plan X on seeds 2..21), chance with
 * defaults (exact: every default one-charge plan on the riggable columns), chance
 * with levers (Charges at all 17 times, Kickers at the even times and 8 aims,
 * weighted to the full space), lesson share among winners on the riggable
 * columns for two lessons: 'tool' (X's tool on X's column) and 'column' (either
 * tool on X's column).
 */
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {MAX_TIME_STEPS} from '../../src/sim/sim.ts';
import {type Geo, type Fin, SIDES, KICK_TIMES as EVEN_TIMES, ALL_TIMES, DESIGN_SEEDS} from './explore.ts';

/** Kicker times the fit reads: the even times, or all 17 with SPIKE_KICKS=all (explore.ts --allkicks). */
const KICK_TIMES = process.env.SPIKE_KICKS === 'all' ? ALL_TIMES : EVEN_TIMES;

/**
 * Seeds the fit judges robustness on: the acceptance seeds (2..21) by default, as
 * item 8's concept.ts did, or with SPIKE_SEEDS=design the design seeds (3001..3020),
 * which keeps the solver's acceptance test out of sample.
 */
export const FIT_SEEDS = process.env.SPIKE_SEEDS === 'design' ? DESIGN_SEEDS : Array.from({length: 20}, (_, k) => 2 + k);

export interface Run {st: number; hit: string | null; xs?: Float64Array; cum?: Float64Array; total?: number}

export function loadGeo(id: string): {g: Geo; runs: Map<string, Run>} {
  const dir = path.join(process.cwd(), 'out/spike');
  const g: Geo = JSON.parse(readFileSync(path.join(dir, `geo-${id}.geo.json`), 'utf8'));
  const runs = new Map<string, Run>();
  for (const line of readFileSync(path.join(dir, `geo-${id}.jsonl`), 'utf8').split('\n')) {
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
  return {g, runs};
}

/** First index with xs[i] > v (strict) or >= v. */
function upper(xs: Float64Array, v: number, strict: boolean): number {
  let lo = 0, hi = xs.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (strict ? xs[m] > v : xs[m] >= v) hi = m;
    else lo = m + 1;
  }
  return lo;
}

/** Share of tower area with a < x < b, as Sim.finish counts the zone. */
export function share(r: Run, a: number, b: number): number {
  if (!r.xs) return 0;
  const i = upper(r.xs, a, true), j = upper(r.xs, b, false);
  return j > i ? (r.cum![j] - r.cum![i]) / r.total! : 0;
}

/** Three stars at par 1: down, no hit, 90% in the zone. */
export const wins = (r: Run | undefined, a: number, b: number): boolean => !!r && !r.hit && r.st < 0.3 && share(r, a, b) >= 0.9;

/** Zone-relative label of a column for a geometry: Z the zone side, M the middle, F the far side. */
export const rel = (g: Geo, c: number): string => (c === 1 ? 'M' : (c === 2) === (g.side === 1) ? 'Z' : 'F');

export interface ColStats {f: number; c: number; defC: boolean; defK: boolean; accC: number; accK: number; levC: number; levK: number}

export function colStats(g: Geo, runs: Map<string, Run>, a: number, b: number): ColStats[] {
  const out: ColStats[] = [];
  for (let f = 0; f < g.floors; f++) for (let c = 0; c < 3; c++) {
    const col = `${f}${SIDES[c]}`;
    const w = (k: string) => wins(runs.get(k), a, b);
    let accC = 0, accK = 0, levC = 0, levK = 0;
    for (const s of FIT_SEEDS) {
      if (w(`C${col}#${s}`)) accC++;
      if (w(`K${col}#${s}`)) accK++;
    }
    for (let t = 0; t <= MAX_TIME_STEPS; t++) if (w(`C${col}@${t * 125}#1`)) levC++;
    for (const t of KICK_TIMES) for (const aim of ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']) if (w(`K${col}@${t * 125}/${aim}#1`)) levK++;
    out.push({f, c, defC: w(`C${col}#1`), defK: w(`K${col}#1`), accC, accK, levC, levK});
  }
  return out;
}

const KICK_SAMPLE = KICK_TIMES.length * 8;
/** Estimated winning lever plans on a column, over the full space (17 Charge plans, 136 Kicker plans). */
export const levWins = (s: ColStats): number => s.levC + (s.levK * (MAX_TIME_STEPS + 1) * 8) / KICK_SAMPLE;
const anyWin = (s: ColStats): boolean => s.defC || s.defK || s.levC > 0 || s.levK > 0;

export interface Cand {
  geo: string; label: string; plan: string; zone: [number, number]; acc: number; chanceDef: number; chanceLev: number;
  lessonTool: number; lessonCol: number; riggable: number; reinforced: [number, number][]; otherWinCols: string[];
}

/** Candidates for one zone: every robust default one-charge plan, with the reinforcement that removes the other winning columns. */
export function candidates(g: Geo, runs: Map<string, Run>, a: number, b: number, minAcc: number): Cand[] {
  const st = colStats(g, runs, a, b);
  const out: Cand[] = [];
  for (const x of st) for (const tool of ['C', 'K'] as const) {
    const def = tool === 'C' ? x.defC : x.defK, acc = tool === 'C' ? x.accC : x.accK;
    if (!def || acc < minAcc) continue;
    const rig = st.filter((s) => s === x || !anyWin(s));
    const n = rig.length;
    const winsX = levWins(x) + (x.defC ? 1 : 0) + (x.defK ? 1 : 0);
    const toolWins = (tool === 'C' ? x.levC : (x.levK * (MAX_TIME_STEPS + 1) * 8) / KICK_SAMPLE) + (def ? 1 : 0);
    out.push({
      geo: g.id, label: `${tool}${x.f}${rel(g, x.c)}`, plan: `${tool}${x.f}${SIDES[x.c]}`, zone: [a, b], acc,
      chanceDef: ((x.defC ? 1 : 0) + (x.defK ? 1 : 0)) / (2 * n),
      chanceLev: levWins(x) / (153 * n),
      lessonTool: toolWins / winsX, lessonCol: 1, riggable: n,
      reinforced: st.filter((s) => !rig.includes(s)).map((s) => [s.f, s.c] as [number, number]),
      otherWinCols: st.filter((s) => s !== x && anyWin(s)).map((s) => `${s.f}${rel(g, s.c)}`),
    });
  }
  return out;
}

/** Zones to try for a geometry: on its scored side, clear of neighbours, at least 60 wide. */
export function zonesFor(g: Geo, step = 5, overlap = !!process.env.SPIKE_OVERLAP): [number, number][] {
  const cx = g.x0 + g.bay, w = 2 * g.bay;
  const out: [number, number][] = [];
  for (let a = g.x0 - 120; a <= g.x0 + w + 80; a += step) for (let b = a + 60; b <= g.x0 + w + 420; b += step) {
    if (Math.sign((a + b) / 2 - cx) !== g.side) continue;
    // SPIKE_MIN_OFFSET: the zone's centre at least this far from the building's centre (Core Wall, the most central shipped zone, 39.5).
    if (Math.abs((a + b) / 2 - cx) < +(process.env.SPIKE_MIN_OFFSET ?? 0)) continue;
    // A zone may not overlap a neighbour, unless SPIKE_OVERLAP is set (a neighbour standing inside the zone).
    if (!overlap && g.neighbors.some((nb) => a < nb.x + nb.w + 4 && b > nb.x - 4)) continue;
    out.push([a, b]);
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const {values: o, positionals} = parseArgs({allowPositionals: true, options: {label: {type: 'string'}, top: {type: 'string', default: '3'}, minAcc: {type: 'string', default: '18'}, json: {type: 'string'}, maxChance: {type: 'string', default: '0.11'}}});
  const all: Cand[] = [];
  for (const id of positionals) {
    if (!existsSync(path.join(process.cwd(), `out/spike/geo-${id}.jsonl`))) continue;
    const {g, runs} = loadGeo(id);
    const found: Cand[] = [];
    for (const [a, b] of zonesFor(g)) for (const c of candidates(g, runs, a, b, +o.minAcc!)) if (!o.label || c.label === o.label) found.push(c);
    const ok = found.filter((c) => c.chanceDef < +o.maxChance! && c.chanceLev < +o.maxChance!);
    const byLabel = new Map<string, Cand[]>();
    for (const c of ok) byLabel.set(c.label, [...(byLabel.get(c.label) ?? []), c]);
    console.log(`${id} (${g.floors} floors, bay ${g.bay}, neighbours ${JSON.stringify(g.neighbors)}): ${found.length} robust (zone, plan) pairs, ${ok.length} under chance ${o.maxChance}`);
    for (const [label, cs] of [...byLabel.entries()].sort()) {
      cs.sort((p, q) => q.acc - p.acc || p.reinforced.length - q.reinforced.length || Math.max(p.chanceDef, p.chanceLev) - Math.max(q.chanceDef, q.chanceLev));
      for (const c of cs.slice(0, +o.top!)) console.log(`  ${label} ${c.plan} zone [${c.zone}] acc ${c.acc}/20 chance def ${(100 * c.chanceDef).toFixed(1)}% lev ${(100 * c.chanceLev).toFixed(1)}% lesson tool ${(100 * c.lessonTool).toFixed(0)}% | riggable ${c.riggable}, reinforced ${c.reinforced.length}: other winners ${c.otherWinCols.join(' ') || '-'}`);
      console.log(`    (${cs.length} zones)`);
    }
    all.push(...ok);
  }
  if (o.json) writeFileSync(o.json, JSON.stringify(all));
}
