/**
 * Item 8: the pieces of the site solver (scripts/solve.ts).
 *
 * A plan is a set of columns, each with a tool and, for a Charge, one of 17
 * firing times; for a Kicker, one of 17 times and 8 aims (item 7). Measured
 * throughput is a few plans per second per core, so the solver searches the
 * space instead of enumerating it:
 *
 *  - every plan of one charge, and of two charges with default timing and aim
 *    where that is small, is run exhaustively (the plans a player who never
 *    touches the levers can make);
 *  - uniformly random plans give unbiased chance rates (how often a plan made
 *    without thought earns each star count);
 *  - a local search from the best plans found climbs on a robust objective
 *    (stars at the site's own noise seed, then over screening seeds), moving one
 *    charge's time, aim, column or tool at a time.
 *
 * Every report states how many distinct plans each stage ran, against the size
 * of the space, so no best plan is claimed without saying how much was searched.
 */
import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {COST, DEFAULT_TOOLS, type LevelDef, type Tool} from '../../src/sim/levels.ts';
import {AIMS, MAX_TIME_STEPS} from '../../src/sim/sim.ts';
import {Mulberry32, type Rng} from '../../src/sim/rng.ts';
import type {PlanStep} from '../../src/sim/run.ts';
import type {PlanJob, PlanOutcome} from '../../test/lib/pool.ts';
import {columnsOf, planId, type Plan} from '../../test/lib/plans.ts';
import {STAR_ZONE} from '../../src/sim/scoring.ts';

/** Firing times a player can set: 0 to 2 s in 1/8 s steps. */
export const TIMES = MAX_TIME_STEPS + 1;
/**
 * Noise seeds the search may use to screen for robustness. Disjoint from the
 * acceptance seeds, so the acceptance test is out of sample.
 */
export const SCREEN_SEEDS = [1001, 1002, 1003, 1004, 1005, 1006];
/** The owner's acceptance test (2026-12-11): 20 new physics-noise seeds, keep the stars in at least 18. */
export const ACCEPT_RUNS = 20;
export const ACCEPT_MIN = 18;
export const acceptanceSeeds = (L: LevelDef): number[] => Array.from({length: ACCEPT_RUNS}, (_, k) => L.seed + 1 + k);

export interface Run {
  stars: number;
  zone: number;
  ok: boolean;
  standing: number;
  hit: boolean;
  hitName?: string;
  /** The run stopped at a neighbour hit (stopOnHit), so zone and standing are unknown. */
  stopped?: boolean;
}

export const planCost = (plan: readonly PlanStep[]): number => plan.reduce((a, s) => a + COST[s[2]], 0);
export const affordable = (L: LevelDef, plan: readonly PlanStep[]): boolean => planCost(plan) <= L.budget;

/**
 * Canonical form: when every charge has a time, charges are stably sorted by
 * time. Placement order then matters only between charges due on the same tick,
 * and the stable sort keeps it, so the canonical plan plays out bit for bit the
 * same as the original (charges fire in time order, ties in placement order).
 */
export function canonical(plan: readonly PlanStep[]): Plan {
  if (plan.some((s) => s[3] == null)) return plan.map((s) => [...s] as unknown as PlanStep) as Plan;
  return plan.map((s, i) => ({s, i})).sort((a, b) => (a.s[3] as number) - (b.s[3] as number) || a.i - b.i).map(({s}) => [...s] as unknown as PlanStep) as Plan;
}

export const keyOf = (L: LevelDef, plan: readonly PlanStep[]): string => planId(canonical(plan), L);

/**
 * A uniformly random plan of n charges, or null if the draw is over budget
 * (callers redraw, which makes the draw uniform over affordable plans).
 * 'levers': n distinct columns, each a Charge or a Kicker with equal chance, a
 * time drawn from the 17 and, for a Kicker, an aim from the 8.
 * 'default': n distinct columns in random order, tools as above, timing and aim
 * left unset (what a player who never opens the editor makes).
 */
export function randomPlan(L: LevelDef, n: number, rng: Rng, mode: 'levers' | 'default'): Plan | null {
  const cols = columnsOf(L);
  if (n > cols.length) return null;
  const idx = cols.map((_, i) => i);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng.next() * (idx.length - i));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const plan: PlanStep[] = idx.slice(0, n).map((k) => {
    const [f, c] = cols[k];
    // Each offered tool with equal chance (for the default two, the same draw as before: below 0.5 a Charge).
    const tools = L.tools ?? DEFAULT_TOOLS;
    const tool: Tool = tools[Math.floor(rng.next() * tools.length)];
    if (mode === 'default') return [f, c, tool] as const;
    const at = Math.floor(rng.next() * TIMES);
    const aim = tool === 'kick' ? Math.floor(rng.next() * AIMS.length) : null;
    return [f, c, tool, at, aim] as const;
  });
  return affordable(L, plan) ? (mode === 'levers' ? canonical(plan) : (plan as Plan)) : null;
}

/** Draws `count` distinct random plans of n charges (fewer if the space is smaller). */
export function samplePlans(L: LevelDef, n: number, count: number, seed: number, mode: 'levers' | 'default', exclude = new Set<string>()): Plan[] {
  const rng = new Mulberry32(seed);
  const out: Plan[] = [];
  const seen = new Set(exclude);
  let tries = 0;
  while (out.length < count && tries < count * 50) {
    tries++;
    const p = randomPlan(L, n, rng, mode);
    if (!p) continue;
    const k = mode === 'levers' ? keyOf(L, p) : planId(p, L);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

const binom = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};

/**
 * Size of the plan space for n charges within budget. 'levers': column sets,
 * each column a Charge (17 times) or a Kicker (17 times x 8 aims), placement
 * order ignored (a lower bound: ties on the same tick can be ordered). 'default':
 * ordered column sequences with a tool each, timing and aim unset.
 */
export function spaceSize(L: LevelDef, n: number, mode: 'levers' | 'default'): number {
  const c = columnsOf(L).length;
  const tools = L.tools ?? DEFAULT_TOOLS;
  const options = (t: Tool) => (t === 'kick' ? TIMES * AIMS.length : TIMES);
  let total = 0;
  // Every count of each offered tool that adds up to n and is affordable.
  const walk = (ti: number, left: number, cost: number, mix: number, opts: number) => {
    if (ti === tools.length - 1) {
      const t = tools[ti];
      if (cost + left * COST[t] > L.budget) return;
      total += mode === 'levers' ? binom(c, n) * mix * opts * options(t) ** left : binom(c, n) * fact(n) * mix;
      return;
    }
    for (let k = 0; k <= left; k++) walk(ti + 1, left - k, cost + k * COST[tools[ti]], mix * binom(left, k), opts * options(tools[ti]) ** k);
  };
  walk(0, n, 0, 1, 1);
  return total;
}
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));

/** Every plan of n charges with default timing and aim, within budget, in every order and tool mix. */
export function allDefaultPlans(L: LevelDef, n: number): Plan[] {
  const cols = columnsOf(L);
  const out: Plan[] = [];
  const pick = (prefix: [number, number][]) => {
    if (prefix.length === n) {
      const tools = L.tools ?? DEFAULT_TOOLS, T = tools.length;
      for (let m = 0; m < T ** n; m++) {
        // base-T digits, first step most significant (for the default two tools, the same order as before)
        const p = prefix.map(([f, c], k) => [f, c, tools[Math.floor(m / T ** (n - 1 - k)) % T]] as const) as Plan;
        if (affordable(L, p)) out.push(p);
      }
      return;
    }
    for (const col of cols) if (!prefix.some(([f, c]) => f === col[0] && c === col[1])) pick([...prefix, col]);
  };
  pick([]);
  return out;
}

/** The aim an unaimed Kicker uses on a site (as Sim.autoAim): toward the zone's side, east when centred. */
export const autoAimOf = (L: LevelDef): number => ((Math.sign((L.zone[0] + L.zone[1]) / 2 - (L.x0 + (L.bays * L.bay) / 2)) || 1) > 0 ? 0 : 4);

/** A persistent pool of plan-running workers (test/lib/pool-worker.ts), reused across batches. */
export class Pool {
  private readonly workers: Worker[];
  private readonly idle: Worker[];
  private readonly waiting: (() => void)[] = [];
  /** Runs executed, for throughput reports. */
  runs = 0;

  constructor(n = availableParallelism()) {
    this.workers = Array.from({length: n}, () => new Worker(new URL('../../test/lib/pool-worker.ts', import.meta.url)));
    this.idle = [...this.workers];
  }

  private async take(): Promise<Worker> {
    while (!this.idle.length) await new Promise<void>((r) => this.waiting.push(r));
    return this.idle.pop()!;
  }

  private give(w: Worker): void {
    this.idle.push(w);
    this.waiting.shift()?.();
  }

  async run(jobs: readonly PlanJob[], batch = 4): Promise<PlanOutcome[]> {
    const out: PlanOutcome[] = new Array(jobs.length);
    const parts: Promise<void>[] = [];
    for (let i = 0; i < jobs.length; i += batch) {
      const start = i, slice = jobs.slice(i, i + batch);
      parts.push((async () => {
        const w = await this.take();
        try {
          const res = await new Promise<PlanOutcome[]>((resolve, reject) => {
            const onError = (e: Error) => reject(e);
            w.once('error', onError);
            w.once('message', (m: PlanOutcome[]) => {
              w.off('error', onError);
              resolve(m);
            });
            w.postMessage(slice);
          });
          res.forEach((r, k) => (out[start + k] = r));
          this.runs += res.length;
        } finally {
          this.give(w);
        }
      })());
    }
    await Promise.all(parts);
    return out;
  }

  close(): Promise<number[]> {
    return Promise.all(this.workers.map((w) => w.terminate()));
  }
}

export function toRun(o: PlanOutcome): Run {
  if (o.error) throw new Error(o.error);
  if (o.stopped) return {stars: 0, zone: 0, ok: false, standing: 1, hit: true, hitName: o.hit, stopped: true};
  const r = o.result!;
  return {stars: r.stars, zone: r.zone, ok: r.ok, standing: r.standing, hit: r.neighborHit, hitName: o.hit};
}

/** Runs plans on a site, one run per (plan, seed). Results indexed [plan][seed]. */
export async function evaluate(pool: Pool, L: LevelDef, plans: readonly Plan[], seeds: readonly number[] = [L.seed], opts: {stopOnHit?: boolean} = {}): Promise<Run[][]> {
  const jobs: PlanJob[] = [];
  for (const plan of plans) for (const s of seeds) jobs.push({level: L, plan, noiseSeed: s, stopOnHit: opts.stopOnHit});
  const out = await pool.run(jobs);
  return plans.map((_, i) => seeds.map((_, k) => toRun(out[i * seeds.length + k])));
}

/**
 * Stars a run would earn ignoring par: the zone, down and neighbour rules only.
 * Par from data is the fewest charges that reach the best of these.
 */
export function starsIgnoringPar(r: Run): number {
  if (!r.ok || r.zone < STAR_ZONE[0]) return 0;
  if (r.hit) return 1;
  return r.zone >= STAR_ZONE[2] ? 3 : r.zone >= STAR_ZONE[1] ? 2 : 1;
}

/** A continuous value for the search to climb: stars ignoring par, then zone share, less standing and hits. */
export function value(r: Run): number {
  if (r.stopped) return -1;
  return starsIgnoringPar(r) + r.zone - r.standing - (r.hit ? 0.5 : 0);
}

/** Wilson score interval (95%) for k successes in n trials, as [low, high]. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

/**
 * Neighbours of a plan for the local search: one charge changed at a time.
 * Times by +-1 and +-2 steps; a Kicker's aim by +-45 degrees; a charge moved to
 * an adjacent free column (same floor or one floor up or down); a Charge turned
 * into a Kicker (aimed as its neighbours suggest: every aim) or back. Plans
 * with default timing are first given explicit times (the defaults), so every
 * neighbour sets every lever. Over-budget neighbours are dropped.
 */
export function neighbours(L: LevelDef, plan: readonly PlanStep[]): Plan[] {
  const auto = autoAimOf(L);
  const base: PlanStep[] = plan.map((s, i) => [s[0], s[1], s[2], s[3] ?? i * 2, s[2] === 'kick' ? (s[4] ?? auto) : null] as const);
  const out: Plan[] = [];
  const taken = (f: number, c: number) => base.some((s) => s[0] === f && s[1] === c);
  const push = (i: number, s: PlanStep) => {
    const p = base.slice();
    p[i] = s;
    if (affordable(L, p)) out.push(canonical(p));
  };
  base.forEach((s, i) => {
    const [f, c, t, at, aim] = s as [number, number, Tool, number, number | null];
    for (const d of [-2, -1, 1, 2]) if (at + d >= 0 && at + d < TIMES) push(i, [f, c, t, at + d, aim]);
    if (t === 'kick') for (const d of [-1, 1]) push(i, [f, c, t, at, ((aim as number) + d + AIMS.length) % AIMS.length]);
    for (const [df, dc] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nf = f + df, nc = c + dc;
      if (nf < 0 || nf >= L.floors || nc < 0 || nc > L.bays || taken(nf, nc) || L.reinforced?.some(([rf, rc]) => rf === nf && rc === nc)) continue;
      push(i, [nf, nc, t, at, aim]);
    }
    for (const t2 of L.tools ?? DEFAULT_TOOLS) {
      if (t2 === t) continue;
      if (t2 === 'kick') for (let a = 0; a < AIMS.length; a++) push(i, [f, c, 'kick', at, a]);
      else push(i, [f, c, t2, at, null]);
    }
  });
  return out;
}

/** One plan's record in the search: its run at the site's seed and, if that reached the target, over the screening seeds. */
export interface Found {
  plan: Plan;
  key: string;
  game: Run;
  /** Screening seeds on which the plan reached the target (null if not screened). */
  robust: number | null;
}

export interface SearchOptions {
  /** Stars (ignoring par) a plan must reach: usually 3. */
  target: number;
  /** Iterations per start before giving up on it. */
  steps: number;
  /** Neighbours tried per iteration (a random subset when there are more). */
  width: number;
  /** Stop after this many distinct plans have been run at the site seed. */
  maxPlans: number;
  seed: number;
  /** Keep the number of charges fixed (no add or drop moves exist; this documents it). */
  log?: (msg: string) => void;
}

const better = (a: Found, b: Found | null, target: number): boolean => {
  if (!b) return true;
  const wa = starsIgnoringPar(a.game) >= target ? 1 : 0, wb = starsIgnoringPar(b.game) >= target ? 1 : 0;
  if (wa !== wb) return wa > wb;
  if ((a.robust ?? -1) !== (b.robust ?? -1)) return (a.robust ?? -1) > (b.robust ?? -1);
  return value(a.game) > value(b.game) + 1e-9;
};

/**
 * Steepest-ascent local search from each start plan. Each iteration runs up to
 * `width` untried neighbours at the site's seed; those that reach the target
 * are screened on SCREEN_SEEDS (stopping a run at a neighbour hit). The best
 * neighbour by (reaches target, screening seeds kept, value at the site seed)
 * replaces the current plan if it is better; otherwise the start is done.
 * Every plan run is kept in `found` (keyed by canonical id).
 */
export async function localSearch(pool: Pool, L: LevelDef, starts: readonly Plan[], o: SearchOptions, found: Map<string, Found>): Promise<{plansRun: number; iterations: number; localOptima: number}> {
  const rng = new Mulberry32(o.seed);
  let plansRun = 0, iterations = 0, localOptima = 0;
  const runSet = async (plans: Plan[]): Promise<Found[]> => {
    const fresh = plans.filter((p) => !found.has(keyOf(L, p)));
    if (fresh.length) {
      const res = await evaluate(pool, L, fresh, [L.seed]);
      plansRun += fresh.length;
      fresh.forEach((p, i) => found.set(keyOf(L, p), {plan: canonical(p), key: keyOf(L, p), game: res[i][0], robust: null}));
    }
    const all = plans.map((p) => found.get(keyOf(L, p))!);
    const toScreen = all.filter((f) => f.robust === null && starsIgnoringPar(f.game) >= o.target);
    if (toScreen.length) {
      const res = await evaluate(pool, L, toScreen.map((f) => f.plan), SCREEN_SEEDS, {stopOnHit: true});
      toScreen.forEach((f, i) => (f.robust = res[i].filter((r) => starsIgnoringPar(r) >= o.target).length));
    }
    return all;
  };
  for (const start of starts) {
    if (plansRun >= o.maxPlans) break;
    let [cur] = await runSet([start]);
    for (let it = 0; it < o.steps && plansRun < o.maxPlans; it++) {
      iterations++;
      let nb = neighbours(L, cur.plan).filter((p, i, a) => a.findIndex((q) => keyOf(L, q) === keyOf(L, p)) === i);
      // Untried neighbours first, a random subset of them if there are many.
      const untried = nb.filter((p) => !found.has(keyOf(L, p)));
      for (let i = untried.length - 1; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1));
        [untried[i], untried[j]] = [untried[j], untried[i]];
      }
      nb = [...untried.slice(0, o.width), ...nb.filter((p) => found.has(keyOf(L, p)))];
      const res = await runSet(nb);
      let best: Found | null = null;
      for (const f of res) if (better(f, best, o.target)) best = f;
      if (!best || !better(best, cur, o.target)) {
        localOptima++;
        break;
      }
      cur = best;
    }
    o.log?.(`  start done: ${planId(cur.plan, L)} game ${cur.game.stars}* zone ${cur.game.zone.toFixed(3)} hit ${cur.game.hit} robust ${cur.robust ?? '-'}/${SCREEN_SEEDS.length}; ${plansRun} plans run`);
  }
  return {plansRun, iterations, localOptima};
}
