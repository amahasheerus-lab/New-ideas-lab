/**
 * Smoke test of the classic page (classic.html, the game before the owner's design; the look
 * review build is made from it): builds it with Vite, loads it in headless Chromium at
 * phone size, places a plan by tapping columns, holds Detonate and waits for the
 * results sheet. It checks the wiring between screen, input and simulation, not
 * the physics (the other suites do that).
 */
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {LEVELS} from '../src/sim/levels.ts';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import {columnPoint, PHONE} from '../scripts/lib/screen.ts';

// Playwright's types are not loaded here; see scripts/lib/chromium.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe('classic page smoke test', () => {
  let outDir = '';
  let server: PreviewServer;
  let browser: Any;
  let page: Any;
  const errors: string[] = [];

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'bp-smoke-'));
    await build({root: GAME_DIR, logLevel: 'warn', build: {outDir, emptyOutDir: true}});
    server = await preview({root: GAME_DIR, build: {outDir}, preview: {port: 4180, strictPort: false, host: '127.0.0.1'}});
    browser = await loadPlaywright().chromium.launch();
    const ctx = await (browser as Any).newContext({viewport: PHONE, deviceScaleFactor: 1});
    page = await ctx.newPage();
    page.on('pageerror', (e: Error) => errors.push(e.message));
    page.on('console', (m: Any) => m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await page.goto(server.resolvedUrls!.local[0] + 'classic.html?cosmeticSeed=1', {waitUntil: 'load'});
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    server?.httpServer.close();
    if (outDir) rmSync(outDir, {recursive: true, force: true});
  });

  const tap = async (floor: number, ci: number) => {
    const p = columnPoint(0, floor, ci);
    await page.mouse.click(p.x, p.y);
  };
  const text = (sel: string): Promise<string> => page.locator(sel).innerText();

  it('shows the intro, then the planning screen for Site 01', async () => {
    expect(await page.locator('#intro').evaluate((e: HTMLElement) => e.classList.contains('on'))).toBe(true);
    await page.click('#startB');
    expect(await text('#siteName')).toBe('SIGNAL HOUSE');
    expect(await text('#budget')).toBe('$2,400');
    expect(await page.locator('#det').isDisabled()).toBe(true);
  });

  it('places, edits, removes and undoes charges by tapping columns', async () => {
    await tap(0, 0);
    expect(await text('#budget')).toBe('$1,900');
    expect(await page.locator('#det').isDisabled()).toBe(false);
    // a second tap on a rigged column removes its charge; Undo puts it back; its chip opens the editor, whose Remove takes it off too
    await tap(0, 0);
    expect(await page.locator('#edit.on').count()).toBe(0);
    expect(await text('#budget')).toBe('$2,400');
    await page.click('#undoB');
    expect(await text('#budget')).toBe('$1,900');
    await page.locator('#seqRow .sq').first().click();
    expect(await page.locator('#edit.on').count()).toBe(1);
    await page.click('#eDel');
    expect(await page.locator('#edit.on').count()).toBe(0);
    expect(await text('#budget')).toBe('$2,400');
    await tap(0, 0);
    await page.click('#t-kick');
    await tap(1, 2);
    expect(await text('#budget')).toBe('$1,000');
    await page.click('#undoB');
    expect(await text('#budget')).toBe('$1,900');
    await tap(1, 2);
    expect(await page.locator('#seqRow .sq').count()).toBe(2);
  });

  it('detonates on a hold and reaches the results sheet', async () => {
    const box = await page.locator('#det').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    expect(await text('#rTag')).toMatch(/SITE CLEARED|STRUCTURE HELD|DOWN, WITH DAMAGE/);
    expect(await page.locator('#rStars').getAttribute('aria-label')).toMatch(/^[0-3] of 3 stars$/);
    expect(await text('#rParS')).toBe(`2 of ${LEVELS[0].par} charge${LEVELS[0].par === 1 ? '' : 's'}`);
    expect(await text('#budget')).toBe('$1,000');
    expect(await page.locator('#rCrit .cr').count()).toBe(3);
  }, 90_000);

  it('retries the site from the results sheet, keeping the plan', async () => {
    await page.click('#retryB');
    await page.waitForTimeout(600);
    // Retry keeps the plan just played (two charges, $1,000 left).
    expect(await text('#budget')).toBe('$1,000');
    expect(await page.locator('#seqRow .sq').count()).toBe(2);
  });

  it('threw no errors', () => {
    expect(errors).toEqual([]);
  });
});
