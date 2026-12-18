/**
 * Turns playtest logs (the JSON Lines the playtest build exports) into one summary
 * per session: the measures named in playtest/ANALYSIS_PLAN.md. No statistics: it
 * counts and lists, and leaves the reading to the people who run the analysis.
 *
 * From log version 5 a session is the full game and an optional free-play period
 * (the watch-only part was removed). Events from a watch-only part in older logs
 * are counted (`watchEvents`) and otherwise left out.
 */
import {LEVELS, type LevelDef} from '../../src/sim/levels.ts';
import type {PlanStep} from '../../src/sim/run.ts';
import {SITE_META} from '../../test/lib/sites.ts';

export interface Ev {
  type: string;
  t: number;
  seq: number;
  session: string;
  mode?: string;
  part?: number | string;
  site?: number;
  [k: string]: unknown;
}

/** The leading code of a note: ACCIDENTAL DET, RANDOM?, THEORY ... (capital letters, optionally a colon after). */
const CODE_RE = /^\s*([A-Z][A-Z?]*(?: [A-Z][A-Z?]*)*)(?=[:\s]|$)/;
export const noteCode = (text: string): string => CODE_RE.exec(text)?.[1] ?? 'OTHER';

export interface NoteLine {
  /** The clock time the facilitator wrote at the start of the line, local to the phone; null if the line has none. */
  time: {h: number; m: number} | null;
  code: string;
  /** The line without its time. */
  text: string;
}

/**
 * Reads one line of session notes: `[hh:mm] CODE[:] text`, the brackets optional
 * (`10:42 THEORY: the left side went first so it fell left`). A line with no time
 * is kept, as session-level.
 */
export function parseNoteLine(line: string): NoteLine | null {
  const t = line.trim();
  if (!t) return null;
  const m = /^\[?(\d{1,2}):(\d{2})\]?\s*(.*)$/.exec(t);
  if (m && +m[1] < 24 && +m[2] < 60) return {time: {h: +m[1], m: +m[2]}, code: noteCode(m[3]), text: m[3]};
  return {time: null, code: noteCode(t), text: t};
}

export interface TimedNote extends NoteLine {
  /** Where the session was at that minute: the part, mode and site of the last event up to the end of that minute; null before the session began. */
  at: {part: unknown; mode: unknown; site: unknown; type: string} | null;
}

/**
 * Lines up local clock times with the log. `tzOffset` is minutes behind UTC
 * (`new Date().getTimezoneOffset()`, logged in the first event), `startAt` the
 * first event's ISO time. A time earlier than an hour before the start is taken to
 * be after midnight (the next day).
 */
export function attributeNotes(lines: readonly NoteLine[], events: readonly Ev[], tzOffset: number, startAt: string): TimedNote[] {
  const startMs = Date.parse(startAt);
  const localStart = new Date(startMs - tzOffset * 60_000);
  const day = Date.UTC(localStart.getUTCFullYear(), localStart.getUTCMonth(), localStart.getUTCDate());
  const stamped = events.map((e) => ({e, ms: Date.parse(String(e.at ?? ''))})).filter((x) => !Number.isNaN(x.ms));
  return lines.map((l) => {
    if (!l.time) return {...l, at: null};
    let ms = day + (l.time.h * 60 + l.time.m) * 60_000 + tzOffset * 60_000;
    if (ms < startMs - 60 * 60_000) ms += 24 * 60 * 60_000;
    const end = ms + 59_999;
    let found: Ev | null = null;
    for (const x of stamped) if (x.ms <= end && x.e.type !== 'notes' && x.e.type !== 'note') found = x.e;
    // the context fields are on every event after the session's first
    return {...l, at: found && found.type !== 'session_start' ? {part: found.part ?? null, mode: found.mode ?? null, site: typeof found.site === 'number' ? found.site : null, type: found.type} : null};
  });
}

/** How far a part got: it ended, it began and the log stops before its end, or it never began. */
export interface PartState {
  status: 'done' | 'unfinished' | 'not reached';
  /** done: the part's own time (part_end, free_end). unfinished: from the part's start to the session's last event. */
  ms: number | null;
}

export interface SiteSummary {
  mode: string;
  part: number | string;
  site: number;
  name: string;
  /** Times the site was loaded (first load, retries, restarts) in all visits. */
  loads: number;
  retries: number;
  visits: number;
  ms: number;
  pausedMs: number;
  quits: number;
  results: number;
  /** Stars of the first result, and the best. */
  firstStars: number | null;
  bestStars: number;
  /** Results until the first with 3 stars (1 = first try); null if none. */
  attemptsToThree: number | null;
  /** Consecutive detonations on this site whose plan differs / is the same as the one before. */
  planChanged: number;
  planRepeated: number;
  /** Whether a 3-star plan uses the site's lesson (test/lib/sites.ts); null if no 3-star plan. */
  threeStarUsesLesson: boolean | null;
  timeEdits: number;
  aimEdits: number;
}

export interface SessionSummary {
  session: string;
  code: string;
  modeOrder: string[];
  pickVariant: string;
  build: string;
  viewport: unknown;
  complete: boolean;
  events: number;
  sites: SiteSummary[];
  /**
   * Touches on the scene while planning. From log version 6 (the owner's design) a touch off the building is a
   * `pick_down` with no target and no `pick_up`; `swapped` (a charge replaced by a kick, counted in `placed` too) and
   * `aimed` (a kick's aim changed by a drag) are new outcomes.
   */
  picks: {downs: number; placed: number; removed: number; editsOpened: number; cancels: number; offTarget: number; noBudgetOrReinforced: number; corrections: number; swapped: number; aimed: number; unchanged: number; medianMs: number | null; meanPathPx: number | null};
  /**
   * Charges taken off, per session: by a second tap on the column (log version 5), through the
   * editor's Remove, and with Undo (taking back a placement). `restored` counts Undo putting a
   * removed charge back (version 5), which is not a removal.
   */
  removals: {tap: number; editor: number; undo: number; restored: number};
  /** How charge editors were opened: from a SEQUENCE chip, by holding a rigged column (both version 5), or not marked (earlier logs, where a tap on a rigged column opened it). */
  editOpens: {chip: number; hold: number; unmarked: number};
  /** Total time in each part, in milliseconds (the log's part_end and free_end). */
  partTimes: {play: number; free: number};
  /** Whether each part ended; an unfinished one is timed to the session's last event, so a stopped session never reads as 0 s. */
  parts: {play: PartState; free: PartState};
  /** The session's last event: its time on the phone's clock (ISO, UTC) and milliseconds since the first event. */
  lastEvent: {at: string; t: number} | null;
  /** Events logged in watch-only mode (logs before version 5, which had a watch part); they are left out of everything else. */
  watchEvents: number;
  /** Holds of the detonate button on a site (the title's own, log version 6, are left out). */
  detonation: {holds: number; earlyReleases: number; fired: number; accidentalNotes: number};
  ratings: Record<string, {ratingsVersion: unknown; items: Record<string, number | null>}>;
  /**
   * Free play after the rating: offered or not (null), whether the player carried on, for how long,
   * how many different sites they loaded (all were played in the part, so these are replays), loads and
   * results, and how it ended ('done', 'timeout', 'declined', 'facilitator_session_end'; null: no end in the log).
   * Version 4 logs (free choice between play and watch) give their total time and leave the counts null.
   */
  free: {carriedOn: boolean; ms: number; sites: number | null; loads: number | null; results: number | null; reason: string | null} | null;
  notes: {t: number; text: string}[];
  /** Lines from the end screen's Session notes box: timed lines placed in the log, and untimed ones for the whole session. */
  sessionNotes: {timed: TimedNote[]; untimed: NoteLine[]; tzKnown: boolean};
  noteCodes: Record<string, number>;
  /** The log version in session_start (null before it was logged). */
  logVersion: number | null;
  /**
   * The Stage A gate's measures (playtest/ANALYSIS_PLAN.md, the note of 2026-12-17), read on log version 7 and later:
   * the hint-free sites (02–04, as indices 1–3) with three stars at any point; the THEORY notes, by site where known,
   * whose reasons are coded by hand; the sites whose best stars in free play beat their best before it; whether every
   * site had three stars before free play; whether a site was started in free play; ACCIDENTAL DET notes; and the
   * corrections and placements for the wrong-column rate.
   */
  gate: {hintFreeThree: number[]; theory: {site: number | null; text: string}[]; improvedInFree: number[]; threeEverywhereBefore: boolean; startedFree: boolean; meetsWantingMore: boolean; confused: boolean; accidental: number; corrections: number; placements: number};
  /** Log version 7: how smoothly each collapse ran on the device, one `frames` event per collapse that reached its result. */
  frames: {site: number; frames: number; gapP50: number; gapP95: number; gapMax: number; over20: number; over33: number; dpr: number; viewport: unknown}[];
  /**
   * The remote test app (Android, no facilitator; null for a facilitated session): the consent given on its first
   * screen, the phone, and the answers after free play. The answers feed the gate: each written reason is coded like a
   * THEORY note, Yes to random or unsure counts like a RANDOM? or LOST note, and Yes to charges going off before the
   * tester meant them to counts as an accidental detonation (ANALYSIS_PLAN.md, the note of 2026-12-18).
   */
  remote: null | {
    consent: Record<string, unknown> | null;
    platform: string | null;
    userAgent: string | null;
    answers: null | {random: string | null; lost: string | null; accidental: string | null; other: string; reasons: {site: number | null; text: string}[]};
  };
}

/** A correction: a charge undone or removed this soon after it was placed (milliseconds; an assumption, in the analysis plan). */
export const CORRECTION_MS = 5000;

/** The lower median (the middle value, or the lower of the two middle ones). */
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)] : null);
const planKey = (plan: unknown): string =>
  JSON.stringify(
    ((plan as {floor: number; ci: number; tool: string; at: number | null; aim: number | null}[]) ?? [])
      .map((s) => `${s.floor},${s.ci},${s.tool},${s.at ?? ''},${s.aim ?? ''}`)
      .sort(),
  );

export function summarise(events: readonly Ev[]): SessionSummary {
  const ev = [...events].sort((a, b) => a.seq - b.seq);
  const start = ev.find((e) => e.type === 'session_start');
  const sites = new Map<string, SiteSummary>();
  const lastPlan = new Map<string, string>();
  const lessonOf = (name: string) => SITE_META[name];
  const get = (e: Ev, site: number): SiteSummary => {
    const key = `${e.part}|${e.mode}|${site}`;
    let s = sites.get(key);
    if (!s) {
      s = {mode: String(e.mode), part: e.part ?? '', site, name: LEVELS[site]?.name ?? String(site), loads: 0, retries: 0, visits: 0, ms: 0, pausedMs: 0, quits: 0, results: 0, firstStars: null, bestStars: 0, attemptsToThree: null, planChanged: 0, planRepeated: 0, threeStarUsesLesson: null, timeEdits: 0, aimEdits: 0};
      sites.set(key, s);
    }
    return s;
  };
  const picks = {downs: 0, placed: 0, removed: 0, editsOpened: 0, cancels: 0, offTarget: 0, noBudgetOrReinforced: 0, corrections: 0, swapped: 0, aimed: 0, unchanged: 0, medianMs: null as number | null, meanPathPx: null as number | null};
  // Log version 6 is the owner's design: a touch off the building ends at pick_down.
  const v6 = Number(start?.logVersion) >= 6;
  const pickMs: number[] = [], pickPath: number[] = [];
  const removals = {tap: 0, editor: 0, undo: 0, restored: 0};
  const editOpens = {chip: 0, hold: 0, unmarked: 0};
  let watchEvents = 0;
  // How far each part got, from the log's own markers.
  const began: Record<string, number | undefined> = {};
  const ended: Record<string, number | undefined> = {};
  const partTimes = {play: 0, free: 0};
  const det = {holds: 0, earlyReleases: 0, fired: 0, accidentalNotes: 0};
  const theory: SessionSummary['gate']['theory'] = [];
  const frameRecs: SessionSummary['frames'] = [];
  let device: {platform: string | null; userAgent: string | null} | null = null;
  let answers: NonNullable<SessionSummary['remote']>['answers'] = null;
  const ratings: SessionSummary['ratings'] = {};
  let free = null as SessionSummary['free'];
  const notes: {t: number; text: string}[] = [];
  const noteCodes: Record<string, number> = {};
  const noteLines: NoteLine[] = [];
  let lastPlacedAt = -Infinity;
  let lastDetPlan: PlanStep[] | null = null;

  for (const e of ev) {
    // A watch-only part (logs before version 5) is not summarised.
    if (e.mode === 'watch') {
      watchEvents++;
      continue;
    }
    const site = typeof e.site === 'number' ? e.site : 0;
    switch (e.type) {
      case 'site_load': {
        const s = get(e, site);
        s.loads++;
        if (e.cause === 'retry' || e.cause === 'restart') s.retries++;
        break;
      }
      case 'site_leave': {
        const s = get(e, e.site as number);
        s.visits++;
        s.ms += e.ms as number;
        s.pausedMs += e.pausedMs as number;
        if (e.quit) s.quits++;
        break;
      }
      case 'result': {
        const s = get(e, site);
        s.results++;
        const stars = e.stars as number;
        if (s.firstStars === null) s.firstStars = stars;
        s.bestStars = Math.max(s.bestStars, stars);
        if (stars === 3 && s.attemptsToThree === null) s.attemptsToThree = s.results;
        if (stars === 3 && e.mode === 'play' && lastDetPlan) {
          const L: LevelDef = LEVELS[site];
          const m = lessonOf(L.name);
          const uses = m ? m.uses(lastDetPlan, L) : null;
          s.threeStarUsesLesson = s.threeStarUsesLesson === null ? uses : (s.threeStarUsesLesson && uses) === true;
        }
        break;
      }
      case 'detonate': {
        const key = `${e.part}|${e.mode}|${site}`;
        const k = planKey(e.plan);
        const prev = lastPlan.get(key);
        const s = get(e, site);
        if (e.mode === 'play' && prev !== undefined) k === prev ? s.planRepeated++ : s.planChanged++;
        lastPlan.set(key, k);
        // Version 6 plans have no timing: every charge fires at the start.
        lastDetPlan = ((e.plan as {floor: number; ci: number; tool: PlanStep[2]; at?: number | null; aim: number | null}[]) ?? []).map((p) => [p.floor, p.ci, p.tool, p.at ?? null, p.aim] as PlanStep);
        break;
      }
      case 'time_edit':
        get(e, site).timeEdits++;
        break;
      case 'aim_edit':
        get(e, site).aimEdits++;
        break;
      case 'pick_down':
        picks.downs++;
        if (v6 && e.target === null) picks.offTarget++;
        break;
      case 'pick_up':
        pickMs.push(e.ms as number);
        pickPath.push(e.path as number);
        if (e.outcome === 'placed' || e.outcome === 'swapped') {
          picks.placed++;
          if (e.outcome === 'swapped') picks.swapped++;
          lastPlacedAt = e.t;
        } else if (e.outcome === 'aimed') picks.aimed++;
        // log version 7: a second drag from a kick, which keeps the site's aim
        else if (e.outcome === 'unchanged') picks.unchanged++;
        else if (e.outcome === 'removed') picks.removed++;
        else if (e.outcome === 'edit') picks.editsOpened++;
        else if (e.outcome === 'none') picks.offTarget++;
        else picks.noBudgetOrReinforced++;
        break;
      case 'pick_cancel':
        picks.cancels++;
        break;
      case 'undo':
      case 'charge_remove':
        // Undo that puts a removed charge back (version 5) is not a removal.
        if (e.type === 'undo' && e.undid === 'remove') {
          removals.restored++;
          break;
        }
        // A charge replaced by a kick (version 6) is a swap, counted with the picks, not a removal.
        if (e.type === 'charge_remove' && e.via === 'drag') break;
        if (e.type === 'undo') removals.undo++;
        else if (e.via === 'tap') removals.tap++;
        else removals.editor++;
        if (e.t - lastPlacedAt <= CORRECTION_MS) picks.corrections++;
        break;
      case 'edit_open':
        if (e.via === 'chip') editOpens.chip++;
        else if (e.via === 'hold') editOpens.hold++;
        else editOpens.unmarked++;
        break;
      case 'part_start':
        if (e.mode === 'play') began.play ??= e.t;
        break;
      case 'part_begin':
        if (e.mode === 'play') began.play = e.t;
        break;
      case 'part_end':
        if (e.mode === 'play') {
          partTimes.play += (e.ms as number) ?? 0;
          ended.play = e.t;
        }
        break;
      case 'free_start':
        began.free = e.t;
        free = {carriedOn: true, ms: 0, sites: null, loads: null, results: null, reason: null};
        break;
      case 'det_down':
        if (e.screen === 'title') break;
        det.holds++;
        break;
      case 'det_end':
        if (e.screen === 'title') break;
        if (e.why === 'fired') det.fired++;
        else det.earlyReleases++;
        break;
      case 'rating':
        ratings[String(e.mode)] = {ratingsVersion: e.ratingsVersion, items: e.items as Record<string, number | null>};
        break;
      case 'free_end':
        partTimes.free += (e.totalMs as number) ?? 0;
        ended.free = e.t;
        free = {
          carriedOn: e.reason !== 'declined',
          ms: (e.totalMs as number) ?? 0,
          sites: typeof e.sites === 'number' ? e.sites : null,
          loads: typeof e.loads === 'number' ? e.loads : null,
          results: typeof e.results === 'number' ? e.results : null,
          reason: e.reason as string,
        };
        break;
      case 'note': {
        const text = String(e.text);
        notes.push({t: e.t, text});
        const code = noteCode(text);
        noteCodes[code] = (noteCodes[code] ?? 0) + 1;
        if (/ACCIDENTAL DET/i.test(text)) det.accidentalNotes++;
        if (code === 'THEORY') theory.push({site: typeof e.site === 'number' ? e.site : null, text});
        break;
      }
      case 'device':
        device = {platform: typeof e.platform === 'string' ? e.platform : null, userAgent: typeof e.userAgent === 'string' ? e.userAgent : null};
        break;
      case 'remote_answers': {
        const str = (x: unknown) => (typeof x === 'string' ? x : null);
        const reasons = Array.isArray(e.reasons) ? (e.reasons as {site: unknown; text: unknown}[]).map((r) => ({site: typeof r.site === 'number' ? r.site : null, text: String(r.text ?? '')})) : [];
        answers = {random: str(e.random), lost: str(e.lost), accidental: str(e.accidental), other: String(e.other ?? ''), reasons};
        break;
      }
      case 'frames':
        frameRecs.push({site: typeof e.site === 'number' ? e.site : -1, frames: Number(e.frames), gapP50: Number(e.gapP50), gapP95: Number(e.gapP95), gapMax: Number(e.gapMax), over20: Number(e.over20), over33: Number(e.over33), dpr: Number(e.dpr), viewport: e.viewport});
        break;
      case 'notes':
        for (const l of String(e.text).split('\n')) {
          const p = parseNoteLine(l);
          if (p) noteLines.push(p);
        }
        break;
    }
  }
  const tzKnown = typeof start?.tzOffset === 'number';
  const timed = attributeNotes(noteLines.filter((l) => l.time), ev, tzKnown ? (start!.tzOffset as number) : 0, String(start?.at ?? ev[0]?.at ?? ''));
  const untimed = noteLines.filter((l) => !l.time);
  for (const l of noteLines) {
    noteCodes[l.code] = (noteCodes[l.code] ?? 0) + 1;
    if (/ACCIDENTAL DET/i.test(l.text)) det.accidentalNotes++;
  }
  for (const n of timed) if (n.code === 'THEORY') theory.push({site: n.at && typeof n.at.site === 'number' ? n.at.site : null, text: n.text});
  for (const n of untimed) if (n.code === 'THEORY') theory.push({site: null, text: n.text});
  // The remote test app's written reasons are coded like THEORY notes (the general question, asked when no hint-free site had three stars, is not a reason for one).
  for (const r of answers?.reasons ?? []) if (r.site !== null && r.text.trim()) theory.push({site: r.site, text: r.text.trim()});
  // The Stage A gate's measures (ANALYSIS_PLAN.md, the note of 2026-12-17). Free play is the part named 'free'.
  const siteList = [...sites.values()];
  const bestOf = (i: number, inFree: boolean) =>
    siteList.filter((x) => x.site === i && (x.part === 'free') === inFree && (!inFree || x.results > 0)).reduce((m, x) => Math.max(m, x.bestStars), inFree ? -1 : 0);
  const every = LEVELS.map((_, i) => i);
  const improvedInFree = every.filter((i) => bestOf(i, true) > bestOf(i, false));
  const threeEverywhereBefore = every.every((i) => bestOf(i, false) === 3);
  const startedFree = siteList.some((x) => x.part === 'free' && x.loads > 0);
  const gate: SessionSummary['gate'] = {
    hintFreeThree: [...new Set(siteList.filter((x) => x.site >= 1 && x.bestStars === 3).map((x) => x.site))].sort((a, b) => a - b),
    theory,
    improvedInFree,
    threeEverywhereBefore,
    startedFree,
    meetsWantingMore: startedFree && (improvedInFree.length > 0 || threeEverywhereBefore),
    confused: (noteCodes['RANDOM?'] ?? 0) > 0 || (noteCodes.LOST ?? 0) > 0 || answers?.random === 'yes' || answers?.lost === 'yes',
    accidental: det.accidentalNotes + (answers?.accidental === 'yes' ? 1 : 0),
    corrections: picks.corrections,
    placements: picks.placed,
  };
  const lastEv = ev.length ? ev[ev.length - 1] : null;
  const lastT = ev.reduce((m, e) => Math.max(m, e.t), 0);
  const part = (m: 'play' | 'free'): PartState => {
    if (began[m] === undefined) return {status: 'not reached', ms: null};
    if (ended[m] !== undefined) return {status: 'done', ms: partTimes[m]};
    return {status: 'unfinished', ms: Math.max(0, lastT - (began[m] as number))};
  };
  picks.medianMs = median(pickMs);
  picks.meanPathPx = pickPath.length ? Math.round(pickPath.reduce((a, b) => a + b, 0) / pickPath.length) : null;
  return {
    session: start?.session ?? ev[0]?.session ?? '',
    code: String(start?.code ?? ''),
    modeOrder: (start?.modeOrder as string[]) ?? [],
    pickVariant: String(start?.pickVariant ?? ''),
    build: String(start?.build ?? ''),
    viewport: start?.viewport,
    complete: ev.some((e) => e.type === 'session_end'),
    events: ev.length,
    sites: [...sites.values()].sort((a, b) => String(a.part).localeCompare(String(b.part)) || a.site - b.site),
    picks,
    removals,
    editOpens,
    partTimes,
    parts: {play: part('play'), free: part('free')},
    lastEvent: lastEv ? {at: String(lastEv.at), t: lastT} : null,
    watchEvents,
    detonation: det,
    ratings,
    free,
    notes,
    sessionNotes: {timed, untimed, tzKnown},
    noteCodes,
    logVersion: typeof start?.logVersion === 'number' ? start.logVersion : null,
    gate,
    frames: frameRecs,
    remote: start?.flow === 'remote' ? {consent: (start.consent as Record<string, unknown>) ?? null, platform: device?.platform ?? null, userAgent: device?.userAgent ?? null, answers} : null,
  };
}

/** Splits events by session id (several sessions may share a file). */
export function bySession(events: readonly Ev[]): Ev[][] {
  const m = new Map<string, Ev[]>();
  for (const e of events) m.set(e.session, [...(m.get(e.session) ?? []), e]);
  return [...m.values()];
}

/** A readable report: one block per session. */
export function report(sessions: readonly SessionSummary[]): string {
  const out: string[] = [];
  const sec = (ms: number) => (ms / 1000).toFixed(0) + 's';
  // Ratings from different versions of the items are never pooled: each line names its version, and a mixed set says so once.
  const versions = [...new Set(sessions.flatMap((s) => Object.values(s.ratings).map((r) => String(r.ratingsVersion ?? 'not logged'))))].sort();
  if (versions.length > 1) out.push(`NOTE: ratings in these sessions come from item versions ${versions.join(', ')}. Compare ratings only within one version; the items differ between versions (version 2 added "satisfying").`, '');
  for (const s of sessions) {
    out.push(`## ${s.code} · ${s.modeOrder.join(' then ')} · ${s.pickVariant} pick · ${s.complete ? 'complete' : 'NOT COMPLETE'} · ${s.events} events · build ${s.build}`);
    out.push('', '| Part | Site | Loads | Retries | Time | Paused | Quits | First | Best | To 3★ | Plan changed / repeated | Lesson | Time / aim edits |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const x of s.sites)
      out.push(`| ${x.part} | ${x.site + 1} ${x.name} | ${x.loads} | ${x.retries} | ${sec(x.ms)} | ${sec(x.pausedMs)} | ${x.quits} | ${x.firstStars ?? '-'} | ${x.bestStars} | ${x.attemptsToThree ?? '-'} | ${x.planChanged} / ${x.planRepeated} | ${x.threeStarUsesLesson === null ? '-' : x.threeStarUsesLesson ? 'yes' : 'no'} | ${x.timeEdits} / ${x.aimEdits} |`);
    const p = s.picks, d = s.detonation;
    out.push('', `Picks: ${p.downs} touches, ${p.placed} charges placed, ${p.removed} removed${p.swapped ? `, ${p.swapped} swapped to a kick` : ''}${p.aimed ? `, ${p.aimed} kicks re-aimed` : ''}${p.unchanged ? `, ${p.unchanged} second drag${p.unchanged === 1 ? '' : 's'} on a kick (no change)` : ''}, ${p.editsOpened} editors opened, ${p.cancels} cancelled, ${p.offTarget} released off a column, ${p.noBudgetOrReinforced} refused, ${p.corrections} corrected within 5 s; median ${p.medianMs ?? '-'} ms, mean path ${p.meanPathPx ?? '-'} px.`);
    const mm = (ms: number) => `${Math.floor(ms / 60_000)}m${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}s`;
    const partText = (name: 'play' | 'free') => {
      const p = s.parts[name];
      if (p.status === 'not reached') return `${name} not reached`;
      return p.status === 'done' ? `${name} ${mm(p.ms!)}` : `${name} UNFINISHED (${mm(p.ms!)} from its start to the last event)`;
    };
    out.push(`Time in each part: ${partText('play')}, ${partText('free')}. Charges removed: ${s.removals.tap} by a second tap, ${s.removals.editor} through the editor, ${s.removals.undo} with Undo${s.removals.restored ? ` (and ${s.removals.restored} put back with Undo)` : ''}. Editors opened: ${s.editOpens.chip} from a chip, ${s.editOpens.hold} by a hold${s.editOpens.unmarked ? `, ${s.editOpens.unmarked} not marked (logs before version 5)` : ''}.`);
    if (s.lastEvent) out.push(`Last event: ${s.lastEvent.at}, ${mm(s.lastEvent.t)} after the first${s.complete ? '' : ' (the log has no session_end)'}.`);
    if (s.watchEvents) out.push(`This log has a watch-only part (log version before 5): its ${s.watchEvents} events are left out.`);
    out.push(`Detonation: ${d.holds} holds, ${d.fired} fired, ${d.earlyReleases} let go early; ${d.accidentalNotes} noted ACCIDENTAL DET.`);
    for (const [mode, r] of Object.entries(s.ratings)) out.push(`Ratings (${mode}, items version ${String(r.ratingsVersion ?? 'not logged')}): ${Object.entries(r.items).map(([k, v]) => `${k} ${v ?? 'skipped'}`).join(', ')}`);
    const fr = s.free;
    if (fr)
      out.push(
        !fr.carriedOn
          ? 'Free play: offered, declined (stopped at the offer).'
          : fr.reason === null
            ? 'Free play: carried on; the log has no end to it (its time is in the line above).'
            : `Free play: carried on for ${mm(fr.ms)}${fr.sites !== null ? `, ${fr.sites} site${fr.sites === 1 ? '' : 's'} replayed (${fr.loads} loads, ${fr.results} results)` : ''}, ended: ${fr.reason ?? 'no end in the log'}.`,
      );
    const nm = (i: number) => String(i + 1).padStart(2, '0');
    if ((s.logVersion ?? 0) >= 7) {
      const g = s.gate;
      const a2 = g.meetsWantingMore
        ? g.threeEverywhereBefore
          ? 'meets it: three stars everywhere before free play, and started a site in it'
          : `meets it: improved ${g.improvedInFree.map(nm).join(', ')} in free play`
        : g.startedFree
          ? 'does not meet it: started a site in free play but improved none'
          : 'does not meet it: started no site in free play';
      out.push(
        `Gate: (a1) three stars on hint-free site ${g.hintFreeThree.map(nm).join(', ') || 'none'}; THEORY notes and written reasons to code: ${g.theory.length ? g.theory.map((x) => `[${x.site === null ? 'site ?' : nm(x.site)}] ${x.text}`).join(' | ') : 'none'}. (a2) ${a2}. (a3) ${g.confused ? 'RANDOM? or LOST noted' : 'no RANDOM? or LOST'}. (b) ${g.accidental} accidental detonation${g.accidental === 1 ? '' : 's'} noted; ${g.corrections} correction${g.corrections === 1 ? '' : 's'} in ${g.placements} placements.`,
      );
    }
    if (s.remote) {
      const r = s.remote, a = r.answers;
      const said = (v: string | null) => (v === null ? 'skipped' : v === 'unsure' ? 'not sure' : v);
      out.push(
        `Remote: consent ${r.consent ? Object.entries(r.consent).map(([k, v]) => `${k} ${v}`).join(', ') : 'not logged'}; ${r.platform ?? 'platform ?'}${r.userAgent ? ` (${(/\(([^)]*)\)/.exec(r.userAgent)?.[1] ?? r.userAgent).slice(0, 80)})` : ''}. ` +
          (a ? `Answers: random ${said(a.random)}, unsure what to do ${said(a.lost)}, charges went off early ${said(a.accidental)}${a.reasons.some((x) => x.site === null && x.text) ? `; learnt: ${a.reasons.filter((x) => x.site === null).map((x) => x.text).join(' ')}` : ''}${a.other ? `; other: ${a.other}` : ''}.` : 'No answers (the questions were not reached).'),
      );
    }
    if (s.frames.length) {
      const w = s.frames.reduce((m, x) => (x.gapP95 > m.gapP95 ? x : m), s.frames[0]);
      out.push(`Frames: ${s.frames.length} collapse${s.frames.length === 1 ? '' : 's'} recorded; the worst p95 gap ${w.gapP95} ms (site ${nm(w.site)}, ${Math.round(w.over20 * 100)}% of gaps over 20 ms, pixel ratio ${w.dpr}).`);
    }
    const sn = s.sessionNotes;
    if (sn.timed.length || sn.untimed.length) {
      out.push(`Session notes (${sn.timed.length} timed${sn.tzKnown ? '' : ', time zone not logged: read as UTC'}, ${sn.untimed.length} for the whole session):`);
      for (const n of sn.timed) out.push(`- ${String(n.time!.h).padStart(2, '0')}:${String(n.time!.m).padStart(2, '0')} ${n.at ? `part ${n.at.part}, ${n.at.mode}, site ${typeof n.at.site === 'number' ? n.at.site + 1 : '-'} (${n.at.type})` : 'before the session began'} · ${n.text}`);
      for (const n of sn.untimed) out.push(`- (whole session) ${n.text}`);
    }
    if (s.notes.length) out.push(`Notes (${Object.entries(s.noteCodes).map(([k, v]) => `${k} ${v}`).join(', ')}):`, ...s.notes.map((n) => `- ${(n.t / 1000).toFixed(0)}s ${n.text}`));
    out.push('');
  }
  // The Stage A gate, pooled over the counted sessions: codes from P08 on log version 7 (ANALYSIS_PLAN.md, 2026-12-17).
  const counted = sessions.filter((s) => (s.logVersion ?? 0) >= 7 && Number(/^P(\d+)$/.exec(s.code)?.[1] ?? 0) >= 8);
  if (counted.length) {
    const N = counted.length, half = N / 2, third = N / 3, fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
    const n = (f: (s: SessionSummary) => boolean) => counted.filter(f).length;
    const a1 = n((s) => s.gate.hintFreeThree.length > 0);
    const a2 = n((s) => s.gate.meetsWantingMore), a2three = n((s) => s.gate.meetsWantingMore && s.gate.threeEverywhereBefore);
    const a3 = n((s) => s.gate.confused);
    const acc = counted.reduce((m, s) => m + s.gate.accidental, 0);
    const corr = counted.reduce((m, s) => m + s.gate.corrections, 0), placed = counted.reduce((m, s) => m + s.gate.placements, 0);
    const rate = placed ? corr / placed : 0;
    out.push(
      `## The Stage A gate: ${N} counted session${N === 1 ? '' : 's'} (codes from P08 on log version 7)`,
      '',
      `For N = ${N}, half is ${fmt(half)} and a third is ${fmt(third)}. Take out by hand any session stopped by a fault in the game or the page; it is replaced.`,
      `- (a1) Three stars on a hint-free site: ${a1} of ${N}. ${a1 < half ? 'Under half even before the reasons are coded: (a) fails.' : `Passes if at least ${Math.ceil(half)} of them also give a correct reason: code the THEORY notes and written reasons above by hand.`}`,
      `- (a2) Carried on in free play and improved a site's stars: ${a2} of ${N}, ${a2three} of them with three stars everywhere before free play. ${a2 >= half ? 'At least half: passes.' : a2 >= third ? 'From a third up to half: one change, then four to six more sessions.' : 'Under a third: (a) fails.'}`,
      `- (a3) A RANDOM? or LOST note, or Yes to random or unsure in the remote app: ${a3} of ${N}. ${a3 >= half ? 'Half or more: (a) fails.' : 'Under half: passes.'}`,
      `- (b) Accidental detonations noted, or Yes to charges going off early in the remote app: ${acc}. Wrong columns (corrections within ${CORRECTION_MS / 1000} s): ${corr} of ${placed} placements${placed ? ` (${(100 * rate).toFixed(1)}%)` : ''}. ${placed < 150 ? 'Fewer than 150 placements: S4 stays open.' : acc === 0 && rate <= 0.02 ? 'Passes.' : 'Fails: fix the controls and measure again.'}`,
      '- (c) Supply is measured on the content spike, not in sessions.',
      '',
    );
  }
  return out.join('\n');
}
