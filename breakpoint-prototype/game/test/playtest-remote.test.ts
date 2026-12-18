/**
 * The remote playtest build (vite --mode android: the Android test app's page) in
 * headless Chromium at phone size. With no facilitator, the first screen gives the
 * information and asks for consent, the list of sites offers a stop during the part,
 * questions follow free play, and the last screen sends every stored session from
 * the phone (in a browser, where Android's share sheet is not there, as a download).
 * The game itself is the frozen count build, as in playtest-app.test.ts.
 */
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import {PHONE, sunColumnPoint} from '../scripts/lib/screen.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {itemsFor} from '../src/app/playtest/ratings.config.ts';
import {CHOICE_QUESTIONS, CONSENT, INFO, INTRO, REMOTE_QUESTIONS_VERSION, REMOTE_SHEET_VERSION} from '../src/app/playtest/remote.ts';
import {parseJsonl, type TeleEvent} from '../src/app/playtest/telemetry.ts';
import {bySession, report, summarise, type Ev} from '../scripts/lib/playtest-summary.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe('remote playtest build (the Android test app) in the browser', () => {
  let outDir = '';
  let server: PreviewServer;
  let browser: Any;
  let origin = '';

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'bp-remote-'));
    await build({root: GAME_DIR, mode: 'android', logLevel: 'warn', build: {outDir, emptyOutDir: true}});
    server = await preview({root: GAME_DIR, mode: 'android', build: {outDir}, preview: {port: 4230, strictPort: false, host: '127.0.0.1'}});
    origin = new URL(server.resolvedUrls!.local[0]).origin;
    browser = await loadPlaywright().chromium.launch();
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    server?.httpServer.close();
    if (outDir) rmSync(outDir, {recursive: true, force: true});
  });

  async function open(): Promise<{page: Any; requests: string[]; errors: string[]}> {
    const ctx = await browser.newContext({viewport: PHONE, deviceScaleFactor: 1, acceptDownloads: true});
    const page = await ctx.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('request', (r: Any) => requests.push(r.url()));
    page.on('pageerror', (e: Error) => errors.push(e.message));
    page.on('console', (m: Any) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(origin + '/', {waitUntil: 'load'});
    return {page, requests, errors};
  }
  const hold = async (page: Any, sel: string, ms: number) => {
    const b = await page.locator(sel).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  const planning = async (page: Any, site: number) => {
    await page.waitForFunction((name: string) => {
      const p = document.getElementById('sPlan')!;
      return !p.hidden && document.getElementById('sName')!.textContent === name;
    }, LEVELS[site].name, {timeout: 30_000});
    await page.waitForTimeout(1100);
  };
  const playTitle = async (page: Any) => {
    await page.waitForSelector('#det.open', {timeout: 10_000});
    await hold(page, '#det', 900);
    await planning(page, 0);
  };
  const tapCol = (page: Any, site: number, floor: number, ci: number) => {
    const p = sunColumnPoint(site, floor, ci, PHONE);
    return page.mouse.click(p.x, p.y);
  };
  const detonate = async (page: Any) => {
    await page.waitForSelector('#det.open', {timeout: 5000});
    await hold(page, '#det', 1150);
    await page.waitForSelector('#sHead:not([hidden])', {timeout: 60_000});
  };
  const rate = async (page: Any, value: number) => {
    await page.waitForSelector('#ptRate.on');
    for (const it of itemsFor('play')) await page.click(`#ptRate button[data-item=${it.id}][data-v="${value}"]`);
    await page.click('#ptRateGo');
  };
  /** Ticks the three boxes and types the code; START is then enabled. */
  const consentAndCode = async (page: Any, code: string) => {
    for (const c of CONSENT) await page.check('#ptConsent-' + c.id);
    await page.fill('#ptCode', code);
  };
  /** The list of sites, then its stop, tapped twice. */
  const stopFromList = async (page: Any) => {
    await page.click('#pauseB');
    await page.waitForSelector('#sites:not([hidden])');
    await page.click('#ptStopPart');
    expect(await page.locator('#ptStopPart').innerText()).toBe('Tap again to stop');
    await page.click('#ptStopPart');
  };
  /** SEND RESULTS: in a browser it falls back to a download, whose file is read back. */
  const sendAndRead = async (page: Any): Promise<{name: string; events: TeleEvent[]}> => {
    await page.waitForSelector('#ptEnd.on');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ptSend')]);
    const file = await dl.path();
    return {name: dl.suggestedFilename(), events: parseJsonl(readFileSync(file, 'utf8'))};
  };

  it('starts only with all three boxes ticked and a code, shows the information, and has no facilitator panel and no third-party request', async () => {
    const {page, requests, errors} = await open();
    await page.waitForSelector('#ptSetup.on');
    const text: string = await page.locator('#ptSetup').innerText();
    expect(text).toContain(INTRO);
    for (const sec of INFO) for (const p of sec.paras) expect(text).toContain(p);
    expect(await page.locator('#ptStart').isDisabled()).toBe(true);
    await page.fill('#ptCode', 'P08');
    expect(await page.locator('#ptStart').isDisabled(), 'a code alone').toBe(true);
    await page.check('#ptConsent-read');
    await page.check('#ptConsent-adult');
    expect(await page.locator('#ptStart').isDisabled(), 'two boxes of three').toBe(true);
    await page.check('#ptConsent-agree');
    expect(await page.locator('#ptStart').isDisabled()).toBe(false);
    await page.uncheck('#ptConsent-adult');
    expect(await page.locator('#ptStart').isDisabled(), 'a box unticked again').toBe(true);
    await page.check('#ptConsent-adult');
    await page.fill('#ptCode', 'Anna');
    expect(await page.locator('#ptStart').isDisabled(), 'a name is not a code').toBe(true);
    expect(await page.locator('#ptFacBtn').count()).toBe(0);
    // no card scrolls sideways at phone size
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ov.pt.on .card')].filter((c) => c.scrollWidth > c.clientWidth + 0.5).length)).toBe(0);
    expect(requests.filter((u) => !u.startsWith(origin))).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  it('runs a whole session without a facilitator: stop from the list, rating, no free play, the questions, and the file sent from the last screen', async () => {
    const {page, requests, errors} = await open();
    await consentAndCode(page, 'p08');
    await page.click('#ptStart');
    await page.waitForFunction(() => !document.getElementById('ptSetup')!.classList.contains('on'));
    await playTitle(page);
    // Site 01 with its answer, then NEXT; Site 02 (hint-free) with its par plan: three stars.
    await tapCol(page, 0, 0, 2);
    await detonate(page);
    await page.waitForTimeout(400);
    await hold(page, '#det', 120);
    await planning(page, 1);
    await tapCol(page, 1, 1, 2);
    await detonate(page);
    // On to Site 03, where the tester stops the part from the list of sites (the facilitator's job in person), rates it and declines free play.
    await page.waitForTimeout(400);
    await hold(page, '#det', 120);
    await planning(page, 2);
    await stopFromList(page);
    await rate(page, 4);
    await page.waitForSelector('#ptFree.on');
    await page.click('#ptFreeStop');
    // The questions: a reason for Site 02, three choices and anything else.
    await page.waitForSelector('#ptAsk.on');
    expect(await page.locator('#ptAskReasons textarea').count()).toBe(1);
    expect(await page.locator('#ptAskReasons textarea').getAttribute('data-site')).toBe('1');
    expect(await page.locator('#ptAskReasons').innerText()).toContain('02 PLINTH BLOCK');
    await page.fill('#ptAskReasons textarea', 'The bottom columns were steel, so I cut one floor up on the zone side.');
    await page.click('#ptAsk button[data-q=random][data-v=no]');
    await page.click('#ptAsk button[data-q=lost][data-v=yes]');
    await page.click('#ptAsk button[data-q=accidental][data-v=no]');
    await page.fill('#ptAskOther', 'Fun.');
    await page.click('#ptAskGo');
    const {name, events} = await sendAndRead(page);
    expect(name).toMatch(/^breakpoint-playtest-P08-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.txt$/);
    expect(await page.locator('#ptSendStatus').innerText()).toMatch(/^Download started: \d+ events$/);

    const start = events.find((e) => e.type === 'session_start')!;
    expect(start.code).toBe('P08');
    expect(start.flow).toBe('remote');
    expect(start.consent).toEqual({version: REMOTE_SHEET_VERSION, read: true, adult: true, agree: true});
    expect(events.find((e) => e.type === 'device')).toMatchObject({platform: 'web'});
    expect(events.find((e) => e.type === 'part_end')).toMatchObject({reason: 'tester_stop'});
    expect(events.find((e) => e.type === 'questions_shown')).toMatchObject({version: REMOTE_QUESTIONS_VERSION, sites: [1]});
    const answers = events.find((e) => e.type === 'remote_answers')!;
    expect(answers).toMatchObject({version: REMOTE_QUESTIONS_VERSION, random: 'no', lost: 'yes', accidental: 'no', other: 'Fun.'});
    expect(answers.reasons).toEqual([{site: 1, text: 'The bottom columns were steel, so I cut one floor up on the zone side.'}]);
    expect(events.at(-1)!.type).toBe('session_end');
    expect(events.map((e) => e.type)).not.toContain('facilitator_open');

    // The summary reads the answers into the gate: the reason is coded by hand, Yes to unsure counts as lost.
    const [s] = bySession(events as unknown as Ev[]).map((ev) => summarise(ev));
    expect(s.remote).toMatchObject({consent: {read: true, adult: true, agree: true}, platform: 'web', answers: {random: 'no', lost: 'yes', accidental: 'no'}});
    expect(s.gate.hintFreeThree).toEqual([1]);
    expect(s.gate.theory).toEqual([{site: 1, text: 'The bottom columns were steel, so I cut one floor up on the zone side.'}]);
    expect(s.gate.confused).toBe(true);
    expect(s.gate.accidental).toBe(0);
    expect(report([s])).toContain('Remote: consent ');
    expect(requests.filter((u) => !u.startsWith(origin))).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 180_000);

  it('asks the general question when no hint-free site has three stars, asks once before skipping, and sends an earlier interrupted start with the new one', async () => {
    const {page, errors} = await open();
    // An interrupted first start: the app is closed on the title.
    await consentAndCode(page, 'P09');
    await page.click('#ptStart');
    await page.waitForSelector('#det.open', {timeout: 10_000});
    await page.waitForTimeout(1200);
    await page.reload({waitUntil: 'load'});
    await page.waitForSelector('#ptSetup.on');
    expect(await page.locator('#ptEarlier').innerText()).toContain('earlier start');
    // The second start: stop at once, skip the rating, decline free play.
    await consentAndCode(page, 'P09');
    await page.click('#ptStart');
    await playTitle(page);
    await stopFromList(page);
    await page.waitForSelector('#ptRate.on');
    await page.click('#ptRateGo');
    await page.click('#ptRateGo');
    await page.waitForSelector('#ptFree.on');
    await page.click('#ptFreeStop');
    await page.waitForSelector('#ptAsk.on');
    expect(await page.locator('#ptAskReasons textarea').getAttribute('data-site')).toBe('none');
    // CONTINUE with nothing answered reminds once; the second press skips.
    await page.click('#ptAskGo');
    expect(await page.locator('#ptAskMsg').innerText()).toBe(`${CHOICE_QUESTIONS.length} not answered. Answer them, or press CONTINUE again to skip.`);
    expect(await page.locator('#ptAsk').evaluate((el: HTMLElement) => el.classList.contains('on'))).toBe(true);
    await page.click('#ptAskGo');
    const {events} = await sendAndRead(page);
    const sessions = bySession(events as unknown as Ev[]);
    expect(sessions.length, 'the interrupted start and the full one').toBe(2);
    const answers = events.find((e) => e.type === 'remote_answers')!;
    expect(answers).toMatchObject({random: null, lost: null, accidental: null, other: ''});
    expect(answers.reasons).toEqual([{site: null, text: ''}]);
    const full = sessions.map((ev) => summarise(ev)).find((x) => x.remote?.answers)!;
    expect(full.gate.theory).toEqual([]);
    expect(full.gate.confused).toBe(false);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 180_000);

  it('keeps the information in playtest/REMOTE_TESTING.md word for word', () => {
    const doc = readFileSync(path.join(GAME_DIR, '..', 'playtest', 'REMOTE_TESTING.md'), 'utf8').replace(/\s+/g, ' ');
    for (const t of [INTRO, ...INFO.flatMap((s) => [s.head, ...s.paras]), ...CONSENT.map((c) => c.text), ...CHOICE_QUESTIONS.map((q) => q.text)]) expect(doc, t.slice(0, 40)).toContain(t);
  });
});
