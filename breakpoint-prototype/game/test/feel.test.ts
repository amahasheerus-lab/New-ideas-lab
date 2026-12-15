/**
 * Presentation pass: destruction feel and how-to-play clarity, checked in
 * headless Chromium. The measurements live in scripts/lib/measure-feel.ts.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {Effects} from '../src/app/effects.ts';
import {Mulberry32} from '../src/sim/index.ts';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {audioPeak, holdDetonate, openBusy} from '../scripts/lib/measure-feel.ts';

describe('effects (no browser)', () => {
  it('under reduced motion, blasts and impacts move no camera', () => {
    const fx = new Effects(new Mulberry32(1));
    fx.reducedMotion = true;
    fx.blast(200, -40, true);
    fx.impact(200, -2, 1, 1, true);
    fx.motion(1);
    let most = 0;
    for (let t = 0; t < 2; t += 1 / 60) {
      fx.update(1 / 60);
      most = Math.max(most, Math.abs(fx.shakeX), Math.abs(fx.shakeY), fx.shake, fx.punch);
    }
    expect(most).toBe(0);
  });

  it('shakes harder for a heavy ground impact than a light one, and settles to nothing', () => {
    const peak = (strength: number, size: number) => {
      const fx = new Effects(new Mulberry32(1));
      fx.impact(200, -2, strength, size, true);
      fx.update(1 / 60);
      const s = fx.shake;
      for (let t = 0; t < 3; t += 1 / 60) fx.update(1 / 60);
      return {s, end: fx.shake};
    };
    const light = peak(0.3, 0.2), heavy = peak(1, 1);
    expect(heavy.s).toBeGreaterThan(light.s);
    expect(heavy.end).toBe(0);
  });
});

describe('presentation pass in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  it('the sound of the busiest collapse, rendered offline through the master bus, peaks below -1 dBFS', async () => {
    const r = await audioPeak(app);
    expect(r.calls.blast).toBe(5);
    expect(r.calls.thud).toBeGreaterThan(0);
    expect(r.peakDb).toBeLessThanOrEqual(-1);
    expect(r.stressPeakDb).toBeLessThanOrEqual(-1);
    // every glass voice, alone, in the busy collapse and in the stress case with a row of 14 facades; and the collateral sounds
    expect(Object.keys(r.glass)).toEqual(['legacy', 'modal', 'crunch', 'shower']);
    for (const g of Object.values(r.glass)) for (const db of [g.busyDb, g.stressDb, g.aloneDb]) expect(db).toBeLessThanOrEqual(-1);
    expect(r.collateralDb).toBeLessThanOrEqual(-1);
    // the new voices do not drone: a row of 14 facades 60 ms apart (0.78 s of calls) has died away within 1.6 s
    for (const v of ['modal', 'crunch', 'shower']) expect(r.glass[v].rowRingMs, v).toBeLessThan(1600);
  });

  it('the busiest collapse throws up a ground dust cloud and chunks, and shakes most in the main collapse', async () => {
    const page = await openBusy(app, 1);
    await page.evaluate(() => {
      const w = window as Any;
      w.__most = {cloud: 0, chunk: 0, shake: 0, shakeAtFirst: 0};
      const loop = () => {
        const fx = w.__bp.fx, m = w.__most;
        m.cloud = Math.max(m.cloud, fx.parts.filter((p: Any) => p.t === 'cloud').length);
        m.chunk = Math.max(m.chunk, fx.parts.filter((p: Any) => p.t === 'chunk').length);
        m.shake = Math.max(m.shake, fx.shake);
        if (w.__bp.sim.fired === 1) m.shakeAtFirst = Math.max(m.shakeAtFirst, fx.shake);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    await holdDetonate(page);
    await page.waitForSelector('#sheet.on', {timeout: 120_000});
    const m = await page.evaluate(() => (window as Any).__most);
    await page.context().close();
    expect(m.cloud).toBeGreaterThan(10);
    expect(m.chunk).toBeGreaterThan(20);
    expect(m.shake).toBeGreaterThan(m.shakeAtFirst);
  });

  it('letting go of DETONATE early shows HOLD TO FIRE and fires nothing; a full hold fires with no cue', async () => {
    const page = await app.open({width: 393, height: 647});
    await page.click('#startB');
    await page.evaluate(() => (window as Any).__bp.toggle(1, 2, 'charge'));
    const box = await page.locator('#det').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const early = await page.evaluate(() => ({on: document.getElementById('holdCue')!.classList.contains('on'), text: document.getElementById('holdCue')!.textContent, state: (window as Any).__bp.sim.state}));
    expect(early).toEqual({on: true, text: 'HOLD TO FIRE', state: 'plan'});
    await page.waitForTimeout(1800);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForTimeout(100);
    const held = await page.evaluate(() => ({on: document.getElementById('holdCue')!.classList.contains('on'), state: (window as Any).__bp.sim.state}));
    await page.context().close();
    expect(held.on).toBe(false);
    expect(held.state).not.toBe('plan');
  });

  it('the how-to-play card covers budget, reinforced columns and stars, and fits a 393 x 647 screen without scrolling', async () => {
    const page = await app.open({width: 393, height: 647}, '?test');
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => {
      const ov = document.getElementById('intro')!, card = ov.querySelector('.card')!, r = card.getBoundingClientRect();
      return {top: r.top, bottom: r.bottom, scroll: ov.scrollHeight - ov.clientHeight, text: (card as HTMLElement).innerText};
    });
    await page.context().close();
    expect(m.top).toBeGreaterThanOrEqual(0);
    expect(m.bottom).toBeLessThanOrEqual(647);
    expect(m.scroll).toBe(0);
    for (const w of ['budget', 'reinforced', 'tap it again to remove', 'undo puts it back', 'sequence', 'hold its column', 'hold', 'orange zone', 'neighbours spared', 'par']) expect(m.text.toLowerCase()).toContain(w);
  });
});
