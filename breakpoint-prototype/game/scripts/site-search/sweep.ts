// Background search for lever-necessary robust sites.
// For random geometries: sample plans, find zones where no default plan within par wins
// (and no smaller plan wins), screen lever winners, acceptance-test robust ones.
// node sweep.ts <geometries> <seed> > log
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {Sim, AIMS} from '../../src/sim/sim.ts';
import {applyPlan} from '../../src/sim/run.ts';
import {parsePlanId, planId} from '../../test/lib/plans.ts';
import {samplePlans, allDefaultPlans, acceptanceSeeds, SCREEN_SEEDS, autoAimOf} from '../../scripts/lib/solver.ts';
import {Mulberry32} from '../../src/sim/rng.ts';

type Fin = {x: number[]; a: number[]; st: number; hit: string | null};
function runOne(L: any, id: string, seed: number): Fin {
  const sim = new Sim({level: L, noiseSeed: seed, hitRule: process.env.HITRULE ? JSON.parse(process.env.HITRULE) : undefined});
  applyPlan(sim, parsePlanId(id, L));
  const r = sim.runToEnd();
  const tb = sim.bodies.filter((b) => b.tower);
  return {x: tb.map((b) => b.position.x), a: tb.map((b) => b.w * b.h), st: r.standing, hit: sim.hit?.nb ?? null};
}
if (!isMainThread) {
  parentPort!.on('message', ({L, jobs}) => parentPort!.postMessage(jobs.map(([id, s]: [string, number]) => runOne(L, id, s))));
} else {
  const G = +process.argv[2], rng = new Mulberry32(+process.argv[3]);
  const workers = Array.from({length: 4}, () => new Worker(new URL(import.meta.url)));
  const runAll = async (L: any, jobs: [string, number][]): Promise<Fin[]> => {
    const parts: [string, number][][] = Array.from({length: 4}, () => []);
    jobs.forEach((j, i) => parts[i % 4].push(j));
    const res = await Promise.all(parts.map((p, w) => new Promise<Fin[]>((ok) => { workers[w].once('message', ok); workers[w].postMessage({L, jobs: p}); })));
    const out: Fin[] = new Array(jobs.length);
    parts.forEach((p, w) => p.forEach((_, i) => (out[i * 4 + w] = res[w][i])));
    return out;
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rng.next() * xs.length)];
  for (let g = 0; g < G; g++) {
    const t0 = Date.now();
    const floors = pick([4, 5, 6, 7]), bays = pick([2, 3]), bay = pick([38, 42, 46, 50]);
    const width = bays * bay;
    const x0 = Math.round(pick([90, 110, 130, 150, 170]) - (bays === 3 ? 20 : 0));
    const nb: any[] = [];
    const lay = pick(['none', 'left', 'right', 'both', 'both']);
    const gapL = pick([60, 80, 100, 120]), gapR = pick([60, 80, 100, 120, 140]);
    if (lay === 'left' || lay === 'both') nb.push({x: x0 - gapL - 50, w: 50, h: pick([36, 44]), name: 'bakery'});
    if (lay === 'right' || lay === 'both') nb.push({x: x0 + width + gapR, w: 44, h: pick([40, 52]), name: 'kiosk'});
    const par = pick([2, 2, 3]);
    const side = rng.next() < 0.5 ? -1 : 1, cx0 = x0 + width / 2;
    // The zone's side sets the fragments' throw and the default Kicker aim: run with a placeholder on the side scored.
    const L: any = {name: 'SW', tip: '', seed: 1, floors, bays, bay, x0, neighbors: nb, zone: [cx0 + side * 1000, cx0 + side * 1000 + 2], budget: 4200, par};
    const sample: {id: string; n: number; mode: string}[] = [];
    for (let n = 1; n <= par; n++) {
      for (const p of samplePlans(L, n, n === par ? 300 : 80, 100 + n, 'levers')) sample.push({id: planId(p, L), n, mode: 'l'});
      const d = n === 1 ? allDefaultPlans(L, 1) : samplePlans(L, n, n === par ? 250 : 120, 900 + n, 'default');
      for (const p of d) sample.push({id: planId(p, L), n, mode: 'd'});
    }
    const fin = await runAll(L, sample.map((s) => [s.id, 1]));
    const share = (f: Fin, a: number, b: number) => { let s = 0, t = 0; for (let i = 0; i < f.a.length; i++) { t += f.a[i]; if (f.x[i] > a && f.x[i] < b) s += f.a[i]; } return s / t; };
    const win = (f: Fin, a: number, b: number) => f.st < 0.3 && !f.hit && share(f, a, b) >= 0.9;
    const zones: {a: number; b: number; winners: string[]; rate: number}[] = [];
    for (let a = -10; a <= 300; a += 10) for (let b = a + 80; b <= 420; b += 10) {
      if (Math.sign((a + b) / 2 - cx0) !== side) continue;
      let bad = false;
      const winners: string[] = [];
      sample.forEach((s, i) => { if (!win(fin[i], a, b)) return; if (s.mode === 'd' || s.n < par) bad = true; else winners.push(s.id); });
      if (!bad && winners.length) zones.push({a, b, winners, rate: winners.length / sample.filter((s) => s.mode === 'l' && s.n === par).length});
    }
    const union = [...new Set(zones.flatMap((z) => z.winners))];
    let found: string[] = [];
    if (union.length) {
      const scr = await runAll(L, union.flatMap((id) => SCREEN_SEEDS.map((s) => [id, s] as [string, number])));
      const S = new Map(union.map((id, i) => [id, scr.slice(i * 6, i * 6 + 6)]));
      const cands: {z: any; id: string}[] = [];
      for (const z of zones) for (const id of z.winners) if (S.get(id)!.filter((f) => win(f, z.a, z.b)).length >= 5) cands.push({z, id});
      const ids = [...new Set(cands.map((c) => c.id))].slice(0, 12);
      if (ids.length) {
        const acc = acceptanceSeeds(L);
        const ar = await runAll(L, ids.flatMap((id) => acc.map((s) => [id, s] as [string, number])));
        const A = new Map(ids.map((id, i) => [id, ar.slice(i * 20, i * 20 + 20)]));
        // stripped default version of each candidate
        const strip = ids.map((id) => parsePlanId(id, L).map((s) => [s[0], s[1], s[2]] as const));
        const sr = await runAll(L, strip.map((p) => [planId(p as any, L), 1] as [string, number]));
        const SR = new Map(ids.map((id, i) => [id, sr[i]]));
        for (const c of cands) {
          if (!A.has(c.id)) continue;
          const k = A.get(c.id)!.filter((f) => win(f, c.z.a, c.z.b)).length;
          if (k >= 18 && !win(SR.get(c.id)!, c.z.a, c.z.b)) found.push(`zone [${c.z.a},${c.z.b}] rate ${(100 * c.z.rate).toFixed(1)}% ${c.id} acc ${k}/20`);
        }
      }
    }
    found = [...new Set(found)];
    console.log(JSON.stringify({g, side, L: {floors, bays, bay, x0, neighbors: nb.map((n) => [n.name, n.x, n.w, n.h]), par}, zones: zones.length, union: union.length, found: found.slice(0, 8), s: Math.round((Date.now() - t0) / 1000)}));
  }
  await Promise.all(workers.map((w) => w.terminate()));
}
