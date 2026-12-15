/**
 * Look review (presentation only): opens the game in headless Chromium on a
 * virtual clock, so every frame of a planning screen, a collapse and a result is
 * the same from run to run, and screenshots of two builds can be compared pixel
 * for pixel. Used by scripts/looks.ts.
 *
 * - requestAnimationFrame and performance.now are replaced: time only moves when
 *   the script calls __tick(n), n frames of 1/60 s each.
 * - There is no audio context (sound draws from the cosmetic generator on the
 *   real audio clock), so the shots are silent and repeatable.
 * - The Google Fonts request in index.html is answered from the @fontsource
 *   packages in node_modules, so the page makes no outside request and the
 *   fonts are the same everywhere.
 */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import type {Any, AppServer} from './app-page.ts';
import {GAME_DIR} from './chromium.ts';

/** 393 x 647 pt, as scripts/lib/measure-feel.ts VIEW; screenshots at deviceScaleFactor 2. */
export const SHOT_VIEW = {width: 393, height: 647, dpr: 2};

export const VIRTUAL_CLOCK = `(() => {
  let now = 0; const q = [];
  window.__realNow = performance.now.bind(performance);
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  // Silent: the sound engine draws from the cosmetic generator at times set by the real audio clock, which would make the looks differ from run to run.
  window.AudioContext = window.webkitAudioContext = function () { throw new Error('no audio in look shots'); };
  window.__tick = (n) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const cbs = q.splice(0); for (const cb of cbs) cb(now); } };
})();`;

/** The fonts flow.ts bundles into the playtest build, as one stylesheet. */
const FONT_FILES = [
  'big-shoulders-display/latin-800',
  'big-shoulders-display/latin-900',
  'ibm-plex-mono/latin-500',
  'ibm-plex-mono/latin-700',
  'inter/latin-500',
  'inter/latin-600',
  'inter/latin-700',
];
const FONT_HOST = 'https://fonts.gstatic.com/bp-local/';

function fontCss(): string {
  return FONT_FILES.map((f) => {
    const pkg = f.split('/')[0];
    return readFileSync(path.join(GAME_DIR, 'node_modules/@fontsource', f + '.css'), 'utf8').replace(/url\(\.\/files\//g, `url(${FONT_HOST}${pkg}/files/`);
  }).join('\n');
}

/** Serves the fonts locally and refuses every other outside request. */
export async function routeFonts(page: Any): Promise<void> {
  const css = fontCss();
  await page.route('https://fonts.googleapis.com/**', (r: Any) => r.fulfill({body: css, contentType: 'text/css'}));
  await page.route('https://fonts.gstatic.com/**', (r: Any) => {
    const u = r.request().url();
    if (!u.startsWith(FONT_HOST)) return r.abort();
    const file = path.join(GAME_DIR, 'node_modules/@fontsource', u.slice(FONT_HOST.length));
    return r.fulfill({body: readFileSync(file), contentType: file.endsWith('.woff2') ? 'font/woff2' : 'font/woff'});
  });
}

/** Frames from the end of the hold on DETONATE to the mid-collapse shot. */
export const MID_FRAMES = 150;

export async function tick(page: Any, n: number): Promise<void> {
  await page.evaluate((k: number) => (window as Any).__tick(k), n);
}

/** Opens the game with the test hook on the virtual clock; `query` adds to `?test&cosmeticSeed=1` (for example `&look=daylight`). */
export async function openClocked(app: AppServer, query = '', view = SHOT_VIEW): Promise<Any> {
  const ctx = await app.browser.newContext({viewport: {width: view.width, height: view.height}, deviceScaleFactor: view.dpr});
  const page = await ctx.newPage();
  await page.addInitScript(VIRTUAL_CLOCK);
  await routeFonts(page);
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.errors = errors;
  await page.goto(app.url + '?test&cosmeticSeed=1' + query, {waitUntil: 'load'});
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  // the lit3d look loads its WebGL scene on demand: wait for its canvas
  if (query.includes('look=lit3d')) await page.waitForFunction(() => document.querySelectorAll('#app canvas').length > 1);
  await tick(page, 2);
  await page.click('#startB');
  await tick(page, 2);
  return page;
}

/** Holds DETONATE for 40 virtual frames (the hold needs 600 ms). */
export async function detonate(page: Any): Promise<void> {
  const box = await page.locator('#det').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await tick(page, 40);
  await page.mouse.up();
  await tick(page, 1);
}

/** Plays frames until the results sheet is open (at most `max` frames); returns how many it took. */
export async function playToResult(page: Any, max = 60 * 60): Promise<number> {
  for (let n = 0; n < max; n += 30) {
    await tick(page, 30);
    if (await page.evaluate(() => document.getElementById('sheet')!.classList.contains('on'))) return n + 30;
  }
  throw new Error('no result after ' + max + ' frames');
}

/** Compares two PNG files pixel by pixel in the browser: the share of pixels that differ, and how many. */
export async function pngDiff(browser: Any, a: string, b: string): Promise<{width: number; height: number; differing: number; share: number}> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const out = await page.evaluate(
    async ([da, db]: string[]) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((ok, no) => {
          const im = new Image();
          im.onload = () => ok(im);
          im.onerror = no;
          im.src = src;
        });
      const [ia, ib] = await Promise.all([load(da), load(db)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return {width: ia.width, height: ia.height, differing: -1, share: 1};
      const read = (im: HTMLImageElement) => {
        const c = document.createElement('canvas');
        c.width = im.width;
        c.height = im.height;
        const g = c.getContext('2d')!;
        g.drawImage(im, 0, 0);
        return g.getImageData(0, 0, im.width, im.height).data;
      };
      const pa = read(ia), pb = read(ib);
      let differing = 0;
      for (let i = 0; i < pa.length; i += 4) if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2] || pa[i + 3] !== pb[i + 3]) differing++;
      return {width: ia.width, height: ia.height, differing, share: differing / (ia.width * ia.height)};
    },
    [a, b].map((f) => 'data:image/png;base64,' + readFileSync(f).toString('base64')),
  );
  await ctx.close();
  return out;
}
