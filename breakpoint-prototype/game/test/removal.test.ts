/**
 * Tap again to remove (the owner's playtest, 2026-12-15), in headless Chromium:
 * a second tap on a rigged column removes its charge and refunds it; Undo puts
 * it back in its old place with its timing; a long press opens the editor; the
 * SEQUENCE chips are 44 x 44 px buttons that a keyboard reaches and that keep
 * the focus; and the log says how each was done.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {openTouch, screenColumns} from '../scripts/lib/measure-item5.ts';
import {PHONE} from '../scripts/lib/measure-item4.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {HOLD_MS} from '../src/app/pick.ts';

const PLAIN = LEVELS.findIndex((L, i) => i > 0 && !L.reinforced);

describe('removing a charge', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  async function open(): Promise<{page: Any; touch: Any; tap: (f: number, c: number) => Promise<void>; events: () => Promise<{type: string; [k: string]: unknown}[]>}> {
    const {page, touch} = await openTouch(app, PHONE, PLAIN);
    await page.evaluate(() => {
      const w = window as Any;
      w.__ev = [];
      w.__bp.listen((type: string, f: object) => w.__ev.push({type, ...f}));
    });
    const tap = async (f: number, c: number) => {
      const p = (await screenColumns(page)).find((q: Any) => q.floor === f && q.ci === c)!;
      await touch.start(p.x, p.y);
      await touch.end();
    };
    return {page, touch, tap, events: () => page.evaluate(() => (window as Any).__ev)};
  }
  const plan = (page: Any) => page.evaluate(() => (window as Any).__bp.sim.charges.map((c: Any) => [c.body.floor, c.body.ci, c.tool, c.at]));
  const budget = (page: Any): Promise<number> => page.evaluate(() => (window as Any).__bp.sim.budgetLeft);

  it('a second tap removes and refunds; Undo brings it back in place, with its timing; the log says how', async () => {
    const {page, tap, events} = await open();
    const full = await budget(page);
    await tap(0, 0);
    await tap(1, 1);
    await tap(0, 2);
    await page.evaluate(() => (window as Any).__bp.setTiming(0, 0, 6));
    expect(await budget(page)).toBe(full - 1500);
    await tap(0, 0);
    expect(await plan(page)).toEqual([[1, 1, 'charge', null], [0, 2, 'charge', null]]);
    expect(await budget(page)).toBe(full - 1000);
    expect(await page.locator('#edit.on').count(), 'no editor').toBe(0);
    // a pop says what happened
    expect(await page.evaluate(() => (window as Any).__bp.fx.pops.map((p: Any) => p.text))).toContain('REMOVED +$500');
    await page.click('#undoB');
    expect(await plan(page), 'back first in the plan, with its time').toEqual([[0, 0, 'charge', 6], [1, 1, 'charge', null], [0, 2, 'charge', null]]);
    expect(await budget(page)).toBe(full - 1500);
    // Undo again takes back the last placement, then the one before
    await page.click('#undoB');
    expect(await plan(page)).toEqual([[0, 0, 'charge', 6], [1, 1, 'charge', null]]);
    const ev = await events();
    const ups = ev.filter((e) => e.type === 'pick_up');
    expect(ups.map((e) => e.outcome)).toEqual(['placed', 'placed', 'placed', 'removed']);
    expect(ups[3]).toMatchObject({committed: true, target: {floor: 0, ci: 0}});
    expect(ev.find((e) => e.type === 'pick_down' && (e.target as Any)?.floor === 0 && (e.target as Any)?.ci === 0 && e.would === 'remove')).toBeTruthy();
    expect(ev.filter((e) => e.type === 'charge_remove')).toEqual([{type: 'charge_remove', floor: 0, ci: 0, tool: 'charge', via: 'tap', refund: 500}]);
    expect(ev.filter((e) => e.type === 'undo').map((e) => [e.undid, e.charges])).toEqual([['remove', 3], ['place', 2]]);
    await page.context().close();
  }, 90_000);

  it('tapping the same column again and again alternates add and remove, as the owner did on Signal House', async () => {
    const {page, tap, events} = await open();
    for (let k = 0; k < 7; k++) await tap(0, 1);
    expect(await plan(page)).toEqual([[0, 1, 'charge', null]]);
    expect((await events()).filter((e) => e.type === 'pick_up').map((e) => e.outcome)).toEqual(['placed', 'removed', 'placed', 'removed', 'placed', 'removed', 'placed']);
    expect((await events()).filter((e) => e.type === 'edit_open')).toEqual([]);
    await page.context().close();
  }, 90_000);

  it(`a ${HOLD_MS} ms hold on a rigged column opens the editor (via: hold); a quick tap never does`, async () => {
    const {page, touch, tap, events} = await open();
    await tap(0, 0);
    const p = (await screenColumns(page)).find((q: Any) => q.floor === 0 && q.ci === 0)!;
    await touch.start(p.x, p.y);
    await page.waitForTimeout(HOLD_MS - 250);
    expect(await page.evaluate(() => (window as Any).__bp.editing), 'not yet').toBeNull();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as Any).__bp.editing)).toEqual({floor: 0, ci: 0});
    await touch.end();
    expect(await plan(page), 'nothing removed').toEqual([[0, 0, 'charge', null]]);
    expect(await page.locator('#edit.on').count()).toBe(1);
    const ev = await events();
    expect(ev.filter((e) => e.type === 'edit_open')).toEqual([{type: 'edit_open', floor: 0, ci: 0, tool: 'charge', step: 0, aim: null, via: 'hold'}]);
    expect(ev.filter((e) => e.type === 'pick_up').at(-1)).toMatchObject({outcome: 'edit', hold: true, committed: true});
    // the editor's Remove is still there, and logs via: 'editor'
    await page.click('#eDel');
    expect(await plan(page)).toEqual([]);
    expect((await events()).filter((e) => e.type === 'charge_remove').at(-1)).toMatchObject({via: 'editor', refund: 500});
    // and Undo brings that one back too
    await page.click('#undoB');
    expect(await plan(page)).toEqual([[0, 0, 'charge', null]]);
    // sliding off during the hold opens nothing
    await touch.start(p.x, p.y);
    await touch.move(p.x + 60, p.y);
    await page.waitForTimeout(HOLD_MS + 200);
    expect(await page.evaluate(() => (window as Any).__bp.editing)).toBeNull();
    await touch.cancel();
    await page.context().close();
  }, 90_000);

  it('SEQUENCE chips are 44 x 44 px buttons; the keyboard opens and closes the editor (via: chip) and keeps the focus', async () => {
    const {page, tap, events} = await open();
    await tap(0, 0);
    await tap(1, 2);
    for (const b of await page.locator('#seqRow button.sq').all()) {
      const r = await b.boundingBox();
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(await b.evaluate((e: HTMLElement) => e.tabIndex)).toBe(0);
    }
    // reach the second chip with Tab from the first, then press Enter
    await page.locator('#seqRow button.sq').first().focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.f)).toBe('1');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => (window as Any).__bp.editing)).toEqual({floor: 1, ci: 2});
    // the chips were rebuilt; the focus is on the same charge's chip, so Enter again closes the editor
    expect(await page.evaluate(() => [(document.activeElement as HTMLElement).dataset.f, (document.activeElement as HTMLElement).dataset.c])).toEqual(['1', '2']);
    expect(await page.evaluate(() => document.activeElement!.getAttribute('aria-pressed'))).toBe('true');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => (window as Any).__bp.editing)).toBeNull();
    expect((await events()).filter((e) => e.type === 'edit_open').map((e) => e.via)).toEqual(['chip']);
    await page.context().close();
  }, 90_000);
});
