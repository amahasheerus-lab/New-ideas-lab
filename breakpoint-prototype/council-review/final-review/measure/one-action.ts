// Final review (2026-12-16). Run from game/: node ../council-review/final-review/measure/one-action.ts > ../council-review/final-review/measure/one-action.json
// Review measurement: every single action the design's controls allow, on each site, at the site's own noise seed.
// Sites 1-2 (index 0-1): a tap rigs a Charge. From index 2: a Charge, or a Kicker aimed one of 8 ways (timing unset).
import {LEVELS} from '../../../game/src/sim/levels.ts';
import {Pool, evaluate} from '../../../game/scripts/lib/solver.ts';
import {columnsOf, planId, type Plan} from '../../../game/test/lib/plans.ts';

const pool = new Pool();
const out: unknown[] = [];
for (let i = 0; i < LEVELS.length; i++) {
  const L = LEVELS[i];
  const plans: Plan[] = [];
  for (const [f, c] of columnsOf(L)) {
    plans.push([[f, c, 'charge']] as unknown as Plan);
    if (i >= 2) for (let a = 0; a < 8; a++) plans.push([[f, c, 'kick', null, a]] as unknown as Plan);
  }
  const runs = await evaluate(pool, L, plans);
  const stars = runs.map((r) => r[0].stars);
  const count = (k: number) => stars.filter((s) => s >= k).length;
  const three = plans.filter((_, k) => stars[k] === 3).map((p) => planId(p, L));
  const down = runs.filter((r) => r[0].ok).length;
  const hit = runs.filter((r) => r[0].hit).length;
  out.push({site: L.name, floors: L.floors, columns: columnsOf(L).length, actions: plans.length, star3: count(3), star2plus: count(2), star1plus: count(1), down, hit, threeStarPlans: three});
}
await pool.close();
console.log(JSON.stringify(out, null, 1));
