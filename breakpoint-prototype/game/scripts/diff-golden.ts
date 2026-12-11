/**
 * Compares two golden files plan by plan and reports which fields differ.
 *
 *   node scripts/diff-golden.ts old.jsonl.gz new.jsonl.gz
 */
import {readGolden, type GoldenEntry} from '../test/lib/golden.ts';

const [oldFile, newFile] = process.argv.slice(2);
const a = readGolden(oldFile), b = readGolden(newFile);
const key = (e: GoldenEntry) => `${e.l}|${e.p}`;
const mapB = new Map(b.map((e) => [key(e), e]));
const fields = ['s', 'z', 'st', 'ok', 'n', 'sc', 't', 'k', 'h'] as const;
const differs: Record<string, number> = Object.fromEntries(fields.map((f) => [f, 0]));
let missing = 0;
for (const e of a) {
  const n = mapB.get(key(e));
  if (!n) {
    missing++;
    continue;
  }
  for (const f of fields) if (!Object.is(e[f], n[f])) differs[f]++;
}
console.log(JSON.stringify({oldPlans: a.length, newPlans: b.length, missingInNew: missing, plansDifferingByField: differs}, null, 2));
