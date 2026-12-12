/**
 * Item 7 in headless Chromium: the charge editor (firing time and Kicker aim),
 * the timeline in firing order, the 44 px rule at both phone sizes, Retry
 * keeping timing and aim, and the app's result matching the simulation run
 * headlessly for the same plan.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {PHONE, SMALL} from '../scripts/lib/measure-item4.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {runPlan} from '../src/sim/run.ts';
import {parsePlanId} from './lib/plans.ts';

/** A site with every column riggable and room in the budget for these plans (item 8 reordered the sites). */
const PLAIN = LEVELS.findIndex((L, i) => i > 0 && !L.reinforced);

describe('item 7 in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  async function begin(vp = PHONE, level = PLAIN): Promise<Any> {
    const page: Any = await app.open(vp);
    await page.click('#startB');
    await page.evaluate((l: number) => (window as Any).__bp.load(l), level);
    return page;
  }
  const bp = (page: Any, fn: string, ...a: unknown[]) => page.evaluate(([f, args]: [string, unknown[]]) => (window as Any).__bp[f](...args), [fn, a]);
  const planOf = (page: Any) =>
    page.evaluate(() => (window as Any).__bp.sim.charges.map((c: Any) => ({floor: c.body.floor, ci: c.body.ci, tool: c.tool, at: c.at, aim: c.aim})));
  const chips = (page: Any): Promise<string[]> => page.locator('#seqRow .sq').evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute('aria-label')!));
  const detonate = async (page: Any) => {
    await page.evaluate(() => document.getElementById('det')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})));
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
  };

  it('opens from the timeline, and every control is at least 44 x 44 px, on screen, with 11 px text, at both sizes', async () => {
    for (const vp of [PHONE, SMALL]) {
      const page = await begin(vp);
      await bp(page, 'toggle', 0, 0, 'charge');
      await bp(page, 'toggle', 1, 1, 'kick');
      await bp(page, 'toggle', 0, 2, 'kick');
      // timeline chips are buttons of at least 44 x 44 px
      for (const b of await page.locator('#seqRow .sq').all()) {
        const r = await b.boundingBox();
        expect(r.width).toBeGreaterThanOrEqual(44);
        expect(r.height).toBeGreaterThanOrEqual(44);
      }
      await page.locator('#seqRow .sq').nth(1).click();
      expect(await page.locator('#edit.on').count()).toBe(1);
      const m = await page.evaluate(() => {
        const out: {id: string; w: number; h: number; inside: boolean}[] = [];
        for (const b of document.querySelectorAll<HTMLElement>('#edit button')) {
          const r = b.getBoundingClientRect();
          out.push({id: b.id || b.getAttribute('aria-label')!, w: r.width, h: r.height, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight});
        }
        let min = 99;
        for (const el of document.querySelectorAll<HTMLElement>('#edit *, #seqRow *')) {
          if ([...el.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim())) min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
        }
        // the editor sits clear of the timeline, so the times stay readable while editing
        const e = document.getElementById('edit')!.getBoundingClientRect(), s = document.querySelector('.seq')!.getBoundingClientRect();
        return {buttons: out, min, clear: e.top >= s.bottom - 0.5, overflow: [...document.querySelectorAll<HTMLElement>('#edit .btn, #edit small')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.id || x.textContent)};
      });
      expect(m.buttons).toHaveLength(2 + 2 + 8);
      for (const b of m.buttons) {
        expect(b.w, b.id).toBeGreaterThanOrEqual(44);
        expect(b.h, b.id).toBeGreaterThanOrEqual(44);
        expect(b.inside, b.id).toBe(true);
      }
      expect(m.min).toBeGreaterThanOrEqual(11);
      expect(m.clear).toBe(true);
      expect(m.overflow).toEqual([]);
      // while the editor is open, Detonate is under it and cannot be pressed
      const det = await page.locator('#det').boundingBox();
      expect(await page.evaluate(([x, y]: number[]) => !!document.elementFromPoint(x, y)?.closest('#edit'), [det.x + det.width / 2, det.y + det.height / 2])).toBe(true);
      await page.context().close();
    }
  }, 90_000);

  it('moves a charge earlier and later in 1/8 s steps, re-orders the timeline, and stops at 0 and 2 s', async () => {
    const page = await begin(PHONE, PLAIN);
    await bp(page, 'toggle', 0, 0, 'charge');
    await bp(page, 'toggle', 0, 1, 'charge');
    await bp(page, 'toggle', 0, 2, 'kick');
    expect(await chips(page)).toEqual(['Charge 1, fires at 0.00s. Edit', 'Charge 2, fires at 0.25s. Edit', 'Kicker 3, fires at 0.50s, pushes east. Edit']);
    await page.locator('#seqRow .sq').nth(2).click();
    expect(await page.locator('#eTime').innerText()).toBe('0.50s');
    expect(await page.locator('#eNote').innerText()).toContain('IN ORDER');
    for (let k = 0; k < 3; k++) await page.click('#eEarly');
    expect(await page.locator('#eTime').innerText()).toBe('0.125s');
    expect(await page.locator('#eNote').innerText()).not.toContain('IN ORDER');
    // the Kicker now fires second: timeline and its number follow the firing order
    expect(await chips(page)).toEqual(['Charge 1, fires at 0.00s. Edit', 'Kicker 2, fires at 0.125s, pushes east. Edit', 'Charge 3, fires at 0.25s. Edit']);
    expect(await page.locator('#eWhat').innerText()).toMatch(/^KICKER 2 /);
    await page.click('#eEarly');
    expect(await page.locator('#eEarly').isDisabled()).toBe(true);
    expect((await planOf(page))[2].at).toBe(0);
    for (let k = 0; k < 20; k++) if (!(await page.locator('#eLate').isDisabled())) await page.click('#eLate');
    expect(await page.locator('#eTime').innerText()).toBe('2.00s');
    expect((await planOf(page))[2].at).toBe(16);
    await page.click('#eDone');
    expect(await page.locator('#edit.on').count()).toBe(0);
    await page.context().close();
  }, 60_000);

  it('aims a Kicker with the pad; a Charge cannot be aimed', async () => {
    const page = await begin(PHONE, PLAIN);
    await bp(page, 'toggle', 0, 0, 'charge');
    await bp(page, 'toggle', 0, 2, 'kick');
    await page.locator('#seqRow .sq').nth(1).click();
    expect(await page.locator('#ePad [aria-pressed=true]').getAttribute('aria-label')).toBe('Aim east (right)');
    await page.click('#ePad [aria-label="Aim west (left)"]');
    expect((await planOf(page))[1].aim).toBe(4);
    expect(await page.locator('#ePad [aria-pressed=true]').count()).toBe(1);
    expect((await chips(page))[1]).toContain('pushes west');
    await page.click('#ePad [aria-label="Aim north-west (up and left)"]');
    expect((await planOf(page))[1].aim).toBe(5);
    await page.locator('#seqRow .sq').nth(0).click();
    expect(await page.locator('#eWhat').innerText()).toMatch(/^CHARGE 1 /);
    expect(await page.locator('#ePad button:disabled').count()).toBe(8);
    expect(await page.locator('#ePad [aria-pressed=true]').count()).toBe(0);
    await page.context().close();
  }, 60_000);

  it('Retry keeps timing and aim, and the app ends in the same final state as the headless simulation', async () => {
    const id = 'C0M@0>K0R@0/W>K1L@625/N';
    const plan = parsePlanId(id, PLAIN);
    const ref = runPlan(PLAIN, plan);
    const page = await begin(PHONE, PLAIN);
    for (const [f, c, t] of plan) await bp(page, 'toggle', f, c, t);
    for (const [f, c, , at, aim] of plan) {
      if (at != null) await bp(page, 'setTiming', f, c, at);
      if (aim != null) await bp(page, 'setAim', f, c, aim);
    }
    const before = await planOf(page);
    await detonate(page);
    const got = await page.evaluate(() => ({hash: (window as Any).__bp.sim.stateHash(), stars: (window as Any).__bp.sim.result.stars}));
    expect(got).toEqual({hash: ref.sim.stateHash(), stars: ref.result.stars});
    await page.waitForTimeout(600);
    await page.click('#retryB');
    await page.waitForTimeout(300);
    expect(await planOf(page)).toEqual(before);
    await page.context().close();
  }, 90_000);
});
