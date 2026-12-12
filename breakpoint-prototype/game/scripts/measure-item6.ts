/**
 * Item 6 layout measurements -> reports/item6.json. At 390x844 and 360x640, in
 * headless Chromium: the criteria chips before the round, the results sheet after
 * it, the smallest text on each, and whether anything leaves the viewport.
 *
 *   node scripts/measure-item6.ts
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {LEVELS} from '../src/sim/levels.ts';
import path from 'node:path';
import {GAME_DIR} from './lib/chromium.ts';
import {startApp, type Any} from './lib/app-page.ts';
import {PHONE, SMALL} from './lib/measure-item4.ts';

const app = await startApp();
const bounds = (page: Any, root: string) =>
  page.evaluate((r: string) => {
    let min = 99, out = 0, n = 0;
    for (const el of document.querySelectorAll<HTMLElement>(r + ', ' + r + ' *')) {
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim());
      const b = el.getBoundingClientRect();
      if (!own || b.width <= 1) continue;
      n++;
      min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
      if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < -0.5 || b.bottom > innerHeight + 0.5) out++;
    }
    return {textElements: n, minFontPx: min, outsideViewport: out};
  }, root);

const rows: object[] = [];
for (const [name, vp] of [['390x844', PHONE], ['360x640', SMALL]] as const) {
  for (const site of LEVELS.map((_, i) => i)) {
    const page: Any = await app.open(vp);
    await page.click('#startB');
    await page.evaluate((s: number) => (window as Any).__bp.load(s), site);
    const chips = await page.locator('#goals').boundingBox();
    const before = await bounds(page, '#goals');
    await page.evaluate(() => {
      const b = (window as Any).__bp;
      b.toggle(0, 0);
      b.toggle(0, 1);
    });
    await page.evaluate(() => document.getElementById('det')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})));
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(700);
    const sheet = await page.locator('#sheet').boundingBox();
    const res = await page.evaluate(() => {
      const r = (window as Any).__bp.sim.result;
      return {stars: r.stars, score: r.score, parts: r.parts};
    });
    rows.push({viewport: name, site: site + 1, goalsBottomPx: Math.round(chips.y + chips.height), goals: before, sheetHeightPx: Math.round(sheet.height), sheet: await bounds(page, '#sheet'), result: res});
    await page.context().close();
  }
}
await app.close();
const out = {date: new Date().toISOString().slice(0, 10), rows};
mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
writeFileSync(path.join(GAME_DIR, 'reports/item6.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
