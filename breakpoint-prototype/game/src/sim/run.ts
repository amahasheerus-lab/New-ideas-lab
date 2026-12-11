/** Convenience: run one plan on one site to the end. */
import {Sim, type SimOptions, type SimResult} from './sim.ts';
import type {Tool} from './levels.ts';

export type PlanStep = readonly [floor: number, ci: number, tool: Tool];

export interface RunOptions extends Omit<SimOptions, 'level'> {}

/** Places every charge (throws if one cannot be placed), detonates and runs to the result. */
export function runPlan(level: number, plan: readonly PlanStep[], opts: RunOptions = {}): {sim: Sim; result: SimResult} {
  const sim = new Sim({level, ...opts});
  for (const [floor, ci, tool] of plan) {
    const out = sim.toggle(floor, ci, tool);
    if (out !== 'placed') throw new Error(`cannot place ${tool} at floor ${floor} column ${ci}: ${out}`);
  }
  const result = sim.runToEnd();
  return {sim, result};
}
