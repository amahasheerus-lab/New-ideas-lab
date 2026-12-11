/** Convenience: run one plan on one site to the end. */
import {Sim, type SimOptions, type SimResult} from './sim.ts';
import type {LevelDef, Tool} from './levels.ts';

/**
 * One charge of a plan, in placement order. `at` (firing time in TIME_STEP steps)
 * and `aim` (a Kicker's direction, index into AIMS) are optional; absent or null
 * means the default: placement order 0.25 s apart, and the automatic push.
 */
export type PlanStep = readonly [floor: number, ci: number, tool: Tool, at?: number | null, aim?: number | null];

/** Places a plan's charges and applies their timing and aim; throws if a step cannot be applied. */
export function applyPlan(sim: Sim, plan: readonly PlanStep[]): void {
  for (const [floor, ci, tool] of plan) {
    const out = sim.toggle(floor, ci, tool);
    if (out !== 'placed') throw new Error(`cannot place ${tool} at floor ${floor} column ${ci}: ${out}`);
  }
  for (const [floor, ci, tool, at, aim] of plan) {
    if (at != null && !sim.setTiming(floor, ci, at)) throw new Error(`cannot time ${tool} at floor ${floor} column ${ci}: ${at}`);
    if (aim != null && !sim.setAim(floor, ci, aim)) throw new Error(`cannot aim ${tool} at floor ${floor} column ${ci}: ${aim}`);
  }
}

export interface RunOptions extends Omit<SimOptions, 'level'> {}

/** Places every charge (throws if one cannot be placed), detonates and runs to the result. */
export function runPlan(level: number | LevelDef, plan: readonly PlanStep[], opts: RunOptions = {}): {sim: Sim; result: SimResult} {
  const sim = new Sim({level, ...opts});
  applyPlan(sim, plan);
  const result = sim.runToEnd();
  return {sim, result};
}
