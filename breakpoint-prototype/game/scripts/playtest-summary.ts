/**
 * Summarises playtest logs for the analysis plan (playtest/ANALYSIS_PLAN.md).
 *
 *   node scripts/playtest-summary.ts export1.jsonl export2.jsonl ...  [--json]
 *
 * Reads the JSON Lines files the playtest build exports (one file may hold several
 * sessions) and prints one block per session; `--json` prints the data instead.
 */
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {bySession, report, summarise, type Ev} from './lib/playtest-summary.ts';

const {values, positionals} = parseArgs({options: {json: {type: 'boolean'}}, allowPositionals: true});
if (!positionals.length) {
  console.error('usage: node scripts/playtest-summary.ts file.jsonl [more.jsonl ...] [--json]');
  process.exit(2);
}
const events: Ev[] = positionals.flatMap((f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l, i) => {
      try {
        return JSON.parse(l) as Ev;
      } catch {
        throw new Error(`${f}, line ${i + 1}: not JSON`);
      }
    }),
);
const sessions = bySession(events).map(summarise);
console.log(values.json ? JSON.stringify(sessions, null, 2) : report(sessions));
