// Search geometries for one concept: for each geometry, run random plans + intended candidates
// (cached), fit the zone offline, keep zones where an intended plan keeps 3* in >= minAccept of 20
// seeds, and rank by chance rate at par with lesson share (random wins) >= minLesson.
// node concept.ts <concept.json>
// concept: {geoms:[{floors,bays,bay,x0,neighbors}], par, budget, intended:[ids], lesson:"p=>..", zones:{a,b},
//           sample:{levers,default}, minAccept:19, minLesson:0.9, maxChance:0.06}
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Sim} from '../../src/sim/sim.ts';
import {applyPlan, type PlanStep} from '../../src/sim/run.ts';
import {parsePlanId, planId} from '../../test/lib/plans.ts';
import {samplePlans, allDefaultPlans, acceptanceSeeds} from '../../scripts/lib/solver.ts';

type Fin = {x: number[]; a: number[]; st: number; hit: string | null};
function runOne(L: any, id: string, seed: number): Fin {
  const sim = new Sim({level: L, noiseSeed: seed});
  applyPlan(sim, parsePlanId(id, L));
  const r = sim.runToEnd();
  const tb = sim.bodies.filter((b) => b.tower);
  return {x: tb.map((b) => Math.round(b.position.x * 10) / 10), a: tb.map((b) => b.w * b.h), st: r.standing, hit: sim.hit?.nb ?? null};
}
if (!isMainThread) {
  parentPort!.on('message', ({L, jobs}) => parentPort!.postMessage(jobs.map(([id, s]: [string, number]) => runOne(L, id, s))));
} else {
  const cfg = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const workers = Array.from({length: 4}, () => new Worker(new URL(import.meta.url)));
  const lesson = new Function('return ' + cfg.lesson)() as (p: PlanStep[], L: any) => boolean;
  const par = cfg.par;
  const acc = acceptanceSeeds({seed: 1} as any);
  for (const geo of cfg.geoms) {
    const t0 = Date.now();
    const side = cfg.side ?? 1;
    const cx0 = geo.x0 + (geo.bays * geo.bay) / 2;
    // The zone's side sets the fragments' throw and the default Kicker aim, so the placeholder must be on the side scored.
    const L = {name: 'CN', tip: '', seed: 1, zone: [cx0 + side * 1000, cx0 + side * 1000 + 2], neighbors: [], budget: cfg.budget, par, ...geo};
    const key = createHash('sha1').update(JSON.stringify({...L, zone: 'side' + side, rule: 'hit0.2', par: null, budget: null})).digest('hex').slice(0, 10);
    const file = `${process.cwd()}/out/site-search-zf-${key}.json`;
    const cache: Record<string, Fin> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    const sample: {id: string; n: number; mode: string}[] = [];
    for (let n = 1; n <= par; n++) {
      for (const p of samplePlans(L, n, n === par ? cfg.sample.levers : Math.round(cfg.sample.levers / 2), 100 + n, 'levers')) sample.push({id: planId(p, L), n, mode: 'l'});
      const d = n === 1 ? allDefaultPlans(L, 1) : samplePlans(L, n, n === par ? cfg.sample.default : Math.round(cfg.sample.default / 2), 900 + n, 'default');
      for (const p of d) sample.push({id: planId(p, L), n, mode: 'd'});
    }
    const intended: string[] = cfg.intended.filter((id: string) => { try { parsePlanId(id, L); return true; } catch { return false; } });
    const jobs: [string, number][] = [...sample.map((s) => [s.id, 1] as [string, number]), ...intended.flatMap((id) => [1, ...acc].map((s) => [id, s] as [string, number]))].filter(([id, s]) => !cache[id + '#' + s]);
    const uniq = [...new Map(jobs.map((j) => [j[0] + '#' + j[1], j])).values()];
    if (uniq.length) {
      const parts: [string, number][][] = Array.from({length: 4}, () => []);
      uniq.forEach((j, i) => parts[i % 4].push(j));
      const res = await Promise.all(parts.map((p, w) => new Promise<Fin[]>((ok) => { workers[w].once('message', ok); workers[w].postMessage({L, jobs: p}); })));
      parts.forEach((p, w) => p.forEach(([id, s], i) => (cache[id + '#' + s] = res[w][i])));
      writeFileSync(file, JSON.stringify(cache));
    }
    const share = (f: Fin, a: number, b: number) => { let s = 0, t = 0; for (let i = 0; i < f.a.length; i++) { t += f.a[i]; if (f.x[i] > a && f.x[i] < b) s += f.a[i]; } return s / t; };
    const win = (f: Fin, a: number, b: number) => f.st < 0.3 && !f.hit && share(f, a, b) >= 0.9;
    const best: any[] = [];
    const [alo, ahi, ast] = cfg.zones.a, [blo, bhi, bst] = cfg.zones.b;
    for (let a = alo; a <= ahi; a += ast) for (let b = blo; b <= bhi; b += bst) {
      if (b - a < 60) continue;
      if (Math.sign((a + b) / 2 - cx0) !== side) continue;
      const ia = intended.map((id) => ({id, g: win(cache[id + '#1'], a, b), k: acc.filter((s) => win(cache[id + '#' + s], a, b)).length})).filter((x) => x.g);
      const top = ia.sort((x, y) => y.k - x.k)[0];
      if (!top || top.k < cfg.minAccept) continue;
      let wins = 0, les = 0, below = 0;
      const rate: Record<string, number> = {};
      for (const m of ['l', 'd']) for (let n = 1; n <= par; n++) {
        const g = sample.filter((s) => s.mode === m && s.n === n);
        const w = g.filter((s) => win(cache[s.id + '#1'], a, b));
        rate[m + n] = w.length / Math.max(1, g.length);
        if (n < par) below += w.length;
        wins += w.length;
        les += w.filter((s) => lesson(parsePlanId(s.id, L), L)).length;
      }
      const chance = cfg.chanceMode === 'max' ? Math.max(rate['l' + par], rate['d' + par]) : (rate['l' + par] + rate['d' + par]) / 2;
      best.push({a, b, chance, rate, lessonShare: wins ? les / wins : 1, wins, below, top: `${top.id} ${top.k}/20`, others: ia.filter((x) => x.k >= 18).map((x) => x.id + ':' + x.k).join(' ')});
    }
    const okL = best.filter((z) => z.lessonShare >= cfg.minLesson && z.chance <= cfg.maxChance && (cfg.allowBelow || z.below === 0));
    okL.sort((x, y) => y.chance - x.chance);
    const bl = [...best].sort((x, y) => y.lessonShare - x.lessonShare || x.chance - y.chance)[0];
    console.log(`${JSON.stringify(geo)} | ${best.length} robust zones; ${okL.length} meet lesson>=${cfg.minLesson}, chance<=${cfg.maxChance}, no below-par win | ${Math.round((Date.now() - t0) / 1000)} s`);
    for (const z of okL.slice(0, 3)) console.log(`   OK [${z.a},${z.b}] chance ${(100 * z.chance).toFixed(1)}% ${Object.entries(z.rate).map(([k, v]: any) => k + ':' + (100 * v).toFixed(1)).join(' ')} lesson ${(100 * z.lessonShare).toFixed(0)}% of ${z.wins} | ${z.top} | ${z.others}`);
    const show = okL[0] ?? bl;
    if (cfg.showWins && show) {
      const nl = sample.filter((s) => s.n <= par && win(cache[s.id + '#1'], show.a, show.b) && !lesson(parsePlanId(s.id, L), L)).map((s) => s.mode + ':' + s.id);
      console.log(`   non-lesson winners at [${show.a},${show.b}]: ${nl.join(' ')}`);
    }
    if (!okL.length && bl) console.log(`   best-lesson [${bl.a},${bl.b}] chance ${(100 * bl.chance).toFixed(1)}% lesson ${(100 * bl.lessonShare).toFixed(0)}% of ${bl.wins} below ${bl.below} | ${bl.top}`);
  }
  await Promise.all(workers.map((w) => w.terminate()));
}
