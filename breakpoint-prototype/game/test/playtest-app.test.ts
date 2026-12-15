/**
 * Item 9 in the browser: the playtest build (vite --mode playtest) in headless
 * Chromium at phone size. It checks that the build has no test hook and makes
 * no third-party request, that a scripted session writes the expected events,
 * that the export round-trips, that both pick variants work, and that
 * watch-only plays by itself.
 */
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import {columnPoint, PHONE} from '../scripts/lib/screen.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {WATCH_PLANS} from '../src/app/playtest/watch-plans.ts';
import {itemsFor} from '../src/app/playtest/ratings.config.ts';
import {parseJsonl, toJsonl, type TeleEvent} from '../src/app/playtest/telemetry.ts';
import {bySession, report, summarise, type Ev} from '../scripts/lib/playtest-summary.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe('playtest build in the browser', () => {
  let outDir = '';
  let server: PreviewServer;
  let browser: Any;
  let origin = '';

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'bp-playtest-'));
    await build({root: GAME_DIR, mode: 'playtest', logLevel: 'warn', build: {outDir, emptyOutDir: true}});
    server = await preview({root: GAME_DIR, mode: 'playtest', build: {outDir}, preview: {port: 4210, strictPort: false, host: '127.0.0.1'}});
    origin = new URL(server.resolvedUrls!.local[0]).origin;
    browser = await loadPlaywright().chromium.launch();
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    server?.httpServer.close();
    if (outDir) rmSync(outDir, {recursive: true, force: true});
  });

  interface Opened {
    page: Any;
    requests: string[];
    errors: string[];
  }
  /** Opens a fresh participant (new context, so empty storage). */
  async function open(query = '', timezoneId?: string): Promise<Opened> {
    const ctx = await browser.newContext({...(timezoneId ? {timezoneId} : {}), viewport: PHONE, deviceScaleFactor: 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write']});
    const page = await ctx.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('request', (r: Any) => requests.push(r.url()));
    page.on('pageerror', (e: Error) => errors.push(e.message));
    page.on('console', (m: Any) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(origin + '/' + query, {waitUntil: 'load'});
    return {page, requests, errors};
  }

  async function setup(page: Any, code: string, order: 'play-watch' | 'watch-play', pick: 'slide' | 'direct'): Promise<void> {
    await page.fill('#ptCode', code);
    await page.check(`input[name=order][value=${order}]`);
    await page.check(`input[name=pick][value=${pick}]`);
    await page.click('#ptStart');
  }

  /** The session's events as written to storage (waits out the debounce). */
  async function log(page: Any): Promise<TeleEvent[]> {
    await page.waitForTimeout(1000);
    const text: string = await page.evaluate(() => {
      const ids: string[] = JSON.parse(localStorage.getItem('bp-playtest/index') || '[]');
      return ids.map((id) => localStorage.getItem('bp-playtest/session/' + id) || '').join('');
    });
    return parseJsonl(text);
  }
  const types = (ev: TeleEvent[]) => ev.map((e) => e.type);
  const ofType = (ev: TeleEvent[], t: string) => ev.filter((e) => e.type === t);

  const tapCol = (page: Any, floor: number, ci: number, site = 0) => {
    const p = columnPoint(site, floor, ci);
    return page.mouse.click(p.x, p.y);
  };
  const hold = async (page: Any, sel: string, ms: number) => {
    const b = await page.locator(sel).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  const openFacilitator = (page: Any) => hold(page, '#ptFacBtn', 1500);
  const endPartFromPanel = async (page: Any) => {
    await openFacilitator(page);
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
  };
  const on = (page: Any, sel: string): Promise<boolean> => page.evaluate((s: string) => document.querySelector(s)?.classList.contains('on') ?? false, sel);
  const rate = async (page: Any, mode: 'play' | 'watch', value: number) => {
    await page.waitForSelector('#ptRate.on');
    for (const it of itemsFor(mode)) await page.click(`#ptRate button[data-item=${it.id}][data-v="${value}"]`);
    await page.click('#ptRateGo');
  };

  it('has no test hook and makes no third-party request, even when asked for one', async () => {
    const {page, requests, errors} = await open('?test&cosmeticSeed=1');
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => '__bp' in window)).toBe(false);
    // every request went to the page's own origin (or is an inline data: URL)
    const foreign = requests.filter((u) => !u.startsWith(origin + '/') && !u.startsWith('data:') && !u.startsWith('blob:'));
    expect(foreign).toEqual([]);
    // the fonts came from that origin, and they are loaded
    expect(requests.filter((u) => /\.woff2?$/.test(u)).length).toBeGreaterThan(0);
    expect(await page.evaluate(async () => {
      await document.fonts.ready;
      return ['800 20px "Big Shoulders Display"', '700 14px "IBM Plex Mono"', '600 14px Inter'].map((f) => document.fonts.check(f));
    })).toEqual([true, true, true]);
    // the built files hold neither a hook nor a font host
    const files = (d: string): string[] => readdirSync(d, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of files(outDir).filter((x) => /\.(js|css|html)$/.test(x))) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/__bp|googleapis|gstatic/);
    }
    expect(errors).toEqual([]);
    // the page is configured on screen: nothing started from the query
    expect(await on(page, '#ptSetup')).toBe(true);
    await page.context().close();
  }, 60_000);

  it('accepts only codes like P05, in upper case, and refuses anything that looks like a name', async () => {
    const {page} = await open();
    expect(await page.locator('#ptStart').isDisabled()).toBe(true);
    expect(await page.locator('#ptCodeHelp').innerText()).toBe('A code from your sheet, like P05: letters, then digits. Never a name.');
    for (const bad of ['Ann Smith', 'Anna', 'Mia', 'P5', 'P1234', 'P05BB', 'P-05', '12', 'abc12']) {
      await page.fill('#ptCode', bad);
      expect(await page.locator('#ptStart').isDisabled(), bad).toBe(true);
    }
    for (const good of ['P01', 't01', 'P03B', 'ab123c']) {
      await page.fill('#ptCode', good);
      expect(await page.locator('#ptStart').isDisabled(), good).toBe(false);
    }
    expect(await page.locator('.ptStored').innerText()).toMatch(/^0 sessions stored/);
    // a code typed in lower case is stored in upper case, in the session's id and in its first event
    await page.fill('#ptCode', 'p03b');
    await page.click('#ptStart');
    await page.waitForSelector('#intro.on');
    const ev = await log(page);
    expect(ev[0]).toMatchObject({type: 'session_start', code: 'P03B'});
    expect(ev[0].session).toMatch(/^P03B-/);
    await page.context().close();
  });

  it('writes the expected events for a scripted session, and the export round-trips', async () => {
    const {page, errors} = await open('', 'Europe/Paris');
    await setup(page, 'P01', 'play-watch', 'slide');
    // Part 1, full game: the game's how-to-play card, then Site 01.
    await page.waitForSelector('#intro.on');
    await page.click('#startB');
    expect(await page.locator('#siteName').innerText()).toBe('SIGNAL HOUSE');
    await tapCol(page, 0, 2);
    expect(await page.locator('#budget').innerText()).toBe('$1,900');
    await hold(page, '#det', 800);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    // retry keeps the plan; then a second round with a changed time
    await page.click('#retryB');
    await page.waitForTimeout(400);
    await page.locator('#seqRow .sq').first().click(); // opens the editor from the charge's chip
    await page.click('#eLate');
    await page.click('#eDone');
    await page.click('#t-kick');
    await page.click('#pauseB');
    await page.click('#closeB');
    // a swipe that releases off the building commits nothing
    const away = {x: 20, y: 300};
    await page.mouse.move(away.x, away.y);
    await page.mouse.down();
    await page.mouse.up();
    // end the part from the facilitator's panel (two taps), rate it, and go on to watching
    await openFacilitator(page);
    await page.waitForSelector('#ptFac.on');
    await page.fill('#ptNote', 'LOST: "where do I tap?"');
    await page.click('#ptNoteAdd');
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
    await rate(page, 'play', 4);
    // Part 2, watch-only: a card, then the plan plays by itself.
    await page.waitForSelector('#ptPart.on');
    await page.click('#ptBegin');
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await openFacilitator(page);
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
    await rate(page, 'watch', 2);
    // Free choice: watch first, swap to play, then say finished.
    await page.waitForSelector('#ptFree.on');
    await page.click('#ptFreeWatch');
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.click('#pauseB');
    await page.click('#ptSwap');
    await page.waitForTimeout(300);
    await page.click('#pauseB');
    await page.click('#ptDone');
    await page.waitForSelector('#ptEnd.on');
    // the facilitator's paper notes, each line starting with the local clock time (Paris here), typed into the end screen
    const first = await log(page);
    const pickAt = Date.parse(first.find((e) => e.type === 'pick_up')!.at as string);
    const hhmm = new Date(pickAt).toLocaleTimeString('en-GB', {timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit'});
    await page.fill('#ptSessionNotes', `${hhmm} THEORY: it falls where I cut\n\nno time on this line`);
    await page.click('#ptNotesSave');
    expect(await page.locator('#ptNotesDone').innerText()).toMatch(/^Saved \d+ characters/);
    expect(await page.locator('#ptSessionNotes').inputValue()).toBe('');
    // notes typed but not saved are saved by Copy
    await page.fill('#ptSessionNotes', 'LATE: typed, then Copy');

    const ev = await log(page);
    const t = types(ev);
    // order of the main milestones
    const at = (type: string, from = 0) => t.indexOf(type, from);
    const order = ['session_start', 'part_start', 'part_begin', 'site_load', 'pick_down', 'pick_up', 'det_down', 'det_end', 'detonate', 'result', 'site_load', 'edit_open', 'time_edit', 'edit_close', 'tool_select', 'menu_open', 'menu_close', 'note', 'part_end', 'rating', 'part_start', 'part_begin', 'site_load', 'detonate', 'result', 'part_end', 'rating', 'free_offer', 'free_start', 'site_load', 'result', 'free_switch', 'free_end', 'session_end'];
    let from = 0;
    for (const want of order) {
      const i = at(want, from);
      expect(i, `${want} after position ${from} in ${t.join(' ')}`).toBeGreaterThanOrEqual(0);
      from = i + 1;
    }
    // every event: the same session, sequence numbers from 0 without gaps, a monotonic clock
    expect(ev.map((e) => e.seq)).toEqual(ev.map((_, i) => i));
    expect(new Set(ev.map((e) => e.session)).size).toBe(1);
    expect(ev.every((e, i) => i === 0 || e.t >= ev[i - 1].t)).toBe(true);
    // the session's first event
    expect(ev[0]).toMatchObject({type: 'session_start', code: 'P01', modeOrder: ['play', 'watch'], pickVariant: 'slide', logVersion: 5, versionSource: 'chosen', viewport: {w: PHONE.width, h: PHONE.height}});
    expect(String(ev[0].build)).toMatch(/\S/);
    expect(ev[0].sites).toEqual(LEVELS.map((l) => l.name));
    // the pick gesture: down, up, committed on the column tapped
    expect(ofType(ev, 'pick_down')[0]).toMatchObject({target: {floor: 0, ci: 2}, would: 'add', variant: 'slide', part: 1, mode: 'play', site: 0});
    const up = ofType(ev, 'pick_up')[0];
    expect(up).toMatchObject({target: {floor: 0, ci: 2}, committed: true, outcome: 'placed'});
    // the release away from the building is a pick_up that committed nothing
    const offBuilding = ofType(ev, 'pick_up').find((e) => e.target === null)!;
    expect(offBuilding).toMatchObject({committed: false, outcome: 'none'});
    // the hold: it reached the end and fired
    expect(ofType(ev, 'det_end')[0]).toMatchObject({why: 'fired'});
    expect(ofType(ev, 'det_end')[0].heldMs as number).toBeGreaterThanOrEqual(550);
    expect(ofType(ev, 'detonate')[0]).toMatchObject({how: 'hold', charges: 1, plan: [{floor: 0, ci: 2, tool: 'charge'}]});
    // the result: stars, zone share, standing, hit, score
    const res = ofType(ev, 'result')[0];
    expect(res).toMatchObject({stars: expect.any(Number), zone: expect.any(Number), standing: expect.any(Number), hit: false, score: expect.any(Number), charges: 1, par: 1});
    // a retry is a load with that cause, and the visit counts it
    expect(ofType(ev, 'site_load').map((e) => e.cause).slice(0, 2)).toEqual(['part_start', 'retry']);
    expect(ofType(ev, 'time_edit')[0]).toMatchObject({floor: 0, ci: 2, direction: 'later'});
    // the editor was opened from the charge's chip in the SEQUENCE bar (log version 5)
    expect(ofType(ev, 'edit_open')[0]).toMatchObject({floor: 0, ci: 2, via: 'chip'});
    // the result says how many contacts a neighbour was spared (none here: Signal House has no neighbour)
    expect(res).toMatchObject({spared: 0});
    const leave = ofType(ev, 'site_leave')[0];
    expect(leave).toMatchObject({site: 0, mode: 'play', loads: 2, retries: 1, results: 1, quit: true});
    expect(leave.reason).toBe('facilitator');
    expect(leave.ms as number).toBeGreaterThan(1000);
    // watch-only's round fired itself
    const watchDet = ofType(ev, 'detonate').find((e) => e.mode === 'watch')!;
    expect(watchDet).toMatchObject({how: 'auto', part: 2});
    expect(ofType(ev, 'site_load').find((e) => e.mode === 'watch')).toMatchObject({planId: WATCH_PLANS[0][0].id, cause: 'part_start'});
    // ratings: only the items the part asks, as typed
    const ratings = ofType(ev, 'rating');
    expect(ratings.map((r) => r.mode)).toEqual(['play', 'watch']);
    expect(Object.keys(ratings[0].items as object)).toEqual(itemsFor('play').map((i) => i.id));
    expect(Object.values(ratings[0].items as object).every((v) => v === 4)).toBe(true);
    expect(Object.keys(ratings[1].items as object)).toEqual(itemsFor('watch').map((i) => i.id));
    expect(ratings[0].ratingsVersion).toBe('2');
    // free choice: first mode, a swap, the totals
    expect(ofType(ev, 'free_start')[0]).toMatchObject({first: 'watch'});
    expect(ofType(ev, 'free_switch')[0]).toMatchObject({from: 'watch', to: 'play'});
    const fe = ofType(ev, 'free_end')[0];
    expect(fe).toMatchObject({reason: 'done', lastMode: 'play', switches: 1});
    expect((fe.msWatch as number) + (fe.msPlay as number)).toBeGreaterThan(2000);
    expect(ofType(ev, 'session_end')[0]).toMatchObject({reason: 'complete'});
    // free text only in the facilitator's note; no user-agent string anywhere
    expect(ev.filter((e) => 'text' in e).map((e) => e.type)).toEqual(['note', 'notes']);
    expect(ofType(ev, 'notes')[0]).toMatchObject({text: `${hhmm} THEORY: it falls where I cut\n\nno time on this line`, part: null, mode: null, site: null});
    // the phone's offset from UTC, so local times can be lined up with `at`
    expect(ev[0].tzOffset).toBe(-60);
    expect(ofType(ev, 'note')[0].text).toBe('LOST: "where do I tap?"');
    const ua: string = await page.evaluate(() => navigator.userAgent);
    expect(toJsonl(ev)).not.toContain(ua);

    // Export by Copy (from the click) and by download: both equal what storage holds, and parse back to the same events.
    await page.click('#ptEnd #ptAgain', {trial: true});
    const copyBtn = page.locator('#ptEnd button', {hasText: 'Copy data'});
    await copyBtn.click();
    await page.waitForFunction(() => /^Copied \d+ events/.test(document.querySelector('#ptEnd .ptstat')!.textContent || ''));
    const copied: string = await page.evaluate(() => navigator.clipboard.readText());
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#ptEnd button', {hasText: 'Download file'}).click()]);
    const file = readFileSync(await download.path(), 'utf8');
    expect(download.suggestedFilename()).toMatch(/^breakpoint-playtest-P01-.*\.jsonl$/);
    expect(copied).toBe(file);
    expect(parseJsonl(copied)).toEqual(parseJsonl(file));
    expect(toJsonl(parseJsonl(copied))).toBe(copied);
    // ... and the log as the page kept it has the same events (the copy has the final ones too)
    const stored = await log(page);
    expect(parseJsonl(copied)).toEqual(stored);
    // Copy saved the unsaved notes first, so the copy has one more event than we read before it
    expect(parseJsonl(copied).length).toBe(ev.length + 1);
    expect(ofType(parseJsonl(copied), 'notes').map((e) => e.text)).toEqual([`${hhmm} THEORY: it falls where I cut\n\nno time on this line`, 'LATE: typed, then Copy']);
    // the analysis summary reads the exported file
    const [sum] = bySession(parseJsonl(copied) as Ev[]).map(summarise);
    expect(sum).toMatchObject({code: 'P01', modeOrder: ['play', 'watch'], pickVariant: 'slide', complete: true});
    expect(sum.sites.find((x) => x.mode === 'play' && x.site === 0)).toMatchObject({loads: 2, retries: 1, results: 1, quits: 1, visits: 1});
    expect(sum.sites.find((x) => x.mode === 'watch' && x.part === 2 && x.site === 0)).toMatchObject({loads: 1, results: 1, firstStars: WATCH_PLANS[0][0].expect.stars});
    // the editor was opened from its chip (no pick), so one pick fewer than before log version 5
    expect(sum.picks).toMatchObject({placed: 1, offTarget: 1, editsOpened: 0, removed: 0, downs: 2});
    expect(sum.editOpens).toEqual({chip: 1, hold: 0, unmarked: 0});
    expect(sum.detonation).toMatchObject({holds: 1, fired: 1, earlyReleases: 0});
    expect(sum.free).toMatchObject({first: 'watch', switches: 1, reason: 'done'});
    expect(Object.keys(sum.ratings).sort()).toEqual(['play', 'watch']);
    // the timed line is placed in the log by its clock time, the untimed one is for the whole session
    expect(sum.sessionNotes.tzKnown).toBe(true);
    expect(sum.sessionNotes.timed.length).toBe(1);
    expect(sum.sessionNotes.timed[0]).toMatchObject({code: 'THEORY', text: 'THEORY: it falls where I cut'});
    const minute = Math.floor(pickAt / 60_000);
    const lastInMinute = [...parseJsonl(copied)].filter((e) => !['note', 'notes'].includes(e.type) && Date.parse(e.at as string) < (minute + 1) * 60_000).at(-1)!;
    expect(sum.sessionNotes.timed[0].at).toMatchObject({part: lastInMinute.part, mode: lastInMinute.mode, site: lastInMinute.site});
    expect(sum.sessionNotes.untimed.map((n) => n.text)).toEqual(['no time on this line', 'LATE: typed, then Copy']);
    expect(sum.noteCodes).toMatchObject({LOST: 1, THEORY: 1, LATE: 1});
    expect(report([sum])).toMatch(/## P01 · play then watch · slide pick · complete/);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 240_000);

  for (const variant of ['slide', 'direct'] as const)
    it(`places charges with the ${variant} pick, and the two differ on a slide of two floors`, async () => {
      const {page, errors} = await open();
      await setup(page, variant === 'slide' ? 'V01' : 'V02', 'play-watch', variant);
      await page.click('#startB');
      // a tap places a charge in both variants
      await tapCol(page, 0, 0);
      expect(await page.locator('#budget').innerText()).toBe('$1,900');
      // touch floor 3, column 1, slide to where floor 1, column 1 is drawn (65 px; a slide steps 44 px a floor, so it stops one floor short), release
      const a = columnPoint(0, 3, 1), b = columnPoint(0, 1, 1);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, {steps: 4});
      await page.mouse.move(b.x, b.y, {steps: 4});
      await page.mouse.up();
      expect(await page.locator('#budget').innerText()).toBe('$1,400');
      const ev = await log(page);
      const downs = ofType(ev, 'pick_down');
      expect(downs.every((e) => e.variant === variant)).toBe(true);
      expect(ev[0].pickVariant).toBe(variant);
      const up = ofType(ev, 'pick_up').at(-1)!;
      expect(up.committed).toBe(true);
      // the direct pick lands on the column under the finger (floor 1); the slide moves 44 px a floor and lands one floor short (floor 2)
      expect(up.target, variant).toEqual(variant === 'direct' ? {floor: 1, ci: 1} : {floor: 2, ci: 1});
      expect(ofType(ev, 'pick_move').length).toBeGreaterThanOrEqual(1);
      expect(up.path as number).toBeGreaterThan(40);
      expect(errors).toEqual([]);
      await page.context().close();
    }, 60_000);

  it('logs a cancelled pick as a cancel, with nothing committed', async () => {
    const {page} = await open();
    await setup(page, 'C01', 'play-watch', 'slide');
    await page.click('#startB');
    const p = columnPoint(0, 0, 1);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 10, p.y - 10, {steps: 2});
    // the pause menu opening mid-touch cancels the pick (the app ends it when the game stops)
    await page.evaluate(() => document.getElementById('pauseB')!.click());
    await page.waitForTimeout(150);
    await page.mouse.up();
    expect(await page.locator('#budget').innerText()).toBe('$2,400');
    const ev = await log(page);
    expect(ofType(ev, 'pick_cancel')[0]).toMatchObject({reason: 'paused', target: {floor: 0, ci: 1}});
    expect(ofType(ev, 'pick_up').length).toBe(0);
    await page.context().close();
  });

  it('plays watch-only with no input at all: 16 clips in order, moving on by itself after each result, then the rating screen', async () => {
    const {page, errors} = await open();
    await setup(page, 'W01', 'watch-play', 'direct');
    await page.waitForSelector('#ptPart.on');
    expect(await page.locator('#ptPart').innerText()).toContain('This time you don’t plan anything. A demolition crew has four plans for each of the four sites, and you watch them go off, one after another. It moves on by itself: tap WATCH AGAIN to see one again, or the pause button, top left, to stop.');
    await page.click('#ptBegin');
    const stars: number[] = [];
    for (let s = 0; s < LEVELS.length; s++)
      for (let c = 0; c < WATCH_PLANS[s].length; c++) {
        // no taps, no holds: the plan rigs itself, fires, and the sheet comes up
        await page.waitForSelector('#sheet.on', {timeout: 90_000});
        expect(await page.locator('#siteName').innerText()).toBe(LEVELS[s].name);
        expect(await page.locator('#retryB').innerText()).toBe('WATCH AGAIN');
        expect(await page.locator('#retryB').getAttribute('aria-label')).toBe('Watch this plan again');
        expect(await page.locator('#hint').innerText()).toBe(`Watch the crew’s plan · plan ${c + 1} of ${WATCH_PLANS[s].length}`);
        stars.push(+/^(\d) of 3/.exec((await page.locator('#rStars').getAttribute('aria-label')) ?? '')![1]);
        if (s === 0 && c === 0) {
          // the planning controls are out of reach
          expect(await page.locator('#det').getAttribute('inert')).not.toBeNull();
          expect(await page.locator('#t-kick').getAttribute('inert')).not.toBeNull();
          // the countdown fills the NEXT button without changing its size, and the fill grows
          const fill = () => page.locator('#nextB').evaluate((e: HTMLElement) => +e.style.getPropertyValue('--auto'));
          await page.waitForTimeout(800); // the sheet slides in first
          const size = async () => {
            const b = await page.locator('#nextB').boundingBox();
            return {width: b.width, height: b.height};
          };
          const box0 = await size();
          await page.waitForTimeout(700);
          const f1 = await fill();
          await page.waitForTimeout(1000);
          const f2 = await fill();
          expect(f1).toBeGreaterThan(0.1);
          expect(f2).toBeGreaterThan(f1);
          expect(f2).toBeLessThan(1);
          expect(await size()).toEqual(box0);
        }
        const last = c === WATCH_PLANS[s].length - 1;
        expect(await page.locator('#nextB').innerText()).toBe(!last ? 'NEXT PLAN →' : s === LEVELS.length - 1 ? 'FINISH PART →' : 'NEXT SITE →');
        // ... and it moves on by itself: the sheet closes for the next clip (or the part ends)
        if (!(last && s === LEVELS.length - 1)) await page.waitForFunction(() => !document.getElementById('sheet')!.classList.contains('on'), null, {timeout: 20_000});
      }
    await page.waitForSelector('#ptRate.on', {timeout: 20_000});
    const flat = WATCH_PLANS.flat();
    expect(stars).toEqual(flat.map((p) => p.expect.stars));
    const ev = await log(page);
    // nothing the participant planned or tapped: no picks, no holds, no edits; sixteen automatic detonations, each logged with its clip
    expect(types(ev).filter((x) => /^(pick_|det_|edit_|time_|aim_|tool_|undo|charge_)/.test(x))).toEqual([]);
    const dets = ofType(ev, 'detonate');
    expect(dets.map((e) => e.how)).toEqual(Array(16).fill('auto'));
    expect(dets.map((e) => [e.site, e.clip, e.planId])).toEqual(WATCH_PLANS.flatMap((l, s) => l.map((p, c) => [s, c, p.id])));
    const loads = ofType(ev, 'site_load');
    expect(loads.map((e) => [e.cause, e.clip])).toEqual(WATCH_PLANS.flatMap((l, s) => l.map((_, c) => [c > 0 ? 'next_clip' : s === 0 ? 'part_start' : 'next', c])));
    // how each move happened: the first load is the part's start (not a move); every other was the countdown
    expect(loads.map((e) => e.auto)).toEqual([false, ...Array(15).fill(true)]);
    expect(ofType(ev, 'part_end')[0]).toMatchObject({reason: 'complete', auto: true});
    expect(ofType(ev, 'result').map((e) => e.stars)).toEqual(flat.map((p) => p.expect.stars));
    expect(ofType(ev, 'result').map((e) => e.hit)).toEqual(flat.map((p) => p.expect.hit));
    // one visit per site, four loads and four results each, none counted as a retry
    expect(ofType(ev, 'site_leave').map((e) => [e.site, e.reason, e.loads, e.retries, e.results, e.quit])).toEqual([[0, 'next', 4, 0, 4, false], [1, 'next', 4, 0, 4, false], [2, 'next', 4, 0, 4, false], [3, 'part_end', 4, 0, 4, false]]);
    const end = ofType(ev, 'part_end')[0];
    // the measured length of the watch part: BEGIN to the end of the last result, with nobody tapping
    console.log(`watch part, 16 clips, moving on by itself with nobody tapping: ${((end.ms as number) / 1000).toFixed(1)} s`);
    expect(end.ms as number).toBeGreaterThan(16 * 8000);
    const sum = summarise(ev as Ev[]);
    expect(sum.watchMoves).toEqual({auto: 16, tapped: 0, unmarked: 0});
    expect(errors).toEqual([]);
    await page.context().close();
  }, 600_000);

  it('in free choice the countdown holds while paused, restarts after WATCH AGAIN, and a tap on NEXT goes at once', async () => {
    const {page, errors} = await open();
    await setup(page, 'W05', 'play-watch', 'slide');
    await page.waitForSelector('#intro.on');
    await page.click('#startB');
    await endPartFromPanel(page);
    await rate(page, 'play', 3);
    await page.click('#ptBegin');
    await page.waitForSelector('#seqRow .sq');
    await endPartFromPanel(page);
    await rate(page, 'watch', 3);
    await page.click('#ptFreeWatch');
    // free choice keeps the plain hint
    expect(await page.locator('#hint').innerText()).toBe('Watch the crew’s plan');
    const fill = () => page.locator('#nextB').evaluate((e: HTMLElement) => +e.style.getPropertyValue('--auto'));
    const site = () => page.locator('#siteName').innerText();
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(2000);
    const f = await fill();
    expect(f).toBeGreaterThan(0.2);
    expect(f).toBeLessThan(0.8);
    // WATCH AGAIN: the same clip plays, and the countdown starts again from empty after its result
    await page.click('#retryB');
    expect(await fill()).toBe(0);
    expect(await on(page, '#sheet')).toBe(false);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(2500);
    expect(await site()).toBe(LEVELS[0].name); // 2.5 s after the new result: not moved yet
    // a menu holds the countdown: 7 s (more than the 5 s) and nothing moves
    await page.click('#pauseB');
    const held = await fill();
    await page.waitForTimeout(7000);
    expect(await site()).toBe(LEVELS[0].name);
    expect(await on(page, '#sheet')).toBe(true);
    expect(await fill()).toBe(held);
    await page.click('#closeB');
    // ... and after the menu closes it carries on, and does what NEXT does
    await page.waitForFunction((n: string) => document.getElementById('siteName')!.textContent !== n, LEVELS[0].name, {timeout: 12_000});
    expect(await site()).toBe(LEVELS[1].name);
    // the facilitator's panel holds it too
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await openFacilitator(page);
    await page.waitForTimeout(7000);
    expect(await site()).toBe(LEVELS[1].name);
    expect(await on(page, '#sheet')).toBe(true);
    await page.click('#ptFacClose');
    // a tap goes at once
    await page.click('#nextB');
    expect(await site()).toBe(LEVELS[2].name);
    const ev = await log(page);
    const free = ofType(ev, 'site_load').filter((e) => e.part === 'free');
    expect(free.map((e) => [e.site, e.cause, e.auto])).toEqual([[0, 'free', false], [0, 'retry', false], [1, 'next', true], [2, 'next', false]]);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 180_000);

  it('never moves on by itself in the full game', async () => {
    const {page} = await open();
    await setup(page, 'W06', 'play-watch', 'slide');
    await page.click('#startB');
    await tapCol(page, 0, 2);
    await hold(page, '#det', 800);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(8000);
    expect(await page.locator('#siteName').innerText()).toBe(LEVELS[0].name);
    expect(await on(page, '#sheet')).toBe(true);
    expect(await page.locator('#nextB').evaluate((e: HTMLElement) => e.style.getPropertyValue('--auto'))).toBe('0');
    expect(await page.locator('#retryB').innerText()).toBe('RETRY');
    expect(ofType(await log(page), 'site_load').length).toBe(1);
    await page.context().close();
  }, 90_000);

  it('picks the version from the code, shows where it came from, lets the facilitator change it, and logs how it was set', async () => {
    const chosen = (page: Any, name: string): Promise<string> => page.evaluate((n: string) => (document.querySelector(`input[name=${n}]:checked`) as HTMLInputElement).value, name);
    const line = (page: Any) => page.locator('#ptVersionLine').innerText();
    const {page} = await open();
    expect(await line(page)).toBe('');
    await page.fill('#ptCode', 'p05');
    expect(await line(page)).toBe('From the table: full game first, slide pick');
    expect([await chosen(page, 'order'), await chosen(page, 'pick')]).toEqual(['play-watch', 'slide']);
    await page.fill('#ptCode', 'P07B'); // a restart letter is ignored
    expect(await line(page)).toBe('From the table: full game first, direct pick');
    expect([await chosen(page, 'order'), await chosen(page, 'pick')]).toEqual(['play-watch', 'direct']);
    await page.fill('#ptCode', 'P06');
    expect(await line(page)).toBe('From the table: watch-only first, direct pick');
    await page.fill('#ptCode', 'P08');
    expect(await line(page)).toBe('From the table: watch-only first, slide pick');
    // a code that is not in the table (the pilots P02 and P03, the check run P04, P01) keeps the current choice and says so
    await page.fill('#ptCode', 'P06');
    for (const code of ['T01', 'P02', 'P03', 'P04', 'P01', 'P17']) {
      await page.fill('#ptCode', 'P06');
      await page.fill('#ptCode', code);
      expect(await line(page), code).toBe('Not in the table: choose the version');
      expect([await chosen(page, 'order'), await chosen(page, 'pick')], code).toEqual(['watch-play', 'direct']);
    }
    await page.fill('#ptCode', 'Anna');
    expect(await line(page)).toBe('');
    // left as the table says: versionSource is 'table'
    await page.fill('#ptCode', 'P07');
    await page.click('#ptStart');
    await page.waitForSelector('#intro.on');
    expect(await log(page)).toSatisfy((ev: TeleEvent[]) => ev[0].versionSource === 'table' && ev[0].pickVariant === 'direct' && (ev[0].modeOrder as string[])[0] === 'play');
    await page.context().close();
    // the facilitator changes the pick variant after the code filled it in: 'chosen'
    const b = await open();
    await b.page.fill('#ptCode', 'P07');
    await b.page.check('input[name=pick][value=slide]');
    await b.page.click('#ptStart');
    await b.page.waitForSelector('#intro.on');
    const evB = await log(b.page);
    expect(evB[0]).toMatchObject({versionSource: 'chosen', pickVariant: 'slide'});
    await b.page.context().close();
    // a code outside the table, version set by hand: 'chosen'
    const c = await open();
    await c.page.fill('#ptCode', 'T01');
    await c.page.check('input[name=order][value=watch-play]');
    await c.page.click('#ptStart');
    await c.page.waitForSelector('#ptPart.on');
    expect((await log(c.page))[0]).toMatchObject({versionSource: 'chosen', modeOrder: ['watch', 'play']});
    await c.page.context().close();
  }, 60_000);

  it('rotates watch clips in free choice, never the same twice in a row, and a retry replays the clip just watched', async () => {
    const {page, errors} = await open();
    await setup(page, 'W03', 'play-watch', 'slide');
    await page.waitForSelector('#intro.on');
    await page.click('#startB');
    await endPartFromPanel(page);
    await rate(page, 'play', 3);
    await page.click('#ptBegin');
    await page.waitForSelector('#seqRow .sq');
    await endPartFromPanel(page);
    await rate(page, 'watch', 3);
    await page.click('#ptFreeWatch');
    // jump to site 1 four more times from the menu (each load picks the next clip; nothing needs to finish)
    for (let k = 0; k < 4; k++) {
      await page.click('#pauseB');
      await page.click('.site[data-i="0"]');
      await page.waitForTimeout(150);
    }
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.click('#retryB');
    await page.waitForTimeout(300);
    const ev = await log(page);
    const free = ofType(ev, 'site_load').filter((e) => e.part === 'free' && e.site === 0);
    // part 2 showed clip 0 of site 1; free choice then went 1, 2, 3, 0, 1, and the retry replayed that last one
    expect(free.map((e) => e.clip)).toEqual([1, 2, 3, 0, 1, 1]);
    expect(free.map((e) => e.cause)).toEqual(['free', 'menu', 'menu', 'menu', 'menu', 'retry']);
    expect(free.every((e, i) => i === 0 || e.cause === 'retry' || e.clip !== free[i - 1].clip)).toBe(true);
    expect(free.map((e) => e.planId)).toEqual([1, 2, 3, 0, 1, 1].map((c) => WATCH_PLANS[0][c].id));
    expect(errors).toEqual([]);
    await page.context().close();
  }, 120_000);

  it('asks once before skipping unanswered ratings, and a second CONTINUE skips them (they stay null)', async () => {
    const {page} = await open();
    await setup(page, 'R01', 'watch-play', 'slide');
    await page.click('#ptBegin');
    await page.waitForSelector('#seqRow .sq');
    await endPartFromPanel(page);
    await page.waitForSelector('#ptRate.on');
    const msg = () => page.locator('#ptRateMsg').innerText();
    expect(await msg()).toBe('');
    await page.click('#ptRateGo');
    expect(await msg()).toBe('5 not answered. Answer them, or press CONTINUE again to skip.');
    expect(await on(page, '#ptRate')).toBe(true);
    // answering one clears the reminder; the next CONTINUE reminds again about the rest
    await page.click('#ptRate button[data-item=enjoy][data-v="2"]');
    expect(await msg()).toBe('');
    await page.click('#ptRateGo');
    expect(await msg()).toBe('4 not answered. Answer them, or press CONTINUE again to skip.');
    expect(await on(page, '#ptRate')).toBe(true);
    // a second press goes on
    await page.click('#ptRateGo');
    await page.waitForSelector('#intro.on');
    expect(await on(page, '#ptRate')).toBe(false);
    const rating = ofType(await log(page), 'rating')[0];
    expect(rating.items).toEqual({enjoy: 2, satisfying: null, more: null, curious: null, why: null});
    // with everything answered there is no reminder
    await page.click('#startB');
    await endPartFromPanel(page);
    await rate(page, 'play', 5);
    await page.waitForSelector('#ptFree.on');
    expect(ofType(await log(page), 'rating').length).toBe(2);
    await page.context().close();
  }, 90_000);

  it('ignores a tap on the tower while watching', async () => {
    const {page} = await open();
    await setup(page, 'W02', 'watch-play', 'slide');
    await page.click('#ptBegin');
    await page.waitForSelector('#seqRow .sq');
    const before = await page.locator('#budget').innerText();
    await tapCol(page, 1, 0);
    await tapCol(page, 0, 0);
    expect(await page.locator('#budget').innerText()).toBe(before);
    expect(await page.locator('#seqRow .sq').count()).toBe(1);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    expect(types(await log(page)).filter((x) => x.startsWith('pick_'))).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('keeps a session on the device for the next facilitator screen, and deletes it on request', async () => {
    const {page} = await open();
    await setup(page, 'S01', 'play-watch', 'slide');
    await page.click('#startB');
    await page.waitForTimeout(1000);
    await page.reload({waitUntil: 'load'});
    await page.waitForSelector('#ptSetup.on');
    expect(await page.locator('.ptStored').innerText()).toMatch(/^1 session stored/);
    await page.click('#ptClear');
    await page.click('#ptClear');
    expect(await page.locator('.ptStored').innerText()).toMatch(/^0 sessions stored/);
    await page.context().close();
  });
});
