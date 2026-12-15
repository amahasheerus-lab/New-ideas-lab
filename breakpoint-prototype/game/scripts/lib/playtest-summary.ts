/**
 * Turns playtest logs (the JSON Lines the playtest build exports) into one summary
 * per session: the measures named in playtest/ANALYSIS_PLAN.md. No statistics: it
 * counts and lists, and leaves the reading to the people who run the analysis.
 */
import {LEVELS, type LevelDef} from '../../src/sim/levels.ts';
import type {PlanStep} from '../../src/sim/run.ts';
import {SITE_META} from '../../test/lib/sites.ts';
import {WATCH_PLANS} from '../../src/app/playtest/watch-plans.ts';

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
  /** Watch-only parts: different clips seen to their result (a replay counts once), of the clips in the part (16). */
  clipsSeen?: number;
  clipsOf?: number;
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
  picks: {downs: number; placed: number; removed: number; editsOpened: number; cancels: number; offTarget: number; noBudgetOrReinforced: number; corrections: number; medianMs: number | null; meanPathPx: number | null};
  /**
   * Charges taken off, per session: by a second tap on the column (log version 5), through the
   * editor's Remove, and with Undo (taking back a placement). `restored` counts Undo putting a
   * removed charge back (version 5), which is not a removal.
   */
  removals: {tap: number; editor: number; undo: number; restored: number};
  /** How charge editors were opened: from a SEQUENCE chip, by holding a rigged column (both version 5), or not marked (earlier logs, where a tap on a rigged column opened it). */
  editOpens: {chip: number; hold: number; unmarked: number};
  /** Total time in each part, in milliseconds (the log's part_end and free_end). */
  partTimes: {play: number; watch: number; free: number};
  /** Whether each part ended; an unfinished one is timed to the session's last event, so a stopped session never reads as 0 s. */
  parts: {play: PartState; watch: PartState; free: PartState};
  /** The session's last event: its time on the phone's clock (ISO, UTC) and milliseconds since the first event. */
  lastEvent: {at: string; t: number} | null;
  /** Watch-only moves to the next clip, site or the end of the part: by the countdown (auto), by a tap, or not marked (logs before version 3). WATCH AGAIN is not a move. */
  watchMoves: {auto: number; tapped: number; unmarked: number};
  detonation: {holds: number; earlyReleases: number; fired: number; accidentalNotes: number};
  ratings: Record<string, {ratingsVersion: unknown; items: Record<string, number | null>}>;
  free: {first: string | null; msPlay: number; msWatch: number; switches: number; reason: string | null} | null;
  notes: {t: number; text: string}[];
  /** Lines from the end screen's Session notes box: timed lines placed in the log, and untimed ones for the whole session. */
  sessionNotes: {timed: TimedNote[]; untimed: NoteLine[]; tzKnown: boolean};
  noteCodes: Record<string, number>;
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
  const picks = {downs: 0, placed: 0, removed: 0, editsOpened: 0, cancels: 0, offTarget: 0, noBudgetOrReinforced: 0, corrections: 0, medianMs: null as number | null, meanPathPx: null as number | null};
  const pickMs: number[] = [], pickPath: number[] = [];
  const removals = {tap: 0, editor: 0, undo: 0, restored: 0};
  const editOpens = {chip: 0, hold: 0, unmarked: 0};
  const watchMoves = {auto: 0, tapped: 0, unmarked: 0};
  const countMove = (auto: unknown) => (auto === true ? watchMoves.auto++ : auto === false ? watchMoves.tapped++ : watchMoves.unmarked++);
  // How far each part got, from the log's own markers.
  const began: Record<string, number | undefined> = {};
  const ended: Record<string, number | undefined> = {};
  // Watch-only clips seen to their result in the watch part, each counted once (WATCH AGAIN replays the same clip).
  const watchClipsSeen = new Set<string>();
  let watchClipKey: string | null = null;
  const partTimes = {play: 0, watch: 0, free: 0};
  const det = {holds: 0, earlyReleases: 0, fired: 0, accidentalNotes: 0};
  const ratings: SessionSummary['ratings'] = {};
  let free = null as SessionSummary['free'];
  const notes: {t: number; text: string}[] = [];
  const noteCodes: Record<string, number> = {};
  const noteLines: NoteLine[] = [];
  let lastPlacedAt = -Infinity;
  let lastDetPlan: PlanStep[] | null = null;

  for (const e of ev) {
    const site = typeof e.site === 'number' ? e.site : 0;
    switch (e.type) {
      case 'site_load': {
        if (e.mode === 'watch' && (e.cause === 'next' || e.cause === 'next_clip')) countMove(e.auto);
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
        if (e.mode === 'watch' && e.part !== 'free' && watchClipKey !== null) watchClipsSeen.add(watchClipKey);
        watchClipKey = null;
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
        // Logs before version 2 have one clip per site and no `clip` field.
        watchClipKey = e.mode === 'watch' ? `${site}:${String(e.clip ?? e.planId ?? 0)}` : null;
        const key = `${e.part}|${e.mode}|${site}`;
        const k = planKey(e.plan);
        const prev = lastPlan.get(key);
        const s = get(e, site);
        if (e.mode === 'play' && prev !== undefined) k === prev ? s.planRepeated++ : s.planChanged++;
        lastPlan.set(key, k);
        lastDetPlan = ((e.plan as {floor: number; ci: number; tool: PlanStep[2]; at: number | null; aim: number | null}[]) ?? []).map((p) => [p.floor, p.ci, p.tool, p.at, p.aim] as PlanStep);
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
        break;
      case 'pick_up':
        pickMs.push(e.ms as number);
        pickPath.push(e.path as number);
        if (e.outcome === 'placed') {
          picks.placed++;
          lastPlacedAt = e.t;
        } else if (e.outcome === 'removed') picks.removed++;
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
        if (e.mode === 'play' || e.mode === 'watch') began[e.mode] ??= e.t;
        break;
      case 'part_begin':
        if (e.mode === 'play' || e.mode === 'watch') began[e.mode] = e.t;
        break;
      case 'part_end':
        if (e.mode === 'play' || e.mode === 'watch') {
          partTimes[e.mode] += (e.ms as number) ?? 0;
          ended[e.mode] = e.t;
          if (e.mode === 'watch' && e.reason === 'complete') countMove(e.auto);
        }
        break;
      case 'free_start':
        began.free = e.t;
        free = {first: e.first as string, msPlay: 0, msWatch: 0, switches: 0, reason: null};
        break;
      case 'det_down':
        det.holds++;
        break;
      case 'det_end':
        if (e.why === 'fired') det.fired++;
        else det.earlyReleases++;
        break;
      case 'rating':
        ratings[String(e.mode)] = {ratingsVersion: e.ratingsVersion, items: e.items as Record<string, number | null>};
        break;
      case 'free_end':
        partTimes.free += (e.totalMs as number) ?? 0;
        ended.free = e.t;
        free = {first: free?.first ?? null, msPlay: e.msPlay as number, msWatch: e.msWatch as number, switches: e.switches as number, reason: e.reason as string};
        break;
      case 'note': {
        const text = String(e.text);
        notes.push({t: e.t, text});
        const code = noteCode(text);
        noteCodes[code] = (noteCodes[code] ?? 0) + 1;
        if (/ACCIDENTAL DET/i.test(text)) det.accidentalNotes++;
        break;
      }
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
  const lastEv = ev.length ? ev[ev.length - 1] : null;
  const lastT = ev.reduce((m, e) => Math.max(m, e.t), 0);
  const clipsOf = WATCH_PLANS.reduce((n, l) => n + l.length, 0);
  const part = (m: 'play' | 'watch' | 'free'): PartState => {
    const extra = m === 'watch' ? {clipsSeen: watchClipsSeen.size, clipsOf} : {};
    if (began[m] === undefined) return {status: 'not reached', ms: null};
    if (ended[m] !== undefined) return {status: 'done', ms: partTimes[m], ...extra};
    return {status: 'unfinished', ms: Math.max(0, lastT - (began[m] as number)), ...extra};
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
    parts: {play: part('play'), watch: part('watch'), free: part('free')},
    lastEvent: lastEv ? {at: String(lastEv.at), t: lastT} : null,
    watchMoves,
    detonation: det,
    ratings,
    free,
    notes,
    sessionNotes: {timed, untimed, tzKnown},
    noteCodes,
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
    out.push('', '| Part | Mode | Site | Loads | Retries | Time | Paused | Quits | First | Best | To 3★ | Plan changed / repeated | Lesson | Time / aim edits |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const x of s.sites)
      out.push(`| ${x.part} | ${x.mode} | ${x.site + 1} ${x.name} | ${x.loads} | ${x.retries} | ${sec(x.ms)} | ${sec(x.pausedMs)} | ${x.quits} | ${x.firstStars ?? '-'} | ${x.bestStars} | ${x.attemptsToThree ?? '-'} | ${x.planChanged} / ${x.planRepeated} | ${x.threeStarUsesLesson === null ? '-' : x.threeStarUsesLesson ? 'yes' : 'no'} | ${x.timeEdits} / ${x.aimEdits} |`);
    const p = s.picks, d = s.detonation;
    out.push('', `Picks: ${p.downs} touches, ${p.placed} charges placed, ${p.removed} removed, ${p.editsOpened} editors opened, ${p.cancels} cancelled, ${p.offTarget} released off a column, ${p.noBudgetOrReinforced} refused, ${p.corrections} corrected within 5 s; median ${p.medianMs ?? '-'} ms, mean path ${p.meanPathPx ?? '-'} px.`);
    const mm = (ms: number) => `${Math.floor(ms / 60_000)}m${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}s`;
    const partText = (name: 'play' | 'watch' | 'free') => {
      const p = s.parts[name];
      if (p.status === 'not reached') return `${name} not reached`;
      const clips = p.clipsOf ? `, ${p.clipsSeen} of ${p.clipsOf} clips seen` : '';
      return p.status === 'done' ? `${name} ${mm(p.ms!)}${clips}` : `${name} UNFINISHED (${mm(p.ms!)} from its start to the last event${clips})`;
    };
    out.push(`Time in each part: ${partText('play')}, ${partText('watch')}, ${partText('free')}. Charges removed: ${s.removals.tap} by a second tap, ${s.removals.editor} through the editor, ${s.removals.undo} with Undo${s.removals.restored ? ` (and ${s.removals.restored} put back with Undo)` : ''}. Editors opened: ${s.editOpens.chip} from a chip, ${s.editOpens.hold} by a hold${s.editOpens.unmarked ? `, ${s.editOpens.unmarked} not marked (logs before version 5)` : ''}.`);
    if (s.lastEvent) out.push(`Last event: ${s.lastEvent.at}, ${mm(s.lastEvent.t)} after the first${s.complete ? '' : ' (the log has no session_end)'}.`);
    const wm = s.watchMoves;
    out.push(`Watch-only moves on: ${wm.auto} by the countdown, ${wm.tapped} by a tap${wm.unmarked ? `, ${wm.unmarked} not marked (logs before version 3)` : ''}.`);
    out.push(`Detonation: ${d.holds} holds, ${d.fired} fired, ${d.earlyReleases} let go early; ${d.accidentalNotes} noted ACCIDENTAL DET.`);
    for (const [mode, r] of Object.entries(s.ratings)) out.push(`Ratings (${mode}, items version ${String(r.ratingsVersion ?? 'not logged')}): ${Object.entries(r.items).map(([k, v]) => `${k} ${v ?? 'skipped'}`).join(', ')}`);
    if (s.free) out.push(`Free choice: first ${s.free.first}, play ${sec(s.free.msPlay)}, watch ${sec(s.free.msWatch)}, ${s.free.switches} swap(s), ended: ${s.free.reason}.`);
    const sn = s.sessionNotes;
    if (sn.timed.length || sn.untimed.length) {
      out.push(`Session notes (${sn.timed.length} timed${sn.tzKnown ? '' : ', time zone not logged: read as UTC'}, ${sn.untimed.length} for the whole session):`);
      for (const n of sn.timed) out.push(`- ${String(n.time!.h).padStart(2, '0')}:${String(n.time!.m).padStart(2, '0')} ${n.at ? `part ${n.at.part}, ${n.at.mode}, site ${typeof n.at.site === 'number' ? n.at.site + 1 : '-'} (${n.at.type})` : 'before the session began'} · ${n.text}`);
      for (const n of sn.untimed) out.push(`- (whole session) ${n.text}`);
    }
    if (s.notes.length) out.push(`Notes (${Object.entries(s.noteCodes).map(([k, v]) => `${k} ${v}`).join(', ')}):`, ...s.notes.map((n) => `- ${(n.t / 1000).toFixed(0)}s ${n.text}`));
    out.push('');
  }
  return out.join('\n');
}
