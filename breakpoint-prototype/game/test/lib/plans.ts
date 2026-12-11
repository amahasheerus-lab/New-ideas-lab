/** Plan notation and the plan sets the tests and scripts share. */
import type {PlanStep} from '../../src/sim/run.ts';
import {LEVELS, type Tool} from '../../src/sim/levels.ts';

export type Plan = PlanStep[];

const TOOLS: Tool[] = ['charge', 'kick'];

/** Compact, readable plan id: "C0L>K1R" = charge on ground-floor left column, then kicker on floor 1 right. */
export function planId(plan: readonly PlanStep[], level: number): string {
  const cols = LEVELS[level].bays + 1;
  const side = (c: number) => (cols === 3 ? 'LMR' : 'LlrR')[c];
  return plan.map(([f, c, t]) => `${t === 'kick' ? 'K' : 'C'}${f}${side(c)}`).join('>');
}

export function parsePlanId(id: string, level: number): Plan {
  const cols = LEVELS[level].bays + 1;
  const sides = cols === 3 ? 'LMR' : 'LlrR';
  return id.split('>').map((s) => {
    const m = /^([CK])(\d+)(.)$/.exec(s);
    if (!m) throw new Error('bad plan step ' + s);
    return [+m[2], sides.indexOf(m[3]), m[1] === 'K' ? 'kick' : 'charge'] as const;
  }) as Plan;
}

export function columnsOf(level: number): [number, number][] {
  const L = LEVELS[level];
  const out: [number, number][] = [];
  for (let f = 0; f < L.floors; f++) for (let c = 0; c <= L.bays; c++) out.push([f, c]);
  return out;
}

/** Every plan of `size` distinct columns, in every order and tool mix (as the census, gen_census.py). */
export function allPlans(level: number, size: number): Plan[] {
  const cols = columnsOf(level);
  const out: Plan[] = [];
  const pick = (prefix: [number, number][]) => {
    if (prefix.length === size) {
      for (let m = 0; m < 2 ** size; m++) out.push(prefix.map(([f, c], k) => [f, c, TOOLS[(m >> (size - 1 - k)) & 1]] as const) as Plan);
      return;
    }
    for (const col of cols) if (!prefix.some(([f, c]) => f === col[0] && c === col[1])) pick([...prefix, col]);
  };
  pick([]);
  return out;
}
