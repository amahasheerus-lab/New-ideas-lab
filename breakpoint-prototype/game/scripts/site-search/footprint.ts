// Footprint of a plan over many noise seeds: final debris x distribution, and how far
// large/fast pieces reach at neighbour height, to fit a zone and place neighbours.
// node footprint.ts '<site json>' 'plan' [seeds=24] [h=44]
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {Sim} from '../../src/sim/sim.ts';
import {applyPlan} from '../../src/sim/run.ts';
import {parsePlanId} from '../../test/lib/plans.ts';

interface Out { seed: number; pts: [number, number][]; lmin: number; rmax: number; lminFast: number; rmaxFast: number; standing: number; ok: boolean; hit: string | null; }
function run(L: any, id: string, seed: number, h: number): Out {
  const sim = new Sim({level: L, noiseSeed: seed});
  applyPlan(sim, parsePlanId(id, L));
  sim.detonate();
  let lmin = 1e9, rmax = -1e9, lminFast = 1e9, rmaxFast = -1e9;
  while (sim.state !== 'done') {
    sim.tick();
    for (const b of sim.bodies) {
      if (!b.tower || b.bounds.max.y < -h) continue;
      const big = b.w * b.h > 60;
      const sp = b.speed / (1000 / 120);
      if (big && sp > 0.08) { lmin = Math.min(lmin, b.bounds.min.x); rmax = Math.max(rmax, b.bounds.max.x); }
      if (!big && sp > 0.35) { lminFast = Math.min(lminFast, b.bounds.min.x); rmaxFast = Math.max(rmaxFast, b.bounds.max.x); }
    }
  }
  const pts = sim.bodies.filter((b) => b.tower).map((b) => [b.position.x, b.w * b.h] as [number, number]);
  return {seed, pts, lmin, rmax, lminFast, rmaxFast, standing: sim.result!.standing, ok: sim.result!.ok, hit: sim.hit?.nb ?? null};
}
if (!isMainThread) {
  const {L, id, seeds, h} = workerData;
  parentPort!.postMessage(seeds.map((s: number) => run(L, id, s, h)));
} else {
  const L = {name: 'FP', tip: '', seed: 1, neighbors: [], budget: 99999, par: 9, zone: [-1000, 2000], ...JSON.parse(process.argv[2])};
  const ids = process.argv[3].split(',');
  const N = +(process.argv[4] ?? 24), h = +(process.argv[5] ?? 44);
  const seeds = [L.seed, ...Array.from({length: N - 1}, (_, k) => 2001 + k)];
  for (const id of ids) {
    const parts = await Promise.all([0, 1, 2, 3].map((w) => new Promise<Out[]>((res, rej) => {
      const wk = new Worker(new URL(import.meta.url), {workerData: {L, id, seeds: seeds.filter((_, i) => i % 4 === w), h}});
      wk.once('message', res); wk.once('error', rej);
    })));
    const outs = parts.flat();
    const down = outs.filter((o) => o.ok).length;
    // narrowest zone [a, a+w] holding >= 0.93 of area in >= 90% of seeds (rounded to 2 units)
    const share = (o: Out, a: number, b: number) => { let s = 0, t = 0; for (const [x, ar] of o.pts) { t += ar; if (x > a && x < b) s += ar; } return s / t; };
    let best: any = null;
    for (let w = 60; w <= 500 && !best; w += 4) {
      for (let a = -50; a <= 450; a += 2) {
        const ok = outs.filter((o) => share(o, a, a + w) >= 0.93).length;
        if (ok >= Math.ceil(outs.length * 0.92)) { best = {a, b: a + w, w, ok}; break; }
      }
    }
    const q = (o: Out, f: number) => { const xs = [...o.pts].sort((p, r) => p[0] - r[0]); const tot = xs.reduce((s, p) => s + p[1], 0); let acc = 0; for (const p of xs) { acc += p[1]; if (acc >= f * tot) return p[0]; } return NaN; };
    const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
    const lmins = outs.map((o) => o.lmin).sort((a, b) => a - b), rmaxs = outs.map((o) => o.rmax).sort((a, b) => b - a);
    const lf = outs.map((o) => o.lminFast).sort((a, b) => a - b), rf = outs.map((o) => o.rmaxFast).sort((a, b) => b - a);
    console.log(`${id}: down ${down}/${outs.length}; q05 med ${med(outs.map((o) => q(o, 0.05))).toFixed(0)} q50 med ${med(outs.map((o) => q(o, 0.5))).toFixed(0)} q95 med ${med(outs.map((o) => q(o, 0.95))).toFixed(0)}`);
    console.log(`   zone fit (>=93% in >=92% seeds): ${best ? `[${best.a}, ${best.b}] width ${best.w}` : 'none <= 500'}`);
    console.log(`   big pieces below h=${h}: left reach min/2nd/3rd ${lmins.slice(0, 3).map((x) => x.toFixed(0)).join('/')} right reach max/2nd/3rd ${rmaxs.slice(0, 3).map((x) => x.toFixed(0)).join('/')}`);
    console.log(`   fast small pieces: left ${lf.slice(0, 3).map((x) => x.toFixed(0)).join('/')} right ${rf.slice(0, 3).map((x) => x.toFixed(0)).join('/')}`);
  }
}
