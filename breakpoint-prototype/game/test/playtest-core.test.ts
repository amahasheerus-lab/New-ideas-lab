/**
 * Item 9, the parts that need no browser: the watch-only plans give the results
 * they are listed with, the log round-trips through its export, the direct
 * picker picks the nearest column, and the rating items say who confirmed them.
 */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {COUNT_BUILD_SITES, LEVELS} from '../src/sim/levels.ts';
import {runPlan, type PlanStep} from '../src/sim/run.ts';
import {DirectPicker, type ColumnPoint} from '../src/app/pick.ts';
import {WATCH_PLANS} from '../src/app/playtest/watch-plans.ts';
import {CODE_PATTERN, DESIGN, LOG_VERSION, PICK, WATCH_AUTO_NEXT_MS} from '../src/app/playtest/config.ts';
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
    // the playtest plays the count build's four sites, whatever the game has (PLAN.md item 18)
    expect(WATCH_PLANS.length).toBe(COUNT_BUILD_SITES);
    for (const list of WATCH_PLANS) {
      expect(list.length).toBe(4);
      expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    }
  });

  it('give, on the simulation, the result each is listed with (stars, standing or not, neighbour hit)', () => {
    LEVELS.slice(0, COUNT_BUILD_SITES).forEach((L, i) =>
      WATCH_PLANS[i].forEach((wp) => {
        const plan = wp.steps.map((s) => [s.floor, s.ci, s.tool, s.at ?? null, s.aim ?? null] as PlanStep);
        const {result: r} = runPlan(i, plan);
        expect({site: L.name, plan: wp.id, stars: r.stars, cleared: r.ok, hit: r.neighborHit}).toEqual({site: L.name, plan: wp.id, ...wp.expect});
      }),
    );
  });

  it('are the plans their ids say', () => {
    LEVELS.slice(0, COUNT_BUILD_SITES).forEach((L, i) =>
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

  it('keeps its own time, sequence number and type when an event has a field of the same name', () => {
    const got: TeleEvent[] = [];
    const rec = new Recorder('F-6', [{name: 'mem', write: (e) => void got.push(e), flush: () => {}}]);
    rec.context = {part: 1, mode: 'play', site: 0};
    rec.emit('edit_open', {at: 0, seq: 99, t: -1, type: 'other', session: 'X', v: 0, step: 2});
    const [e] = got;
    expect(typeof e.at).toBe('string');
    expect(Number.isNaN(Date.parse(String(e.at)))).toBe(false);
    expect(e).toMatchObject({seq: 0, type: 'edit_open', session: 'F-6', step: 2, part: 1});
    expect(e.t).toBeGreaterThanOrEqual(0);
    expect(Object.keys(e).slice(0, 6)).toEqual(['v', 'session', 'seq', 't', 'at', 'type']);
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
    expect(src).toMatch(/Confirmed by Claude on 2026-12-14 under the owner's delegation, after the first sessions/);
    expect(src).not.toMatch(/TO BE CONFIRMED/);
    expect(RATINGS_VERSION).toBe('2');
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
    // watching asks 5 items, playing 7; "satisfying" comes right after "enjoy", with the same words in both
    expect(watch).toEqual(['enjoy', 'satisfying', 'more', 'curious', 'why']);
    expect(play).toEqual(['enjoy', 'satisfying', 'more', 'curious', 'why', 'control', 'touch']);
    const sat = RATING_ITEMS.find((i) => i.id === 'satisfying')!;
    expect(sat.text).toEqual({play: 'Watching the buildings fall was satisfying.', watch: 'Watching the buildings fall was satisfying.'});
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
  it('is 6 from the owner\'s design (pilots wrote 1, then 2, 3, 4 and 5); the summary reads all', async () => {
    expect(LOG_VERSION).toBe(7);
    const {summarise} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-12T10:00:00.000Z', ...more});
    expect(summarise([mk(0, 'session_start', {code: 'T01'})]).code).toBe('T01');
  });

  it('version 6: the title\'s holds are not detonations, a touch off the building is off target, a swap to a kick is a placement and not a removal', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const at = (t: number) => new Date(Date.UTC(2026, 11, 15, 10, 0, 0) + t).toISOString();
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: at(seq * 1000), part: 1, mode: 'play', site: 2, ...more});
    const s = summarise([
      mk(0, 'session_start', {code: 'P06', logVersion: 6, pickVariant: 'design', design: 'let-the-sun-in 1797371882-65e8', part: undefined, mode: undefined, site: undefined}),
      mk(1, 'title_load', {cause: 'intro'}),
      mk(2, 'det_down', {screen: 'title', charges: 0}),
      mk(3, 'det_end', {screen: 'title', why: 'fired', heldMs: 800, fill: 1}),
      mk(4, 'title_fire'),
      mk(5, 'site_load', {site: 2, cause: 'part_start', hint: true}),
      mk(6, 'pick_down', {target: null, would: null}),
      mk(7, 'pick_down', {target: {floor: 1, ci: 1}, would: 'place'}),
      mk(8, 'pick_up', {target: {floor: 1, ci: 1}, outcome: 'placed', tool: 'charge', ms: 90, path: 0}),
      mk(9, 'pick_down', {target: {floor: 1, ci: 1}, would: 'remove'}),
      mk(10, 'charge_remove', {floor: 1, ci: 1, tool: 'charge', via: 'drag', refund: 500}),
      mk(11, 'pick_up', {target: {floor: 1, ci: 1}, outcome: 'swapped', tool: 'kick', aim: 0, ms: 400, path: 60}),
      mk(12, 'pick_down', {target: {floor: 1, ci: 1}, would: 'remove'}),
      mk(13, 'aim_edit', {floor: 1, ci: 1, from: 0, to: 1, via: 'drag'}),
      mk(14, 'pick_up', {target: {floor: 1, ci: 1}, outcome: 'aimed', tool: 'kick', aim: 1, ms: 380, path: 50}),
      mk(15, 'det_down', {screen: 'plan', charges: 1}),
      mk(16, 'det_end', {screen: 'plan', why: 'released', heldMs: 400, fill: 0.4}),
      mk(17, 'det_down', {screen: 'plan', charges: 1}),
      mk(18, 'det_end', {screen: 'plan', why: 'fired', heldMs: 1100, fill: 1}),
      mk(19, 'detonate', {how: 'hold', charges: 1, plan: [{floor: 1, ci: 1, tool: 'kick', aim: 1}], budgetLeft: 1600}),
      mk(20, 'result', {stars: 3, zone: 1, standing: 0, cleared: true, hit: false, spared: 0, score: 9000, charges: 1, par: 1, simT: 4}),
    ]);
    expect(s.pickVariant).toBe('design');
    expect(s.detonation).toMatchObject({holds: 2, fired: 1, earlyReleases: 1});
    expect(s.picks).toMatchObject({downs: 4, offTarget: 1, placed: 2, swapped: 1, aimed: 1, removed: 0, corrections: 0});
    expect(s.removals).toMatchObject({tap: 0, editor: 0, undo: 0});
    expect(s.sites.find((x) => x.site === 2)).toMatchObject({results: 1, bestStars: 3, aimEdits: 1});
    expect(report([s])).toMatch(/2 charges placed, 0 removed, 1 swapped to a kick, 1 kicks re-aimed/);
  });

  it('version 7: the gate\'s measures per session and over the counted sessions, a kick that keeps its aim, and one frames record per collapse', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const at = (t: number) => new Date(Date.UTC(2026, 11, 18, 10, 0, 0) + t).toISOString();
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: at(seq * 1000), part: 1, mode: 'play', site: 1, ...more});
    const s = summarise([
      mk(0, 'session_start', {code: 'P08', logVersion: 7, tzOffset: 0, part: undefined, mode: undefined, site: undefined}),
      mk(1, 'site_load', {site: 0, cause: 'part_start', hint: true}),
      mk(2, 'result', {site: 0, stars: 3, zone: 1}),
      mk(3, 'site_load', {cause: 'next', hint: false}),
      mk(4, 'pick_down', {target: {floor: 1, ci: 0}, would: 'place'}),
      mk(5, 'pick_up', {target: {floor: 1, ci: 0}, outcome: 'placed', tool: 'charge', aim: null, dragAim: null, ms: 90, path: 0}),
      mk(6, 'pick_down', {target: {floor: 1, ci: 0}, would: 'remove'}),
      mk(7, 'charge_remove', {floor: 1, ci: 0, tool: 'charge', via: 'tap', refund: 500}),
      mk(8, 'pick_up', {target: {floor: 1, ci: 0}, outcome: 'removed', tool: 'charge', aim: null, dragAim: null, ms: 80, path: 0}),
      mk(9, 'result', {stars: 3, zone: 0.95}),
      mk(10, 'frames', {v: 1, look: 'sun', siteName: 'PLINTH BLOCK', charges: 1, audio: true, dprCap: 2, frames: 240, gapP50: 16.7, gapP95: 18.2, gapMax: 40, over20: 0.02, over33: 0.004, workP95: 6, dpr: 3, viewport: {w: 393, h: 739}}),
      mk(11, 'note', {text: 'THEORY: the bottom is steel so I went one up'}),
      mk(12, 'site_load', {site: 3, cause: 'next', hint: false}),
      mk(13, 'pick_up', {site: 3, target: {floor: 1, ci: 1}, outcome: 'unchanged', tool: 'kick', aim: 0, dragAim: 4, ms: 300, path: 60}),
      mk(14, 'result', {site: 3, stars: 1, zone: 0.65}),
      mk(15, 'note', {site: 3, text: 'RANDOM? it went the other way'}),
      mk(16, 'free_start', {part: 'free', site: undefined}),
      mk(17, 'site_load', {part: 'free', site: 3, cause: 'menu'}),
      mk(18, 'result', {part: 'free', site: 3, stars: 3, zone: 0.93}),
      mk(19, 'free_end', {part: 'free', reason: 'done', totalMs: 60_000, sites: 1, loads: 1, results: 1}),
    ]);
    expect(s.logVersion).toBe(7);
    expect(s.picks).toMatchObject({placed: 1, removed: 1, corrections: 1, unchanged: 1, noBudgetOrReinforced: 0});
    expect(s.gate).toMatchObject({hintFreeThree: [1, 3], improvedInFree: [3], threeEverywhereBefore: false, startedFree: true, meetsWantingMore: true, confused: true, accidental: 0, corrections: 1, placements: 1});
    expect(s.gate.theory).toEqual([{site: 1, text: 'THEORY: the bottom is steel so I went one up'}]);
    expect(s.frames).toEqual([{site: 1, frames: 240, gapP50: 16.7, gapP95: 18.2, gapMax: 40, over20: 0.02, over33: 0.004, dpr: 3, viewport: {w: 393, h: 739}}]);
    const text = report([s]);
    expect(text).toMatch(/1 second drag on a kick \(no change\)/);
    expect(text).toContain('Gate: (a1) three stars on hint-free site 02, 04; THEORY notes and written reasons to code: [02] THEORY: the bottom is steel so I went one up. (a2) meets it: improved 04 in free play. (a3) RANDOM? or LOST noted. (b) 0 accidental detonations noted; 1 correction in 1 placements.');
    expect(text).toContain('Frames: 1 collapse recorded; the worst p95 gap 18.2 ms (site 02, 2% of gaps over 20 ms, pixel ratio 3).');
    expect(text).toContain('## The Stage A gate: 1 counted session (codes from P08 on log version 7)');
    expect(text).toContain("- (a2) Carried on in free play and improved a site's stars: 1 of 1, 0 of them with three stars everywhere before free play. At least half: passes.");
    expect(text).toContain('- (a3) A RANDOM? or LOST note, or Yes to random or unsure in the remote app: 1 of 1. Half or more: (a) fails.');
    expect(text).toContain('Fewer than 150 placements: S4 stays open.');
    // the owner's tries (T codes), the check runs before P08 and earlier log versions are not counted
    for (const other of [{...s, code: 'T03'}, {...s, code: 'P07'}, {...s, logVersion: 6}]) expect(report([other])).not.toMatch(/The Stage A gate/);
  });
});

describe('time in each part and how charges are removed', () => {
  it('adds up the parts and counts editor removals and Undo use per session; a version 4 log keeps its watch part out', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-12T10:00:00.000Z', ...more});
    const ev = [
      mk(0, 'session_start', {code: 'T01'}),
      mk(1, 'pick_up', {outcome: 'placed', ms: 100, path: 0}),
      mk(2, 'charge_remove', {via: 'editor'}),
      mk(3, 'pick_up', {outcome: 'placed', ms: 100, path: 0}),
      mk(4, 'charge_remove', {via: 'editor'}),
      mk(5, 'undo'),
      mk(6, 'part_start', {mode: 'play', part: 1}),
      mk(7, 'part_begin', {mode: 'play', part: 1}),
      mk(8, 'part_end', {mode: 'play', part: 1, ms: 333_000, reason: 'facilitator'}),
      mk(9, 'part_start', {mode: 'watch', part: 2}),
      mk(10, 'part_begin', {mode: 'watch', part: 2}),
      mk(11, 'detonate', {mode: 'watch', part: 2, site: 0, clip: 0, how: 'auto', plan: [{floor: 0, ci: 2, tool: 'charge', at: null, aim: null}]}),
      mk(12, 'result', {mode: 'watch', part: 2, site: 0, stars: 3}),
      mk(13, 'part_end', {mode: 'watch', part: 2, ms: 178_500, reason: 'facilitator'}),
      mk(14, 'free_start', {first: 'watch', part: 'free'}),
      mk(15, 'free_end', {reason: 'timeout', totalMs: 221_000, msPlay: 100_000, msWatch: 121_000, switches: 1, part: 'free'}),
    ];
    const s = summarise(ev);
    expect(s.removals).toEqual({tap: 0, editor: 2, undo: 1, restored: 0});
    expect(s.partTimes).toEqual({play: 333_000, free: 221_000});
    expect(s.parts.play).toMatchObject({status: 'done', ms: 333_000});
    expect(s.parts.free).toMatchObject({status: 'done', ms: 221_000});
    expect(s.watchEvents).toBe(5);
    expect(s.sites.every((x) => x.mode !== 'watch')).toBe(true);
    expect(s.free).toEqual({carriedOn: true, ms: 221_000, sites: null, loads: null, results: null, reason: 'timeout'});
    const text = report([s]);
    expect(text).toMatch(/Time in each part: play 5m33s, free 3m41s\. Charges removed: 0 by a second tap, 2 through the editor, 1 with Undo\. Editors opened: 0 from a chip, 0 by a hold\./);
    expect(text).toContain('This log has a watch-only part (log version before 5): its 5 events are left out.');
    expect(text).toContain('Free play: carried on for 3m41s, ended: timeout.');
    expect(text).not.toMatch(/\| Mode \||watch \d/);
  });
});

describe('free play (log version 5)', () => {
  const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-15T10:00:00.000Z', ...more});
  const head = [
    mk(0, 'session_start', {code: 'P06', modeOrder: ['play'], logVersion: 5}),
    mk(1, 'part_start', {mode: 'play', part: 1}),
    mk(2, 'part_begin', {mode: 'play', part: 1}),
    mk(3, 'part_end', {mode: 'play', part: 1, ms: 300_000, reason: 'complete'}),
    mk(4, 'rating', {mode: 'play', part: 1, items: {enjoy: 5}}),
    mk(5, 'free_offer', {mode: 'play', part: 'free', maxMs: 240_000}),
  ];
  it('says how long a player carried on and how many sites they replayed', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const s = summarise([
      ...head,
      mk(6, 'free_start', {mode: 'play', part: 'free', maxMs: 240_000}),
      mk(7, 'site_load', {mode: 'play', part: 'free', site: 1, cause: 'menu'}),
      mk(8, 'result', {mode: 'play', part: 'free', site: 1, stars: 3}),
      mk(9, 'free_end', {mode: 'play', part: 'free', reason: 'done', totalMs: 95_000, sites: 2, loads: 3, results: 2}),
      mk(10, 'session_end', {reason: 'complete'}),
    ]);
    expect(s.free).toEqual({carriedOn: true, ms: 95_000, sites: 2, loads: 3, results: 2, reason: 'done'});
    expect(s.parts.free).toEqual({status: 'done', ms: 95_000});
    expect(report([s])).toContain('Free play: carried on for 1m35s, 2 sites replayed (3 loads, 2 results), ended: done.');
  });
  it('says so when a player stops at the offer', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const s = summarise([...head, mk(6, 'free_end', {mode: 'play', part: 'free', reason: 'declined', totalMs: 0, sites: 0, loads: 0, results: 0}), mk(7, 'session_end', {reason: 'complete'})]);
    expect(s.free).toMatchObject({carriedOn: false, ms: 0, reason: 'declined'});
    expect(report([s])).toContain('Free play: offered, declined (stopped at the offer).');
  });
});

describe('removals by tap, editor and Undo (log version 5)', () => {
  it('counts a second tap, the editor, Undo of a placement and Undo putting a charge back, and how editors opened', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session: 's', at: '2026-12-15T10:00:00.000Z', ...more});
    const ev = [
      mk(0, 'session_start', {code: 'P09', logVersion: 5}),
      mk(1, 'pick_up', {outcome: 'placed', ms: 90, path: 0}),
      mk(2, 'pick_up', {outcome: 'removed', ms: 80, path: 0}),
      mk(3, 'charge_remove', {via: 'tap', refund: 500}),
      mk(4, 'undo', {undid: 'remove', charges: 1}),
      mk(5, 'pick_up', {outcome: 'edit', ms: 520, path: 2, hold: true}),
      mk(6, 'edit_open', {via: 'hold'}),
      mk(7, 'charge_remove', {via: 'editor'}),
      mk(8, 'edit_open', {via: 'chip'}),
      mk(9, 'edit_open', {}),
      mk(10, 'undo', {undid: 'place', charges: 0}),
      mk(11, 'undo', {charges: 0}),
    ];
    const s = summarise(ev);
    expect(s.removals).toEqual({tap: 1, editor: 1, undo: 2, restored: 1});
    expect(s.editOpens).toEqual({chip: 1, hold: 1, unmarked: 1});
    expect(s.picks).toMatchObject({placed: 1, removed: 1, editsOpened: 1, noBudgetOrReinforced: 0});
    expect(report([s])).toMatch(/Charges removed: 1 by a second tap, 1 through the editor, 2 with Undo \(and 1 put back with Undo\)\. Editors opened: 1 from a chip, 1 by a hold, 1 not marked \(logs before version 5\)\./);
    expect(report([s])).toMatch(/Picks: \d+ touches, 1 charges placed, 1 removed, 1 editors opened/);
  });
});

describe('a part that never ended', () => {
  const mk = (seq: number, t: number, type: string, more: Record<string, unknown> = {}) => ({type, t, seq, session: 's', at: new Date(Date.UTC(2026, 11, 14, 10, 0, 0) + t).toISOString(), ...more});

  it('is marked unfinished, timed to the last event, and never printed as 0 s', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    // the full game and its rating, then free play that stops without an end (the page was hidden)
    const ev = [
      mk(0, 0, 'session_start', {code: 'P06', tzOffset: 0}),
      mk(1, 1_000, 'part_start', {mode: 'play', part: 1}),
      mk(2, 2_000, 'part_begin', {mode: 'play', part: 1}),
      mk(3, 300_000, 'part_end', {mode: 'play', part: 1, ms: 298_000, reason: 'complete'}),
      mk(4, 320_000, 'rating', {mode: 'play', part: 1, items: {enjoy: 4}}),
      mk(5, 330_000, 'free_offer', {mode: 'play', part: 'free'}),
      mk(6, 340_000, 'free_start', {mode: 'play', part: 'free'}),
      mk(7, 341_000, 'site_load', {mode: 'play', part: 'free', site: 0, cause: 'free'}),
      mk(8, 395_000, 'visibility', {mode: 'play', part: 'free', site: 0, state: 'hidden'}),
    ];
    const s = summarise(ev);
    expect(s.complete).toBe(false);
    expect(s.parts.play).toMatchObject({status: 'done', ms: 298_000});
    expect(s.parts.free).toEqual({status: 'unfinished', ms: 55_000});
    expect(s.lastEvent).toEqual({at: '2026-12-14T10:06:35.000Z', t: 395_000});
    const text = report([s]);
    expect(text).toContain('free UNFINISHED (0m55s from its start to the last event)');
    expect(text).toContain('Free play: carried on; the log has no end to it (its time is in the line above).');
    expect(text).not.toMatch(/free 0m00s/);
    expect(text).toContain('Last event: 2026-12-14T10:06:35.000Z, 6m35s after the first (the log has no session_end).');
  });
});

describe('the version of the game a session plays', () => {
  it('is the owner\'s design for every code since log version 6: one pick, no table', () => {
    expect(LOG_VERSION).toBe(7);
    expect(DESIGN).toBe('let-the-sun-in 1797371882-65e8');
    expect(PICK).toBe('design');
  });
});

describe('the watch-only countdown', () => {
  it('is 5 seconds, as an assumption written in the config', () => {
    expect(WATCH_AUTO_NEXT_MS).toBe(5000);
  });
});

describe('ratings from different versions of the items', () => {
  it('are shown with their version and never pooled: a mixed set says so', async () => {
    const {summarise, report} = await import('../scripts/lib/playtest-summary.ts');
    const mk = (session: string, version: string, items: Record<string, number | null>) => {
      const e = (seq: number, type: string, more: Record<string, unknown> = {}) => ({type, t: seq * 1000, seq, session, at: '2026-12-14T10:00:00.000Z', ...more});
      return [e(0, 'session_start', {code: session}), e(1, 'rating', {mode: 'play', part: 1, ratingsVersion: version, items})];
    };
    const one = summarise(mk('P02', '1', {enjoy: 4, more: 3}));
    const two = summarise(mk('P05', '2', {enjoy: 5, satisfying: 4, more: 3}));
    expect(report([one])).toContain('Ratings (play, items version 1): enjoy 4, more 3');
    expect(report([one])).not.toContain('NOTE: ratings');
    expect(report([two])).toContain('Ratings (play, items version 2): enjoy 5, satisfying 4, more 3');
    const both = report([one, two]);
    expect(both).toContain('NOTE: ratings in these sessions come from item versions 1, 2. Compare ratings only within one version');
    expect(both).toContain('Ratings (play, items version 1)');
    expect(both).toContain('Ratings (play, items version 2)');
  });
});
