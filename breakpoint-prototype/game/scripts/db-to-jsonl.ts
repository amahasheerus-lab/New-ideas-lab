/**
 * Chunk documents from the playtest's database -> JSON Lines for playtest-summary.ts.
 *
 *   node scripts/db-to-jsonl.ts chunks.json [more.json ...] > all.jsonl
 *   cat chunks.json | node scripts/db-to-jsonl.ts > all.jsonl
 *
 * Each file is a JSON array of the chunk documents ({session, n, first, last, count, events}).
 * Output is ordered by session, then seq; an event present twice is kept once.
 */
import {readFileSync} from 'node:fs';
import {chunksToEvents, toJsonLines} from './lib/db-to-jsonl.ts';

const files = process.argv.slice(2);
const texts = files.length ? files.map((f) => readFileSync(f, 'utf8')) : [readFileSync(0, 'utf8')];
const docs = texts.flatMap((t) => {
  const j = JSON.parse(t) as unknown;
  return Array.isArray(j) ? j : (j as {docs?: unknown[]}).docs ?? [];
});
process.stdout.write(toJsonLines(chunksToEvents(docs)));
