/**
 * Item 8: each site's intended par plan and its lesson, as a predicate over plans.
 * The solver (scripts/solve.ts) checks that the intended plan keeps its stars in
 * at least 18 of 20 new physics-noise seeds and measures what share of winning
 * plans use the lesson. Kept out of src/ so the app does not ship the solutions.
 */
import type {LevelDef} from '../../src/sim/levels.ts';
import type {PlanStep} from '../../src/sim/run.ts';

export interface SiteMeta {
  /** The intended par plan, as a plan id (test/lib/plans.ts). */
  plan: string;
  /** The lesson in words (the tip says it to the player). */
  lesson: string;
  /** Whether a plan uses the lesson. */
  uses: (plan: readonly PlanStep[], L: LevelDef) => boolean;
}

/** Firing time of step i in timing steps: its own, or its place in the order (0.25 s apart). */
export const stepTime = (plan: readonly PlanStep[], i: number): number => plan[i][3] ?? i * 2;

/** Seeds for the hold-out check: reported, never tuned on or gated. */
export const HOLDOUT_SEEDS = Array.from({length: 20}, (_, k) => 5001 + k);

export const SITE_META: Record<string, SiteMeta> = {};

export function siteMeta(L: LevelDef): SiteMeta {
  const m = SITE_META[L.name];
  if (!m) throw new Error(`no intended plan and lesson for site ${L.name} (test/lib/sites.ts)`);
  return m;
}
