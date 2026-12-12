/**
 * Item 9, the parts that need no browser: the watch-only plans give the results
 * they are listed with, the log round-trips through its export, the direct
 * picker picks the nearest column, and the rating items say who confirmed them.
 */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {LEVELS} from '../src/sim/levels.ts';
import {runPlan, type PlanStep} from '../src/sim/run.ts';
import {DirectPicker, type ColumnPoint} from '../src/app/pick.ts';
import {WATCH_PLANS} from '../src/app/playtest/watch-plans.ts';
import {CODE_PATTERN, LOG_VERSION} from '../src/app/playtest/config.ts';
import {LocalSink, parseJsonl, Recorder, toJsonl, type KeyValueStore, type Sink, type TeleEvent} from '../src/app/playtest/telemetry.ts';
import {itemsFor, RATING_ITEMS, RATINGS_VERSION, SCALE} from '../src/app/playtest/ratings.config.ts';
import {parsePlanId, planId} from './lib/plans.ts';
import {GAME_DIR} from '../scripts/lib/chromium.ts';

const stub = (): KeyValueStore & {data: Map<string, string>; failWrites: boolean} => {
  const data = new Map<string, string>();
  const s = {
    data,
    failWrites: false,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) {
      if (s.failWrites) throw new Error('quota');
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  };
  return s;
};

describe('watch-only plans', () => {
  it('has the same number of plans on every site, with distinct ids', () => {
    expect(WATCH_PLANS.length).toBe(LEVELS.length);
    for (const list of WATCH_PLANS) {
      expect(list.length).toBe(4);
      expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    }
  });

  it('give, on the simulation, the result each is listed with (stars, standing or not, neighbour hit)', () => {
    LEVELS.forEach((L, i) =>
      WATCH_PLANS[i].forEach((wp) => {
        const plan = wp.steps.map((s) => [s.floor, s.ci, s.tool, s.at ?? null, s.aim ?? null] as PlanStep);
        const {result: r} = runPlan(i, plan);
        expect({site: L.name, plan: wp.id, stars: r.stars, cleared: r.ok, hit: r.neighborHit}).toEqual({site: L.name, plan: wp.id, ...wp.expect});
      }),
    );
  });

  it('are the plans their ids say', () => {
    LEVELS.forEach((L, i) =>
      WATCH_PLANS[i].forEach((wp) => {
        const steps = wp.steps.map((s) => [s.floor, s.ci, s.tool, s.at ?? null, s.aim ?? null] as PlanStep);
        // ids drop an explicit null timing/aim, so compare through the id of the parsed plan
        expect(planId(steps, L)).toBe(planId(parsePlanId(wp.id, L), L));
      }),
    );
  });

  it('show each participant a mix: the watch-only part has wins and misses, and a neighbour hit', () => {
    const first = WATCH_PLANS.map((l) => l[0].expect);
    expect(first.filter((e) => e.stars === 3).length).toBe(2);
    expect(first.filter((e) => !e.cleared).length).toBe(1);
    expect(first.filter((e) => e.hit).length).toBe(1);
  });
});

describe('event log', () => {
  const sample = (rec: Recorder) => {
    rec.emit('session_start', {code: 'P01', viewport: {w: 390, h: 844, dpr: 1}});
    rec.context = {part: 1, mode: 'play', site: 0};
    rec.emit('pick_down', {x: 10.5, y: 20, target: {floor: 0, ci: 2}});
    rec.emit('note', {text: 'said "it is odd"\nthen laughed, é ✓'});
  };

  it('round-trips through JSON Lines, in order, with sequence numbers and a shared session id', () => {
    const local = new LocalSink('P01-x', stub());
    const rec = new Recorder('P01-x', [local]);
    sample(rec);
    const text = local.export();
    const back = parseJsonl(text);
    expect(back).toEqual(local.events);
    expect(toJsonl(back)).toBe(text);
    expect(back.map((e) => e.seq)).toEqual([0, 1, 2]);
    expect(new Set(back.map((e) => e.session))).toEqual(new Set(['P01-x']));
    expect(back[1]).toMatchObject({type: 'pick_down', part: 1, mode: 'play', site: 0, x: 10.5});
    expect(back[2].text).toBe('said "it is odd"\nthen laughed, é ✓');
    expect(back.every((e, i) => i === 0 || e.t >= back[i - 1].t)).toBe(true);
  });

  it('is kept in storage, listed, exported for all sessions and cleared', () => {
    const store = stub();
    for (const id of ['A-1', 'B-2']) {
      const local = new LocalSink(id, store);
      const rec = new Recorder(id, [local]);
      sample(rec);
      local.flush();
    }
    expect(LocalSink.storedSessions(store)).toEqual(['A-1', 'B-2']);
    const all = parseJsonl(LocalSink.exportAllStored(store));
    expect(all.length).toBe(6);
    expect(all.filter((e) => e.type === 'session_start').map((e) => e.session)).toEqual(['A-1', 'B-2']);
    // flushing again does not list a session twice
    new LocalSink('A-1', store).flush();
    expect(LocalSink.storedSessions(store)).toEqual(['A-1', 'B-2']);
    LocalSink.clearStored(store);
    expect(LocalSink.storedSessions(store)).toEqual([]);
    expect(store.data.size).toBe(0);
  });

  it('keeps the data in memory when storage refuses a write, and says so', () => {
    const store = stub();
    store.failWrites = true;
    const local = new LocalSink('C-3', store);
    const rec = new Recorder('C-3', [local]);
    sample(rec);
    local.flush();
    expect(local.persisted).toBe(false);
    expect(parseJsonl(local.export()).length).toBe(3);
  });

  it('works without storage at all', () => {
    const local = new LocalSink('D-4', null);
    new Recorder('D-4', [local]).emit('x');
    expect(() => local.flush()).not.toThrow();
    expect(parseJsonl(local.export()).length).toBe(1);
  });

  it('lets any number of sinks listen, and a failing sink does not stop the others', () => {
    const got: TeleEvent[] = [];
    const bad: Sink = {name: 'bad', write: () => {throw new Error('down');}, flush: () => {throw new Error('down');}};
    const good: Sink = {name: 'good', write: (e) => void got.push(e), flush: () => {}};
    const rec = new Recorder('E-5', [bad, good]);
    rec.emit('a');
    rec.emit('b');
    rec.flush();
    expect(got.map((e) => e.type)).toEqual(['a', 'b']);
  });

  it('rejects a damaged line with its number', () => {
    expect(() => parseJsonl('{"a":1}\nnot json\n')).toThrow(/line 2/);
  });
});

describe('direct picker', () => {
  const cols: ColumnPoint[] = [];
  for (let f = 0; f < 4; f++) for (let c = 0; c < 3; c++) cols.push({floor: f, ci: c, x: 100 + c * 44, y: 400 - f * 30});
  const at = (f: number, c: number) => cols.find((p) => p.floor === f && p.ci === c)!;

  it('picks the column nearest the finger, and follows it with no sliding step', () => {
    const p = new DirectPicker(() => cols);
    const a = at(1, 1);
    expect(p.down(a.x + 6, a.y - 5)).toEqual({floor: 1, ci: 1});
    // a 30 px move up reaches the next floor, which a slide (44 px steps) would not
    const b = at(2, 1);
    expect(p.move(b.x, b.y)).toEqual({floor: 2, ci: 1});
    expect(p.move(at(0, 2).x, at(0, 2).y)).toEqual({floor: 0, ci: 2});
  });

  it('picks nothing far from every column, and recovers when the finger comes back', () => {
    const p = new DirectPicker(() => cols);
    expect(p.down(500, 100)).toBeNull();
    expect(p.anchor).toBeNull();
    expect(p.move(at(3, 0).x, at(3, 0).y)).toEqual({floor: 3, ci: 0});
    expect(p.anchor).not.toBeNull();
    expect(p.move(500, 100)).toBeNull();
  });
});

describe('rating items', () => {
  const src = readFileSync(path.join(GAME_DIR, 'src/app/playtest/ratings.config.ts'), 'utf8');
  it('say who confirmed them and when, and carry a version that is written to every log', () => {
    expect(src).toMatch(/Confirmed by Claude on 2026-12-12 under the owner's delegation/);
    expect(src).not.toMatch(/TO BE CONFIRMED/);
    expect(RATINGS_VERSION).toBe('1');
  });
  it('make no claim to be a published scale', () => {
    expect(src).not.toMatch(/\bIMI\b|Intrinsic Motivation Inventory/);
    expect(src).toMatch(/not\s+(\*\s+)?taken from any published/);
  });
  it('ask every part the shared items and only the full game the planning items', () => {
    expect(new Set(RATING_ITEMS.map((i) => i.id)).size).toBe(RATING_ITEMS.length);
    const play = itemsFor('play').map((i) => i.id), watch = itemsFor('watch').map((i) => i.id);
    expect(watch.every((id) => play.includes(id))).toBe(true);
    expect(play.length).toBeGreaterThan(watch.length);
    expect(SCALE.max - SCALE.min).toBeGreaterThan(1);
  });
});

describe('note codes in the summary', () => {
  it('reads the leading code of a facilitator note', async () => {
    const {summarise} = await import('../scripts/lib/playtest-summary.ts');
    const notes = ['ACCIDENTAL DET after the second charge', 'RANDOM? "it is just luck"', 'THEORY: it falls where I cut', 'SAME', 'TALK: liked the blast', 'no code here'];
    const ev = notes.map((text, i) => ({type: 'note', t: i, seq: i + 1, session: 'x', text}));
    const s = summarise([{type: 'session_start', t: 0, seq: 0, session: 'x', code: 'P99'}, ...ev]);
    expect(s.noteCodes).toEqual({'ACCIDENTAL DET': 1, 'RANDOM?': 1, THEORY: 1, SAME: 1, TALK: 1, OTHER: 1});
    expect(s.detonation.accidentalNotes).toBe(1);
  });
});

describe('session notes: lines of the form [hh:mm] CODE[:] text', () => {
  it('reads a time, a code and the text, with or without brackets and colon', async () => {
    const {parseNoteLine} = await import('../scripts/lib/playtest-summary.ts');
    expect(parseNoteLine('10:42 THEORY: the left side went first so it fell left')).toEqual({time: {h: 10, m: 42}, code: 'THEORY', text: 'THEORY: the left side went first so it fell left'});
    expect(parseNoteLine('[9:05] SAME')).toEqual({time: {h: 9, m: 5}, code: 'SAME', text: 'SAME'});
    expect(parseNoteLine('[10:42]ACCIDENTAL DET after the second charge')?.code).toBe('ACCIDENTAL DET');
    expect(parseNoteLine('10:50 RANDOM? "it is just luck"')?.code).toBe('RANDOM?');
    expect(parseNoteLine('10:51 she laughed at the bakery')).toMatchObject({time: {h: 10, m: 51}, code: 'OTHER'});
    expect(parseNoteLine('TALK: liked the blast')).toEqual({time: null, code: 'TALK', text: 'TALK: liked the blast'});
    expect(parseNoteLine('25:99 not a time')).toMatchObject({time: null, code: 'OTHER'});
    expect(parseNoteLine('   ')).toBeNull();
  });

  it('puts a timed line in the part and site active at that minute, using the phone\'s offset from UTC', async () => {
    const {attributeNotes, parseNoteLine, summarise} = await import('../scripts/lib/playtest-summary.ts');
    // a phone at UTC+1: getTimezoneOffset() is -60, so local 10:40 is 09:40Z
    const mk = (seq: number, at: string, type: string, ctx: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at, ...ctx, ...more});
    const ev = [
      mk(0, '2026-12-12T09:40:00.000Z', 'session_start', {}, {code: 'P09', tzOffset: -60}),
      mk(1, '2026-12-12T09:41:30.000Z', 'site_load', {part: 1, mode: 'play', site: 0}),
      mk(2, '2026-12-12T09:44:10.000Z', 'site_load', {part: 1, mode: 'play', site: 1}),
      mk(3, '2026-12-12T09:52:00.000Z', 'site_load', {part: 2, mode: 'watch', site: 0}),
      mk(4, '2026-12-12T09:58:00.000Z', 'session_end', {part: 2, mode: 'watch', site: 3}),
    ];
    const lines = ['10:42 THEORY: x', '10:44 SAME', '[10:53] DELIGHT: wow', '10:10 early', '00:05 after midnight'].map((l) => parseNoteLine(l)!);
    const out = attributeNotes(lines, ev, -60, ev[0].at);
    expect(out.map((n) => n.at && [n.at.part, n.at.mode, n.at.site])).toEqual([
      [1, 'play', 0], // 09:42Z: the last event up to 09:42:59 is the load at 09:41:30
      [1, 'play', 1], // 09:44Z: the load at 09:44:10 is within that minute
      [2, 'watch', 0],
      null, // 09:10Z, half an hour before the first event
      [2, 'watch', 3], // after midnight: the next day, so after every event
    ]);
    // inside a summary, with an untimed line
    const withNotes = [...ev, mk(5, '2026-12-12T09:59:00.000Z', 'notes', {}, {text: '10:42 THEORY: x\nTALK: liked it\n\n10:44 SAME'})];
    const s = summarise(withNotes);
    expect(s.sessionNotes.timed.map((n) => n.code)).toEqual(['THEORY', 'SAME']);
    expect(s.sessionNotes.untimed.map((n) => n.code)).toEqual(['TALK']);
    expect(s.noteCodes).toEqual({THEORY: 1, SAME: 1, TALK: 1});
    // a log with no offset (an older one) is read as UTC and says so
    expect(summarise(withNotes.map((e) => (e.type === 'session_start' ? {...e, tzOffset: undefined} : e))).sessionNotes.tzKnown).toBe(false);
  });
});

describe('participant codes', () => {
  it('accept one or two letters, two or three digits and an optional letter, in either case', () => {
    for (const ok of ['P05', 'T01', 'P03B', 'p05', 'p03b', 'AB123', 'ab123c', 'P12', 'Q999']) expect(CODE_PATTERN.test(ok), ok).toBe(true);
  });
  it('refuse names, initials, hyphens, spaces and anything too short or long', () => {
    for (const bad of ['', 'Anna', 'Mia', 'Ann Smith', 'AS', 'P5', 'P1234', 'P05BB', 'P-05', 'P 05', 'ABC12', '12', '05P', 'P05!', 'P0 5']) expect(CODE_PATTERN.test(bad), bad).toBe(false);
  });
  it('are a short code, not text: at most 6 characters', () => {
    expect(['AB123C', 'P05', 'T01'].every((c) => c.length <= 6 && CODE_PATTERN.test(c))).toBe(true);
    expect(CODE_PATTERN.test('AB1234C')).toBe(false);
  });
});

describe('log version', () => {
  it('is 2 after the pilots, which wrote version 1; the summary reads both', async () => {
    expect(LOG_VERSION).toBe(2);
    const {summarise} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-12T10:00:00.000Z', ...more});
    expect(summarise([mk(0, 'session_start', {code: 'T01'})]).code).toBe('T01');
  });
});

describe('time in each part and how charges are removed', () => {
  it('adds up the parts and counts editor removals and Undo use per session', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-12T10:00:00.000Z', ...more});
    const ev = [
      mk(0, 'session_start', {code: 'T01'}),
      mk(1, 'pick_up', {outcome: 'placed', ms: 100, path: 0}),
      mk(2, 'charge_remove', {via: 'editor'}),
      mk(3, 'pick_up', {outcome: 'placed', ms: 100, path: 0}),
      mk(4, 'charge_remove', {via: 'editor'}),
      mk(5, 'undo'),
      mk(6, 'part_end', {mode: 'play', ms: 333_000}),
      mk(7, 'part_end', {mode: 'watch', ms: 178_500}),
      mk(8, 'free_end', {reason: 'timeout', totalMs: 221_000, msPlay: 100_000, msWatch: 121_000, switches: 1}),
    ];
    const s = summarise(ev);
    expect(s.removals).toEqual({editor: 2, undo: 1});
    expect(s.partTimes).toEqual({play: 333_000, watch: 178_500, free: 221_000});
    expect(report([s])).toMatch(/Time in each part: play 5m33s, watch 2m59s, free 3m41s\. Charges removed: 2 through the editor, 1 with Undo\./);
  });
});
