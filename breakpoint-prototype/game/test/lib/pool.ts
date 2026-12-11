/**
 * Runs many plans in parallel worker threads. Each job builds a fresh simulation,
 * so results do not depend on which worker ran it or in what order.
 */
import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import type {PlanStep} from '../../src/sim/run.ts';
import type {HitRule, SimResult} from '../../src/sim/sim.ts';
import type {LevelDef} from '../../src/sim/levels.ts';

export interface PlanJob {
  /** An index into LEVELS, or a site definition (the prototype's sites, or a candidate site). */
  level: number | LevelDef;
  plan: readonly PlanStep[];
  /** Physics noise seed; default is the site's seed. */
  noiseSeed?: number;
  /** Drive through real-time playback at this frame rate instead of plain ticks. */
  fps?: number;
  /** Frame-time jitter as a fraction of the frame (0.5 = +-50%), seeded by jitterSeed. */
  jitter?: number;
  jitterSeed?: number;
  /** Playback with the prototype's slow motion (default true when fps is set). */
  slowMotion?: boolean;
  /** 'native' uses the engine's own Math.sin/cos/hypot: a control for cross-engine checks only. */
  math?: 'det' | 'native';
  /**
   * Solver only (item 8): stop at the first neighbour hit, which caps the result
   * at one star. The outcome then has no result and `stopped: 'hit'`. Plain ticks only.
   */
  stopOnHit?: boolean;
  /** Neighbour-hit rule; default the game's (item 8 experiments). */
  hitRule?: HitRule;
}

export interface PlanOutcome {
  result: SimResult | null;
  hash: string;
  ticks: number;
  frames?: number;
  /** Name of the first neighbour hit, if any. */
  hit?: string;
  /** Set when a `stopOnHit` job stopped early. */
  stopped?: 'hit';
  error?: string;
}

const WORKER = new URL('./pool-worker.ts', import.meta.url);

export async function runPool(jobs: readonly PlanJob[], workers = availableParallelism(), onProgress?: (done: number) => void): Promise<PlanOutcome[]> {
  const out: PlanOutcome[] = new Array(jobs.length);
  let next = 0;
  let done = 0;
  const n = Math.max(1, Math.min(workers, jobs.length));
  await Promise.all(
    Array.from({length: n}, () => new Promise<void>((resolve, reject) => {
      const w = new Worker(WORKER);
      const feed = () => {
        if (next >= jobs.length) {
          w.terminate().then(() => resolve(), reject);
          return;
        }
        const start = next;
        const batch = jobs.slice(start, start + 20);
        next += batch.length;
        w.once('message', (res: PlanOutcome[]) => {
          res.forEach((r, k) => (out[start + k] = r));
          done += res.length;
          onProgress?.(done);
          feed();
        });
        w.postMessage(batch);
      };
      w.on('error', reject);
      feed();
    })),
  );
  return out;
}
