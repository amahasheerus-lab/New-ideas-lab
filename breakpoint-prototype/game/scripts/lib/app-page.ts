/**
 * Builds the app and serves it, so scripts and tests can open it in headless Chromium.
 * `url` is the classic page (classic.html, the game before the owner's design), which these
 * scripts and tests measure; `sunUrl` is the owner's design (index.html).
 */
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from './chromium.ts';

// Playwright's types are not loaded here; see chromium.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

export interface AppServer {
  /** The classic page. */
  url: string;
  /** The owner's design (index.html). */
  sunUrl: string;
  browser: Any;
  /** Opens the app at a viewport size; `?test` exposes the test hook. */
  open(vp: {width: number; height: number}, query?: string, init?: string): Promise<Any>;
  close(): Promise<void>;
}

/** `existingDist`: serve a build that is already made (to measure an older version). */
export async function startApp(existingDist?: string): Promise<AppServer> {
  const outDir = existingDist ?? mkdtempSync(path.join(tmpdir(), 'bp-app-'));
  if (!existingDist) await build({root: GAME_DIR, logLevel: 'warn', build: {outDir, emptyOutDir: true}});
  const server: PreviewServer = await preview({root: GAME_DIR, build: {outDir}, preview: {port: 4190, strictPort: false, host: '127.0.0.1'}});
  const browser: Any = await loadPlaywright().chromium.launch();
  const root = server.resolvedUrls!.local[0];
  // A build from before the design has the classic page as its index.html.
  const url = existsSync(path.join(outDir, 'classic.html')) ? root + 'classic.html' : root;
  return {
    url,
    sunUrl: root,
    browser,
    async open(vp, query = '?test&cosmeticSeed=1', init) {
      const ctx = await browser.newContext({viewport: vp, deviceScaleFactor: 1});
      const page = await ctx.newPage();
      if (init) await page.addInitScript(init);
      await page.goto(url + query, {waitUntil: 'load'});
      return page;
    },
    async close() {
      await browser.close();
      server.httpServer.close();
      if (!existingDist) rmSync(outDir, {recursive: true, force: true});
    },
  };
}
