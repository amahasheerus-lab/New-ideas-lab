/**
 * Experiment behind a DECISIONS.md entry: why the game's census differs from
 * the prototype's. Every census plan of Sites 01 and 02 is compared three ways:
 *
 *   game         the goldens (fixed ticks; slow motion is presentation only)
 *   slowPhysics  the game's simulation, but with the prototype's 60 fps
 *                slow-motion schedule applied to the physics, as index.html
 *                does (time scale 0.33 for 1.7 s of real time after the first
 *                charge, then a 0.6 s ramp back to 1)
 *   prototype    the council's recorded census (seed 1, 60 fps)
 *
 * The game and slowPhysics differ only in that schedule; both differ from the
 * prototype in their random numbers, so per-plan agreement is limited by noise.
 *
 *   node scripts/slowmo-physics.ts   -> reports/slowmo-physics.json
 */
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {mkdirSync, writeFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {Sim, PROTOTYPE_HIT_RULE} from '../src/sim/sim.ts';
import {PROTOTYPE_LEVELS as LEVELS} from '../src/sim/levels.ts'; // the prototype's sites
import {parsePlanId, planId} from '../test/lib/plans.ts';
import {readGolden, type GoldenEntry} from '../test/lib/golden.ts';
import {GAME_DIR} from './lib/chromium.ts';
import {readCouncilRows} from './lib/council.ts';

type Outcome = {s: number; ok: boolean; n: boolean};

/** The game's simulation stepped like the prototype at 60 fps, slow motion included. */
function runSlowPhysics(e: GoldenEntry): Outcome {
  const sim = new Sim({level: LEVELS[e.l], hitRule: PROTOTYPE_HIT_RULE});
  for (const [f, c, t] of parsePlanId(e.p, LEVELS[e.l])) if (sim.toggle(f, c, t) !== 'placed') throw new Error(`placement failed: ${e.p}`);
  sim.detonate();
  let now = 1000;
  let slowUntil = 0;
  while (sim.state !== 'done' && now < 60000) {
    now += 1000 / 60;
    let ts = 1;
    if (sim.fired && now < slowUntil) ts = 0.33;
    else if (sim.fired && now < slowUntil + 600) ts = 0.33 + (0.67 * (now - slowUntil)) / 600;
    const before = sim.fired;
    sim.tick(1 / 60, ts);
    if (before === 0 && sim.fired > 0) slowUntil = now + 1700;
  }
  const r = sim.result!;
  return {s: r.stars, ok: r.ok, n: r.neighborHit};
}

if (!isMainThread) {
  parentPort!.postMessage((workerData as GoldenEntry[]).map(runSlowPhysics));
} else {
  const t0 = Date.now();
  const plans = readGolden().filter((e) => e.l <= 1);
  const n = availableParallelism();
  const size = Math.ceil(plans.length / n);
  const parts = await Promise.all(
    Array.from({length: n}, (_, k) => new Promise<Outcome[]>((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), {workerData: plans.slice(k * size, (k + 1) * size)});
      w.once('message', resolve);
      w.once('error', reject);
    })),
  );
  const slow = parts.flat();
  const proto = new Map<string, Outcome>();
  for (const r of readCouncilRows()) {
    if (r.source !== 'census' || !r.result) continue;
    const res = r.result as {stars: number; ok: boolean; neighborHit: boolean};
    proto.set(`${r.level}|${planId(r.plan, LEVELS[r.level])}`, {s: res.stars, ok: res.ok, n: res.neighborHit});
  }
  const pct = (xs: boolean[]) => Math.round((1000 * xs.filter(Boolean).length) / Math.max(1, xs.length)) / 10;
  const rows = [];
  for (const l of [0, 1]) {
    for (const charges of [1, 2, 3]) {
      const idx = plans.map((e, i) => (e.l === l && e.p.split('>').length === charges && proto.has(`${l}|${e.p}`) ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) continue;
      const game: Outcome[] = idx.map((i) => ({s: plans[i].s, ok: plans[i].ok, n: plans[i].n}));
      const sp = idx.map((i) => slow[i]);
      const pr = idx.map((i) => proto.get(`${l}|${plans[i].p}`)!);
      const shares = (xs: Outcome[]) => ({threeStar: pct(xs.map((x) => x.s === 3)), oneStarOrMore: pct(xs.map((x) => x.s >= 1)), leftStanding: pct(xs.map((x) => !x.ok)), neighbourHit: pct(xs.map((x) => x.n))});
      rows.push({
        site: `0${l + 1} ${LEVELS[l].name}`,
        charges: charges === 3 ? '3 (council random sample)' : `${charges} (all)`,
        plans: idx.length,
        game: shares(game),
        slowPhysics: shares(sp),
        prototype: shares(pr),
        sameStarsAsPrototype: {game: pct(game.map((x, k) => x.s === pr[k].s)), slowPhysics: pct(sp.map((x, k) => x.s === pr[k].s))},
      });
    }
  }
  const summary = {date: new Date().toISOString().slice(0, 10), shares: 'percent of plans in each set', rows, seconds: Math.round((Date.now() - t0) / 1000)};
  mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
  writeFileSync(path.join(GAME_DIR, 'reports/slowmo-physics.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}
