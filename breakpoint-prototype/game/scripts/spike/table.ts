/**
 * Content spike: print Markdown tables from reports/spike/stages.json for SPIKE.md,
 * so the report's numbers are copied from the file, not retyped.
 *
 *   node scripts/spike/table.ts [all|design|holdout|clear|strict] [others] [fails]
 */
import {readFileSync} from 'node:fs';
import path from 'node:path';

const S = JSON.parse(readFileSync(path.join(process.cwd(), 'reports/spike/stages.json'), 'utf8'));
const VIEWS: Record<string, string> = {all: 'gateSetAll', design: 'gateSetDesignSeedsOnly', holdout: 'gateSetHoldout18', clear: 'gateSetClearSide', strict: 'gateSetStrict'};
const which = S[VIEWS[process.argv[2] ?? 'all'] ?? 'gateSetAll'];
const pct = (x: number) => (100 * x).toFixed(1) + '%';
const byName = new Map<string, any>(S.stages.map((s: any) => [s.name, s]));
const row = (s: any) => {
  const mech = [`${s.reinforcedColumns} of ${s.floors * 3} columns steel`, s.levelDef.neighbors.length ? s.neighbourSide.replace(/: /g, ' ') : ''].filter(Boolean).join('; ');
  return `| ${s.name} | ${s.label} | ${s.floors} x ${s.bay} | ${mech} | ${s.levelDef.zone[0]}..${s.levelDef.zone[1]} (${s.zoneOffset}) | ${s.acceptance.kept}/20 | ${s.holdout.kept}/20 | ${pct(s.chance.levers)} | ${pct(s.chance.default)} | ${s.lessonShare.all.useLesson}/${s.lessonShare.all.wins} | ${s.defaultWinners.join(' ')} (of ${s.defaultOptions}) | ${s.s0.keptStars}/${s.s0.reRuns} | ${s.selectedOn === 'design seeds' ? 'design' : 'acceptance'} |`;
};
console.log('| Stage | Label | Floors x bay | Mechanic | Zone (offset) | Acceptance | Hold-out | Chance, levers | Chance, defaults | Lesson (all wins) | Default winners (of options) | S0 kept | Zone chosen on |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const n of which.stages) console.log(row(byName.get(n)));
const fitSeeds = (s: any) => (/(\d+)\/20 (design|acceptance)/.exec(s.fit) ?? /acceptance (\d+)\/20/.exec(s.fit) ?? [])[1] ?? '?';
if (process.argv.includes('others')) {
  console.log('\nOther passing stages:\n');
  console.log('| Stage | Label | Floors x bay | Zone (offset) | Acceptance | Hold-out | Chance, levers | Chance, defaults | Lesson (all wins) | Zone chosen on | Near-duplicate of, or same building and answer as |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const s of S.stages) if (s.pass && !which.stages.includes(s.name)) console.log(`| ${s.name} | ${s.label} | ${s.floors} x ${s.bay} | ${s.levelDef.zone[0]}..${s.levelDef.zone[1]} (${s.zoneOffset}) | ${s.acceptance.kept}/20 | ${s.holdout.kept}/20 | ${pct(s.chance.levers)} | ${pct(s.chance.default)} | ${s.lessonShare.all.useLesson}/${s.lessonShare.all.wins} | ${s.selectedOn === 'design seeds' ? 'design' : 'acceptance'} | ${[...s.nearDuplicates, ...s.sameBuildingAndAnswerAsShipped].join(', ') || '-'} |`);
}
if (process.argv.includes('fails')) {
  console.log('\nFailing stages:\n');
  console.log('| Stage | Label | Failing bar | Fit seeds kept (of 20) | Acceptance | Hold-out | Lesson (all wins) | Zone chosen on |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const s of S.stages) if (!s.pass) console.log(`| ${s.name} | ${s.label} | ${s.failing.join(', ')} | ${fitSeeds(s)} | ${s.acceptance.kept}/20 | ${s.holdout.kept}/20 | ${s.lessonShare.all.useLesson}/${s.lessonShare.all.wins} | ${s.selectedOn === 'design seeds' ? 'design' : 'acceptance'} |`);
}
