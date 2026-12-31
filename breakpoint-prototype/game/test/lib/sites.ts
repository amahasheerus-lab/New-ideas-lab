/**
 * Item 8: each site's intended par plan and its lesson, as a predicate over plans.
 * The solver (scripts/solve.ts) checks that the intended plan keeps its stars in
 * at least 18 of 20 new physics-noise seeds and measures what share of winning
 * plans use the lesson. Kept out of src/ so the app does not ship the solutions.
 */
import type {LevelDef, Tool} from '../../src/sim/levels.ts';
import type {PlanStep} from '../../src/sim/run.ts';

export interface SiteMeta {
  /** The intended par plan, as a plan id (test/lib/plans.ts). */
  plan: string;
  /** The lesson in words (the tip says it to the player). */
  lesson: string;
  /** Whether a plan uses the lesson. */
  uses: (plan: readonly PlanStep[], L: LevelDef) => boolean;
}

/** Firing time of step i in timing steps: its own, or its place in the order (0.25 s apart). */
export const stepTime = (plan: readonly PlanStep[], i: number): number => plan[i][3] ?? i * 2;

/** Seeds for the hold-out check: reported, never tuned on or gated. */
export const HOLDOUT_SEEDS = Array.from({length: 20}, (_, k) => 5001 + k);

/** The aim an unaimed Kicker uses on a site: toward the zone's side (as Sim.autoAim). */
const autoAim = (L: LevelDef): number => ((Math.sign((L.zone[0] + L.zone[1]) / 2 - (L.x0 + (L.bays * L.bay) / 2)) || 1) > 0 ? 0 : 4);

/**
 * The direction lesson: the plan cuts or kicks the column on the zone's side, or
 * has a Kicker pushing toward the zone (E, SE or NE when the zone is to the east;
 * an unaimed Kicker pushes that way).
 */
export function fallsTowardZone(plan: readonly PlanStep[], L: LevelDef): boolean {
  const east = autoAim(L) === 0;
  const toward = east ? [7, 0, 1] : [3, 4, 5];
  return plan.some((s) => s[1] === (east ? L.bays : 0) || (s[2] === 'kick' && toward.includes(s[4] ?? autoAim(L))));
}

/**
 * Item 18: a lesson given as columns and tools, as the content spike's stage specs give it
 * (scripts/spike/validate.ts): the plan rigs one of the columns with one of the tools or,
 * with `all` (the par-2 stages), every one of the columns.
 */
export const rigs = (cols: readonly (readonly [number, number])[], o: {tools?: readonly Tool[]; all?: boolean} = {}) => (plan: readonly PlanStep[]): boolean => {
  const on = (f: number, c: number) => plan.some((s) => s[0] === f && s[1] === c && (!o.tools || o.tools.includes(s[2])));
  return o.all ? cols.every(([f, c]) => on(f, c)) : cols.some(([f, c]) => on(f, c));
};

export const SITE_META: Record<string, SiteMeta> = {
  'SIGNAL HOUSE': {plan: 'C0R', lesson: 'It falls the side you cut, or the way you kick it: rig the zone side.', uses: fallsTowardZone},
  'PARKSIDE TOWER': {plan: 'C0R', lesson: 'Fall away from the bakery: rig the side away from it, toward the zone.', uses: fallsTowardZone},
  'PLINTH BLOCK': {plan: 'C1R', lesson: 'The ground floor is reinforced: cut the zone-side column one or two floors up.', uses: (p, L) => p.some((s) => s[0] >= 1 && s[0] <= 2 && s[1] === L.bays)},
  'CORE WALL': {plan: 'K1M@0/NE', lesson: 'The zone side is reinforced: a Kicker on the middle column tips it over (its aim does not matter).', uses: (p) => p.some((s) => s[2] === 'kick' && s[1] === 1)},
  // Item 18: the sixteen stages after the count build's four (lessons as their stage specs give them).
  'MILL LOFTS': {plan: 'K1M', lesson: 'A Kicker on floor 1, middle column.', uses: rigs([[1, 1]], {tools: ['kick']})},
  'HARBOUR OFFICES': {plan: 'K0R', lesson: 'A Kicker on floor 0, zone-side column.', uses: rigs([[0, 2]], {tools: ['kick']})},
  'LINEN HOUSE': {plan: 'C1R', lesson: 'Charges only: a Charge on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['charge']})},
  'BRICKWORKS': {plan: 'K0R', lesson: 'A Kicker on floor 0, zone-side column.', uses: rigs([[0, 2]], {tools: ['kick']})},
  'TRAM DEPOT': {plan: 'K1L', lesson: 'A Kicker on floor 1, far-side column.', uses: rigs([[1, 0]], {tools: ['kick']})},
  'DYE WORKS': {plan: 'C1R', lesson: 'Charges only: a Charge on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['charge']})},
  'KILN HOUSE': {plan: 'C0M>K3R', lesson: 'Two charges, either tool, either order: floor 0, middle column and floor 3, zone-side column.', uses: rigs([[0, 1], [3, 2]], {all: true})},
  'GATEHOUSE': {plan: 'K1R', lesson: 'A Kicker on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['kick']})},
  'COPPER BLOCK': {plan: 'K1R', lesson: 'A Kicker on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['kick']})},
  'MARKET HALL': {plan: 'K2M', lesson: 'A Kicker on floor 2, middle column.', uses: rigs([[2, 1]], {tools: ['kick']})},
  'THE ANNEXE': {plan: 'K2M', lesson: 'A Kicker on floor 2, middle column.', uses: rigs([[2, 1]], {tools: ['kick']})},
  'FOUNDRY COURT': {plan: 'C0R', lesson: 'Charges only: a Charge on floor 0, zone-side column.', uses: rigs([[0, 2]], {tools: ['charge']})},
  'ROPE WORKS': {plan: 'C1R', lesson: 'Charges only: a Charge on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['charge']})},
  'STATION HOTEL': {plan: 'K1R', lesson: 'A Kicker on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['kick']})},
  'THE ARCADE': {plan: 'C0R', lesson: 'Charges only: a Charge on floor 0, zone-side column.', uses: rigs([[0, 2]], {tools: ['charge']})},
  'GLASSWORKS': {plan: 'C1R', lesson: 'Charges only: a Charge on floor 1, zone-side column.', uses: rigs([[1, 2]], {tools: ['charge']})},
};

export function siteMeta(L: LevelDef): SiteMeta {
  const m = SITE_META[L.name];
  if (!m) throw new Error(`no intended plan and lesson for site ${L.name} (test/lib/sites.ts)`);
  return m;
}
