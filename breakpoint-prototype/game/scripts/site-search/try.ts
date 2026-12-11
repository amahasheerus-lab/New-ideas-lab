// node try.ts '<site json>' 'plan1,plan2,...' [seeds=20]
import {type LevelDef} from '../../src/sim/levels.ts';
import {Pool, evaluate, starsIgnoringPar, acceptanceSeeds} from '../../scripts/lib/solver.ts';
import {parsePlanId} from '../../test/lib/plans.ts';
const L: LevelDef = {name: 'TRY', tip: '', seed: 1, neighbors: [], budget: 99999, par: 9, ...JSON.parse(process.argv[2])};
const ids = process.argv[3].split(',');
const nSeeds = +(process.argv[4] ?? 20);
const pool = new Pool();
const plans = ids.map((id) => parsePlanId(id, L));
const seeds = [L.seed, ...acceptanceSeeds(L).slice(0, nSeeds)];
const res = await evaluate(pool, L, plans, seeds);
ids.forEach((id, i) => {
  const g = res[i][0], acc = res[i].slice(1);
  const s = acc.map(starsIgnoringPar);
  const z = acc.map((r) => r.zone).sort((a, b) => a - b);
  const hits = acc.filter((r) => r.hit).map((r) => r.hitName![0]).join('');
  console.log(`${id.padEnd(34)} game ${starsIgnoringPar(g)}* z${g.zone.toFixed(2)} st${g.standing.toFixed(2)}${g.hit ? ' HIT ' + g.hitName : ''} | ${s.join('')} 3*:${s.filter((x) => x === 3).length} zmed ${z[z.length >> 1].toFixed(2)} zmin ${z[0].toFixed(2)} hits ${hits || '-'}`);
});
await pool.close();
