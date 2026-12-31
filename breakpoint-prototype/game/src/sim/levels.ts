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
 * The sites the game plays, in order (item 8; the sixteen after the first four, item 18). Each was searched with the solver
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
  // Item 18 (the owner's 20 stages): the content spike's stages that pass the unchanged solver bars and S0,
  // in the order of reports/stages20 (scripts/spike/emit20.ts); each is no easier by chance than the one before, plus 1 point.
  {name: 'MILL LOFTS', floors: 6, bays: 2, bay: 46, x0: 120, zone: [70, 360], budget: 2800, par: 1, neighbors: [], tip: 'Steel can’t be rigged. Read what’s left.', seed: 1, reinforced: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2], [3, 1], [4, 1]]},
  {name: 'HARBOUR OFFICES', floors: 5, bays: 2, bay: 46, x0: 120, zone: [65, 330], budget: 2800, par: 1, neighbors: [], tip: 'Bring it down in the zone, every last bit.', seed: 1, reinforced: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 1], [4, 1]]},
  {name: 'LINEN HOUSE', floors: 5, bays: 2, bay: 46, x0: 120, zone: [60, 380], budget: 2800, par: 1, neighbors: [], tip: 'Charges only here, and hardly any steel.', seed: 1, reinforced: [[2, 1]], tools: ['charge']},
  {name: 'BRICKWORKS', floors: 5, bays: 2, bay: 46, x0: 120, zone: [65, 285], budget: 2800, par: 1, neighbors: [{x: 290, w: 50, h: 90, name: 'kiosk'}], tip: 'A tall kiosk stands by the zone.', seed: 1, reinforced: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 1], [4, 1]]},
  {name: 'TRAM DEPOT', floors: 6, bays: 2, bay: 46, x0: 120, zone: [0, 335], budget: 2800, par: 1, neighbors: [], tip: 'The zone sits right under it.', seed: 1, reinforced: [[0, 0], [0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1], [3, 2], [4, 1], [5, 1]]},
  {name: 'DYE WORKS', floors: 5, bays: 2, bay: 48, x0: 120, zone: [50, 370], budget: 2800, par: 1, neighbors: [], tip: 'Charges only. The steel is there for a reason.', seed: 1, reinforced: [[0, 2], [1, 0], [2, 0], [2, 1]], tools: ['charge']},
  {name: 'KILN HOUSE', floors: 6, bays: 2, bay: 44, x0: 120, zone: [90, 410], budget: 2800, par: 2, neighbors: [], tip: 'Two charges this time.', seed: 1, reinforced: [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1], [4, 0], [4, 1], [4, 2]]},
  {name: 'GATEHOUSE', floors: 4, bays: 2, bay: 44, x0: 120, zone: [125, 325], budget: 2800, par: 1, neighbors: [], tip: 'A short one. Don’t overthink it.', seed: 1, reinforced: [[0, 1], [0, 2], [1, 1], [2, 1], [3, 0]]},
  {name: 'COPPER BLOCK', floors: 6, bays: 2, bay: 44, x0: 120, zone: [45, 325], budget: 2800, par: 1, neighbors: [], tip: 'Same job, more steel.', seed: 1, reinforced: [[0, 0], [0, 2], [1, 0], [1, 1], [2, 0], [2, 1], [2, 2], [3, 1], [3, 2], [4, 1], [5, 1]]},
  {name: 'MARKET HALL', floors: 6, bays: 2, bay: 48, x0: 120, zone: [55, 320], budget: 2800, par: 1, neighbors: [], tip: 'One charge. Choose it well.', seed: 1, reinforced: [[0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 2], [3, 1], [4, 1]]},
  {name: 'THE ANNEXE', floors: 6, bays: 2, bay: 48, x0: 120, zone: [55, 315], budget: 2800, par: 1, neighbors: [{x: 330, w: 40, h: 130, name: 'kiosk'}], tip: 'A tall kiosk next door.', seed: 1, reinforced: [[0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 2], [3, 1], [4, 1]]},
  {name: 'FOUNDRY COURT', floors: 5, bays: 2, bay: 48, x0: 120, zone: [75, 380], budget: 2800, par: 1, neighbors: [], tip: 'Charges only.', seed: 1, reinforced: [[1, 2], [2, 1]], tools: ['charge']},
  {name: 'ROPE WORKS', floors: 6, bays: 2, bay: 46, x0: 120, zone: [80, 370], budget: 2800, par: 1, neighbors: [], tip: 'Charges only. One column is steel.', seed: 1, reinforced: [[0, 2]], tools: ['charge']},
  {name: 'STATION HOTEL', floors: 6, bays: 2, bay: 44, x0: 120, zone: [80, 330], budget: 2800, par: 1, neighbors: [{x: 352, w: 56, h: 44, name: 'kiosk'}], tip: 'Mind the kiosk.', seed: 1, reinforced: [[0, 2], [1, 0], [1, 1], [2, 0], [2, 1], [2, 2], [3, 1], [3, 2], [4, 1]]},
  {name: 'THE ARCADE', floors: 6, bays: 2, bay: 44, x0: 120, zone: [65, 385], budget: 2800, par: 1, neighbors: [], tip: 'Charges only. Some steel.', seed: 1, reinforced: [[1, 2], [3, 1], [4, 1]], tools: ['charge']},
  {name: 'GLASSWORKS', floors: 6, bays: 2, bay: 48, x0: 120, zone: [85, 370], budget: 2800, par: 1, neighbors: [{x: 380, w: 56, h: 44, name: 'kiosk'}], tip: 'Charges only, no steel, and a kiosk next door.', seed: 1, tools: ['charge']},
];
