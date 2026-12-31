/**
 * Item 9 in the browser: the playtest build (vite --mode playtest) in headless
 * Chromium at phone size. It checks that the build has no test hook and makes
 * no third-party request, that a scripted session writes the expected events,
 * that the export round-trips, and that the session is the full game, its rating
 * and an optional free-play period. From log version 6 the game is the owner's
 * design (index.html, "Let the sun in"): the title's demolition is the how-to-play,
 * a tap rigs a column, a drag from one makes a kick, and the list of sites is the menu.
 */
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import {PHONE, sunColumnPoint} from '../scripts/lib/screen.ts';
import {COUNT_BUILD_SITES, LEVELS} from '../src/sim/levels.ts';
import {DESIGN} from '../src/app/playtest/config.ts';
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

  /** Starts a session: the code, then START; the game's title is on screen and the part has begun. */
  async function setup(page: Any, code: string): Promise<void> {
    await page.fill('#ptCode', code);
    await page.click('#ptStart');
    await page.waitForFunction(() => !document.getElementById('ptSetup')!.classList.contains('on'));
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

  const hold = async (page: Any, sel: string, ms: number) => {
    const b = await page.locator(sel).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  /** A site's planning screen, once the wipe that brings it has finished (taps are refused during it). */
  const planning = async (page: Any, site: number) => {
    await page.waitForFunction((name: string) => {
      const p = document.getElementById('sPlan')!;
      return !p.hidden && document.getElementById('sName')!.textContent === name;
    }, LEVELS[site].name, {timeout: 30_000});
    await page.waitForTimeout(1100);
  };
  /** The title: its letters land, the doors open, a hold brings the word down, and the part's first site comes in. */
  const playTitle = async (page: Any) => {
    await page.waitForSelector('#det.open', {timeout: 10_000});
    await hold(page, '#det', 900);
    await planning(page, 0);
  };
  const tapCol = (page: Any, site: number, floor: number, ci: number) => {
    const p = sunColumnPoint(site, floor, ci, PHONE);
    return page.mouse.click(p.x, p.y);
  };
  /** A press on a column, a drag of `dx`, `dy` and a release: a kick (from site 3), aimed by the site whatever the drag's direction. */
  const dragCol = async (page: Any, site: number, floor: number, ci: number, dx: number, dy: number) => {
    const p = sunColumnPoint(site, floor, ci, PHONE);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + dx / 2, p.y + dy / 2, {steps: 3});
    await page.mouse.move(p.x + dx, p.y + dy, {steps: 3});
    await page.mouse.up();
  };
  /** Detonates: a hold past the ring's 1 s, then the result's heading. */
  const detonate = async (page: Any) => {
    await page.waitForSelector('#det.open', {timeout: 5000});
    await hold(page, '#det', 1150);
    await page.waitForSelector('#sHead:not([hidden])', {timeout: 60_000});
  };
  const openFacilitator = (page: Any) => hold(page, '#ptFacBtn', 1500);
  const endPartFromPanel = async (page: Any) => {
    await openFacilitator(page);
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
  };
  const on = (page: Any, sel: string): Promise<boolean> => page.evaluate((s: string) => document.querySelector(s)?.classList.contains('on') ?? false, sel);
  const rate = async (page: Any, mode: 'play', value: number) => {
    await page.waitForSelector('#ptRate.on');
    for (const it of itemsFor(mode)) await page.click(`#ptRate button[data-item=${it.id}][data-v="${value}"]`);
    await page.click('#ptRateGo');
  };
  /** From the title: the part ended from the panel, the rating, CARRY ON (the list of sites), and site `site` chosen from it. */
  const freePlayOn = async (page: Any, site: number) => {
    await endPartFromPanel(page);
    await rate(page, 'play', 3);
    await page.click('#ptFreePlay');
    await page.waitForSelector('#sites:not([hidden])');
    await page.click(`#sites .band[data-site="${site}"]`);
    await planning(page, site);
  };
  const money = (page: Any): Promise<string> => page.locator('#sLeft').innerText();
  /** The playtest cards on screen that scroll sideways (a box wider than its card); none should. */
  const sideScroll = (page: Any): Promise<string[]> =>
    page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ov.pt.on .card')].filter((c) => c.scrollWidth > c.clientWidth + 0.5).map((c) => c.closest('.ov')!.id));

  it('has no test hook and makes no third-party request, even when asked for one', async () => {
    const {page, requests, errors} = await open('?test&cosmeticSeed=1');
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => '__bp' in window)).toBe(false);
    // every request went to the page's own origin (or is an inline data: URL)
    const foreign = requests.filter((u) => !u.startsWith(origin + '/') && !u.startsWith('data:') && !u.startsWith('blob:'));
    expect(foreign).toEqual([]);
    // the design's font came from that origin, and it is loaded
    expect(requests.filter((u) => /\.woff2?$/.test(u)).length).toBeGreaterThan(0);
    expect(await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('900 20px "Anybody Variable"');
    })).toBe(true);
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
    await setup(page, 'p03b');
    const ev = await log(page);
    expect(ev[0]).toMatchObject({type: 'session_start', code: 'P03B'});
    expect(ev[0].session).toMatch(/^P03B-/);
    await page.context().close();
  });

  it('has no choice of version: every session plays the design, and says so in its first event', async () => {
    const {page} = await open();
    expect(await page.locator('#ptSetup input[type=radio]').count()).toBe(0);
    expect(await page.locator('#ptSetup').innerText()).not.toMatch(/watch|slide|direct/i);
    await setup(page, 'P06');
    const first = (await log(page))[0];
    expect(first).toMatchObject({pickVariant: 'design', design: DESIGN, modeOrder: ['play'], logVersion: 7});
    expect(Object.keys(first)).not.toContain('versionSource');
    await page.context().close();
  });

  it('writes the expected events for a scripted session, and the export round-trips', async () => {
    const {page, errors} = await open('', 'Europe/Paris');
    const sideways: string[] = [...(await sideScroll(page))];
    await setup(page, 'P01');
    // The part begins with the game's title: bringing the word down is how to play. Then Site 01.
    await playTitle(page);
    expect(await page.locator('#sTip').innerText()).toBe('Cut the flashing column.');
    await tapCol(page, 0, 0, 2);
    expect(await page.locator('#sTip').innerText()).toBe('Now hold the button.');
    await detonate(page);
    // the retry button after a win: the site again, fresh
    await page.click('#retryB');
    await planning(page, 0);
    // the list of sites from the pause button, and back
    await page.click('#pauseB');
    await page.waitForSelector('#sites:not([hidden])');
    await page.click('#closeB');
    // a touch off the building commits nothing
    await page.mouse.click(20, 300);
    // end the part from the facilitator's panel (two taps), rate it, and carry on in free play
    await openFacilitator(page);
    await page.waitForSelector('#ptFac.on');
    sideways.push(...(await sideScroll(page)));
    await page.fill('#ptNote', 'LOST: "where do I tap?"');
    await page.click('#ptNoteAdd');
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
    await page.waitForSelector('#ptRate.on');
    sideways.push(...(await sideScroll(page)));
    await rate(page, 'play', 4);
    // Free play: carry on, which opens the list of sites; pick site 2, then stop with the button on screen.
    await page.waitForSelector('#ptFree.on');
    sideways.push(...(await sideScroll(page)));
    await page.click('#ptFreePlay');
    await page.waitForSelector('#sites:not([hidden])');
    await page.click('#sites .band[data-site="1"]');
    await planning(page, 1);
    await page.click('#ptFreeDone');
    await page.waitForSelector('#ptEnd.on');
    sideways.push(...(await sideScroll(page)));
    // no card on the way (setup, panel, rating, free play, end) scrolls sideways
    expect(sideways).toEqual([]);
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
    const order = ['session_start', 'part_start', 'title_load', 'det_down', 'det_end', 'title_fire', 'part_begin', 'site_load', 'pick_down', 'pick_up', 'det_down', 'det_end', 'detonate', 'result', 'retry', 'site_load', 'menu_open', 'menu_close', 'pick_down', 'note', 'site_leave', 'part_end', 'rating', 'free_offer', 'free_start', 'menu_open', 'menu_close', 'site_load', 'free_end', 'session_end'];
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
    expect(ev[0]).toMatchObject({type: 'session_start', code: 'P01', modeOrder: ['play'], pickVariant: 'design', design: DESIGN, logVersion: 7, viewport: {w: PHONE.width, h: PHONE.height}});
    expect(String(ev[0].build)).toMatch(/\S/);
    // the count build's four sites, whatever the game has (PLAN.md item 18)
    expect(ev[0].sites).toEqual(LEVELS.slice(0, COUNT_BUILD_SITES).map((l) => l.name));
    // the title: a hold on its own button, logged as the title's, and the part begins after its demolition
    expect(ofType(ev, 'title_load')[0]).toMatchObject({cause: 'intro', part: 1});
    expect(ofType(ev, 'det_end')[0]).toMatchObject({why: 'fired', screen: 'title', fill: 1});
    expect(ofType(ev, 'site_load')[0]).toMatchObject({site: 0, cause: 'part_start', restored: false, hint: true});
    // the pick: down, up, committed on the column tapped
    expect(ofType(ev, 'pick_down')[0]).toMatchObject({target: {floor: 0, ci: 2}, would: 'place', pointer: 'mouse', part: 1, mode: 'play', site: 0});
    expect(ofType(ev, 'pick_up')[0]).toMatchObject({target: {floor: 0, ci: 2}, committed: true, outcome: 'placed', tool: 'charge', aim: null});
    // the touch off the building: a pick_down with no target, and no pick_up after it
    expect(ofType(ev, 'pick_down')[1]).toMatchObject({target: null, would: null});
    expect(ofType(ev, 'pick_up').length).toBe(1);
    // the hold on the site: it reached the end and fired
    const fired = ofType(ev, 'det_end')[1];
    expect(fired).toMatchObject({why: 'fired', screen: 'plan', fill: 1});
    expect(fired.heldMs as number).toBeGreaterThanOrEqual(1000);
    expect(ofType(ev, 'detonate')[0]).toMatchObject({how: 'hold', charges: 1, plan: [{floor: 0, ci: 2, tool: 'charge', aim: null}]});
    // the result: stars, zone share, standing, hit, score
    const res = ofType(ev, 'result')[0];
    expect(res).toMatchObject({stars: expect.any(Number), zone: expect.any(Number), standing: expect.any(Number), hit: false, score: expect.any(Number), charges: 1, par: 1});
    // the result says how many contacts a neighbour was spared (none here: Signal House has no neighbour)
    expect(res).toMatchObject({spared: 0});
    // log version 7: the collapse that reached this result left one frames record, before the result's own event or just after it
    const fr = ofType(ev, 'frames');
    expect(fr.length).toBeGreaterThanOrEqual(1);
    expect(fr[0]).toMatchObject({v: 7, look: 'sun', site: 0, siteName: 'SIGNAL HOUSE', charges: 1, frames: expect.any(Number), gapP95: expect.any(Number), viewport: {w: PHONE.width, h: PHONE.height}});
    expect(fr[0].frames as number).toBeGreaterThan(10);
    // a retry is logged with how it was asked for, then a load with that cause, and the visit counts it
    expect(ofType(ev, 'retry')[0]).toMatchObject({via: 'button', kept: false});
    expect(ofType(ev, 'site_load').map((e) => e.cause).slice(0, 2)).toEqual(['part_start', 'retry']);
    expect(ofType(ev, 'menu_open')[0]).toMatchObject({via: 'pause'});
    expect(ofType(ev, 'menu_close')[0]).toMatchObject({via: 'resume'});
    const leave = ofType(ev, 'site_leave')[0];
    expect(leave).toMatchObject({site: 0, mode: 'play', loads: 2, retries: 1, results: 1, quit: true});
    expect(leave.reason).toBe('facilitator');
    expect(leave.ms as number).toBeGreaterThan(1000);
    // no watch-only part: nothing was logged in watch mode, and there is one part
    expect(ev.filter((e) => e.mode === 'watch')).toEqual([]);
    expect(ofType(ev, 'part_start').length).toBe(1);
    // ratings: only the items the part asks, as typed
    const ratings = ofType(ev, 'rating');
    expect(ratings.map((r) => r.mode)).toEqual(['play']);
    expect(Object.keys(ratings[0].items as object)).toEqual(itemsFor('play').map((i) => i.id));
    expect(Object.values(ratings[0].items as object).every((v) => v === 4)).toBe(true);
    expect(ratings[0].ratingsVersion).toBe('2');
    // free play: offered, carried on, the list of sites opened, one site chosen and loaded, stopped by the player
    expect(ofType(ev, 'free_offer')[0]).toMatchObject({maxMs: 240_000, part: 'free'});
    expect(ofType(ev, 'free_start')[0]).toMatchObject({maxMs: 240_000, part: 'free', mode: 'play'});
    expect(ofType(ev, 'menu_open').filter((e) => e.part === 'free')).toMatchObject([{via: 'free'}]);
    expect(ofType(ev, 'menu_close').filter((e) => e.part === 'free')).toMatchObject([{via: 'site', site: 1}]);
    expect(ofType(ev, 'site_load').filter((e) => e.part === 'free').map((e) => [e.site, e.cause])).toEqual([[1, 'menu']]);
    const fe = ofType(ev, 'free_end')[0];
    expect(fe).toMatchObject({reason: 'done', sites: 1, loads: 1, results: 0});
    expect(fe.totalMs as number).toBeGreaterThan(1000);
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
    expect(sum).toMatchObject({code: 'P01', modeOrder: ['play'], pickVariant: 'design', complete: true, watchEvents: 0});
    expect(sum.sites.find((x) => x.mode === 'play' && x.site === 0)).toMatchObject({loads: 2, retries: 1, results: 1, quits: 1, visits: 1});
    // the touch off the building counts as off target (log version 6); the title's hold is not a detonation
    expect(sum.picks).toMatchObject({placed: 1, offTarget: 1, editsOpened: 0, removed: 0, downs: 2, swapped: 0, aimed: 0});
    expect(sum.detonation).toMatchObject({holds: 1, fired: 1, earlyReleases: 0});
    expect(sum.free).toMatchObject({carriedOn: true, sites: 1, loads: 1, results: 0, reason: 'done'});
    expect(Object.keys(sum.ratings)).toEqual(['play']);
    // the timed line is placed in the log by its clock time, the untimed one is for the whole session
    expect(sum.sessionNotes.tzKnown).toBe(true);
    expect(sum.sessionNotes.timed.length).toBe(1);
    expect(sum.sessionNotes.timed[0]).toMatchObject({code: 'THEORY', text: 'THEORY: it falls where I cut'});
    const minute = Math.floor(pickAt / 60_000);
    const lastInMinute = [...parseJsonl(copied)].filter((e) => !['note', 'notes'].includes(e.type) && Date.parse(e.at as string) < (minute + 1) * 60_000).at(-1)!;
    expect(sum.sessionNotes.timed[0].at).toMatchObject({part: lastInMinute.part, mode: lastInMinute.mode, site: lastInMinute.site});
    expect(sum.sessionNotes.untimed.map((n) => n.text)).toEqual(['no time on this line', 'LATE: typed, then Copy']);
    expect(sum.noteCodes).toMatchObject({LOST: 1, THEORY: 1, LATE: 1});
    expect(report([sum])).toMatch(/## P01 · play · design pick · complete/);
    expect(report([sum])).toMatch(/Free play: carried on for \dm\d\ds, 1 site replayed \(1 loads, 0 results\), ended: done\./);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 240_000);

  it('on Core Wall: a drag from a column makes a kick aimed toward the zone whatever its direction, a second drag changes nothing, a tap takes it back, and steel refuses', async () => {
    const {page, errors} = await open();
    await setup(page, 'K01');
    // ended during the title: the rating, then free play from the list of sites
    await freePlayOn(page, 2);
    expect(await money(page)).toBe('$2,800');
    // a drag to the right from floor 1, column 1: a kick, which costs 900, aimed toward the zone (east, 0, on Core Wall)
    await dragCol(page, 2, 1, 1, 70, 0);
    expect(await money(page)).toBe('$1,900');
    // a second drag from it, down and to the right: nothing changes (the site sets the aim), at no cost
    await dragCol(page, 2, 1, 1, 50, 50);
    expect(await money(page)).toBe('$1,900');
    // a tap takes it back
    await tapCol(page, 2, 1, 1);
    expect(await money(page)).toBe('$2,800');
    // a charge by a tap, then a drag to the left from it: the charge becomes a kick, still aimed toward the zone
    await tapCol(page, 2, 2, 0);
    await dragCol(page, 2, 2, 0, -70, 0);
    // the core's column refuses: steel
    await tapCol(page, 2, 0, 2);
    expect(await page.locator('#sTip').innerText()).toBe('Steel. That one can’t be cut.');
    const ev = await log(page);
    const ups = ofType(ev, 'pick_up').map((e) => [e.outcome, e.tool, e.aim, e.dragAim, (e.target as {floor: number; ci: number}).floor, (e.target as {floor: number; ci: number}).ci]);
    expect(ups).toEqual([
      ['placed', 'kick', 0, 0, 1, 1],
      ['unchanged', 'kick', 0, 1, 1, 1],
      ['removed', 'charge', null, null, 1, 1],
      ['placed', 'charge', null, null, 2, 0],
      ['swapped', 'kick', 0, 4, 2, 0],
      ['reinforced', 'charge', null, null, 0, 2],
    ]);
    // the count build has no aim edits, and the plan fires with the site's aim
    expect(ofType(ev, 'aim_edit')).toEqual([]);
    expect(ofType(ev, 'charge_remove').map((e) => [e.floor, e.ci, e.tool, e.via, e.refund])).toEqual([
      [1, 1, 'kick', 'tap', 900],
      [2, 0, 'charge', 'drag', 500],
    ]);
    expect(ofType(ev, 'pick_down').at(-1)).toMatchObject({target: {floor: 0, ci: 2}, would: 'refused'});
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('logs a touch cut short by the list of sites as a cancel, with nothing committed', async () => {
    const {page} = await open();
    await setup(page, 'C01');
    await playTitle(page);
    const p = sunColumnPoint(0, 0, 1, PHONE);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 6, p.y - 6, {steps: 2});
    // the list of sites opening mid-touch cancels the pick
    await page.evaluate(() => document.getElementById('pauseB')!.click());
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.click('#closeB');
    expect(await page.locator('#sTip').innerText()).toBe('Cut the flashing column.');
    const ev = await log(page);
    expect(ofType(ev, 'pick_cancel')[0]).toMatchObject({reason: 'menu', target: {floor: 0, ci: 1}});
    expect(ofType(ev, 'pick_up').length).toBe(0);
    await page.context().close();
  }, 60_000);

  it('never moves on by itself in the full game', async () => {
    const {page} = await open();
    await setup(page, 'W06');
    await playTitle(page);
    await tapCol(page, 0, 0, 2);
    await detonate(page);
    await page.waitForTimeout(8000);
    expect(await page.locator('#sHead').isVisible()).toBe(true);
    expect(await page.locator('#detLab').innerText()).toBe('NEXT');
    expect(ofType(await log(page), 'site_load').length).toBe(1);
    await page.context().close();
  }, 90_000);

  it('names the button FINISH after the last site in the part, and FINISH ends the part', async () => {
    const {page, errors} = await open();
    await setup(page, 'N01');
    await playTitle(page);
    // the facilitator's panel cannot skip sites, so play all four with their par plans
    const plans: [number, number, number, number, number][][] = [[[0, 0, 2, 0, 0]], [[1, 1, 2, 0, 0]], [[2, 1, 1, 70, 0]], [[3, 1, 2, 70, 0]]];
    for (let site = 0; site < 4; site++) {
      if (site > 0) await planning(page, site);
      for (const [s, floor, ci, dx, dy] of plans[site]) (dx || dy ? await dragCol(page, s, floor, ci, dx, dy) : await tapCol(page, s, floor, ci));
      await detonate(page);
      const label = await page.locator('#detLab').innerText();
      if ((await log(page)).filter((e) => e.type === 'result').at(-1)!.stars === 0) throw new Error(`site ${site + 1}: no stars with its plan; the test needs a plan that clears it`);
      expect(label, `site ${site + 1}`).toBe(site < 3 ? 'NEXT' : 'FINISH');
      await page.waitForTimeout(400);
      await hold(page, '#det', 120);
    }
    await page.waitForSelector('#ptRate.on');
    const ev = await log(page);
    expect(ofType(ev, 'part_end')[0]).toMatchObject({reason: 'complete'});
    expect(ofType(ev, 'site_load').map((e) => [e.site, e.cause])).toEqual([[0, 'part_start'], [1, 'next'], [2, 'next'], [3, 'next']]);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 240_000);

  it('asks once before skipping unanswered ratings, and a second CONTINUE skips them (they stay null); stopping at the free-play offer ends the session', async () => {
    const {page, errors} = await open();
    await setup(page, 'R01');
    await endPartFromPanel(page);
    await page.waitForSelector('#ptRate.on');
    const msg = () => page.locator('#ptRateMsg').innerText();
    expect(await msg()).toBe('');
    await page.click('#ptRateGo');
    expect(await msg()).toBe('7 not answered. Answer them, or press CONTINUE again to skip.');
    expect(await on(page, '#ptRate')).toBe(true);
    // answering one clears the reminder; the next CONTINUE reminds again about the rest
    await page.click('#ptRate button[data-item=enjoy][data-v="2"]');
    expect(await msg()).toBe('');
    await page.click('#ptRateGo');
    expect(await msg()).toBe('6 not answered. Answer them, or press CONTINUE again to skip.');
    // a second press goes on, to the free-play offer
    await page.click('#ptRateGo');
    await page.waitForSelector('#ptFree.on');
    expect(await on(page, '#ptRate')).toBe(false);
    const rating = ofType(await log(page), 'rating')[0];
    expect(rating.items).toEqual({enjoy: 2, satisfying: null, more: null, curious: null, why: null, control: null, touch: null});
    // the offer says what free play is, and has a clear way to stop
    const card = await page.locator('#ptFree').innerText();
    expect(card).toContain('FREE PLAY');
    expect(card).toMatch(/carry on with any site/i);
    expect(card).toMatch(/from the list/);
    expect(card).not.toMatch(/watch|menu/i);
    await page.click('#ptFreeStop');
    await page.waitForSelector('#ptEnd.on');
    const ev = await log(page);
    expect(types(ev).slice(-3)).toEqual(['free_offer', 'free_end', 'session_end']);
    expect(ofType(ev, 'free_end')[0]).toMatchObject({reason: 'declined', totalMs: 0, sites: 0});
    expect(ofType(ev, 'rating').length).toBe(1);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 90_000);

  it('free play keeps a stop button on screen (44 px or more, clear of the game\'s buttons and side panels), and the list of sites has one too', async () => {
    const {page, errors} = await open();
    await setup(page, 'F01');
    await endPartFromPanel(page);
    await rate(page, 'play', 3);
    expect(await page.locator('#ptFreeDone').isVisible(), 'not before free play').toBe(false);
    await page.click('#ptFreePlay');
    await page.waitForSelector('#sites:not([hidden])');
    // on the list: its own button beside the close button, and the one on screen is hidden under the list
    expect(await page.locator('#ptDone').isVisible()).toBe(true);
    expect(await page.locator('#ptFreeDone').isVisible()).toBe(false);
    const clear = (sel: string, others: string) =>
      page.evaluate(([s, o]: string[]) => {
        const r = document.querySelector(s)!.getBoundingClientRect();
        const hit: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>(o)) {
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
          if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) hit.push(el.id || el.className || el.tagName);
        }
        return {hit, r: {x: r.left, y: r.top, w: r.width, h: r.height}};
      }, [sel, others]);
    const onList = await clear('#ptDone', '#closeB, #sites .band b, #sites .band span');
    expect(onList.hit).toEqual([]);
    expect(onList.r.h).toBeGreaterThanOrEqual(44);
    await page.click('#sites .band[data-site="1"]');
    await planning(page, 1);
    const stop = await clear('#ptFreeDone', '#app button:not(#ptFreeDone):not(.band):not(#closeB):not(#ptFacBtn), .sSide, .sPlan, #sCue, #sLetGo');
    expect(stop.r.h).toBeGreaterThanOrEqual(44);
    expect(stop.r.y + stop.r.h).toBeLessThanOrEqual(PHONE.height);
    expect(stop.hit).toEqual([]);
    // playing on works as in the part
    await tapCol(page, 1, 1, 0);
    expect(await money(page)).toBe('$2,300');
    // ... and the result screen's retry button and score are clear of it too
    await detonate(page);
    expect((await clear('#ptFreeDone', '#retryB, #sScore, #det, .sHead')).hit).toEqual([]);
    await page.click('#ptFreeDone');
    await page.waitForSelector('#ptEnd.on');
    expect(await page.locator('#ptFreeDone').isVisible()).toBe(false);
    expect(ofType(await log(page), 'free_end')[0]).toMatchObject({reason: 'done', sites: 1, loads: 1, results: 1});
    expect(errors).toEqual([]);
    await page.context().close();
  }, 120_000);

  it('keeps a session on the device for the next facilitator screen, and deletes it on request', async () => {
    const {page} = await open();
    await setup(page, 'S01');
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
