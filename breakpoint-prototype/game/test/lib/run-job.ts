/** Runs one plan job in the current thread (used by the pool and directly by tests). */
import {Sim} from '../../src/sim/sim.ts';
import {Playback, PROTOTYPE_SLOW_MOTION} from '../../src/sim/clock.ts';
import {Mulberry32} from '../../src/sim/rng.ts';
import {detMath, nativeMath} from '../../src/sim/detmath.ts';
import type {PlanJob, PlanOutcome} from './pool.ts';

export function runJob(job: PlanJob): PlanOutcome {
  try {
    const sim = new Sim({level: job.level, noiseSeed: job.noiseSeed, math: job.math === 'native' ? nativeMath : detMath, hitRule: job.hitRule});
    for (const [floor, ci, tool] of job.plan) {
      const r = sim.toggle(floor, ci, tool);
      if (r !== 'placed') return {result: null, hash: '', ticks: 0, error: `placement: ${r}`};
    }
    for (const [floor, ci, , at, aim] of job.plan) {
      if (at != null && !sim.setTiming(floor, ci, at)) return {result: null, hash: '', ticks: 0, error: `timing: ${at}`};
      if (aim != null && !sim.setAim(floor, ci, aim)) return {result: null, hash: '', ticks: 0, error: `aim: ${aim}`};
    }
    if (!sim.detonate()) return {result: null, hash: '', ticks: 0, error: 'detonate refused'};
    let frames: number | undefined;
    if (job.fps) {
      const pb = new Playback(sim, job.slowMotion === false ? null : PROTOTYPE_SLOW_MOTION);
      const jr = new Mulberry32(job.jitterSeed ?? 7);
      const base = 1 / job.fps;
      frames = 0;
      while (sim.state !== 'done') {
        const dt = job.jitter ? base * (1 + (jr.next() * 2 - 1) * job.jitter) : base;
        pb.frame(dt);
        if (++frames > 1e6) throw new Error('playback did not finish');
      }
    } else if (job.stopOnHit) {
      while (sim.state !== 'done') {
        sim.tick();
        if (sim.hit) return {result: null, hash: '', ticks: sim.ticks, hit: sim.hit.nb, stopped: 'hit'};
      }
    } else {
      sim.runToEnd();
    }
    return {result: sim.result, hash: sim.stateHash(), ticks: sim.ticks, frames, ...(sim.hit ? {hit: sim.hit.nb} : {})};
  } catch (e) {
    return {result: null, hash: '', ticks: 0, error: String(e)};
  }
}
