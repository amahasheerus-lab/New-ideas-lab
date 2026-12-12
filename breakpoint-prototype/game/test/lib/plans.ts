/** Plan notation and the plan sets the tests and scripts share. */
import type {PlanStep} from '../../src/sim/run.ts';
import {LEVELS, type LevelDef, type Tool} from '../../src/sim/levels.ts';
import {AIMS, MAX_TIME_STEPS, TIME_STEP, type AimName} from '../../src/sim/sim.ts';

export type Plan = PlanStep[];

const TOOLS: Tool[] = ['charge', 'kick'];

/** A site: an index into LEVELS, or a site definition (the prototype's sites, or a candidate the solver tries). */
export type SiteRef = number | LevelDef;
export const siteOf = (level: SiteRef): LevelDef => (typeof level === 'number' ? LEVELS[level] : level);

/** Milliseconds per timing step in plan ids (TIME_STEP is 1/8 s, so this is a whole number). */
const STEP_MS = TIME_STEP * 1000;

/**
 * Compact, readable plan id, steps in placement order: "C0L>K1R" = charge on the
 * ground-floor left column, then kicker on floor 1 right. Item 7 adds two optional
 * suffixes per step: "@<ms>" sets the firing time in milliseconds after detonation
 * (a multiple of 125), and "/<compass>" aims a Kicker (E, SE, S, SW, W, NW, N, NE;
 * S is down on screen). "C0L@0>K1R@500/W" fires the charge at once and the
 * Kicker 0.5 s later, pushing west. A step without them keeps the default, so every
 * id from before item 7 parses to the same plan.
 */
export function planId(plan: readonly PlanStep[], level: SiteRef): string {
  const cols = siteOf(level).bays + 1;
  const side = (c: number) => (cols === 3 ? 'LMR' : 'LlrR')[c];
  return plan.map(([f, c, t, at, aim]) => `${t === 'kick' ? 'K' : t === 'cut' ? 'X' : 'C'}${f}${side(c)}${at != null ? '@' + at * STEP_MS : ''}${aim != null ? '/' + AIMS[aim] : ''}`).join('>');
}

export function parsePlanId(id: string, level: SiteRef): Plan {
  const cols = siteOf(level).bays + 1;
  const sides = cols === 3 ? 'LMR' : 'LlrR';
  return id.split('>').map((s) => {
    const m = /^([CKX])(\d+)([A-Za-z])(?:@(\d+))?(?:\/([NESW]{1,2}))?$/.exec(s);
    if (!m) throw new Error('bad plan step ' + s);
    const ci = sides.indexOf(m[3]);
    if (ci < 0) throw new Error('bad column in plan step ' + s);
    const tool: Tool = m[1] === 'K' ? 'kick' : m[1] === 'X' ? 'cut' : 'charge';
    if (m[4] === undefined && m[5] === undefined) return [+m[2], ci, tool] as const;
    let at: number | null = null, aim: number | null = null;
    if (m[4] !== undefined) {
      if (+m[4] % STEP_MS) throw new Error(`timing in plan step ${s} is not a multiple of ${STEP_MS} ms`);
      at = +m[4] / STEP_MS;
    }
    if (m[5] !== undefined) {
      aim = AIMS.indexOf(m[5] as AimName);
      if (aim < 0) throw new Error('bad aim in plan step ' + s);
      if (tool !== 'kick') throw new Error('only a Kicker can be aimed: ' + s);
    }
    return [+m[2], ci, tool, at, aim] as const;
  }) as Plan;
}

export function columnsOf(level: SiteRef): [number, number][] {
  const L = siteOf(level);
  const out: [number, number][] = [];
  // Reinforced columns (item 8) cannot be rigged, so they are not part of any plan.
  for (let f = 0; f < L.floors; f++) for (let c = 0; c <= L.bays; c++) if (!L.reinforced?.some(([rf, rc]) => rf === f && rc === c)) out.push([f, c]);
  return out;
}

/** Every plan of `size` distinct columns, in every order and tool mix (as the census, gen_census.py). */
export function allPlans(level: SiteRef, size: number): Plan[] {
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

/**
 * Item 7: the plan with every Kicker's aim and every charge's time drawn at
 * random (seeded), keeping its columns, tools and placement order. `what`
 * chooses which levers to vary; the others keep their default.
 */
export function withLevers(plan: readonly PlanStep[], rng: {next(): number}, what: 'timing' | 'aim' | 'both'): Plan {
  return plan.map(([f, c, t]) => {
    const at = what !== 'aim' ? Math.floor(rng.next() * (MAX_TIME_STEPS + 1)) : null;
    const aim = what !== 'timing' && t === 'kick' ? Math.floor(rng.next() * AIMS.length) : null;
    return at === null && aim === null ? ([f, c, t] as const) : ([f, c, t, at, aim] as const);
  }) as Plan;
}
