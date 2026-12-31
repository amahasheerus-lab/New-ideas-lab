/**
 * 20-stage build (PLAN.md item 18): the candidate stages, named, for the
 * unchanged solver (scripts/spike/validate.ts). Three sources:
 *  - stages that passed in the content spike (reports/spike/runs), renamed;
 *  - stages that offer only the Charge, screened by fit-tools.ts on the design seeds;
 *  - par-2 stages, screened by fit-pairs.ts and run on the design seeds (explore-pairs.ts --design).
 * The solver draws its random sample from the stage's name, so these are the names the game uses.
 *
 *   node scripts/spike/stages20.ts > reports/stages20/candidates.json
 */
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import type {LevelDef, NeighbourDef} from '../../src/sim/levels.ts';
import type {StageSpec} from './validate.ts';

const runsDir = path.join(process.cwd(), 'reports/spike/runs');
const spike = new Map<string, {def: LevelDef; plan: string; lesson: StageSpec['lesson']; mechanic: string}>();
for (const f of readdirSync(runsDir)) for (const r of JSON.parse(readFileSync(path.join(runsDir, f), 'utf8'))) spike.set(r.name, r);

const col = (s: string): [number, number] => [+s[0], 'LMR'.indexOf(s[1])];
const KIOSK_D120: NeighbourDef = {x: 336, w: 56, h: 44, name: 'kiosk'};
const KIOSK_D160: NeighbourDef = {x: 380, w: 56, h: 44, name: 'kiosk'};

/** A spike stage under a new name and tip; physics, zone and steel unchanged. */
function renamed(from: string, name: string, tip: string): StageSpec {
  const r = spike.get(from);
  if (!r) throw new Error('no spike stage ' + from);
  return {def: {...r.def, name, tip}, plan: r.plan, lesson: r.lesson, mechanic: r.mechanic, note: `content spike ${from}, renamed`};
}

/** A two-bay stage at x0 120, par 1, budget 2800, site seed 1. */
function stage(name: string, tip: string, floors: number, bay: number, zone: [number, number], steel: string[], o: {neighbors?: NeighbourDef[]; tools?: LevelDef['tools']; par?: number} = {}): LevelDef {
  return {
    name, floors, bays: 2, bay, x0: 120, zone, budget: 2800, par: o.par ?? 1, neighbors: o.neighbors ?? [], tip, seed: 1,
    ...(steel.length ? {reinforced: steel.map(col).sort((a, b) => a[0] - b[0] || a[1] - b[1])} : {}),
    ...(o.tools ? {tools: o.tools} : {}),
  };
}
const chargesOnly = (name: string, tip: string, floors: number, bay: number, zone: [number, number], steel: string[], answer: string, from: string, neighbors?: NeighbourDef[]): StageSpec => ({
  def: stage(name, tip, floors, bay, zone, steel, {tools: ['charge'], neighbors}),
  plan: 'C' + answer,
  lesson: {text: `Only Charges: the Charge on ${answer} brings it down in the zone.`, cols: [col(answer)], tools: ['charge']},
  mechanic: 'Charges only' + (neighbors ? '; kiosk zone side' : ''),
  note: `fit-tools.ts --tool C on ${from}, zone chosen on the design seeds`,
});
const pair = (name: string, tip: string, floors: number, bay: number, zone: [number, number], steel: string[], plan: string, cols: [string, string], from: string): StageSpec => ({
  def: stage(name, tip, floors, bay, zone, steel, {par: 2}),
  plan,
  lesson: {text: `Two charges: one on ${cols[0]} and one on ${cols[1]}, either tool, either order.`, cols: cols.map(col), all: true},
  mechanic: 'par 2',
  note: `fit-pairs.ts on ${from}, zone chosen and intended plan picked on the design seeds`,
});

const out: StageSpec[] = [
  renamed('SPIKE K1M 6X46', 'MILL LOFTS', 'Steel can’t be rigged. Read what’s left.'),
  renamed('SPIKE K0Z 5X46', 'HARBOUR OFFICES', 'Bring it down in the zone, every last bit.'),
  renamed('D K0Z 5X46 TALL KIOSK', 'CLOCK EXCHANGE', 'A tall kiosk stands by the zone.'),
  renamed('SPIKE K1F 6X46', 'TRAM DEPOT', 'The zone sits right under it.'),
  renamed('SPIKE K2M 6X48', 'MARKET HALL', 'One charge. Choose it well.'),
  renamed('D K1Z 6X44', 'COPPER BLOCK', 'Same job, more steel.'),
  renamed('D K1Z 6X44 KIOSK', 'STATION HOTEL', 'Mind the kiosk.'),
  chargesOnly('LINEN HOUSE', 'Charges only here, and hardly any steel.', 5, 46, [60, 380], ['2M'], '1R', 'n5b46'),
  chargesOnly('CANAL HOUSE', 'Charges only. Think about where it should land.', 5, 46, [35, 355], ['1R', '2M', '2R'], '1L', 'n5b46'),
  chargesOnly('FOUNDRY COURT', 'Charges only.', 5, 48, [75, 380], ['1R', '2M'], '0R', 'n5b48'),
  chargesOnly('WHARF STORES', 'Charges only, and the kiosk is close.', 5, 46, [45, 330], ['1R', '2M', '2R'], '1L', 'z5b46d120', [KIOSK_D120]),
  chargesOnly('ROPE WORKS', 'Charges only. One column is steel.', 6, 46, [80, 370], ['0R'], '1R', 'n6b46'),
  chargesOnly('GLASSWORKS', 'Charges only, no steel, and a kiosk next door.', 6, 48, [85, 370], [], '1R', 'z6b48d160', [KIOSK_D160]),
  pair('KILN HOUSE', 'Two charges this time.', 6, 44, [90, 410], ['0R', '1M', '1R', '2L', '2M', '2R', '3M', '4M', '3L', '4R', '4L'], 'C0M>K3R', ['0M', '3R'], 'n6b44'),
  pair('SALT WAREHOUSE', 'Two charges. Think in pairs.', 6, 48, [75, 315], ['0R', '1L', '1M', '1R', '2L', '2M', '2R', '3M', '4M', '0L', '3R', '4R', '5L'], 'K3L>K0M', ['0M', '3L'], 'n6b48'),
  pair('ORCHARD COURT', 'Two charges, and little room.', 6, 44, [80, 400], ['0R', '1L', '1M', '1R', '2L', '2M', '2R', '3M', '3R', '4M', '0L', '4R', '4L'], 'C0M>K3L', ['0M', '3L'], 'n6b44'),
  // spares
  renamed('D K0Z 5X46', 'RIVERSIDE FLATS', 'Bring it down in the zone.'),
  renamed('SPIKE K0Z 5X46 TALL KIOSK', 'BRICKWORKS', 'A tall kiosk stands by the zone.'),
  renamed('D K1F 6X44', 'HILLTOP FLATS', 'The zone sits right under it.'),
  renamed('SPIKE K2M 6X48 TALL KIOSK', 'THE ANNEXE', 'A tall kiosk next door.'),
  renamed('SPIKE K1Z 6X44', 'OLD POST OFFICE', 'Same job, more steel.'),
  renamed('SPIKE K0Z 5X44', 'TOWER YARD', 'One charge. Make it count.'),
  chargesOnly('CORN STORES', 'Charges only here, and hardly any steel.', 5, 44, [65, 385], ['2R'], '1R', 'n5b44'),
  renamed('SPIKE K1Z 4X44', 'GATEHOUSE', 'A short one. Don’t overthink it.'),
  // second batch: Charges-only designs that are not near-duplicates of the ones above (same answer and floors, steel within 2 columns)
  chargesOnly('THE ARCADE', 'Charges only. Some steel.', 6, 44, [65, 385], ['1R', '3M', '4M'], '0R', 'n6b44'),
  chargesOnly('DYE WORKS', 'Charges only. The steel is there for a reason.', 5, 48, [50, 370], ['0R', '1L', '2L', '2M'], '1R', 'n5b48'),
  chargesOnly('TANNERY', 'Charges only. Where should it land?', 5, 48, [40, 360], ['0R', '1R', '2L', '2M'], '1L', 'n5b48'),
];
console.log(JSON.stringify(out, null, 1));
