/**
 * Content spike: gather every validated candidate (reports/spike/runs/*.json,
 * written by scripts/spike/validate.ts) into reports/spike/stages.json, with the
 * gate part (c) tally: passing stages, answer labels (no label more than twice),
 * the new mechanic, and solver time.
 *
 *   node scripts/spike/report.ts
 *
 * Also, from the exploration caches (out/spike/), for each stage with a neighbour:
 * what the neighbour does (the same building without it, same zone and steel).
 * Near-duplicates (same label, same floors, steel differing in at most 2 columns,
 * whatever the bay or neighbours) count once: a copy is not a new stage.
 */
import {readFileSync, writeFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import path from 'node:path';
import {LEVELS, type LevelDef} from '../../src/sim/levels.ts';
import {SITE_META} from '../../test/lib/sites.ts';
import {parsePlanId} from '../../test/lib/plans.ts';
import {planLabel} from './validate.ts';
import {loadGeo, wins} from './fit.ts';

interface Res {
  name: string; label: string; plan: string; mechanic: string; note: string; pass: boolean; failing: string[]; neighbourSide: string; defaultWinners: string[];
  chance: {levers: number; default: number; max: number; mean: number}; seconds: number; solver: {runs: number; seconds: number}; s0: {reRuns: number; keptStars: number; identicalFinalState: number; pass: boolean};
  acceptance: {kept: number; of: number}; holdout: {kept: number; of: number}; def: LevelDef;
  lessonShare: {randomPlans: {wins: number; useLesson: number}; allPlansRun: {wins: number; useLesson: number; share: number | null}};
  labelShare: {wins: number; exactLabel: number};
  lesson: {text: string; cols: [number, number][]; tools?: string[]};
}
const GAME = process.cwd();
const dir = path.join(GAME, 'reports/spike/runs');
const all: (Res & {file: string})[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) for (const r of JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Res[]) all.push({...r, file: f});
const byName = new Map<string, Res & {file: string}>();
for (const r of all) byName.set(r.name, r);

const geoOf = (s: Res): string => /geometry (\S+),/.exec(s.note)?.[1] ?? '';
const selection = (s: Res): 'design seeds' | 'acceptance seeds' => (s.note.includes('design seeds') ? 'design seeds' : 'acceptance seeds');
const twinOf = (g: string): string | null => {
  const m = /^([zbf])(\d)b(\d\d)/.exec(g);
  return m ? `${m[1] === 'b' ? 'f' : 'n'}${m[2]}b${m[3]}` : null;
};
const steel = (d: LevelDef): string => {
  const rows: string[] = [];
  for (let f = d.floors - 1; f >= 0; f--) rows.push([0, 1, 2].map((c) => (d.reinforced?.some(([rf, rc]) => rf === f && rc === c) ? '#' : '.')).join(''));
  return rows.join('/');
};

/** What a stage's neighbours do: the same building without them (twin geometry), same zone and riggable columns. */
function neighbourRole(s: Res) {
  const g = geoOf(s), t = twinOf(g);
  if (!s.def.neighbors.length || !t || !existsSync(path.join(GAME, `out/spike/geo-${t}.jsonl`))) return null;
  const G = loadGeo(g), T = loadGeo(t);
  const [a, b] = s.def.zone;
  const rig = (k: string) => {
    const m = /^[CK](\d)([LMR])/.exec(k)!;
    return !s.def.reinforced?.some(([f, c]) => f === +m[1] && c === 'LMR'.indexOf(m[2]));
  };
  let plans = 0, hits = 0, stopped = 0, winsG = 0, winsT = 0;
  for (const [k, r] of G.runs) {
    if (!k.endsWith('#1') || !rig(k)) continue;
    plans++;
    const q = T.runs.get(k);
    if (r.hit) hits++;
    if (r.hit && wins(q, a, b)) stopped++;
    if (wins(r, a, b)) winsG++;
    if (wins(q, a, b)) winsT++;
  }
  let accG = 0, accT = 0;
  for (let sd = 2; sd <= 21; sd++) {
    if (wins(G.runs.get(`${s.plan}#${sd}`), a, b)) accG++;
    if (wins(T.runs.get(`${s.plan}#${sd}`), a, b)) accT++;
  }
  const defaults = (R: typeof G) => [...R.runs.keys()].filter((k) => k.endsWith('#1') && !k.includes('@') && rig(k) && wins(R.runs.get(k), a, b)).map((k) => k.slice(0, -2));
  return {
    twin: t,
    note: `same building, zone and riggable columns without the neighbours; plans at the site seed from the exploration cache (Kickers at ${[...G.runs.keys()].some((k) => /^K.*@(\d+)\//.test(k) && (+/@(\d+)\//.exec(k)![1] / 125) % 2 === 1) ? 'all 17 times' : 'the 9 even times only'})`,
    riggablePlansAtSiteSeed: plans, plansHittingANeighbour: hits, hitButThreeStarsWithout: stopped,
    threeStarPlans: {withNeighbours: winsG, without: winsT},
    defaultWinners: {withNeighbours: defaults(G), without: defaults(T)},
    intendedKeepsStarsOnAcceptanceSeeds: {withNeighbours: accG, without: accT, of: 20},
  };
}

const geoCache = new Map<string, ReturnType<typeof loadGeo>>();
/** Three-star plans at the site seed that do not use the stage's lesson, from the exploration cache (one-charge plans on riggable columns). */
function nonLessonWinners(s: Res): string[] {
  const g = geoOf(s);
  if (!existsSync(path.join(GAME, `out/spike/geo-${g}.jsonl`))) return [];
  if (!geoCache.has(g)) geoCache.set(g, loadGeo(g));
  const G = geoCache.get(g)!;
  const [a, b] = s.def.zone;
  const out: string[] = [];
  for (const [k, r] of G.runs) {
    if (!k.endsWith('#1')) continue;
    const m = /^([CK])(\d)([LMR])/.exec(k)!;
    const f = +m[2], c = 'LMR'.indexOf(m[3]);
    if (s.def.reinforced?.some(([rf, rc]) => rf === f && rc === c) || !wins(r, a, b)) continue;
    const onCol = s.lesson.cols.some(([lf, lc]) => lf === f && lc === c);
    const tool = m[1] === 'K' ? 'kick' : 'charge';
    if (!onCol || (s.lesson.tools && !s.lesson.tools.includes(tool))) out.push(k.slice(0, -2));
  }
  return out;
}

const stages = [...byName.values()].map((s) => ({
  name: s.name, pass: s.pass, failing: s.failing, label: s.label, plan: s.plan, mechanic: s.mechanic,
  selectedOn: selection(s), fit: s.note, geometry: geoOf(s), floors: s.def.floors, bay: s.def.bay, neighbourSide: s.neighbourSide,
  steel: steel(s.def), reinforcedColumns: s.def.reinforced?.length ?? 0,
  // What a player can now make for one charge: a Charge or a Kicker (site-aimed, fired at once) on each riggable column.
  defaultOptions: 2 * (s.def.floors * (s.def.bays + 1) - (s.def.reinforced?.length ?? 0)),
  // Zone centre minus building centre, toward the zone (shipped sites: 39 to 94 units).
  zoneOffset: Math.abs((s.def.zone[0] + s.def.zone[1]) / 2 - (s.def.x0 + (s.def.bays * s.def.bay) / 2)),
  acceptance: s.acceptance, holdout: s.holdout, chance: s.chance,
  lesson: s.lesson.text, lessonShare: {random: s.lessonShare.randomPlans, all: s.lessonShare.allPlansRun}, labelShare: s.labelShare, defaultWinners: s.defaultWinners,
  nonLessonWinnersAtSiteSeed: nonLessonWinners(s),
  s0: {reRuns: s.s0.reRuns, keptStars: s.s0.keptStars, identicalFinalState: s.s0.identicalFinalState, pass: s.s0.pass},
  neighbourRole: neighbourRole(s),
  seconds: s.seconds, solverRuns: s.solver.runs, file: s.file,
  levelDef: s.def, details: `reports/spike/runs/${s.file}`,
}));

type St = (typeof stages)[number];
const nearDup = (x: St, y: St): boolean => {
  if (x.label !== y.label || x.floors !== y.floors) return false;
  const a = x.steel.replace(/\//g, ''), b = y.steel.replace(/\//g, '');
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d <= 2;
};
const SHIPPED = new Set(['C0Z', 'C1Z', 'K1M']);
/** The four shipped sites, for the near-duplicate check (a new stage that copies one is not new). */
// With their solver results from reports/solve.json (npm run solve), for comparison.
const solved: {site: string; intended: {plan: string; acceptance: {kept: number}; holdout: {kept: number}}; chance: {atPar: {levers: number; default: number}}; lessonShare: {allPlansRun: {wins: number; useLesson: number}}}[] = existsSync(path.join(GAME, 'reports/solve.json')) ? JSON.parse(readFileSync(path.join(GAME, 'reports/solve.json'), 'utf8')).sites : [];
const shipped = LEVELS.map((L) => {
  const r = solved.find((x) => x.site.endsWith(L.name));
  return {
    name: L.name, label: planLabel(parsePlanId(SITE_META[L.name].plan, L), L), floors: L.floors, bay: L.bay, steel: steel(L), reinforcedColumns: L.reinforced?.length ?? 0,
    neighbours: L.neighbors.map((n) => `${n.name} at x ${n.x}`), zoneOffset: Math.abs((L.zone[0] + L.zone[1]) / 2 - (L.x0 + (L.bays * L.bay) / 2)),
    solve: r ? {source: 'reports/solve.json', plan: r.intended.plan, acceptance: r.intended.acceptance.kept, holdout: r.intended.holdout.kept, chanceLevers: r.chance.atPar.levers, chanceDefault: r.chance.atPar.default, lesson: `${r.lessonShare.allPlansRun.useLesson}/${r.lessonShare.allPlansRun.wins}`} : null,
  };
});
const copiesShipped = (s: {label: string; floors: number; steel: string}) => shipped.filter((x) => nearDup(x as unknown as St, s as unknown as St)).map((x) => x.name);
/** A shipped site with the same building (floors and bay) and the same answer label, whatever the steel: a variation a player may recognise. */
const sameAsShipped = (s: St) => shipped.filter((x) => x.label === s.label && x.floors === s.floors && x.bay === s.bay).map((x) => x.name);
const zoneSide = (s: St) => s.neighbourSide.includes('zone side');
/**
 * The neighbour decides something a player can see: without it another default
 * plan would also earn three stars at the site seed, or the intended plan's
 * robustness on the acceptance seeds moves by 3 or more of 20.
 */
const neighbourMatters = (s: St) => {
  const r = s.neighbourRole;
  if (!r) return false;
  const lost = r.defaultWinners.without.filter((w) => !r.defaultWinners.withNeighbours.includes(w)).length;
  return lost > 0 || Math.abs(r.intendedKeepsStarsOnAcceptanceSeeds.withNeighbours - r.intendedKeepsStarsOnAcceptanceSeeds.without) >= 3;
};

/** Up to 10 passing stages: no label more than twice, no near-duplicates; a zone-side neighbour stage whose neighbour matters first, new labels before shipped ones, then hold-out. */
function gateSet(pool: St[]) {
  const design = (s: St) => Number(s.selectedOn === 'design seeds');
  const order = [...pool].sort((a, b) => Number(zoneSide(b) && neighbourMatters(b)) - Number(zoneSide(a) && neighbourMatters(a)) || design(b) - design(a) || Number(SHIPPED.has(a.label)) - Number(SHIPPED.has(b.label)) || b.holdout.kept - a.holdout.kept || a.chance.max - b.chance.max);
  const chosen: St[] = [];
  const count = new Map<string, number>();
  for (const s of order) {
    if (chosen.length >= 10 || (count.get(s.label) ?? 0) >= 2 || chosen.some((c) => nearDup(c, s)) || copiesShipped(s).length) continue;
    chosen.push(s);
    count.set(s.label, (count.get(s.label) ?? 0) + 1);
  }
  return {
    stages: chosen.map((s) => s.name),
    count: chosen.length,
    labels: Object.fromEntries([...count.entries()].sort()),
    distinctLabels: count.size,
    maxUsesPerLabel: Math.max(0, ...count.values()),
    zoneSideNeighbourStages: chosen.filter(zoneSide).map((s) => ({name: s.name, neighbourMatters: neighbourMatters(s)})),
    selectedOnDesignSeeds: chosen.filter((s) => s.selectedOn === 'design seeds').length,
    newMechanicMet: chosen.some((s) => zoneSide(s) && neighbourMatters(s)),
    holdoutAtLeast18: chosen.filter((s) => s.holdout.kept >= 18).length,
    orderByMeanChance: [...chosen].sort((a, b) => b.chance.mean - a.chance.mean).map((s) => `${s.name} ${(100 * s.chance.mean).toFixed(1)}%`),
    gateCMet: chosen.length >= 10 && Math.max(0, ...count.values()) <= 2 && chosen.some((s) => zoneSide(s) && neighbourMatters(s)),
  };
}
const passing = stages.filter((s) => s.pass);
/** Greedy: keep a passing stage unless it is a near-duplicate of one already kept or of a shipped site (design-seed picks first). */
function distinct(pool: St[]) {
  const kept: St[] = [];
  for (const s of [...pool].sort((a, b) => Number(b.selectedOn === 'design seeds') - Number(a.selectedOn === 'design seeds') || b.holdout.kept - a.holdout.kept)) {
    if (kept.some((c) => nearDup(c, s)) || copiesShipped(s).length) continue;
    kept.push(s);
  }
  const labels = new Map<string, number>();
  for (const s of kept) labels.set(s.label, (labels.get(s.label) ?? 0) + 1);
  return {count: kept.length, labels: Object.fromEntries([...labels.entries()].sort()), stages: kept.map((s) => s.name)};
}

/** Exploration effort, from the explorer's logs (out/spike/*.log: "<geo>: N runs (M cached) in S s"), and the wall-clock span from file times. */
function effort() {
  const out = path.join(GAME, 'out/spike');
  const geoms = new Map<string, {runs: number; seconds: number}>();
  let runs = 0, seconds = 0;
  for (const f of existsSync(out) ? readdirSync(out).filter((x) => x.endsWith('.log')) : []) {
    for (const m of readFileSync(path.join(out, f), 'utf8').matchAll(/^(\S+): (\d+) runs \((\d+) cached\) in (\d+) s$/gm)) {
      runs += +m[2];
      seconds += +m[4];
      const g = geoms.get(m[1]) ?? {runs: 0, seconds: 0};
      geoms.set(m[1], {runs: g.runs + +m[2], seconds: g.seconds + +m[4]});
    }
  }
  const times = (d: string, ext: string, birth = false) => (existsSync(d) ? readdirSync(d).filter((x) => x.endsWith(ext)).map((x) => (birth ? statSync(path.join(d, x)).birthtimeMs : statSync(path.join(d, x)).mtimeMs)) : []);
  const first = Math.min(...times(path.join(GAME, 'scripts/spike'), '.ts', true)), last = Math.max(...times(dir, '.json'));
  return {
    geometriesExplored: geoms.size,
    explorationRuns: runs,
    explorationSeconds: seconds,
    wallClock: {firstScript: new Date(first).toISOString(), lastValidation: new Date(last).toISOString(), hours: +((last - first) / 3.6e6).toFixed(2), source: 'creation time of the first file in scripts/spike/ and modification time of the last file in reports/spike/runs/ (reading the brief before that is not counted)'},
    geometries: Object.fromEntries([...geoms.entries()].sort()),
  };
}
const summary = {
  date: new Date().toISOString().slice(0, 10),
  method: 'scripts/spike/: explore.ts (one-charge plans per geometry, cached), fit.ts and make-stages.ts (zones and reinforced columns offline), validate.ts (the unchanged solver, scripts/lib/solve-site.ts with the npm run solve sample sizes and the solve.ts checks; S0 as scripts/s0.ts), report.ts (this file)',
  bars: 'intended par plan 3 stars and keeps them on >= 18 of 20 new noise seeds (site seed + 1..20); chance at par < 12% with random levers and with defaults; >= 90% of all three-star plans within par use the lesson; par from data = par; S0 >= 99% of re-runs keep the stars at 30/60/120 fps over 10 attempt seeds',
  validated: stages.length,
  passing: passing.length,
  passingHoldoutAtLeast18: passing.filter((s) => s.holdout.kept >= 18).length,
  // Passing stages left once near-duplicates (of each other or of a shipped site) are merged, with no limit per label.
  passingDistinct: distinct(passing),
  bySelection: Object.fromEntries((['acceptance seeds', 'design seeds'] as const).map((k) => {
    const v = stages.filter((s) => s.selectedOn === k);
    return [k, {
      validated: v.length,
      passing: v.filter((s) => s.pass).length,
      acceptanceAtLeast18: v.filter((s) => s.acceptance.kept >= 18).length,
      holdoutAtLeast18: v.filter((s) => s.holdout.kept >= 18).length,
      meanAcceptance: v.length ? +(v.reduce((a, s) => a + s.acceptance.kept, 0) / v.length).toFixed(2) : null,
      meanHoldout: v.length ? +(v.reduce((a, s) => a + s.holdout.kept, 0) / v.length).toFixed(2) : null,
      failing: Object.fromEntries([...new Set(v.flatMap((s) => s.failing))].map((f) => [f, v.filter((s) => s.failing.includes(f)).length])),
    }];
  })),
  gateSetAll: gateSet(passing),
  gateSetDesignSeedsOnly: gateSet(passing.filter((s) => s.selectedOn === 'design seeds')),
  // The strictest reading: zone chosen without the acceptance seeds, stars kept on >= 18 of 20 hold-out seeds too,
  // and the zone at least as far to one side as the shipped site with the most central zone (Core Wall, 39.5 units),
  // so the player can tell which side the site aims a Kicker.
  gateSetStrict: gateSet(passing.filter((s) => s.selectedOn === 'design seeds' && s.holdout.kept >= 18 && s.zoneOffset >= Math.min(...shipped.map((x) => x.zoneOffset)))),
  // The same, and no stage that reuses a shipped site's building with its answer.
  gateSetStrictNoShippedRepeat: gateSet(passing.filter((s) => s.selectedOn === 'design seeds' && s.holdout.kept >= 18 && s.zoneOffset >= Math.min(...shipped.map((x) => x.zoneOffset)) && !sameAsShipped(s).length)),
  gateSetClearSide: gateSet(passing.filter((s) => s.zoneOffset >= Math.min(...shipped.map((x) => x.zoneOffset)))),
  // Every shipped site keeps its stars on at least 18 of the 20 hold-out seeds (reports/solve.json); the same here.
  gateSetHoldout18: gateSet(passing.filter((s) => s.holdout.kept >= 18)),
  // Without stages that reuse a shipped site's building and answer with different steel (for example Signal House plus steel).
  gateSetNoShippedBuildingAndAnswer: gateSet(passing.filter((s) => !sameAsShipped(s).length)),
  effort: effort(),
  validationSeconds: stages.reduce((a, s) => a + s.seconds, 0),
  validationRuns: stages.reduce((a, s) => a + s.solverRuns + s.s0.reRuns, 0),
  s0: {reRuns: stages.reduce((a, s) => a + s.s0.reRuns, 0), keptStars: stages.reduce((a, s) => a + s.s0.keptStars, 0), identicalFinalState: stages.reduce((a, s) => a + s.s0.identicalFinalState, 0), stagesPassing: stages.filter((s) => s.s0.pass).length},
  shipped,
  stages: stages.map((s) => ({...s, neighbourMatters: s.neighbourRole ? neighbourMatters(s) : null, nearDuplicates: stages.filter((o) => o !== s && nearDup(o, s)).map((o) => o.name), copiesShippedSite: copiesShipped(s), sameBuildingAndAnswerAsShipped: sameAsShipped(s)})),
};
writeFileSync(path.join(GAME, 'reports/spike/stages.json'), JSON.stringify(summary, null, 1) + '\n');
console.log(JSON.stringify({...summary, stages: undefined}, null, 1));
for (const s of stages) console.log(`${s.pass ? 'PASS' : 'fail'} ${s.name.padEnd(30)} ${s.label} ${s.selectedOn.padEnd(16)} acc ${s.acceptance.kept} hold ${s.holdout.kept} chance ${(100 * s.chance.levers).toFixed(1)}/${(100 * s.chance.default).toFixed(1)} lesson ${s.lessonShare.all.useLesson}/${s.lessonShare.all.wins} steel ${s.reinforcedColumns} ${s.failing.join(',')}`);
