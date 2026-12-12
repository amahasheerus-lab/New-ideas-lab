/**
 * Item 8 in the browser: reinforced columns (LevelDef.reinforced) must be visible
 * before a player tries them, and the pick must say why they cannot be rigged.
 * No shipped site uses them yet, so the test loads a site definition through the
 * `?test` hook.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {openTouch, PHONE, screenColumns} from '../scripts/lib/measure-item5.ts';
import {LEVELS} from '../src/sim/levels.ts';

describe('reinforced columns in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  it('are drawn darker, the pick says they cannot be rigged, and a release places nothing', async () => {
    const {page, touch} = await openTouch(app, PHONE, 0);
    await page.evaluate((def: Any) => (window as Any).__bp.loadSite(def), {...LEVELS[0], name: 'REINFORCED TEST', reinforced: [[1, 1]]});
    await page.waitForTimeout(200);
    const cols = await screenColumns(page);
    const rc = cols.find((c) => c.floor === 1 && c.ci === 1)!, nc = cols.find((c) => c.floor === 1 && c.ci === 0)!;
    // the canvas pixel at each column's centre
    const px = (p: {x: number; y: number}) =>
      page.evaluate(({x, y}: {x: number; y: number}) => {
        const cv = document.getElementById('cv') as HTMLCanvasElement, r = cv.getBoundingClientRect();
        const d = cv.getContext('2d')!.getImageData(Math.round(((x - r.left) * cv.width) / r.width), Math.round(((y - r.top) * cv.height) / r.height), 1, 1).data;
        return [d[0], d[1], d[2]];
      }, p);
    const dark: number[] = await px(rc), plain: number[] = await px(nc);
    // reinforced concrete is #7E776C (render.ts); the ordinary column next to it is not
    const near = (c: number[], t: number[]) => c.every((v, k) => Math.abs(v - t[k]) <= 6);
    expect(near(dark, [0x7e, 0x77, 0x6c]), `reinforced pixel ${dark}`).toBe(true);
    expect(near(plain, [0x7e, 0x77, 0x6c]), `ordinary pixel ${plain}`).toBe(false);
    // the callout says why, before release, and the release commits nothing
    await touch.start(rc.x, rc.y);
    expect(await page.evaluate(() => (window as Any).__bp.pick().target)).toEqual({floor: 1, ci: 1});
    expect(await page.locator('#pickDo').innerText()).toBe('REINFORCED · CANNOT RIG');
    await touch.end();
    expect(await page.evaluate(() => (window as Any).__bp.sim.charges.length)).toBe(0);
    // an ordinary column still offers a charge
    await touch.start(nc.x, nc.y);
    expect(await page.locator('#pickDo').innerText()).toMatch(/^ADD (CHARGE|KICKER)/);
    await touch.end();
    expect(await page.evaluate(() => (window as Any).__bp.sim.charges.length)).toBe(1);
    await page.context().close();
  }, 90_000);
});
