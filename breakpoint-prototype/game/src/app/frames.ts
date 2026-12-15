/**
 * On-device frame recorder for the look review build: while the owner plays the
 * looks on their phone, each collapse (from the detonation to the results sheet)
 * becomes one small record of how smoothly it ran.
 *
 * A record holds the look, the site, the number of charges, the frame count, the
 * gaps between frames (p50, p95, max, the share over 20 ms and over 33 ms), the
 * work inside each animation frame (p95), the device pixel ratio, the viewport,
 * the renderer's pixel-ratio cap and whether sound was on. Nothing else: no
 * user-agent string and no identifier.
 *
 * Records stay in memory. Inside the platform's page runtime they are also saved
 * to the page's database, one document per collapse in `frames/`, through the
 * same connection as the playtest build (playtest/dbsink.ts `Connection`: the
 * database and the owner check asked for once; off in a plain browser or for a
 * viewer who is not the owner). Saving never blocks or breaks the game.
 */
import {Connection, type ClaudeHost, type Db} from './playtest/dbsink.ts';

export interface CollapseInfo {
  look: string;
  /** Site index (0-based) and its name. */
  site: number;
  siteName: string;
  charges: number;
  audio: boolean;
  /** The renderer's canvas pixel ratio (the device's, capped at 2). */
  dprCap: number;
}

export interface FrameRecord extends CollapseInfo {
  v: 1;
  /** When the collapse ended (ISO time), for ordering. */
  at: string;
  frames: number;
  /** Milliseconds between frames. */
  gapP50: number;
  gapP95: number;
  gapMax: number;
  /** Share of gaps over 20 ms and over 33 ms, 0..1. */
  over20: number;
  over33: number;
  /** Milliseconds inside the animation-frame callbacks, p95. */
  workP95: number;
  dpr: number;
  viewport: {w: number; h: number};
}

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export function pct(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

/** Collects one collapse's frames. Pure: the caller passes the times. */
export class FrameRecorder {
  private info: CollapseInfo | null = null;
  private gaps: number[] = [];
  private work: number[] = [];
  private last = 0;
  readonly records: FrameRecord[] = [];

  get recording(): boolean {
    return this.info !== null;
  }

  begin(info: CollapseInfo): void {
    this.info = info;
    this.gaps = [];
    this.work = [];
    this.last = 0;
  }

  /** One animation frame: its timestamp and the time spent inside the callbacks. */
  frame(t: number, workMs: number): void {
    if (!this.info) return;
    if (this.last) this.gaps.push(t - this.last);
    this.last = t;
    this.work.push(workMs);
  }

  /** A collapse that did not reach the results sheet (Retry, a menu, another site): nothing is kept. */
  cancel(): void {
    this.info = null;
  }

  end(env: {dpr: number; w: number; h: number; at?: Date}): FrameRecord | null {
    const info = this.info;
    this.info = null;
    if (!info || this.gaps.length < 2) return null;
    const g = this.gaps;
    const rec: FrameRecord = {
      v: 1,
      ...info,
      at: (env.at ?? new Date()).toISOString(),
      frames: this.work.length,
      gapP50: round(pct(g, 50)),
      gapP95: round(pct(g, 95)),
      gapMax: round(Math.max(...g)),
      over20: round(g.filter((x) => x > 20).length / g.length, 3),
      over33: round(g.filter((x) => x > 33.4).length / g.length, 3),
      workP95: round(pct(this.work, 95)),
      dpr: round(env.dpr, 2),
      viewport: {w: Math.round(env.w), h: Math.round(env.h)},
    };
    this.records.push(rec);
    return rec;
  }
}

/** The line shown after each collapse. */
export const summaryLine = (r: FrameRecord, saved: string) => `last collapse: ${Math.round(r.gapP95)} ms p95 · ${Math.round(r.over20 * 100)}% slow${saved ? ' · ' + saved : ''}`;

export type SinkState = 'connecting' | 'ready' | 'off';

/**
 * Saves records to `frames/{id}`, one write at a time. A failure that may pass
 * (unavailable, resource_exhausted, an unknown code) is retried once a few
 * seconds later; any other switches saving off for the visit (the records stay
 * in memory).
 */
export class FrameDbSink {
  private readonly conn: Connection;
  private queue: {id: string; body: FrameRecord; tries: number}[] = [];
  private busy = false;
  private stopped = '';
  private n = 0;
  /** Called when a record is saved or saving stops. */
  onChange: (() => void) | null = null;
  saved = 0;

  private readonly retryMs: number;

  constructor(claude: ClaudeHost | null | undefined, retryMs = 2500) {
    this.retryMs = retryMs;
    this.conn = new Connection(claude);
    void this.conn.settled.then(() => this.pump());
  }

  get state(): SinkState {
    if (this.stopped) return 'off';
    return this.conn.state;
  }

  /** Why it is not saving, in a few words; '' when it is. */
  get reason(): string {
    return this.stopped || (this.conn.state === 'off' ? this.conn.reason : '');
  }

  save(r: FrameRecord): void {
    if (this.state === 'off') return;
    this.queue.push({id: r.at.replace(/[^0-9]/g, '') + '-' + String(++this.n).padStart(3, '0'), body: r, tries: 0});
    this.pump();
  }

  private pump(): void {
    if (this.busy || !this.queue.length || this.state !== 'ready') return;
    const db = this.conn.db as Db, job = this.queue[0];
    this.busy = true;
    let p: Promise<void>;
    try {
      p = Promise.resolve(db.doc('frames/' + job.id).set(job.body));
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(
      () => {
        this.queue.shift();
        this.saved++;
        this.busy = false;
        this.onChange?.();
        this.pump();
      },
      (e: {code?: string; message?: string} | null) => {
        this.busy = false;
        const code = e?.code ?? (e instanceof TypeError ? 'invalid_argument' : 'unavailable');
        job.tries++;
        if ((code === 'unavailable' || code === 'resource_exhausted' || !KNOWN_FATAL.has(code)) && job.tries < 2) {
          setTimeout(() => this.pump(), this.retryMs);
          return;
        }
        this.stopped = code === 'quota_exceeded' ? 'the page is full' : KNOWN_FATAL.has(code) ? 'saving is not available (' + code + ')' : 'could not save (' + code + ')';
        this.queue = [];
        console.warn('frame records: saving stopped:', code, e?.message ?? '');
        this.onChange?.();
      },
    );
  }
}

const KNOWN_FATAL = new Set(['quota_exceeded', 'invalid_argument', 'transform_error', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed']);
