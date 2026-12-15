/**
 * The hosted sink in the built playtest bundle, in headless Chromium, with a mock of
 * the host's `window.claude` installed before the page runs (its `use()` answers
 * after a delay, as the real one does). Also: a strict content-security policy that
 * allows only the page's own origin, no test hook, and no request that leaves it.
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
import {parseJsonl, type TeleEvent} from '../src/app/playtest/telemetry.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

interface MockCfg {
  /** No window.claude at all. */
  absent?: boolean;
  /** Milliseconds before use(name) answers. */
  delay?: Record<string, number>;
  dbNull?: boolean;
  /** 'false': isOwner() says false; 'null': use('user') gives null. */
  owner?: 'false' | 'null';
  downloads?: 'null';
  /** Fail writes to paths containing `match`, `times` times (after `skip` matching calls), with this code. */
  fail?: {match: string; code: string; times: number; skip?: number};
}

/** Installed in the page before its own scripts: the host's window.claude, with a database that records every write. */
function installMock(cfg: MockCfg): void {
  const state = {docs: {} as Record<string, Any>, calls: [] as {path: string; bytes: number}[], n: 0, inflight: 0, maxInflight: 0, saved: [] as Any[], uses: {} as Record<string, number>, failed: 0, matched: 0, csp: [] as string[]};
  (window as Any).__mock = state;
  document.addEventListener('securitypolicyviolation', (e) => state.csp.push(e.violatedDirective + ' ' + e.blockedURI));
  if (cfg.absent) return;
  const SEG = /^[A-Za-z0-9_.~:@+-]{1,200}$/;
  const db = {
    doc(p: string) {
      const parts = p.split('/');
      if (parts.length % 2 !== 0 || !parts.every((x) => SEG.test(x))) throw new TypeError('bad path ' + p);
      const run = async (body: object, kind: string) => {
        state.n++;
        state.inflight++;
        state.maxInflight = Math.max(state.maxInflight, state.inflight);
        try {
          await new Promise((r) => setTimeout(r, 5));
          const bytes = new TextEncoder().encode(JSON.stringify(body)).length;
          const f = cfg.fail;
          if (f && p.includes(f.match)) {
            const k = state.matched++;
            if (k >= (f.skip ?? 0) && k < (f.skip ?? 0) + f.times) {
              state.failed++;
              throw {code: f.code, message: 'mock ' + f.code};
            }
          }
          if (bytes > 256 * 1024) throw {code: 'invalid_argument', message: 'too big'};
          if (kind === 'update' && !(p in state.docs)) throw {code: 'invalid_argument', message: 'missing'};
          state.calls.push({path: p, bytes});
          state.docs[p] = JSON.parse(JSON.stringify(body));
        } finally {
          state.inflight--;
        }
      };
      return {set: (b: object) => run(b, 'set'), update: (b: object) => run(b, 'update')};
    },
  };
  const ns = (name: string): unknown => {
    if (name === 'db') return cfg.dbNull ? null : db;
    if (name === 'user') return cfg.owner === 'null' ? null : {isOwner: async () => cfg.owner !== 'false'};
    if (name === 'downloads') return cfg.downloads === 'null' ? null : {save: async (f: Any) => void state.saved.push(f)};
    return null;
  };
  const claude = Object.freeze({use: (name: string) => new Promise((res) => (state.uses[name] = (state.uses[name] ?? 0) + 1, setTimeout(() => res(ns(name)), cfg.delay?.[name] ?? 150)))});
  Object.defineProperty(window, 'claude', {value: claude, writable: false});
}

const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'";

describe('hosted sink in the playtest bundle', () => {
  let outDir = '';
  let server: PreviewServer;
  let browser: Any;
  let origin = '';

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'bp-playtest-db-'));
    await build({root: GAME_DIR, mode: 'playtest', logLevel: 'warn', build: {outDir, emptyOutDir: true}});
    server = await preview({root: GAME_DIR, mode: 'playtest', build: {outDir}, preview: {port: 4230, strictPort: false, host: '127.0.0.1'}});
    origin = new URL(server.resolvedUrls!.local[0]).origin;
    browser = await loadPlaywright().chromium.launch();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    server?.httpServer.close();
    if (outDir) rmSync(outDir, {recursive: true, force: true});
  });

  const newContext = (csp = false) =>
    browser.newContext({viewport: PHONE, deviceScaleFactor: 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write']}).then(async (ctx: Any) => {
      if (csp)
        await ctx.route('**/*', async (route: Any) => {
          const r = await route.fetch();
          await route.fulfill({response: r, headers: {...r.headers(), 'content-security-policy': CSP}});
        });
      return ctx;
    });
  async function openIn(ctx: Any, cfg: MockCfg) {
    const page = await ctx.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('request', (r: Any) => requests.push(r.url()));
    page.on('pageerror', (e: Error) => errors.push(e.message));
    page.on('console', (m: Any) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(installMock, cfg);
    await page.goto(origin + '/', {waitUntil: 'load'});
    return {page, requests, errors};
  }
  const open = async (cfg: MockCfg, csp = false) => {
    const ctx = await newContext(csp);
    return {ctx, ...(await openIn(ctx, cfg))};
  };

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
  /** The code, START, then the game's title: a hold on the button brings the word down and the first site comes in. */
  const startSession = async (page: Any, code: string) => {
    await page.fill('#ptCode', code);
    await page.click('#ptStart');
    await page.waitForSelector('#det.open', {timeout: 10_000});
    await hold(page, '#det', 900);
    await planning(page, 0);
  };
  /** A tap on a column of the first site: a charge. */
  const tapFirst = (page: Any) => {
    const p = sunColumnPoint(0, 0, 2, PHONE);
    return page.mouse.click(p.x, p.y);
  };
  /** A short session: start, one charge, end the session from the facilitator's panel. */
  async function quickSession(page: Any, code: string) {
    await startSession(page, code);
    await tapFirst(page);
    await hold(page, '#ptFacBtn', 1500);
    await page.click('#ptEndSession');
    await page.click('#ptEndSession');
    await page.waitForSelector('#ptEnd.on');
  }
  const rate = async (page: Any, mode: 'play') => {
    await page.waitForSelector('#ptRate.on');
    for (const it of itemsFor(mode)) await page.click(`#ptRate button[data-item=${it.id}][data-v="4"]`);
    await page.click('#ptRateGo');
  };
  /** The whole thing: play (one detonation), the rating, free play (another site from the list, then stop). */
  async function fullSession(page: Any, code: string) {
    await startSession(page, code);
    await tapFirst(page);
    await page.waitForSelector('#det.open', {timeout: 5000});
    await hold(page, '#det', 1150);
    await page.waitForSelector('#sHead:not([hidden])', {timeout: 60_000});
    await hold(page, '#ptFacBtn', 1500);
    await page.click('#ptEndPart');
    await page.click('#ptEndPart');
    await rate(page, 'play');
    await page.waitForSelector('#ptFree.on');
    await page.click('#ptFreePlay');
    await page.waitForSelector('#sites:not([hidden])');
    await page.click('#sites .band[data-site="1"]');
    await planning(page, 1);
    await page.click('#ptFreeDone');
    await page.waitForSelector('#ptEnd.on');
  }

  const mock = (page: Any): Promise<Any> => page.evaluate(() => JSON.parse(JSON.stringify((window as Any).__mock)));
  /** The local log as stored (the same text Copy gives once flushed). */
  const stored = async (page: Any): Promise<string> => {
    await page.waitForTimeout(1000);
    return page.evaluate(() => {
      const ids: string[] = JSON.parse(localStorage.getItem('bp-playtest/index') || '[]');
      return ids.map((id) => localStorage.getItem('bp-playtest/session/' + id) || '').join('');
    });
  };
  const waitSaved = (page: Any, timeout = 30_000) =>
    page.waitForFunction(
      () => {
        const docs = (window as Any).__mock.docs as Record<string, Any>;
        const h = Object.values(docs).find((d: Any) => d.status);
        if (!h || h.status !== 'ended') return false;
        const n = Object.entries(docs).filter(([k]) => k.includes('/chunks/')).reduce((a, [, v]: [string, Any]) => a + v.events.length, 0);
        const ids: string[] = JSON.parse(localStorage.getItem('bp-playtest/index') || '[]');
        const local = ids.map((id) => localStorage.getItem('bp-playtest/session/' + id) || '').join('').split('\n').filter(Boolean).length;
        return n === h.events && n === local;
      },
      null,
      {timeout},
    );
  const dbEvents = (m: Any): TeleEvent[] =>
    Object.entries(m.docs as Record<string, Any>)
      .filter(([k]) => k.includes('/chunks/'))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .flatMap(([, v]) => v.events as TeleEvent[]);
  const endText = (page: Any) => page.locator('#ptEnd .ptSaveText').innerText();
  const endWhy = (page: Any) => page.locator('#ptEnd .ptSaveWhy').innerText();

  it('owner, healthy database: a full session is saved once and in order, equal to the Copy export; under a strict CSP; no hook; nothing leaves the origin', async () => {
    const {ctx, page, requests, errors} = await open({}, true);
    await fullSession(page, 'P01');
    await waitSaved(page);
    await page.waitForFunction(() => document.querySelector('#ptEnd .ptSaveText')!.textContent === 'All saved', null, {timeout: 10_000});
    const m = await mock(page);
    // Copy export (from the click) against what the database holds
    await page.locator('#ptEnd button', {hasText: 'Copy data'}).click();
    await page.waitForFunction(() => /^Copied/.test(document.querySelector('#ptEnd .ptstat')!.textContent || ''));
    const copied: string = await page.evaluate(() => navigator.clipboard.readText());
    const local = parseJsonl(copied);
    const inDb = dbEvents(m);
    expect(inDb).toEqual(local);
    expect(inDb.map((e) => e.seq)).toEqual(inDb.map((_, i) => i));
    expect(new Set(inDb.map((e) => e.session)).size).toBe(1);
    expect(inDb.at(-1)!.type).toBe('session_end');
    // paths, sizes, one write at a time
    const paths = Object.keys(m.docs);
    expect(paths.filter((p) => !p.includes('/chunks/'))).toEqual([`sessions/${inDb[0].session}`]);
    expect(paths.every((p) => p.split('/').length % 2 === 0)).toBe(true);
    expect(m.maxInflight).toBe(1);
    // each namespace was asked for once, at page load, however long the session
    expect(m.uses).toEqual({db: 1, user: 1, downloads: 1});
    expect(Math.max(...m.calls.map((c: Any) => c.bytes))).toBeLessThanOrEqual(64 * 1024);
    const header = m.docs[`sessions/${inDb[0].session}`];
    expect(header).toMatchObject({v: 1, code: 'P01', status: 'ended', modeOrder: ['play'], pickVariant: 'design', events: inDb.length, chunks: paths.length - 1, device: {viewport: {w: PHONE.width, h: PHONE.height}}});
    expect(header.endedAt).toBe(inDb.at(-1)!.at);
    // the Download button saves through the host, as .txt, with the same JSON Lines
    await page.locator('#ptEnd button', {hasText: 'Download file'}).click();
    await page.waitForFunction(() => (window as Any).__mock.saved.length === 1);
    const saved = (await mock(page)).saved[0];
    expect(saved.filename).toMatch(/^breakpoint-playtest-P01-.*\.txt$/);
    expect(saved.data).toBe(copied);
    // numbers for the report
    const bytes = m.calls.reduce((a: number, c: Any) => a + c.bytes, 0);
    console.log(`full scripted session: ${inDb.length} events, ${copied.length} bytes as JSON Lines, ${paths.length - 1} chunk(s), ${m.calls.length} writes, ${bytes} bytes sent`);
    // sandbox: no hook, no foreign request, no CSP violation, no error
    expect(await page.evaluate(() => '__bp' in window)).toBe(false);
    expect(requests.filter((u) => !u.startsWith(origin + '/') && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([]);
    expect(m.csp).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  }, 240_000);

  it('use("db") answering null after 2 s: the session runs, everything stays local, Copy works, Download is hidden when the host has no saver', async () => {
    const {ctx, page, errors} = await open({dbNull: true, delay: {db: 2000}, downloads: 'null'});
    await page.waitForTimeout(300);
    expect(await page.locator('#ptSetup .ptSaveText').innerText()).toBe('Connecting to your page…');
    await quickSession(page, 'P02');
    // the host answers null 2 s after the page loads; the status line follows within a second
    await page.waitForFunction(() => /phone only/.test(document.querySelector('#ptEnd .ptSaveText')!.textContent || ''), null, {timeout: 10_000});
    expect(await endText(page)).toBe('Saving on this phone only: use Copy at the end');
    expect(await endWhy(page)).toMatch(/no connection to your page/);
    expect(Object.keys((await mock(page)).docs)).toEqual([]);
    await page.locator('#ptEnd button', {hasText: 'Copy data'}).click();
    await page.waitForFunction(() => /^Copied/.test(document.querySelector('#ptEnd .ptstat')!.textContent || ''));
    const copied: string = await page.evaluate(() => navigator.clipboard.readText());
    expect(parseJsonl(copied).at(-1)!.type).toBe('session_end');
    expect(await page.locator('#ptEnd button', {hasText: 'Download file'}).isVisible()).toBe(false);
    expect(errors).toEqual([]);
    await ctx.close();
  }, 90_000);

  it('window.claude absent (plain browser): local only, and the page keeps its own download', async () => {
    const {ctx, page, errors} = await open({absent: true});
    expect(await page.locator('#ptSetup .ptSaveText').innerText()).toBe('Saving on this phone only: use Copy at the end');
    await quickSession(page, 'P03');
    expect(await endText(page)).toBe('Saving on this phone only: use Copy at the end');
    expect(await endWhy(page)).toMatch(/not running inside your page/);
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#ptEnd button', {hasText: 'Download file'}).click()]);
    expect(download.suggestedFilename()).toMatch(/\.jsonl$/);
    expect(parseJsonl(readFileSync(await download.path(), 'utf8')).at(-1)!.type).toBe('session_end');
    expect(errors).toEqual([]);
    await ctx.close();
  }, 90_000);

  it('the first write rejected with invalid_argument: switched off for the visit, with the reason, local intact', async () => {
    const {ctx, page} = await open({fail: {match: 'sessions/', code: 'invalid_argument', times: 1000}});
    await quickSession(page, 'P04');
    await page.waitForTimeout(500);
    expect(await endText(page)).toBe('Saving on this phone only: use Copy at the end');
    expect(await endWhy(page)).toMatch(/may not save/);
    const m = await mock(page);
    expect(m.docs).toEqual({});
    expect(m.failed).toBe(1);
    expect(parseJsonl(await stored(page)).at(-1)!.type).toBe('session_end');
    await ctx.close();
  }, 90_000);

  it('unavailable once: retried, and every event is saved exactly once', async () => {
    const {ctx, page} = await open({fail: {match: '/chunks/', code: 'unavailable', times: 1}});
    await quickSession(page, 'D05');
    await waitSaved(page, 40_000);
    const m = await mock(page);
    expect(m.failed).toBe(1);
    const local = parseJsonl(await stored(page));
    expect(dbEvents(m)).toEqual(local);
    await page.waitForFunction(() => document.querySelector('#ptEnd .ptSaveText')!.textContent === 'All saved', null, {timeout: 10_000});
    await ctx.close();
  }, 90_000);

  it('quota_exceeded: stops creating documents and says the page is full', async () => {
    const {ctx, page} = await open({fail: {match: '/chunks/', code: 'quota_exceeded', times: 1000}});
    await quickSession(page, 'D06');
    await page.waitForFunction(() => /phone only/.test(document.querySelector('#ptEnd .ptSaveText')!.textContent || ''), null, {timeout: 10_000});
    expect(await endWhy(page)).toMatch(/full/);
    const m = await mock(page);
    expect(Object.keys(m.docs).every((k) => !k.includes('/chunks/'))).toBe(true);
    expect(m.failed).toBe(1);
    await ctx.close();
  }, 90_000);

  it('isOwner() false: not one write is attempted, and the reason says so', async () => {
    const {ctx, page} = await open({owner: 'false'});
    await page.waitForFunction(() => /not the owner/.test(document.querySelector('#ptSetup .ptSaveWhy')!.textContent || ''), null, {timeout: 10_000});
    await quickSession(page, 'D07');
    expect(await endText(page)).toBe('Saving on this phone only: use Copy at the end');
    expect(await endWhy(page)).toMatch(/not the owner/);
    const m = await mock(page);
    expect(m.n).toBe(0);
    expect(m.docs).toEqual({});
    await ctx.close();
  }, 90_000);

  it('a reload in the middle of a session, then "Save to page" sends what the page lacks, once', async () => {
    const ctx = await newContext();
    // first visit: no connection to the page, so nothing is saved; the session is left unfinished
    const first = await openIn(ctx, {dbNull: true});
    await startSession(first.page, 'D08');
    await tapFirst(first.page);
    expect(parseJsonl(await stored(first.page)).some((e) => e.type === 'pick_up')).toBe(true);
    await first.page.close();
    // second visit: the host answers, and the setup screen offers the rest
    const second = await openIn(ctx, {});
    await second.page.waitForSelector('#ptResume button[data-session]', {timeout: 15_000});
    // what the first visit left on the phone (closing the page added its last event)
    const local1 = parseJsonl(await stored(second.page));
    expect(local1.length).toBeGreaterThan(5);
    expect(await second.page.locator('#ptResume').innerText()).toMatch(new RegExp(`${local1.length} events not on your page`));
    expect(await second.page.locator('#ptSetup .ptSaveText').innerText()).toBe('Connected: sessions will be saved to your page');
    await second.page.click('#ptResume button[data-session]');
    await second.page.waitForFunction(() => Object.keys((window as Any).__mock.docs).some((k) => k.includes('/chunks/')), null, {timeout: 15_000});
    await second.page.waitForFunction(() => document.querySelector('#ptResume button')?.textContent === 'Saved', null, {timeout: 15_000});
    const m = await mock(second.page);
    expect(dbEvents(m)).toEqual(local1);
    const header = Object.values(m.docs).find((d: Any) => d.status) as Any;
    expect(header).toMatchObject({status: 'open', code: 'D08', events: local1.length});
    // a third visit with a fresh mock database: the saved-progress record means nothing is offered again
    await second.page.reload({waitUntil: 'load'});
    await second.page.waitForFunction(() => /^Connected/.test(document.querySelector('#ptSetup .ptSaveText')!.textContent || ''), null, {timeout: 15_000});
    await second.page.waitForTimeout(1500);
    expect(await second.page.locator('#ptResume button').count()).toBe(0);
    expect(second.requests.filter((u) => !u.startsWith(origin + '/'))).toEqual([]);
    expect(await second.page.evaluate(() => '__bp' in window)).toBe(false);
    await ctx.close();
  }, 120_000);
});
