/**
 * Item 4 quick fixes, checked in headless Chromium (and the flash limit also in
 * plain Node). Each check is one of the measurements in scripts/measure-item4.ts.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {Effects} from '../src/app/effects.ts';
import {Mulberry32} from '../src/sim/index.ts';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {canvasFonts, pauseMidCollapse, PHONE, SMALL, startButtonHeight, tapAfterRetry, worstFlashWindow} from '../scripts/lib/measure-item4.ts';

describe('flash limit (no browser)', () => {
  it('never flashes more than three times in any second, at any charge spacing', () => {
    for (const spacing of [0.25, 0.1, 0.05]) {
      const fx = new Effects(new Mulberry32(1));
      const onsets: number[] = [];
      let prev = 0;
      for (let t = 0, k = 0; t < 4; t += 1 / 120) {
        if (k < 8 && t >= k * spacing) {
          fx.blast(0, 0);
          k++;
        }
        if (fx.flash > prev + 0.05) onsets.push(t);
        prev = fx.flash;
        fx.update(1 / 120);
      }
      for (const t0 of onsets) expect(onsets.filter((t) => t >= t0 && t < t0 + 1).length).toBeLessThanOrEqual(3);
      expect(onsets.length).toBeGreaterThan(0);
    }
  });
});

describe('item 4 in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  it('makes START at least 44 px tall at 390x844 and 360x640', async () => {
    expect(await startButtonHeight(app, PHONE)).toBeGreaterThanOrEqual(44);
    expect(await startButtonHeight(app, SMALL)).toBeGreaterThanOrEqual(44);
  }, 60_000);

  it('lands a tap 0.1 s after Retry on the column drawn under the finger', async () => {
    for (const vp of [PHONE, SMALL]) {
      const r = await tapAfterRetry(app, 100, vp);
      expect(r.camY).toBeLessThan(-20); // the camera really is still easing back
      expect(r.floorPlaced).toBe(0);
    }
  }, 90_000);

  it('pauses: no ticks, no effect movement, and the same result after resuming', async () => {
    const r = await pauseMidCollapse(app);
    expect(r.ticksDuringPause).toBe(0);
    expect(r.effectsMoved).toBe(false);
    expect(r.resultPaused).toBe(r.resultUnpaused);
  }, 90_000);

  it('flashes at most three times in the worst second of a plan with as many charges as the budget allows', async () => {
    const r = await worstFlashWindow(app);
    // 0.25 s apart by default, so at least 5 charges put 4 or more blasts in some second
    expect(r.charges).toBeGreaterThanOrEqual(5);
    expect(r.flashes).toBeGreaterThan(0);
    expect(r.flashes).toBeLessThanOrEqual(3);
  }, 90_000);

  it('draws no canvas text under 11 px on screen', async () => {
    for (const vp of [PHONE, SMALL]) expect((await canvasFonts(app, vp)).min).toBeGreaterThanOrEqual(11 - 0.01);
  }, 90_000);

  it('asks before restarting, and cannot restart mid-collapse', async () => {
    const page: Any = await app.open(PHONE);
    await page.click('#startB');
    const on = (sel: string) => page.locator(sel).evaluate((e: HTMLElement) => e.classList.contains('on'));
    const charges = () => page.evaluate(() => (window as Any).__bp.sim.charges.length);
    await page.evaluate(() => {
      (window as Any).__bp.toggle(0, 0);
      (window as Any).__bp.toggle(0, 1);
    });
    await page.click('#resetB');
    expect(await on('#confirm')).toBe(true);
    expect(await charges()).toBe(2);
    await page.click('#cNo');
    expect(await on('#confirm')).toBe(false);
    expect(await charges()).toBe(2);
    await page.click('#resetB');
    await page.click('#cYes');
    expect(await charges()).toBe(0);
    // with nothing rigged there is nothing to lose, so no question
    await page.click('#resetB');
    expect(await on('#confirm')).toBe(false);
    // mid-collapse the button is disabled and a click does nothing
    await page.evaluate(() => (window as Any).__bp.toggle(0, 0));
    const box = await page.locator('#det').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await page.locator('#resetB').isDisabled()).toBe(true);
    await page.locator('#resetB').click({force: true});
    expect(await on('#confirm')).toBe(false);
    expect(await charges()).toBe(1);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    expect(await page.locator('#resetB').isDisabled()).toBe(false);
    await page.context().close();
  }, 90_000);
});
