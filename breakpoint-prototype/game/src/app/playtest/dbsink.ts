/**
 * The hosted sink: saves the log to the database of the private page the build is
 * published as (the owner's decision, DECISIONS.md). It runs only inside that host,
 * where `window.claude.use(name)` hands out namespaces; anywhere else (dev, tests,
 * a plain browser) there is no `window.claude` and the sink switches itself off,
 * leaving `LocalSink`, which always holds everything.
 *
 * Layout (small, few documents, never one per event):
 *   sessions/{session}                 a header, written with set() in full each time
 *   sessions/{session}/chunks/{nnnnn}  {session, n, first, last, count, events: [...]}, written once
 *
 * Rules it keeps (the platform's, as relayed by the orchestrator):
 *   - one write in flight at a time, all writes through one queue;
 *   - a body is at most 64 KiB (never more than 200 KiB);
 *   - a failure is handled by its code (see `Failure`), and a sink that cannot write
 *     switches itself off for the visit and says why; it never blocks or breaks a session.
 */
import type {Sink, TeleEvent, KeyValueStore} from './telemetry.ts';
import {STORE_PREFIX} from './config.ts';

/** A document reference, as the host gives it. */
export interface DocRef {
  set(body: object): Promise<void>;
  update(body: object): Promise<void>;
}
export interface Db {
  doc(path: string): DocRef;
}
export interface UserNs {
  isOwner(): Promise<boolean>;
  /** The host's own capability check; `can('data.write') === false` means this viewer may not save. */
  can?(capability: string): Promise<boolean>;
}
export interface DownloadsNs {
  save(file: {filename: string; data: string}): Promise<unknown>;
}
/** `window.claude`: only `use(name)`, which resolves late, in no fixed order, and may give null. */
export interface ClaudeHost {
  use(name: string): Promise<unknown>;
}

/** The size a chunk is sealed at, in bytes. */
export const CHUNK_TARGET = 64 * 1024;
/** No body is ever sent over this many bytes. */
export const BODY_MAX = 200 * 1024;
/** A buffer is sealed this long after its oldest event, in milliseconds. */
export const SEAL_AFTER_MS = 30_000;
const RETRY_QUICK_MS: [number, number] = [1000, 3000];
const RETRY_SLOW_MS = 30_000;
const EXHAUSTED_MS = 10_000;

const enc = new TextEncoder();
export const bytesOf = (s: string): number => enc.encode(s).length;
export const chunkId = (n: number): string => String(n).padStart(5, '0');

// ---------- the connection to the host, made once at page load ----------

export type ConnState = 'connecting' | 'ready' | 'off';

export class Connection {
  state: ConnState = 'connecting';
  /** Why it is off, in words for the small type under the status line. */
  reason = '';
  db: Db | null = null;
  /** True or false once the host has said; null while unknown (null never switches anything off). */
  isOwner: boolean | null = null;
  readonly settled: Promise<void>;

  constructor(claude: ClaudeHost | undefined | null) {
    if (!claude || typeof claude.use !== 'function') {
      this.off('not running inside your page');
      this.settled = Promise.resolve();
      return;
    }
    const ask = (name: string): Promise<unknown> => {
      try {
        return Promise.resolve(claude.use(name)).catch(() => null);
      } catch {
        return Promise.resolve(null);
      }
    };
    // Both asked once, now; the namespaces arrive later and in any order.
    const dbP = ask('db'), userP = ask('user');
    void userP.then(async (u) => {
      try {
        const owner = u ? await (u as UserNs).isOwner() : null;
        if (typeof owner === 'boolean') this.isOwner = owner;
        if (owner === false) return this.off('not the owner of the page');
        // An editor (not the owner) is refused every write; ask the host first when it can say so.
        const can = u && typeof (u as UserNs).can === 'function' ? await (u as UserNs).can!('data.write') : null;
        if (can === false) {
          this.isOwner = false;
          this.off('not the owner of the page');
        }
      } catch {
        // isOwner never rejects; if it does, the first write decides
      }
    });
    this.settled = dbP.then((db) => {
      if (this.state === 'off') return;
      if (!db) return this.off('no connection to your page (signed out or unavailable)');
      this.db = db as Db;
      this.state = 'ready';
    });
  }

  private off(reason: string): void {
    this.state = 'off';
    this.reason = reason;
  }
}

/** The host's file saver, if it has one: Download uses it inside the host, where an `<a download>` is refused. */
export class DownloadsBridge {
  /** 'anchor': no host, use the page's own download; 'wait': in the host, not yet known; 'host': saver available; 'none': hide the button. */
  mode: 'anchor' | 'wait' | 'host' | 'none';
  private ns: DownloadsNs | null = null;

  constructor(claude: ClaudeHost | undefined | null) {
    if (!claude || typeof claude.use !== 'function') {
      this.mode = 'anchor';
      return;
    }
    this.mode = 'wait';
    let p: Promise<unknown>;
    try {
      p = Promise.resolve(claude.use('downloads')).catch(() => null);
    } catch {
      p = Promise.resolve(null);
    }
    void p.then((ns) => {
      this.ns = ns as DownloadsNs | null;
      this.mode = this.ns && typeof this.ns.save === 'function' ? 'host' : 'none';
    });
  }

  /** Call straight from a click handler. The host allows .txt, not .jsonl, so the caller passes a .txt name; the content stays JSON Lines. */
  save(filename: string, data: string): Promise<'saved' | 'declined' | 'rate_limited' | 'failed'> {
    if (!this.ns) return Promise.resolve('failed');
    try {
      return Promise.resolve(this.ns.save({filename, data})).then(
        () => 'saved' as const,
        (e: {code?: string}) => {
          if (e?.code === 'declined') return 'declined' as const;
          if (e?.code === 'rate_limited') return 'rate_limited' as const;
          this.mode = 'none';
          return 'failed' as const;
        },
      );
    } catch {
      this.mode = 'none';
      return Promise.resolve('failed');
    }
  }
}

// ---------- the sink ----------

export interface Progress {
  /** Last event seq the database has confirmed (-1: none), chunks and events written. */
  seq: number;
  chunks: number;
  events: number;
}

export interface DbSinkOptions {
  store?: KeyValueStore | null;
  /** Where an earlier visit stopped (see `readProgress`); events up to `seq` are not sent again. */
  resume?: Progress;
  chunkTarget?: number;
  sealAfterMs?: number;
}

type Job = {kind: 'chunk'; path: string; n: number; events: TeleEvent[]; bytes: number; tries: number} | {kind: 'header'; path: string; tries: number};

export interface Status {
  kind: 'connecting' | 'saving' | 'saved' | 'local';
  saved: number;
  total: number;
  /** Why only local, in small type. */
  reason: string;
}

export const progressKey = (session: string) => STORE_PREFIX + 'saved/' + session;

export function readProgress(session: string, store: KeyValueStore | null): Progress {
  try {
    const p = JSON.parse(store?.getItem(progressKey(session)) ?? 'null') as Progress | null;
    if (p && typeof p.seq === 'number' && typeof p.chunks === 'number') return {seq: p.seq, chunks: p.chunks, events: p.events ?? 0};
  } catch {
    // none
  }
  return {seq: -1, chunks: 0, events: 0};
}

export class DbSink implements Sink {
  readonly name = 'db';
  private readonly conn: Connection;
  private readonly session: string;
  private readonly store: KeyValueStore | null;
  private readonly target: number;
  private readonly sealAfter: number;

  private buffer: {ev: TeleEvent; bytes: number}[] = [];
  private bufferBytes = 0;
  private sealTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private queue: Job[] = [];
  private running = false;
  private disabled = false;
  private why = '';

  private nextChunk: number;
  private savedSeq: number;
  private savedChunks: number;
  private savedEvents: number;
  private maxSeq = -1;
  /** Header fields from the session's first and last events. */
  private seed: {code?: unknown; build?: unknown; modeOrder?: unknown; pickVariant?: unknown; startedAt?: string; device?: unknown; endedAt?: string | null} = {};

  constructor(conn: Connection, session: string, opts: DbSinkOptions = {}) {
    this.conn = conn;
    this.session = session;
    this.store = opts.store ?? null;
    this.target = opts.chunkTarget ?? CHUNK_TARGET;
    this.sealAfter = opts.sealAfterMs ?? SEAL_AFTER_MS;
    const r = opts.resume ?? {seq: -1, chunks: 0, events: 0};
    this.nextChunk = r.chunks;
    this.savedSeq = r.seq;
    this.savedChunks = r.chunks;
    this.savedEvents = r.events;
    this.maxSeq = r.seq;
    // A connection that is already off never switches on.
    if (conn.state === 'off') this.switchOff(conn.reason, false);
    else void conn.settled.then(() => this.onConnected());
  }

  private onConnected(): void {
    if (this.conn.state === 'off') return this.switchOff(this.conn.reason, false);
    if (this.seed.startedAt) this.enqueueHeader();
    void this.pump();
  }

  // ----- Sink -----
  write(ev: TeleEvent): void {
    this.maxSeq = Math.max(this.maxSeq, ev.seq);
    if (ev.type === 'session_start') {
      this.seed = {code: ev.code, build: ev.build, modeOrder: ev.modeOrder, pickVariant: ev.pickVariant, startedAt: ev.at, device: {viewport: ev.viewport, coarsePointer: ev.coarsePointer, storage: ev.storage}, endedAt: null};
      if (this.conn.state === 'ready' && !this.disabled) this.enqueueHeader();
    } else if (ev.type === 'session_end') {
      this.seed.endedAt = ev.at;
    }
    if (this.disabled || ev.seq <= this.savedSeq) return;
    const bytes = bytesOf(JSON.stringify(ev));
    this.buffer.push({ev, bytes});
    this.bufferBytes += bytes + 1;
    if (this.bufferBytes >= this.target) this.seal();
    else if (!this.sealTimer) this.sealTimer = setTimeout(() => this.seal(), this.sealAfter);
  }

  /** Seals what is buffered (a part ended, the page is being hidden) and starts sending. */
  flush(): void {
    this.seal();
  }

  /** What the status line shows. */
  status(): Status {
    const total = this.maxSeq + 1, saved = this.savedSeq + 1;
    if (!this.disabled && this.conn.state === 'off') this.switchOff(this.conn.reason, false);
    if (this.disabled) return {kind: 'local', saved, total, reason: this.why};
    if (this.conn.state === 'connecting') return {kind: 'connecting', saved, total, reason: ''};
    const idle = !this.buffer.length && !this.queue.some((j) => j.kind === 'chunk') && !this.running;
    return {kind: saved >= total && idle ? 'saved' : 'saving', saved, total, reason: ''};
  }

  // ----- sealing -----
  private seal(): void {
    if (this.sealTimer) clearTimeout(this.sealTimer);
    this.sealTimer = null;
    if (this.disabled) return;
    while (this.buffer.length) this.queue.push(this.takeChunk());
    // A seal is also the moment to try again after a stall.
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.queue.length) this.enqueueHeader();
    void this.pump();
  }

  /** The longest run of buffered events whose chunk body fits the target (always at least one event). */
  private takeChunk(): Job {
    const n = this.nextChunk++;
    const body = (events: TeleEvent[]) => ({session: this.session, n, first: events[0].seq, last: events[events.length - 1].seq, count: events.length, events});
    const overhead = bytesOf(JSON.stringify({session: this.session, n, first: 99999999, last: 99999999, count: 99999999, events: []}));
    let size = overhead, take = 0;
    for (const b of this.buffer) {
      if (take > 0 && size + b.bytes + 1 > this.target) break;
      size += b.bytes + 1;
      take++;
    }
    let events = this.buffer.slice(0, take).map((b) => b.ev);
    // The estimate is a few bytes off at most; make the real size decide.
    while (events.length > 1 && bytesOf(JSON.stringify(body(events))) > this.target) events = events.slice(0, events.length - 1);
    const taken = events.length;
    const removed = this.buffer.splice(0, taken);
    this.bufferBytes -= removed.reduce((a, b) => a + b.bytes + 1, 0);
    return {kind: 'chunk', path: `sessions/${this.session}/chunks/${chunkId(n)}`, n, events, bytes: bytesOf(JSON.stringify(body(events))), tries: 0};
  }

  private enqueueHeader(): void {
    // Coalesced: a header already waiting will be built from the latest state when it is sent.
    if (this.queue.some((j) => j.kind === 'header')) return;
    this.queue.push({kind: 'header', path: `sessions/${this.session}`, tries: 0});
  }

  private headerBody(): object {
    const s = this.seed;
    return {
      v: 1,
      session: this.session,
      code: s.code ?? null,
      build: s.build ?? null,
      modeOrder: s.modeOrder ?? null,
      pickVariant: s.pickVariant ?? null,
      startedAt: s.startedAt ?? null,
      updatedAt: new Date().toISOString(),
      endedAt: s.endedAt ?? null,
      status: s.endedAt ? 'ended' : 'open',
      chunks: this.savedChunks,
      events: this.savedEvents,
      device: s.device ?? null,
    };
  }

  // ----- sending: one queue, one write in flight -----
  private async pump(): Promise<void> {
    if (this.running || this.disabled) return;
    this.running = true;
    try {
      while (!this.disabled && this.queue.length) {
        if (this.conn.state === 'connecting') return; // onConnected() starts the pump again
        if (this.conn.state === 'off') return this.switchOff(this.conn.reason, false);
        const job = this.queue[0];
        let body: object;
        if (job.kind === 'header') {
          if (!this.seed.startedAt) {
            this.queue.shift();
            continue;
          }
          body = this.headerBody();
        } else body = {session: this.session, n: job.n, first: job.events[0].seq, last: job.events[job.events.length - 1].seq, count: job.events.length, events: job.events};
        const size = bytesOf(JSON.stringify(body));
        if (size > BODY_MAX) {
          // Cannot happen with events of this size; never send it.
          console.warn('playtest db: a body of', size, 'bytes was not sent');
          this.queue.shift();
          continue;
        }
        try {
          await this.conn.db!.doc(job.path).set(body);
        } catch (e) {
          const wait = this.onFailure(e, job);
          if (wait === 'stop') return;
          if (wait === 'later') return;
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        this.queue.shift();
        if (job.kind === 'chunk') this.confirmed(job);
      }
    } finally {
      this.running = false;
    }
  }

  private confirmed(job: Extract<Job, {kind: 'chunk'}>): void {
    this.savedSeq = Math.max(this.savedSeq, job.events[job.events.length - 1].seq);
    this.savedChunks = Math.max(this.savedChunks, job.n + 1);
    this.savedEvents += job.events.length;
    try {
      this.store?.setItem(progressKey(this.session), JSON.stringify({seq: this.savedSeq, chunks: this.savedChunks, events: this.savedEvents} satisfies Progress));
    } catch {
      // best effort
    }
    this.enqueueHeader();
  }

  /** What to do after a failed write: a number is a wait in ms before trying the same job again; 'later' parks the queue until the next seal or 30 s; 'stop' switches off. */
  private onFailure(e: unknown, job: Job): number | 'later' | 'stop' {
    const err = e as {code?: string; message?: string} | null;
    const code = err?.code ?? (e instanceof TypeError ? 'invalid_argument' : 'unavailable');
    job.tries++;
    switch (code) {
      case 'resource_exhausted':
        this.park(EXHAUSTED_MS + Math.random() * 2000);
        return 'later';
      case 'quota_exceeded':
        this.switchOff('your page is full', true, err?.message);
        return 'stop';
      case 'invalid_argument':
      case 'transform_error':
        this.switchOff('this viewer may not save to the page (not the owner?)', true, err?.message);
        return 'stop';
      case 'revoked':
        this.switchOff('access to your page was withdrawn', true, err?.message);
        return 'stop';
      case 'not_granted':
      case 'capability_disabled':
      case 'capability_removed':
        this.switchOff('saving to the page is not available', true, err?.message);
        return 'stop';
      default:
        // unavailable, and any code not listed: one quick retry, then keep it queued
        if (job.tries === 1) return RETRY_QUICK_MS[0] + Math.random() * (RETRY_QUICK_MS[1] - RETRY_QUICK_MS[0]);
        this.park(RETRY_SLOW_MS);
        return 'later';
    }
  }

  private park(ms: number): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.pump();
    }, ms);
  }

  private switchOff(reason: string, warn = true, message?: string): void {
    this.disabled = true;
    this.why = reason;
    this.queue = [];
    this.buffer = [];
    this.bufferBytes = 0;
    if (this.sealTimer) clearTimeout(this.sealTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.sealTimer = this.retryTimer = null;
    if (warn) console.warn('playtest db sink off:', reason, message ?? '');
  }
}

/** Text for the status line (setup, panel and end screens). `ended` is true on the end screen, which says whether everything got there. */
export function statusText(s: Status, ended = false): {text: string; small: string} {
  switch (s.kind) {
    case 'connecting':
      return {text: 'Connecting to your page…', small: ''};
    case 'local':
      return {text: 'Saving on this phone only: use Copy at the end', small: s.reason};
    case 'saved':
      return {text: ended ? 'All saved' : `Saving to your page: ${s.saved} of ${s.total} events saved`, small: ''};
    default:
      return ended ? {text: `${s.total - s.saved} events not saved yet: keep this page open, or Copy`, small: ''} : {text: `Saving to your page: ${s.saved} of ${s.total} events saved`, small: ''};
  }
}
