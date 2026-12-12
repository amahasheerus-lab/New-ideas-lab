/**
 * Turns the chunk documents of the playtest's hosted sink (sessions/{session}/chunks/{nnnnn},
 * as a JSON array, the way the database tools return them) into JSON Lines, ordered by
 * session and then seq, so scripts/playtest-summary.ts reads them unchanged.
 * An event that appears in two chunks (a resent chunk after a reload) is kept once.
 */
export interface ChunkLike {
  events?: unknown;
}

/** Finds the list of documents in whatever wrapper the tool gave: a bare array, or an object holding one. */
export function documentsOf(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    for (const k of ['docs', 'documents', 'items', 'results', 'rows', 'chunks'])
      if (Array.isArray((json as Record<string, unknown>)[k])) return (json as Record<string, unknown[]>)[k];
  }
  throw new Error('expected a JSON array of chunk documents');
}

/** A document's body: the document itself, or the `data`/`body`/`value` it came wrapped in. */
const bodyOf = (d: unknown): ChunkLike => {
  const o = (d ?? {}) as Record<string, unknown>;
  for (const k of ['data', 'body', 'value']) if (o[k] && typeof o[k] === 'object' && 'events' in (o[k] as object)) return o[k] as ChunkLike;
  return o as ChunkLike;
};

export interface Ev {
  session: string;
  seq: number;
  [k: string]: unknown;
}

export function chunksToEvents(json: unknown): Ev[] {
  const seen = new Set<string>();
  const out: Ev[] = [];
  for (const d of documentsOf(json)) {
    const events = bodyOf(d).events;
    if (!Array.isArray(events)) continue; // a session header or something else: no events
    for (const e of events as Ev[]) {
      const key = e.session + '\u0000' + e.seq;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(e);
    }
  }
  return out.sort((a, b) => (a.session < b.session ? -1 : a.session > b.session ? 1 : a.seq - b.seq));
}

export const toJsonLines = (events: readonly Ev[]): string => events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');
