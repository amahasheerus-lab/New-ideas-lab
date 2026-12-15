/**
 * The event log: what a session records, and where it goes.
 *
 * One event is a flat JSON object: `{v, session, seq, t, at, type, ...fields}`.
 * `t` is milliseconds since the session began (a monotonic clock), `at` the wall
 * clock as an ISO string (to match a facilitator's paper notes). Events go to
 * every installed `Sink`. The owner has not yet chosen where data goes, so the
 * only sink now is `LocalSink` (memory and localStorage, with export by Copy and
 * by file download). A hosted sink is another class with the same interface;
 * `Recorder` does not change.
 *
 * Personal data: the log holds a participant code, the viewport and the pointer
 * type, never a name, a user-agent string or free text from the participant.
 * Free text is only in `note` events, typed by the facilitator.
 */
import {LOG_VERSION, STORE_PREFIX} from './config.ts';

export interface TeleEvent {
  v: number;
  session: string;
  seq: number;
  t: number;
  at: string;
  type: string;
  [field: string]: unknown;
}

/** Where events go. `write` must not throw; a sink that fails keeps what it can and reports through `status`. */
export interface Sink {
  readonly name: string;
  write(ev: TeleEvent): void;
  /** Persist anything still buffered (called at the end of a part and when the page is hidden). */
  flush(): void;
}

/** The minimal part of `Storage` the local sink uses (a test can pass a stub). */
export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** JSON Lines: one event per line, no header, so files from several sessions can simply be joined. */
export const toJsonl = (events: readonly TeleEvent[]): string => events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');

export function parseJsonl(text: string): TeleEvent[] {
  return text
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l, i) => {
      try {
        return JSON.parse(l) as TeleEvent;
      } catch {
        throw new Error('line ' + (i + 1) + ' is not JSON');
      }
    });
}

const INDEX_KEY = STORE_PREFIX + 'index';

/** In memory, mirrored to localStorage (a debounced write, and a flush at part ends and when the page is hidden). */
export class LocalSink implements Sink {
  readonly name = 'local';
  /** Every event of this session, in order. */
  readonly events: TeleEvent[] = [];
  /** False when the browser refused a write (storage full or blocked): the data is then in memory only. */
  persisted = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private readonly key: string;
  readonly session: string;
  private readonly store: KeyValueStore | null;
  private readonly debounceMs: number;

  constructor(session: string, store: KeyValueStore | null = safeStorage(), debounceMs = 750) {
    this.session = session;
    this.store = store;
    this.debounceMs = debounceMs;
    this.key = STORE_PREFIX + 'session/' + session;
  }

  write(ev: TeleEvent): void {
    this.events.push(ev);
    this.dirty = true;
    if (!this.timer) this.timer = setTimeout(() => this.flush(), this.debounceMs);
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty || !this.store) return;
    try {
      this.store.setItem(this.key, toJsonl(this.events));
      const ids = LocalSink.storedSessions(this.store);
      if (!ids.includes(this.session)) {
        ids.push(this.session);
        this.store.setItem(INDEX_KEY, JSON.stringify(ids));
      }
      this.dirty = false;
      this.persisted = true;
    } catch {
      this.persisted = false;
    }
  }

  /** This session as JSON Lines. */
  export(): string {
    return toJsonl(this.events);
  }

  /** Ids of the sessions stored on this device (this one included once it has been flushed). */
  static storedSessions(store: KeyValueStore | null = safeStorage()): string[] {
    try {
      const raw = store?.getItem(INDEX_KEY);
      const ids = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  /** Every stored session joined as JSON Lines, oldest first. */
  static exportAllStored(store: KeyValueStore | null = safeStorage()): string {
    return LocalSink.storedSessions(store)
      .map((id) => store?.getItem(STORE_PREFIX + 'session/' + id) ?? '')
      .join('');
  }

  /** Deletes every stored session from this device. */
  static clearStored(store: KeyValueStore | null = safeStorage()): void {
    if (!store) return;
    for (const id of LocalSink.storedSessions(store)) {
      store.removeItem(STORE_PREFIX + 'session/' + id);
      store.removeItem(STORE_PREFIX + 'saved/' + id);
    }
    store.removeItem(INDEX_KEY);
  }
}

/** localStorage, or null where the browser refuses it (some private modes). */
export function safeStorage(): KeyValueStore | null {
  try {
    const s = globalThis.localStorage;
    const probe = STORE_PREFIX + 'probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export class Recorder {
  private seq = 0;
  private readonly t0 = performance.now();
  /** Fields added to every event (which part, which mode, which site), kept current by the flow. */
  context: Record<string, unknown> = {};
  readonly session: string;
  readonly sinks: readonly Sink[];

  constructor(session: string, sinks: readonly Sink[]) {
    this.session = session;
    this.sinks = sinks;
  }

  emit(type: string, fields: Record<string, unknown> = {}): TeleEvent {
    const envelope = {
      v: LOG_VERSION,
      session: this.session,
      seq: this.seq++,
      t: Math.round(performance.now() - this.t0),
      at: new Date().toISOString(),
      type,
    };
    // The envelope comes first and is written again last: a field of the same name
    // (an event's own `at`, say) can never replace the event's time or sequence number.
    const ev: TeleEvent = {...envelope, ...this.context, ...fields, ...envelope};
    for (const s of this.sinks) {
      try {
        s.write(ev);
      } catch {
        // a sink must not break the game
      }
    }
    return ev;
  }

  flush(): void {
    for (const s of this.sinks) {
      try {
        s.flush();
      } catch {
        // as above
      }
    }
  }
}

/** Copies text to the clipboard. Call it from a click handler: browsers refuse it elsewhere. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fall back to a selection and execCommand, which older WebViews still allow inside a click
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** Offers text as a file download (JSON Lines). */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], {type: 'application/x-ndjson'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
