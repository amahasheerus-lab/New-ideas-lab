/**
 * Compares the Vite build with the reference prototype (index.html) in headless
 * Chromium at 390 x 844, and measures frame times in both.
 *
 *   npm run compare   ->  reports/render.json and reports/render/*.png
 *
 * Planning screens should match almost pixel for pixel. Collapses differ because
 * the physics schedule and random streams differ (see DECISIONS.md), so for those
 * the script reports the differing share but nobody should expect zero.
 *
 * Both pages get the same seeded Math.random, a frozen clock for the still
 * shots (the charge marker pulses with the clock) and the same fonts. matter.js
 * for the prototype is served from node_modules instead of the CDN.
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {build, preview} from 'vite';
import {GAME_DIR, loadPlaywright} from './lib/chromium.ts';
import {columnPoint, PHONE} from './lib/screen.ts';
import {parsePlanId} from '../test/lib/plans.ts';

// Playwright is untyped here on purpose: scripts/lib/chromium.ts types only what the older scripts use.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const SEED = 20261211;
const PLANS = ['C0L>K1R', 'K0L>C0M>C1L', 'C0l>K0L>C1L'];
const OUT = path.join(GAME_DIR, 'reports/render');
const PROTOTYPE = pathToFileURL(path.join(GAME_DIR, '../index.html')).href;
const MATTER = path.join(GAME_DIR, 'node_modules/matter-js/build/matter.min.js');

/** Mulberry32, as in src/sim/rng.ts, installed as Math.random so both pages draw the same cosmetic numbers. */
const SEEDED_RANDOM = `(() => { let a = 0; const seed = (s) => { a = s >>> 0; }; seed(${SEED});
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__reseed = seed; })();`;
const FREEZE_CLOCK = `performance.now = () => 0;`;
/** Times every animation-frame callback (the game's whole frame: simulation, effects and drawing) and the gap between frames. */
const FRAME_TIMER = `(() => { const raf = window.requestAnimationFrame.bind(window); const ft = window.__ft = {on: false, cb: [], gap: []}; let last = 0;
  window.requestAnimationFrame = (f) => raf((ts) => { const t0 = performance.now(); f(ts); const t1 = performance.now(); if (ft.on) { ft.cb.push(t1 - t0); if (last) ft.gap.push(ts - last); } last = ts; }); })();`;

type Which = 'prototype' | 'build';

async function open(browser: Any, which: Which, url: string, opts: {frozen?: boolean; dpr?: number; timer?: boolean}): Promise<Any> {
  const ctx = await browser.newContext({viewport: PHONE, deviceScaleFactor: opts.dpr ?? 1});
  const page = await ctx.newPage();
  await page.addInitScript(SEEDED_RANDOM);
  if (opts.frozen) await page.addInitScript(FREEZE_CLOCK);
  if (opts.timer) await page.addInitScript(FRAME_TIMER);
  await page.route('**/matter.min.js', (r: Any) => r.fulfill({path: MATTER, contentType: 'text/javascript'}));
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.goto(which === 'build' ? `${url}?cosmeticSeed=${SEED}` : PROTOTYPE, {waitUntil: 'load'});
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  await page.waitForTimeout(400);
  (page as Any).errors = errors;
  return page;
}

async function place(page: Any, level: number, plan: string): Promise<void> {
  let tool = 'charge';
  for (const [f, c, t] of parsePlanId(plan, level)) {
    if (t !== tool) {
      await page.click(t === 'kick' ? '#t-kick' : '#t-charge');
      tool = t;
    }
    const p = columnPoint(level, f, c);
    await page.mouse.click(p.x, p.y);
  }
}

/** Opens site `level` from the menu. The prototype's random stream is reset in the same task, as the build does on every round. */
async function openSite(page: Any, level: number): Promise<void> {
  if (level === 0) return;
  await page.click('#pauseB');
  await page.evaluate(([seed, i]: number[]) => {
    (window as Any).__reseed(seed + i);
    (document.querySelector(`.site[data-i="${i}"]`) as HTMLElement).click();
  }, [SEED, level]);
  await page.waitForTimeout(300);
}

async function shot(page: Any, file: string): Promise<string> {
  const f = path.join(OUT, file);
  await page.screenshot({path: f});
  return f;
}

/** Share of pixels that differ between two PNGs, measured in the browser's own canvas. */
async function diff(page: Any, a: string, b: string, diffFile: string): Promise<{pixels: number; differing: number; share: number; over16: number; shareOver16: number}> {
  const enc = (f: string) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
  const r = await page.evaluate(
    async ([x, y]: string[]) => {
      const load = (src: string) => new Promise<HTMLImageElement>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.src = src;
      });
      const [A, B] = await Promise.all([load(x), load(y)]);
      const c = document.createElement('canvas');
      c.width = A.width;
      c.height = A.height;
      const g = c.getContext('2d', {willReadFrequently: true})!;
      g.drawImage(A, 0, 0);
      const da = g.getImageData(0, 0, c.width, c.height);
      g.drawImage(B, 0, 0);
      const db = g.getImageData(0, 0, c.width, c.height);
      const out = g.createImageData(c.width, c.height);
      let differing = 0, over16 = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        const d = Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i + 1] - db.data[i + 1]), Math.abs(da.data[i + 2] - db.data[i + 2]));
        if (d > 0) differing++;
        if (d > 16) over16++;
        const v = d > 0 ? 255 : 0;
        out.data[i] = v;
        out.data[i + 1] = d > 16 ? 255 : 0;
        out.data[i + 2] = 0;
        out.data[i + 3] = 255;
      }
      g.putImageData(out, 0, 0);
      const pixels = c.width * c.height;
      return {pixels, differing, share: differing / pixels, over16, shareOver16: over16 / pixels, png: c.toDataURL('image/png')};
    },
    [enc(a), enc(b)],
  );
  writeFileSync(path.join(OUT, diffFile), Buffer.from(r.png.split(',')[1], 'base64'));
  const {png: _png, ...rest} = r;
  void _png;
  return rest;
}

function stats(xs: number[]) {
  const s = [...xs].sort((p, q) => p - q);
  const at = (p: number) => (s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null);
  return {n: s.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: s.length ? +s[s.length - 1].toFixed(2) : null};
}

async function collapse(page: Any, level: number, plan: string, shots: {mid?: string; results?: string}): Promise<{frames: Any; resultsText: string}> {
  await place(page, level, plan);
  await page.evaluate(() => {
    const ft = (window as Any).__ft;
    if (ft) ft.on = true;
  });
  const box = await page.locator('#det').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  if (shots.mid) {
    await page.waitForTimeout(900);
    await shot(page, shots.mid);
  }
  await page.waitForSelector('#sheet.on', {timeout: 60_000});
  await page.waitForTimeout(800);
  const frames = await page.evaluate(() => {
    const ft = (window as Any).__ft;
    if (!ft) return null;
    ft.on = false;
    return {cb: ft.cb, gap: ft.gap};
  });
  if (shots.results) await shot(page, shots.results);
  const resultsText: string = await page.evaluate(() => `${document.getElementById('rTitle')!.textContent} | stars ${document.getElementById('rStars')!.getAttribute('aria-label')} | footprint ${document.getElementById('rZone')!.textContent} | score ${document.getElementById('rScore')!.textContent}`);
  return {frames, resultsText};
}

async function main(): Promise<void> {
  mkdirSync(OUT, {recursive: true});
  await build({root: GAME_DIR, logLevel: 'warn'});
  const server = await preview({root: GAME_DIR, preview: {port: 4173, strictPort: false, host: '127.0.0.1'}});
  const url = server.resolvedUrls!.local[0];
  const browser = await loadPlaywright().chromium.launch();
  const report: Any = {date: new Date().toISOString().slice(0, 10), viewport: PHONE, chromium: browser.version(), seed: SEED, plans: PLANS, stills: {}, collapses: {}, frameTimes: {}};
  const errors: string[] = [];
  try {
    // ---- still screens: should match almost exactly ----
    const pair = async (name: string, level: number, act: (p: Any) => Promise<void>) => {
      const files: Record<Which, string> = {prototype: '', build: ''};
      for (const which of ['prototype', 'build'] as Which[]) {
        const page = await open(browser, which, url, {frozen: true});
        await act(page);
        files[which] = await shot(page, `${which}-${name}.png`);
        errors.push(...(page.errors as string[]).map((e) => `${which}/${name}: ${e}`));
        await page.context().close();
      }
      const dp = await open(browser, 'build', url, {});
      report.stills[name] = await diff(dp, files.prototype, files.build, `diff-${name}.png`);
      await dp.context().close();
    };
    await pair('intro', 0, async () => {});
    await pair('menu', 0, async (p) => {
      await p.click('#startB');
      await p.click('#pauseB');
      await p.waitForTimeout(200);
    });
    for (let level = 0; level < 3; level++) {
      const tag = `site${level + 1}`;
      await pair(`${tag}-plan-empty`, level, async (p) => {
        await p.click('#startB');
        await openSite(p, level);
      });
      await pair(`${tag}-plan-placed`, level, async (p) => {
        await p.click('#startB');
        await openSite(p, level);
        await place(p, level, PLANS[level]);
        await p.waitForTimeout(600);
      });
    }

    // ---- collapses and results sheets: physics differs, so these are not expected to match ----
    for (let level = 0; level < 3; level++) {
      const tag = `site${level + 1}`;
      const files: Record<string, Record<Which, string>> = {mid: {prototype: '', build: ''}, results: {prototype: '', build: ''}};
      report.collapses[tag] = {plan: PLANS[level]};
      for (const which of ['prototype', 'build'] as Which[]) {
        const page = await open(browser, which, url, {});
        await page.click('#startB');
        await openSite(page, level);
        const r = await collapse(page, level, PLANS[level], {mid: `${which}-${tag}-mid-collapse.png`, results: `${which}-${tag}-results.png`});
        files.mid[which] = path.join(OUT, `${which}-${tag}-mid-collapse.png`);
        files.results[which] = path.join(OUT, `${which}-${tag}-results.png`);
        report.collapses[tag][which] = r.resultsText;
        errors.push(...(page.errors as string[]).map((e) => `${which}/${tag}: ${e}`));
        await page.context().close();
      }
      const dp = await open(browser, 'build', url, {});
      report.collapses[tag].midCollapseDiff = await diff(dp, files.mid.prototype, files.mid.build, `diff-${tag}-mid-collapse.png`);
      report.collapses[tag].resultsDiff = await diff(dp, files.results.prototype, files.results.build, `diff-${tag}-results.png`);
      await dp.context().close();
    }

    // ---- frame times: the whole rAF callback and the gap between frames, during detonation to results ----
    for (const dpr of [1, 2]) {
      const key = `dpr${dpr}`;
      report.frameTimes[key] = {};
      for (let level = 0; level < 3; level++) {
        const row: Any = {};
        for (const which of ['prototype', 'build'] as Which[]) {
          const page = await open(browser, which, url, {dpr, timer: true});
          await page.click('#startB');
          await openSite(page, level);
          const r = await collapse(page, level, PLANS[level], {});
          row[which] = {callbackMs: stats(r.frames.cb), frameGapMs: stats(r.frames.gap), gapOver20ms: r.frames.gap.filter((g: number) => g > 20).length, gapOver34ms: r.frames.gap.filter((g: number) => g > 34).length};
          await page.context().close();
        }
        report.frameTimes[key][`site${level + 1}`] = row;
      }
    }
  } finally {
    await browser.close();
    server.httpServer.close();
  }
  report.pageErrors = errors;
  writeFileSync(path.join(GAME_DIR, 'reports/render.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({stills: Object.fromEntries(Object.entries(report.stills).map(([k, v]: Any) => [k, +(v.share * 100).toFixed(3) + '% differ, ' + +(v.shareOver16 * 100).toFixed(3) + '% over 16'])), pageErrors: errors}, null, 2));
}

await main();
