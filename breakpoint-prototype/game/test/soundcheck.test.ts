/**
 * The sound check page (vite build --mode soundcheck): one self-contained file,
 * no outside requests, no test hook; every button plays without an error.
 */
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {build} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import type {Any} from '../scripts/lib/app-page.ts';

describe('sound check page', () => {
  let dir = '';
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'bp-soundcheck-'));
    await build({root: GAME_DIR, mode: 'soundcheck', logLevel: 'warn', build: {outDir: dir}});
  }, 120_000);
  afterAll(() => {
    if (dir) rmSync(dir, {recursive: true, force: true});
  });

  it('is one file with no outside URL and no test hook', () => {
    expect(readdirSync(dir)).toEqual(['index.html']);
    const html = readFileSync(path.join(dir, 'index.html'), 'utf8');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain('__bp');
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/);
    expect(html).toContain('Break and fall');
  });

  it('plays every button in Chromium without an error or a request', async () => {
    const browser: Any = await loadPlaywright().chromium.launch({args: ['--autoplay-policy=no-user-gesture-required']});
    try {
      const page: Any = await (await browser.newContext({viewport: {width: 393, height: 647}})).newPage();
      const errors: string[] = [], requests: string[] = [];
      page.on('pageerror', (e: Error) => errors.push(String(e)));
      page.on('console', (m: Any) => m.type() === 'error' && errors.push(m.text()));
      page.on('request', (r: Any) => requests.push(r.url()));
      await page.goto('file://' + path.join(dir, 'index.html'));
      const buttons = await page.locator('button').all();
      expect(buttons.length).toBe(17);
      for (const b of buttons) {
        const r = await b.boundingBox();
        expect(r.height).toBeGreaterThanOrEqual(44);
        await b.click();
      }
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
      expect(requests.filter((u) => !u.startsWith('file://'))).toEqual([]);
    } finally {
      await browser.close();
    }
  }, 120_000);
});
