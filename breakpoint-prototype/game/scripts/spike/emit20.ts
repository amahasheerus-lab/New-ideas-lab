/**
 * 20-stage build (PLAN.md item 18): print the LEVELS entries (src/sim/levels.ts) and the
 * SITE_META entries (test/lib/sites.ts) for validated stages, in the order given.
 *
 *   node scripts/spike/emit20.ts reports/stages20/candidates.json "NAME" "NAME" ...
 */
import {readFileSync} from 'node:fs';
import type {LevelDef} from '../../src/sim/levels.ts';
import type {StageSpec} from './validate.ts';

const [file, ...names] = process.argv.slice(2);
const specs: StageSpec[] = JSON.parse(readFileSync(file, 'utf8'));
const q = (t: string) => `'${t.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const side = (L: LevelDef, c: number) => {
  const east = (L.zone[0] + L.zone[1]) / 2 >= L.x0 + (L.bays * L.bay) / 2;
  return c === L.bays / 2 ? 'middle' : (c === L.bays) === east ? 'zone-side' : 'far-side';
};
const levels: string[] = [], meta: string[] = [];
for (const n of names) {
  const s = specs.find((x) => x.def.name === n);
  if (!s) throw new Error('no candidate ' + n);
  const L = s.def;
  const parts = [`name: ${q(L.name)}`, `floors: ${L.floors}`, `bays: ${L.bays}`, `bay: ${L.bay}`, `x0: ${L.x0}`, `zone: [${L.zone.join(', ')}]`, `budget: ${L.budget}`, `par: ${L.par}`,
    `neighbors: [${L.neighbors.map((nb) => `{x: ${nb.x}, w: ${nb.w}, h: ${nb.h}, name: ${q(nb.name)}}`).join(', ')}]`, `tip: ${q(L.tip)}`, `seed: ${L.seed}`];
  if (L.reinforced?.length) parts.push(`reinforced: [${L.reinforced.map(([f, c]) => `[${f}, ${c}]`).join(', ')}]`);
  if (L.tools) parts.push(`tools: [${L.tools.map(q).join(', ')}]`);
  levels.push(`  {${parts.join(', ')}},`);
  const tool = s.lesson.tools?.length === 1 ? (s.lesson.tools[0] === 'kick' ? 'a Kicker' : 'a Charge') : 'either tool';
  const where = s.lesson.cols.map(([f, c]) => `floor ${f}, ${side(L, c)} column`);
  const text = s.lesson.all
    ? `Two charges, either tool, either order: ${where.join(' and ')}.`
    : L.tools?.length === 1 && L.tools[0] === 'charge' ? `Charges only: ${tool} on ${where.join(' or ')}.` : `${tool[0].toUpperCase() + tool.slice(1)} on ${where.join(' or ')}.`;
  const opts = [s.lesson.tools ? `tools: [${s.lesson.tools.map(q).join(', ')}]` : '', s.lesson.all ? 'all: true' : ''].filter(Boolean).join(', ');
  meta.push(`  ${q(L.name)}: {plan: ${q(s.plan)}, lesson: ${q(text)}, uses: rigs([${s.lesson.cols.map(([f, c]) => `[${f}, ${c}]`).join(', ')}]${opts ? `, {${opts}}` : ''})},`);
}
console.log('// LEVELS\n' + levels.join('\n') + '\n// SITE_META\n' + meta.join('\n'));
