/**
 * Sites, tools and building geometry, as in index.html L169-175.
 * `seed` is new: it fixes the physics noise (blast fragments, split pieces) for
 * the site, so the same plan always plays out the same way. Its value is
 * arbitrary; see DECISIONS.md.
 */
/** Tools: a Charge (blast), a Kicker (blast and push) and, item 8, a Cutter (removes the column cleanly: no blast, no fragments). */
export type Tool = 'charge' | 'kick' | 'cut';

export interface NeighbourDef {
  x: number;
  w: number;
  h: number;
  name: string;
}

export interface LevelDef {
  name: string;
  floors: number;
  bays: number;
  bay: number;
  x0: number;
  zone: readonly [number, number];
  budget: number;
  par: number;
  neighbors: readonly NeighbourDef[];
  tip: string;
  seed: number;
  /**
   * Item 8: reinforced columns, as [floor, column] pairs. They are built like any
   * other column but cannot be rigged: the planner refuses a charge on them.
   * Absent on the prototype's sites.
   */
  reinforced?: readonly (readonly [number, number])[];
  /** Item 8: the tools the site offers; absent means DEFAULT_TOOLS. */
  tools?: readonly Tool[];
}

/** The frozen count build (PLAN.md item 11) plays the first four of LEVELS; the playtest builds still do (item 18). */
export const COUNT_BUILD_SITES = 4;
/** The Cutter's price is an assumption (item 8 spike). */
export const COST: Readonly<Record<Tool, number>> = {charge: 500, kick: 900, cut: 700};
/** Tools a site offers unless it says otherwise. */
export const DEFAULT_TOOLS: readonly Tool[] = ['charge', 'kick'];

/** Floor height, slab thickness and column width in world units (L170). */
export const FH = 36;
export const ST = 8;
export const CW = 9;

/**
 * The prototype's three sites, unchanged (index.html L173). The council's census
 * and the golden results in golden/census.jsonl.gz and golden/levers.jsonl.gz
 * were run on these, and the compatibility mode (src/compat) replays them, so
 * they stay here as evidence. The game plays LEVELS.
 */
export const PROTOTYPE_LEVELS: readonly LevelDef[] = [
  {name: 'SIGNAL HOUSE', floors: 5, bays: 2, bay: 52, x0: 110, zone: [100, 330], budget: 2400, par: 2, neighbors: [], tip: 'Cut low on one side and it leans that way.', seed: 1},
  {name: 'PARKSIDE TOWER', floors: 8, bays: 2, bay: 48, x0: 132, zone: [124, 360], budget: 3200, par: 3, neighbors: [{x: 40, w: 66, h: 44, name: 'bakery'}], tip: 'The bakery is close. Make it fall right.', seed: 1},
  {name: 'TWIN CORE', floors: 7, bays: 3, bay: 42, x0: 137, zone: [118, 282], budget: 4200, par: 3, neighbors: [{x: 38, w: 64, h: 40, name: 'bakery'}, {x: 330, w: 56, h: 52, name: 'kiosk'}], tip: 'Neighbours on both sides: bring it straight down.', seed: 1},
];

/**
 * The sites the game plays, in order (item 8). Each was searched with the solver
 * (scripts/solve.ts, reports/solve.json): its intended par plan keeps its stars in
 * at least 18 of 20 new physics-noise seeds, random plans rarely win, and winning
 * plans use the lesson the tip states. Twin Core is out until a design passes.
 * Plinth Block and Core Wall force their lessons with reinforced columns (item 8 spike).
 */
export const LEVELS: readonly LevelDef[] = [
  {name: 'SIGNAL HOUSE', floors: 6, bays: 2, bay: 48, x0: 120, zone: [105, 400], budget: 2400, par: 1, neighbors: [], tip: 'It falls the side you cut, or the way you kick it.', seed: 1},
  {name: 'PLINTH BLOCK', floors: 6, bays: 2, bay: 44, x0: 120, zone: [95, 380], budget: 2800, par: 1, neighbors: [], tip: 'The ground floor is reinforced: cut the zone side one floor up.', seed: 1, reinforced: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]},
  {name: 'CORE WALL', floors: 6, bays: 2, bay: 48, x0: 120, zone: [85, 330], budget: 2800, par: 1, neighbors: [], tip: 'The near side is a solid core: put a Kicker in the middle to tip it over.', seed: 1, reinforced: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]},
  {name: 'PARKSIDE TOWER', floors: 7, bays: 2, bay: 48, x0: 120, zone: [105, 420], budget: 2800, par: 1, neighbors: [{x: 24, w: 56, h: 44, name: 'bakery'}], tip: 'The bakery is close: cut or kick it away from the bakery.', seed: 1},
];
