/**
 * The hosted sink against a fake database: where it writes, how big, one write at
 * a time, what each failure code does, the header's coalescing, resuming without
 * duplicates, and that a missing or unusable database leaves only the local log.
 */
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {BODY_MAX, CHUNK_TARGET, Connection, DbSink, DownloadsBridge, bytesOf, chunkId, progressKey, readProgress, statusText, type ClaudeHost, type Db, type DocRef} from '../src/app/playtest/dbsink.ts';
import {LocalSink, Recorder, parseJsonl, type KeyValueStore, type TeleEvent} from '../src/app/playtest/telemetry.ts';
import {chunksToEvents, toJsonLines} from '../scripts/lib/db-to-jsonl.ts';
import {summarise, type Ev} from '../scripts/lib/playtest-summary.ts';

const S = 'P01-lq3k9x';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const SEGMENT = /^[A-Za-z0-9_.~:@+-]{1,200}$/;

/** A fake of the host's database: it checks paths and sizes, counts writes in flight, and fails on a script. */
class FakeDb implements Db {
  docs = new Map<string, Any>();
  calls: {path: string; bytes: number}[] = [];
  inflight = 0;
  maxInflight = 0;
  latency = 0;
  /** Returns a failure for the n-th call (0-based) to a path, or null. */
  script: (n: number, path: string) => {code: string; message?: string} | null = () => null;
  private n = 0;

  doc(path: string): DocRef {
    const parts = path.split('/');
    if (parts.length % 2 !== 0 || !parts.every((p) => SEGMENT.test(p))) throw new TypeError('bad document path ' + path);
    const run = async (body: object, kind: 'set' | 'update') => {
      const n = this.n++;
      this.inflight++;
      this.maxInflight = Math.max(this.maxInflight, this.inflight);
      try {
        if (this.latency) await new Promise((r) => setTimeout(r, this.latency));
        const bytes = new TextEncoder().encode(JSON.stringify(body)).length;
        this.calls.push({path, bytes});
        const fail = this.script(n, path);
        if (fail) throw fail;
        if (bytes > 256 * 1024) throw {code: 'invalid_argument', message: 'too big'};
        if (kind === 'update' && !this.docs.has(path)) throw {code: 'invalid_argument', message: 'missing'};
        this.docs.set(path, JSON.parse(JSON.stringify(body)));
      } finally {
        this.inflight--;
      }
    };
    return {set: (b) => run(b, 'set'), update: (b) => run(b, 'update')};
  }
  chunks(session = S): Any[] {
    return [...this.docs.entries()].filter(([p]) => p.startsWith(`sessions/${session}/chunks/`)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);
  }
  header(session = S): Any {
    return this.docs.get(`sessions/${session}`);
  }
  writesTo(match: string): number {
    return this.calls.filter((c) => c.path.includes(match)).length;
  }
}

const hostFor = (db: Db | null, owner: boolean | null = true): ClaudeHost => ({
  use: async (name: string) => (name === 'db' ? db : name === 'user' ? (owner === null ? null : {isOwner: async () => owner}) : null),
});

let seqNo = 0;
const ev = (seq: number, type = 'x', pad = 0, extra: Record<string, unknown> = {}): TeleEvent => ({v: 1, session: S, seq, t: seq * 10, at: new Date(Date.UTC(2026, 11, 12, 10, 0, seq)).toISOString(), type, pad: 'p'.repeat(pad), ...extra});
const start = (): TeleEvent => ({...ev(0, 'session_start'), code: 'P01', build: 'test', modeOrder: ['play', 'watch'], pickVariant: 'slide', viewport: {w: 390, h: 844, dpr: 1}, coarsePointer: true, storage: true});
const stub = (): KeyValueStore & {data: Map<string, string>} => {
  const data = new Map<string, string>();
  return {data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k)};
};

async function ready(db: Db | null, owner: boolean | null = true) {
  const conn = new Connection(hostFor(db, owner));
  await vi.advanceTimersByTimeAsync(0);
  await conn.settled;
  await vi.advanceTimersByTimeAsync(0);
  return conn;
}
/** Runs the clock until the sink has nothing left to send (or the limit passes). */
async function drain(sink: DbSink, limitMs = 120_000) {
  for (let t = 0; t < limitMs; t += 50) {
    await vi.advanceTimersByTimeAsync(50);
    if (sink.status().kind === 'saved' || sink.status().kind === 'local') return;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  seqNo = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('where it writes, and how big', () => {
  it('writes a header and numbered chunks on valid paths, none over 64 KiB, in order, each event once', async () => {
    const db = new FakeDb();
    const conn = await ready(db);
    const sink = new DbSink(conn, S);
    const all = [start(), ...Array.from({length: 3000}, (_, i) => ev(i + 1, 'pick_move', 150)), ev(3001, 'session_end')];
    for (const e of all) sink.write(e);
    sink.flush();
    await drain(sink);
    expect(sink.status().kind).toBe('saved');
    // every path has an even number of valid segments
    for (const c of db.calls) expect(c.path.split('/').length % 2).toBe(0);
    const chunkPaths = [...db.docs.keys()].filter((p) => p.includes('/chunks/'));
    expect(chunkPaths.length).toBeGreaterThan(5);
    expect(chunkPaths.sort()).toEqual(chunkPaths.map((_, n) => `sessions/${S}/chunks/${chunkId(n)}`));
    expect(chunkId(7)).toBe('00007');
    // sizes
    for (const c of db.calls) expect(c.bytes).toBeLessThanOrEqual(c.path.includes('/chunks/') ? CHUNK_TARGET : BODY_MAX);
    expect(Math.max(...db.calls.map((c) => c.bytes))).toBeGreaterThan(CHUNK_TARGET * 0.8);
    // the bodies
    const chunks = db.chunks();
    chunks.forEach((c, n) => {
      expect(c).toMatchObject({session: S, n, count: c.events.length, first: c.events[0].seq, last: c.events.at(-1).seq});
    });
    expect(chunks.flatMap((c) => c.events)).toEqual(all);
    // the header
    expect(db.header()).toMatchObject({v: 1, session: S, code: 'P01', build: 'test', modeOrder: ['play', 'watch'], pickVariant: 'slide', status: 'ended', chunks: chunks.length, events: all.length, device: {viewport: {w: 390, h: 844}}});
    expect(db.header().endedAt).toBe(all.at(-1)!.at);
    expect(db.header().startedAt).toBe(all[0].at);
  });

  it('seals a small buffer 30 s after its oldest event, and on flush', async () => {
    const db = new FakeDb();
    const sink = new DbSink(await ready(db), S);
    sink.write(start());
    sink.write(ev(1));
    await vi.advanceTimersByTimeAsync(29_000);
    expect(db.chunks().length).toBe(0);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(db.chunks().length).toBe(1);
    sink.write(ev(2));
    sink.flush();
    await drain(sink);
    expect(db.chunks().map((c) => c.events.length)).toEqual([2, 1]);
  });

  it('writes a header as soon as the connection is ready, even before any chunk', async () => {
    const db = new FakeDb();
    const conn = new Connection(hostFor(db));
    const sink = new DbSink(conn, S);
    sink.write(start());
    expect(db.calls.length).toBe(0);
    await vi.advanceTimersByTimeAsync(10);
    expect(db.header()).toMatchObject({status: 'open', chunks: 0, events: 0, endedAt: null});
  });
});

describe('one write at a time', () => {
  it('never has two writes in flight, whatever the order of writes and flushes', async () => {
    const db = new FakeDb();
    db.latency = 40;
    const sink = new DbSink(await ready(db), S, {chunkTarget: 4000});
    sink.write(start());
    for (let i = 1; i <= 200; i++) {
      sink.write(ev(i, 'x', 80));
      if (i % 17 === 0) sink.flush();
      if (i % 5 === 0) await vi.advanceTimersByTimeAsync(10);
    }
    sink.write(ev(201, 'session_end'));
    sink.flush();
    await drain(sink);
    expect(db.maxInflight).toBe(1);
    expect(db.chunks().flatMap((c) => c.events).map((e: TeleEvent) => e.seq)).toEqual(Array.from({length: 202}, (_, i) => i));
  });
});

describe('failures, by code', () => {
  const setupOne = async (script: FakeDb['script']) => {
    const db = new FakeDb();
    db.script = script;
    const sink = new DbSink(await ready(db), S);
    sink.write(start());
    sink.write(ev(1));
    sink.flush();
    return {db, sink};
  };
  const onChunk = (f: (n: number) => {code: string; message?: string} | null): FakeDb['script'] => {
    const seen = new Map<string, number>();
    return (_n, path) => {
      if (!path.includes('/chunks/')) return null;
      const k = seen.get(path) ?? 0;
      seen.set(path, k + 1);
      return f(k);
    };
  };

  for (const [code, reason] of [
    ['invalid_argument', /may not save/],
    ['transform_error', /may not save/],
    ['revoked', /withdrawn/],
    ['not_granted', /not available/],
    ['capability_disabled', /not available/],
    ['capability_removed', /not available/],
    ['quota_exceeded', /full/],
  ] as const)
    it(`${code} switches the sink off for the visit, keeps nothing queued and says why`, async () => {
      const {db, sink} = await setupOne(() => ({code}));
      await vi.advanceTimersByTimeAsync(1000);
      const st = sink.status();
      expect(st.kind).toBe('local');
      expect(st.reason).toMatch(reason);
      const calls = db.calls.length;
      sink.write(ev(2));
      sink.flush();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(db.calls.length).toBe(calls);
      expect(statusText(st).text).toBe('Saving on this phone only: use Copy at the end');
      expect(console.warn).toHaveBeenCalled();
    });

  it('unavailable once: retried after 1 to 3 s, then saved once', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const {db, sink} = await setupOne(onChunk((k) => (k === 0 ? {code: 'unavailable'} : null)));
    await vi.advanceTimersByTimeAsync(900);
    expect(db.writesTo('/chunks/')).toBe(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(db.writesTo('/chunks/')).toBe(2);
    await drain(sink);
    expect(sink.status().kind).toBe('saved');
    expect(db.chunks().length).toBe(1);
    expect(db.chunks()[0].events.map((e: TeleEvent) => e.seq)).toEqual([0, 1]);
  });

  it('unavailable twice: kept queued, not retried in a tight loop, retried after 30 s', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const {db, sink} = await setupOne(onChunk((k) => (k < 2 ? {code: 'unavailable'} : null)));
    await vi.advanceTimersByTimeAsync(1500);
    expect(db.writesTo('/chunks/')).toBe(2);
    await vi.advanceTimersByTimeAsync(28_000);
    expect(db.writesTo('/chunks/')).toBe(2);
    expect(sink.status().kind).toBe('saving');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(db.writesTo('/chunks/')).toBe(3);
    await drain(sink);
    expect(sink.status().kind).toBe('saved');
  });

  it('a seal before the 30 s tries again at once', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const {db, sink} = await setupOne(onChunk((k) => (k < 2 ? {code: 'unavailable'} : null)));
    await vi.advanceTimersByTimeAsync(1500);
    expect(db.writesTo('/chunks/')).toBe(2);
    sink.flush();
    await vi.advanceTimersByTimeAsync(10);
    expect(db.writesTo('/chunks/')).toBe(3);
    expect(db.chunks().length).toBe(1);
  });

  it('resource_exhausted: waits at least 10 s', async () => {
    const {db, sink} = await setupOne(onChunk((k) => (k === 0 ? {code: 'resource_exhausted'} : null)));
    await vi.advanceTimersByTimeAsync(9_900);
    expect(db.writesTo('/chunks/')).toBe(1);
    await vi.advanceTimersByTimeAsync(2_200);
    await drain(sink);
    expect(db.writesTo('/chunks/')).toBe(2);
    expect(sink.status().kind).toBe('saved');
  });

  it('an unknown code counts as unavailable', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const {db, sink} = await setupOne(onChunk((k) => (k === 0 ? {code: 'weird_new_code'} : null)));
    await vi.advanceTimersByTimeAsync(1100);
    expect(db.writesTo('/chunks/')).toBe(2);
    await drain(sink);
    expect(sink.status().kind).toBe('saved');
  });

  it('a bad path (TypeError from doc()) switches off like invalid_argument', async () => {
    const db = new FakeDb();
    const sink = new DbSink(await ready(db), 'bad/session id');
    sink.write(start());
    sink.flush();
    await vi.advanceTimersByTimeAsync(10);
    expect(sink.status().kind).toBe('local');
  });
});

describe('header coalescing', () => {
  it('writes the header at the start and once more at the end, however many chunks are sealed in between', async () => {
    const db = new FakeDb();
    db.latency = 100;
    const sink = new DbSink(await ready(db), S);
    sink.write(start());
    await vi.advanceTimersByTimeAsync(10); // the first header is in flight
    for (let i = 1; i <= 4; i++) {
      sink.write(ev(i));
      sink.flush();
    }
    sink.write(ev(5, 'session_end'));
    sink.flush();
    await drain(sink);
    expect(db.writesTo(`sessions/${S}`) - db.writesTo('/chunks/')).toBe(2);
    expect(db.header()).toMatchObject({status: 'ended', chunks: 5, events: 6});
  });
});

describe('resuming', () => {
  it('sends only what the page lacks, with chunk ids that continue, so nothing repeats', async () => {
    const db = new FakeDb();
    const store = stub();
    const first = new DbSink(await ready(db), S, {store, chunkTarget: 3000});
    const all = [start(), ...Array.from({length: 59}, (_, i) => ev(i + 1, 'x', 60))];
    for (const e of all.slice(0, 30)) first.write(e);
    first.flush();
    await drain(first);
    const saved = readProgress(S, store);
    expect(saved.seq).toBe(29);
    expect(saved.events).toBe(30);
    // the rest never reached the database (it stopped answering, then the page was closed): it is only in the local log
    db.script = () => ({code: 'unavailable'});
    for (const e of all.slice(30)) first.write(e);
    first.flush();
    await vi.advanceTimersByTimeAsync(5000);
    vi.clearAllTimers();
    db.script = () => null;
    const chunksBefore = db.chunks().length;
    expect(db.chunks().flatMap((c) => c.events).length).toBe(30);
    // after a reload: a new sink resumes from the stored progress, and is fed the whole local log
    const second = new DbSink(await ready(db), S, {store, resume: readProgress(S, store), chunkTarget: 3000});
    for (const e of all) second.write(e);
    second.flush();
    await drain(second);
    const got = db.chunks().flatMap((c) => c.events as TeleEvent[]);
    expect(got.map((e) => e.seq)).toEqual(all.map((e) => e.seq));
    expect(db.chunks().map((c) => c.n)).toEqual(db.chunks().map((_, i) => i));
    expect(db.chunks().length).toBeGreaterThan(chunksBefore);
    expect(db.header()).toMatchObject({events: 60, status: 'open'});
    expect(JSON.parse(store.data.get(progressKey(S))!)).toMatchObject({seq: 59, events: 60});
    // and a third time sends nothing new
    const calls = db.calls.length;
    const third = new DbSink(await ready(db), S, {store, resume: readProgress(S, store)});
    for (const e of all) third.write(e);
    third.flush();
    await drain(third);
    expect(db.chunks().flatMap((c) => c.events).length).toBe(60);
    expect(db.calls.slice(calls).every((c) => !c.path.includes('/chunks/'))).toBe(true);
  });
});

describe('without a usable database', () => {
  const session = async (conn: Connection) => {
    const local = new LocalSink(S, null);
    const sink = new DbSink(conn, S);
    const rec = new Recorder(S, [local, sink]);
    rec.emit('session_start', {code: 'P01'});
    rec.emit('pick_down', {x: 1});
    rec.flush();
    rec.emit('session_end');
    rec.flush();
    await vi.advanceTimersByTimeAsync(40_000);
    return {local, sink};
  };

  it('window.claude absent: local only, nothing thrown', async () => {
    const conn = new Connection(undefined);
    expect(conn.state).toBe('off');
    const {local, sink} = await session(conn);
    expect(parseJsonl(local.export()).map((e) => e.type)).toEqual(['session_start', 'pick_down', 'session_end']);
    expect(sink.status()).toMatchObject({kind: 'local'});
    expect(sink.status().reason).toMatch(/not running inside/);
  });

  it('use("db") resolving null (signed out): local only', async () => {
    const conn = await ready(null);
    expect(conn.state).toBe('off');
    const {local, sink} = await session(conn);
    expect(local.events.length).toBe(3);
    expect(sink.status()).toMatchObject({kind: 'local'});
    expect(statusText(sink.status()).small).toMatch(/signed out/);
  });

  it('use() throwing at once: local only', async () => {
    const conn = new Connection({use: () => {throw new Error('x');}});
    await vi.advanceTimersByTimeAsync(10);
    expect(conn.state).toBe('off');
    const {local} = await session(conn);
    expect(local.events.length).toBe(3);
  });

  it('isOwner() false: local only, and not one write is attempted', async () => {
    const db = new FakeDb();
    const conn = await ready(db, false);
    expect(conn.state).toBe('off');
    expect(conn.reason).toMatch(/not the owner/);
    const {local, sink} = await session(conn);
    expect(db.calls.length).toBe(0);
    expect(local.events.length).toBe(3);
    expect(sink.status().reason).toMatch(/not the owner/);
  });

  it('use("user") giving null does not switch it off: the first write decides', async () => {
    const db = new FakeDb();
    const conn = await ready(db, null);
    expect(conn.state).toBe('ready');
    expect(conn.isOwner).toBeNull();
    const {sink} = await session(conn);
    await drain(sink);
    expect(db.chunks().flatMap((c) => c.events).length).toBe(3);
  });

  it('a connection that has not answered yet: the session carries on and nothing is lost', async () => {
    const never = new Connection({use: () => new Promise(() => {})});
    const local = new LocalSink(S, null);
    const sink = new DbSink(never, S);
    const rec = new Recorder(S, [local, sink]);
    rec.emit('session_start', {});
    rec.flush();
    expect(sink.status().kind).toBe('connecting');
    expect(statusText(sink.status()).text).toBe('Connecting to your page…');
    expect(local.events.length).toBe(1);
  });

  it('the answer arriving late sends what was buffered meanwhile', async () => {
    const db = new FakeDb();
    let resolveDb!: (d: Db) => void;
    const conn = new Connection({use: (n) => (n === 'db' ? new Promise((r) => (resolveDb = r as Any)) : Promise.resolve({isOwner: async () => true}))});
    const sink = new DbSink(conn, S);
    sink.write(start());
    sink.write(ev(1));
    sink.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(db.calls.length).toBe(0);
    resolveDb(db);
    await drain(sink);
    expect(db.chunks().flatMap((c) => c.events).length).toBe(2);
    expect(db.header()).toBeTruthy();
  });
});

describe('status text', () => {
  it('has the three lines, and the two end-of-session lines', () => {
    expect(statusText({kind: 'connecting', saved: 0, total: 0, reason: ''}).text).toBe('Connecting to your page…');
    expect(statusText({kind: 'saving', saved: 12, total: 40, reason: ''}).text).toBe('Saving to your page: 12 of 40 events saved');
    expect(statusText({kind: 'local', saved: 0, total: 5, reason: 'not the owner'})).toEqual({text: 'Saving on this phone only: use Copy at the end', small: 'not the owner'});
    expect(statusText({kind: 'saved', saved: 40, total: 40, reason: ''}, true).text).toBe('All saved');
    expect(statusText({kind: 'saving', saved: 30, total: 40, reason: ''}, true).text).toBe('10 events not saved yet: keep this page open, or Copy');
  });
});

describe("the host's file saver", () => {
  it('uses the anchor outside the host, hides the button when there is no saver, and saves through the host otherwise', async () => {
    expect(new DownloadsBridge(undefined).mode).toBe('anchor');
    const none = new DownloadsBridge({use: async () => null});
    expect(none.mode).toBe('wait');
    await vi.advanceTimersByTimeAsync(0);
    expect(none.mode).toBe('none');
    const saved: Any[] = [];
    let reject: {code: string} | null = null;
    const b = new DownloadsBridge({use: async () => ({save: async (f: Any) => {saved.push(f); if (reject) throw reject;}})});
    await vi.advanceTimersByTimeAsync(0);
    expect(b.mode).toBe('host');
    expect(await b.save('a.txt', '{"a":1}\n')).toBe('saved');
    expect(saved).toEqual([{filename: 'a.txt', data: '{"a":1}\n'}]);
    reject = {code: 'declined'};
    expect(await b.save('a.txt', 'x')).toBe('declined');
    expect(b.mode).toBe('host');
    reject = {code: 'rate_limited'};
    expect(await b.save('a.txt', 'x')).toBe('rate_limited');
    expect(b.mode).toBe('host');
    reject = {code: 'something_else'};
    expect(await b.save('a.txt', 'x')).toBe('failed');
    expect(b.mode).toBe('none');
  });
});

describe('db-to-jsonl', () => {
  it('orders by session then seq, keeps a resent event once, skips headers, and the summary reads the result', async () => {
    const db = new FakeDb();
    const store = stub();
    const sink = new DbSink(await ready(db), S, {store, chunkTarget: 2500});
    const evs = [start(), ...Array.from({length: 40}, (_, i) => ev(i + 1, 'x', 50)), ev(41, 'session_end')];
    for (const e of evs) sink.write(e);
    sink.flush();
    await drain(sink);
    const docs = [...db.docs.values()];
    // a header, the chunks shuffled, one chunk twice, one wrapped as a database tool might
    const chunks = db.chunks();
    const shuffled = [docs.find((d) => d.status), chunks[2], {data: chunks[0]}, ...chunks.slice(3), chunks[1], chunks[2]];
    const out = chunksToEvents(shuffled);
    expect(out.map((e) => e.seq)).toEqual(evs.map((e) => e.seq));
    const text = toJsonLines(out);
    expect(parseJsonl(text)).toEqual(evs);
    expect(summarise(parseJsonl(text) as Ev[])).toMatchObject({code: 'P01', complete: true});
    // two sessions together are ordered by session id
    const other = chunksToEvents([{events: [{session: 'A-1', seq: 1}, {session: 'A-1', seq: 0}]}, {events: [{session: 'B-2', seq: 0}]}, ...shuffled]);
    expect(other.map((e) => e.session).filter((s, i, a) => a.indexOf(s) === i)).toEqual(['A-1', 'B-2', S]);
    expect(() => chunksToEvents({nope: 1})).toThrow(/array/);
    expect(bytesOf('é')).toBe(2);
  });
});
