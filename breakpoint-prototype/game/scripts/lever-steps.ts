/**
 * Item 7: how fine should charge timing and Kicker aim be? Measures, on plans
 * from the golden census, how the result responds to the two new levers, to
 * choose their step sizes from data rather than taste.
 *
 * Timing: for each sampled plan, its last-placed charge is moved to every tick
 * from 0 to 1 s after detonation (61 times, one tick = 1/60 s apart), the other
 * charges keeping their default times. Reports how much the zone share changes
 * between neighbouring times 1, 3, 4, 8 and 15 ticks apart, and how much of the
 * best result reachable on the 1-tick grid is still reachable on coarser grids.
 *
 * Aim: for each sampled plan with a Kicker, every Kicker is aimed in each of
 * the 8 compass directions in turn (default timing). Reports, per direction,
 * how often it gives the plan's best star count, and how different the
 * directions' results are.
 *
 *   node scripts/lever-steps.ts [--plans 20] [--workers N]
 *
 * --plans is per site and per study. Writes reports/lever-steps.json.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {availableParallelism} from 'node:os';
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {Sim, AIMS, TIME_STEP, TICK, PROTOTYPE_HIT_RULE} from '../src/sim/sim.ts';
import type {PlanStep} from '../src/sim/run.ts';
import {PROTOTYPE_LEVELS} from '../src/sim/levels.ts';

interface Job {
  level: number;
  plan: PlanStep[];
  /** Override the firing time (seconds) of the charge at this plan index. */
  move?: {i: number; t: number};
  /** Aim every Kicker this way. */
  aim?: number;
}
interface Out {
  stars: number;
  zone: number;
  neighbourHit: boolean;
  ok: boolean;
}

function run(job: Job): Out {
  const sim = new Sim({level: PROTOTYPE_LEVELS[job.level], hitRule: PROTOTYPE_HIT_RULE}); // item 7 measured the prototype's sites and rule
  for (const [f, c, t] of job.plan) if (sim.toggle(f, c, t) !== 'placed') throw new Error('placement');
  if (job.move) sim.charges[job.move.i].at = job.move.t / TIME_STEP; // any time, finer than the game allows
  if (job.aim !== undefined) for (const c of sim.charges) if (c.tool === 'kick') c.aim = job.aim;
  const r = sim.runToEnd();
  return {stars: r.stars, zone: r.zone, neighbourHit: r.neighborHit, ok: r.ok};
}

if (!isMainThread) {
  parentPort!.on('message', (jobs: Job[]) => parentPort!.postMessage(jobs.map(run)));
} else {
  const {values: args} = parseArgs({options: {plans: {type: 'string', default: '20'}, workers: {type: 'string'}}});
  const N = +args.plans!;
  const workers = +(args.workers ?? availableParallelism());
  const {readGolden} = await import('../test/lib/golden.ts');
  const {parsePlanId} = await import('../test/lib/plans.ts');
  const {GAME_DIR} = await import('./lib/chromium.ts');

  async function pool(jobs: Job[]): Promise<Out[]> {
    const out: Out[] = new Array(jobs.length);
    let next = 0;
    await Promise.all(Array.from({length: Math.min(workers, jobs.length)}, () => new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url));
      const feed = () => {
        if (next >= jobs.length) return void w.terminate().then(() => resolve());
        const start = next, batch = jobs.slice(start, start + 10);
        next += batch.length;
        w.once('message', (res: Out[]) => {
          res.forEach((r, k) => (out[start + k] = r));
          feed();
        });
        w.postMessage(batch);
      };
      w.on('error', reject);
      feed();
    })));
    return out;
  }

  // Sample: every k-th golden plan with 2 or 3 charges, per site, so the sample spans the census order.
  const golden = readGolden();
  const sample = (l: number, pred: (p: PlanStep[]) => boolean) => {
    const g = golden.filter((e) => e.l === l).map((e) => parsePlanId(e.p, PROTOTYPE_LEVELS[l])).filter((p) => p.length >= 2 && p.length <= 3 && pred(p));
    const step = Math.max(1, Math.floor(g.length / N));
    return g.filter((_, i) => i % step === 0).slice(0, N);
  };

  // ---- timing ----
  const TICKS = 60;
  const tJobs: Job[] = [];
  const tPlans: {level: number; plan: PlanStep[]}[] = [];
  for (let l = 0; l < 3; l++) for (const plan of sample(l, () => true)) {
    tPlans.push({level: l, plan});
    // Half a tick before tick k, so the charge fires on tick k (1 = the first tick after detonation).
    for (let k = 1; k <= TICKS + 1; k++) tJobs.push({level: l, plan, move: {i: plan.length - 1, t: (k - 0.5) * TICK}});
  }
  const t0 = Date.now();
  console.error(`timing: ${tJobs.length} runs`);
  const tOut = await pool(tJobs);
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
  };
  /** The tick on which a charge set for t seconds fires: the first whose accumulated simulated time reaches t, as Sim.tick() counts it. */
  const fireTick = (t: number) => {
    let simT = 0, k = 0;
    do {
      simT += TICK;
      k++;
    } while (simT < t);
    return k;
  };
  const gaps = [1, 3, 4, 8, 15];
  const timing = [0, 1, 2].map((l) => {
    const idx = tPlans.map((p, i) => (p.level === l ? i : -1)).filter((i) => i >= 0);
    // series[k - 1] is the result with the moved charge firing on tick k.
    const series = idx.map((i) => tOut.slice(i * (TICKS + 1), (i + 1) * (TICKS + 1)));
    const byGap = Object.fromEntries(gaps.map((g) => {
      const dz: number[] = [];
      let starChanges = 0, pairs = 0;
      for (const s of series) for (let k = 0; k + g < s.length; k++) {
        dz.push(Math.abs(s[k + g].zone - s[k].zone));
        if (s[k + g].stars !== s[k].stars) starChanges++;
        pairs++;
      }
      return [`${g} tick${g > 1 ? 's' : ''} (${(g / 60).toFixed(3)} s)`, {medianZoneChange: median(dz), starChangeShare: pairs ? starChanges / pairs : null}];
    }));
    // Best star count over the 1-tick grid, and on coarser grids (times that are multiples of the grid).
    const grids: Record<string, number> = {'1/60 s (1 tick)': 1 / 60, '1/16 s': 1 / 16, '1/8 s': 1 / 8, '1/4 s': 1 / 4};
    const reach = Object.fromEntries(Object.entries(grids).map(([name, g]) => {
      const ticks = new Set<number>();
      for (let m = 0; m * g <= 1 + 1e-9; m++) ticks.add(fireTick(m * g));
      let keep = 0;
      for (const s of series) {
        const best = Math.max(...s.map((o) => o.stars));
        const bestOnGrid = Math.max(...[...ticks].filter((k) => k <= s.length).map((k) => s[k - 1].stars));
        if (bestOnGrid === best) keep++;
      }
      return [name, {timesBetween0and1s: ticks.size, plansKeepingBestStars: keep, plans: series.length}];
    }));
    const improved = idx.filter((i, j) => {
      const s = series[j], dflt = s[fireTick((tPlans[i].plan.length - 1) * 0.25) - 1];
      return Math.max(...s.map((o) => o.stars)) > dflt.stars;
    }).length;
    return {site: l, plans: series.length, byGap, reach, plansWhereSomeTimeBeatsDefault: improved};
  });

  // ---- aim ----
  const aJobs: Job[] = [];
  const aPlans: {level: number; plan: PlanStep[]}[] = [];
  for (let l = 0; l < 3; l++) for (const plan of sample(l, (p) => p.some((s) => s[2] === 'kick'))) {
    aPlans.push({level: l, plan});
    for (let a = 0; a < AIMS.length; a++) aJobs.push({level: l, plan, aim: a});
  }
  console.error(`aim: ${aJobs.length} runs`);
  const aOut = await pool(aJobs);
  const aim = [0, 1, 2].map((l) => {
    const idx = aPlans.map((p, i) => (p.level === l ? i : -1)).filter((i) => i >= 0);
    const rows = idx.map((i) => aOut.slice(i * AIMS.length, (i + 1) * AIMS.length));
    const perAim = AIMS.map((name, a) => ({
      aim: name,
      meanZone: rows.length ? +(rows.reduce((s, r) => s + r[a].zone, 0) / rows.length).toFixed(3) : null,
      bestStars: rows.filter((r) => r[a].stars === Math.max(...r.map((o) => o.stars))).length,
      onlyBest: rows.filter((r) => {
        const best = Math.max(...r.map((o) => o.stars));
        return r[a].stars === best && r.filter((o) => o.stars === best).length === 1;
      }).length,
      neighbourHit: rows.filter((r) => r[a].neighbourHit).length,
      down: rows.filter((r) => r[a].ok).length,
    }));
    // How different are neighbouring directions? Median |zone difference| between aims 45 and 90 degrees apart, and E vs W.
    const diff = (da: number) => median(rows.flatMap((r) => r.map((o, a) => Math.abs(o.zone - r[(a + da) % AIMS.length].zone))));
    return {
      site: l,
      plans: rows.length,
      plansWithBestStarsOnlyOffTheHorizontal: rows.filter((r) => {
        const best = Math.max(...r.map((o) => o.stars));
        return r[0].stars < best && r[4].stars < best;
      }).length,
      perAim,
      medianZoneDifference: {'45 degrees apart': diff(1), '90 degrees apart': diff(2), 'opposite': diff(4)},
    };
  });

  const report = {
    date: new Date().toISOString().slice(0, 10),
    method: 'Plans: every k-th golden plan with 2 or 3 charges per site (aim: those with a Kicker). Timing: the last-placed charge fired at each tick from 0 to 1 s, others at default times. Aim: all Kickers of a plan aimed the same way, default timing. Site noise seed, plain ticks.',
    timing,
    aim,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
  writeFileSync(path.join(GAME_DIR, 'reports/lever-steps.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
