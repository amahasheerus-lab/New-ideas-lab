/**
 * Screenshots of collateral on Parkside Tower (site index 3) at 393 x 647, DPR 2:
 * a counted hit (K0L) and a spared touch (C0R), mid-collapse and on the result.
 * Writes reports/collateral-*.png. Usage: node scripts/collateral-shots.ts [outDir] [look,look,...]
 * With looks, the files are collateral-<look>-*.png, each in that look (render.ts looks).
 */
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {GAME_DIR} from './lib/chromium.ts';
import {holdDetonate} from './lib/measure-feel.ts';
import {parsePlanId} from '../test/lib/plans.ts';

const out = process.argv[2] ?? path.join(GAME_DIR, 'reports');
const looks = process.argv[3]?.split(',') ?? [null];
const app = await startApp();
try {
  for (const look of looks)
  for (const [id, base] of [['K0L', 'hit'], ['C0R', 'spared']] as const) {
    const name = look ? look + '-' + base : base;
    const ctx = await app.browser.newContext({viewport: {width: 393, height: 647}, deviceScaleFactor: 2});
    const page: Any = await ctx.newPage();
    await page.goto(app.url + '?test&cosmeticSeed=1' + (look ? '&look=' + look : ''), {waitUntil: 'load'});
    await page.click('#startB');
    await page.evaluate((plan: Any) => {
      const bp = (window as Any).__bp;
      bp.load(3);
      for (const [f, c, t] of plan) bp.toggle(f, c, t);
    }, parsePlanId(id, 3));
    await page.waitForTimeout(300);
    await holdDetonate(page);
    // mid-collapse: shortly after the first contact with the bakery
    await page.waitForFunction(() => {
      const c = (window as Any).__bp.collateral;
      return [...c.states.values()].some((d: Any) => d.hit || d.spared > 0);
    }, null, {timeout: 60_000});
    await page.waitForTimeout(base === 'hit' ? 450 : 150);
    await page.screenshot({path: path.join(out, `collateral-${name}-collapse.png`)});
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(900);
    await page.screenshot({path: path.join(out, `collateral-${name}-result.png`)});
    const info = await page.evaluate(() => {
      const bp = (window as Any).__bp;
      const d = [...bp.collateral.states.values()][0];
      return {stars: bp.sim.result.stars, hit: bp.sim.result.neighborHit, spared: d.spared, damaged: d.hit, row: document.querySelectorAll('#rCrit .cr')[1].textContent, clean: document.getElementById('rCleanS')!.textContent};
    });
    console.log(look ?? 'default', id, JSON.stringify(info));
    await ctx.close();
  }
} finally {
  await app.close();
}
