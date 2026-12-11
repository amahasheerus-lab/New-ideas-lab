/** BREAKPOINT simulation: public API. No DOM access anywhere in this module. */
export {Sim, TICK, STEP_MS, SUBSTEPS, FIRE_INTERVAL, PICK_RADIUS, TIME_STEP, MAX_TIME_STEPS, AIMS, HIT_RULE, PROTOTYPE_HIT_RULE} from './sim.ts';
export type {AimName, HitRule, SimOptions, SimResult, SimEvent, SimState, GameBody, BodyKind, Charge, ColumnInfo, TapOutcome, FireRecord, HitRecord, CosmeticDraws} from './sim.ts';
export {Playback, PROTOTYPE_SLOW_MOTION, MAX_FRAME_DT} from './clock.ts';
export type {SlowMotion} from './clock.ts';
export {LEVELS, COST, FH, ST, CW} from './levels.ts';
export type {LevelDef, NeighbourDef, Tool} from './levels.ts';
export {scoreRound, resultText, POINTS, STAR_ZONE, DOWN_BELOW} from './scoring.ts';
export type {EndState, Scored, ScoreParts} from './scoring.ts';
export {Mulberry32} from './rng.ts';
export type {Rng} from './rng.ts';
export {detMath, nativeMath, detSin, detCos, detAtan2, detHypot, aimVectors} from './detmath.ts';
export type {MathLike} from './detmath.ts';
export {runPlan, applyPlan} from './run.ts';
export type {PlanStep, RunOptions} from './run.ts';
