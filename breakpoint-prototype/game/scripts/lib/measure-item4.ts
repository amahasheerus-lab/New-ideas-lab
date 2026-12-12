/**
 * Browser measurements for backlog item 4 (quick fixes). Each function drives
 * the app through the `?test` hook in headless Chromium and returns numbers.
 * Used by scripts/measure-item4.ts (before/after report) and test/item4.test.ts.
 */
import type {Any, AppServer} from './app-page.ts';
import {LEVELS} from '../../src/sim/levels.ts';

export const PHONE = {width: 390, height: 844};
export const SMALL = {width: 360, height: 640};

/** Height in px of START DEMOLITION on the intro card. */
export async function startButtonHeight(app: AppServer, vp = PHONE): Promise<number> {
  const page = await app.open(vp);
  const box = await page.locator('#startB').boundingBox();
  await page.context().close();
  return box.height;
}

async function begin(app: AppServer, vp: {width: number; height: number}, level: number, init?: string): Promise<Any> {
  const page = await app.open(vp, '?test&cosmeticSeed=1', init);
  await page.click('#startB');
  await page.evaluate((l: number) => (window as Any).__bp.load(l), level);
  return page;
}

async function holdDetonate(page: Any): Promise<void> {
  const box = await page.locator('#det').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
}

/** Drawn position of a column, from the renderer's own state, at this instant. */
const drawnColumn = (page: Any, floor: number, ci: number): Promise<{x: number; y: number; camY: number}> =>
  page.evaluate(
    ({floor, ci}: {floor: number; ci: number}) => {
      const bp = (window as Any).__bp, r = bp.renderer;
      const c = bp.sim.columns().find((k: Any) => k.floor === floor && k.ci === ci);
      return {x: r.W / 2 - 200 * r.sc + c.x * r.sc, y: r.GY + r.camY + c.y * r.sc, camY: r.camY};
    },
    {floor, ci},
  );

export interface TapResult {
  delayMs: number;
  camY: number;
  /** Floor of the charge that was placed (it should be the one aimed at). */
  floorPlaced: number | null;
}

/**
 * After a full round on Parkside, presses Retry, waits `delayMs`, then taps
 * where the ground-floor column (floor 0, ci 1) is drawn at that moment.
 */
export async function tapAfterRetry(app: AppServer, delayMs: number, vp = PHONE): Promise<TapResult> {
  // A site whose ground floor can be rigged (item 8 reordered the sites; site 2 now has a reinforced base).
  const page = await begin(app, vp, LEVELS.findIndex((L, i) => i > 0 && !L.reinforced));
  await page.evaluate(() => (window as Any).__bp.toggle(0, 1, 'charge'));
  await holdDetonate(page);
  await page.waitForSelector('#sheet.on', {timeout: 60_000});
  await page.waitForTimeout(700); // let the camera settle above the sheet
  await page.click('#retryB');
  await page.waitForTimeout(delayMs);
  // Retry now keeps the plan (the charge at column 1), so the tap goes to another ground-floor column and lands as the second charge.
  const p = await drawnColumn(page, 0, 0);
  await page.mouse.click(p.x, p.y);
  const floorPlaced = await page.evaluate(() => {
    const c = (window as Any).__bp.sim.charges;
    return c.length === 2 && c[1].body.ci === 0 ? c[1].body.floor : null;
  });
  await page.context().close();
  return {delayMs, camY: p.camY, floorPlaced};
}

export interface PauseResult {
  ticksDuringPause: number;
  /** Largest change in any effect's age or the flash level over the pause. */
  effectsMoved: boolean;
  resultPaused: string;
  resultUnpaused: string;
}

async function roundResult(app: AppServer, pause: boolean): Promise<{ticksDuringPause: number; effectsMoved: boolean; result: string}> {
  const page = await begin(app, PHONE, 1);
  await page.evaluate(() => {
    const t = (window as Any).__bp.toggle;
    t(0, 0, 'charge');
    t(0, 1, 'charge');
    t(1, 0, 'charge');
  });
  await holdDetonate(page);
  let ticksDuringPause = 0, effectsMoved = false;
  if (pause) {
    await page.waitForTimeout(300);
    const snap = () =>
      page.evaluate(() => {
        const bp = (window as Any).__bp;
        return {ticks: bp.sim.ticks, ages: bp.fx.parts.map((p: Any) => p.age).concat(bp.fx.pops.map((p: Any) => p.age)), flash: bp.fx.flash, shake: bp.fx.shake};
      });
    await page.click('#pauseB');
    await page.waitForTimeout(100); // the click and a frame or two
    const a = await snap();
    await page.waitForTimeout(1000);
    const b = await snap();
    ticksDuringPause = b.ticks - a.ticks;
    effectsMoved = JSON.stringify(a.ages) !== JSON.stringify(b.ages) || a.flash !== b.flash || a.shake !== b.shake;
    await page.click('#closeB');
  }
  await page.waitForSelector('#sheet.on', {timeout: 60_000});
  const result = await page.evaluate(() => JSON.stringify((window as Any).__bp.sim.result));
  await page.context().close();
  return {ticksDuringPause, effectsMoved, result};
}

/** Pauses mid-collapse for 1 s, resumes, and compares the result with an unpaused run. */
export async function pauseMidCollapse(app: AppServer): Promise<PauseResult> {
  const unpaused = await roundResult(app, false);
  const paused = await roundResult(app, true);
  return {ticksDuringPause: paused.ticksDuringPause, effectsMoved: paused.effectsMoved, resultPaused: paused.result, resultUnpaused: unpaused.result};
}

/** Worst count of full-screen flashes (rises of the flash level) in any one second of a maximum-charge Twin Core plan. */
export async function worstFlashWindow(app: AppServer): Promise<{charges: number; flashes: number; windowMs: number[]; allMs: number[]}> {
  // The site with the largest budget, rigged with as many Charges as it pays for (item 4 used Twin Core's 8; item 8 replaced the sites).
  const site = LEVELS.reduce((best, L, i) => (L.budget > LEVELS[best].budget ? i : best), 0);
  const page = await begin(app, PHONE, site);
  const charges: number = await page.evaluate(() => {
    const bp = (window as Any).__bp, L = bp.sim.level;
    for (let f = 0; f < L.floors; f++) for (let c = 0; c <= L.bays; c++) if (bp.sim.budgetLeft >= 500) bp.toggle(f, c, 'charge');
    return bp.sim.charges.length;
  });
  await page.evaluate(() => {
    const w = window as Any;
    w.__flash = [];
    let prev = 0;
    const loop = (t: number) => {
      const f = w.__bp.fx.flash;
      if (f > prev + 0.05) w.__flash.push(t);
      prev = f;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await holdDetonate(page);
  await page.waitForSelector('#sheet.on', {timeout: 60_000});
  const times: number[] = await page.evaluate(() => (window as Any).__flash);
  await page.context().close();
  let worst = 0, at: number[] = [];
  for (const t0 of times) {
    const inWin = times.filter((t) => t >= t0 && t < t0 + 1000);
    if (inWin.length > worst) {
      worst = inWin.length;
      at = inWin.map((t) => Math.round(t - t0));
    }
  }
  return {charges, flashes: worst, windowMs: at, allMs: times.map((t) => Math.round(t - times[0]))};
}

/** Records every canvas fillText with its on-screen font size in px (font size times the canvas scale). */
export const FONT_RECORDER = `(() => {
  const proto = CanvasRenderingContext2D.prototype, orig = proto.fillText;
  window.__fonts = {};
  proto.fillText = function (text, ...rest) {
    const m = /([0-9.]+)px/.exec(this.font);
    const t = this.getTransform();
    const px = m ? parseFloat(m[1]) * Math.hypot(t.a, t.b) / (window.devicePixelRatio || 1) : 0;
    const key = /^[0-9]+$/.test(String(text)) ? '(charge number)' : /^\\+[0-9]+$/.test(String(text)) ? '(+points)' : String(text);
    const w = window.__fonts;
    w[key] = Math.min(w[key] ?? 1e9, Math.round(px * 100) / 100);
    return orig.call(this, text, ...rest);
  };
})();`;

/** Smallest on-canvas text (px on screen) over planning, a collapse and the results, with each label's minimum. */
export async function canvasFonts(app: AppServer, vp = PHONE): Promise<{min: number; byText: Record<string, number>}> {
  const page = await begin(app, vp, 1, FONT_RECORDER);
  await page.evaluate(() => {
    const bp = (window as Any).__bp;
    bp.toggle(0, 0, 'charge');
    bp.toggle(0, 1, 'charge');
    bp.toggle(0, 1, 'charge');
    bp.toggle(1, 0, 'kick');
  });
  await page.waitForTimeout(200);
  await holdDetonate(page);
  await page.waitForSelector('#sheet.on', {timeout: 60_000});
  const byText: Record<string, number> = await page.evaluate(() => (window as Any).__fonts);
  await page.context().close();
  return {min: Math.min(...Object.values(byText)), byText};
}
