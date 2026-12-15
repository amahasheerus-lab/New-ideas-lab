/**
 * Item 5: column picking, checked in headless Chromium with real touch events
 * (sent through the DevTools protocol, so they arrive as touch pointer events,
 * and a cancel arrives as pointercancel). The full target-size scan is
 * scripts/measure-item5.ts; the checks here are the quick ones.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {LEVELS} from '../src/sim/levels.ts';
import {HOLD_MS} from '../src/app/pick.ts';
import {measureCross, openTouch, PHONE, screenColumns, SITES, SMALL, VIEWPORTS} from '../scripts/lib/measure-item5.ts';

/** A site with every column riggable (item 8 reordered the sites). */
const PLAIN = LEVELS.findIndex((L, i) => i > 0 && !L.reinforced);

describe('column picking in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  const charges = (page: Any): Promise<{floor: number; ci: number}[]> =>
    page.evaluate(() => (window as Any).__bp.sim.charges.map((c: Any) => ({floor: c.body.floor, ci: c.body.ci})));
  const pick = (page: Any): Promise<{active: boolean; target: {floor: number; ci: number} | null; mode: string | null}> => page.evaluate(() => (window as Any).__bp.pick());
  const callout = (page: Any) =>
    page.evaluate(() => {
      const el = document.getElementById('pick')!, r = el.getBoundingClientRect();
      return {shown: el.classList.contains('on'), cls: el.className, left: r.left, right: r.right, top: r.top, bottom: r.bottom, where: document.getElementById('pickWhere')!.textContent, does: document.getElementById('pickDo')!.textContent};
    });
  const col = async (page: Any, floor: number, ci: number) => (await screenColumns(page)).find((c) => c.floor === floor && c.ci === ci)!;

  it('gives every column a 44 x 44 px target for a slide, on all sites at both phone sizes', async () => {
    for (const [name, vp] of Object.entries(VIEWPORTS))
      for (let i = 0; i < SITES.length; i++) {
        const {page} = await openTouch(app, vp, i);
        const cross = await measureCross(page);
        expect(cross.length, name + ' ' + SITES[i]).toBeGreaterThanOrEqual(15);
        for (const c of cross) {
          expect(c.chordW, `${name} ${SITES[i]} floor ${c.floor} column ${c.ci} width`).toBeGreaterThanOrEqual(44);
          expect(c.chordH, `${name} ${SITES[i]} floor ${c.floor} column ${c.ci} height`).toBeGreaterThanOrEqual(44);
          expect(c.corners, `${name} ${SITES[i]} floor ${c.floor} column ${c.ci} corners`).toBe(true);
        }
        await page.context().close();
      }
  }, 240_000);

  for (const [name, vp] of Object.entries(VIEWPORTS))
    describe(name, () => {
      it('highlights on touch with nothing committed, shows the target above the finger, follows a slide, commits on release', async () => {
        for (let site = 0; site < SITES.length; site++) {
          const {page, touch} = await openTouch(app, vp, site);
          const a = await col(page, 1, 0);
          await touch.start(a.x, a.y);
          expect(await pick(page), 'touch-down').toMatchObject({active: true, target: {floor: 1, ci: 0}, mode: 'add'});
          expect(await charges(page), 'nothing committed on touch-down').toEqual([]);
          const c = await callout(page);
          expect(c.shown).toBe(true);
          expect(c.where).toMatch(/FLOOR 1 · COLUMN 1/);
          expect(c.does).toMatch(/ADD CHARGE/);
          // above the finger, with room for the thumb, and on screen
          expect(c.bottom).toBeLessThanOrEqual(a.y - 30);
          expect(c.left).toBeGreaterThanOrEqual(0);
          expect(c.right).toBeLessThanOrEqual(vp.width);
          expect(c.top).toBeGreaterThanOrEqual(0);
          // slide one column right and one floor up: 44 px steps at least
          const st = await page.evaluate(() => {
            const r = (window as Any).__bp.renderer, L = (window as Any).__bp.sim.level;
            return {x: Math.max(44, L.bay * r.sc), y: Math.max(44, 36 * r.sc)};
          });
          await touch.move(a.x + st.x, a.y - st.y);
          expect(await pick(page), 'after the slide').toMatchObject({target: {floor: 2, ci: 1}});
          expect((await callout(page)).where).toMatch(/FLOOR 2 · COLUMN 2/);
          expect(await charges(page)).toEqual([]);
          // Item 8: on a site where this column is reinforced, the callout says so and the release places nothing.
          const reinforced = await page.evaluate(() => (window as Any).__bp.sim.isReinforced(2, 1));
          if (reinforced) expect((await callout(page)).does).toBe('REINFORCED · CANNOT RIG');
          await touch.end();
          expect(await charges(page), 'release commits the target').toEqual(reinforced ? [] : [{floor: 2, ci: 1}]);
          expect((await callout(page)).shown).toBe(false);
          expect((await pick(page)).active).toBe(false);
          await page.context().close();
        }
      }, 120_000);

      it('commits nothing when the finger is released off every target or the pointer is cancelled', async () => {
        const {page, touch} = await openTouch(app, vp, PLAIN);
        const a = await col(page, 0, 1);
        // slid off the building
        await touch.start(a.x, a.y);
        await touch.move(a.x, a.y + 120);
        expect((await pick(page)).target).toBeNull();
        expect((await callout(page)).does).toBe('LIFT TO CANCEL');
        await touch.end();
        // released in empty sky, never on a column
        await touch.start(a.x, a.y - 400);
        expect((await pick(page)).target).toBeNull();
        await touch.end();
        // cancelled while the target is a column
        await touch.start(a.x, a.y);
        expect((await pick(page)).target).toEqual({floor: 0, ci: 1});
        // touch.cancel() returns once the page has handled the cancel (see openTouch)
        await touch.cancel();
        expect((await pick(page)).active).toBe(false);
        expect((await callout(page)).shown).toBe(false);
        expect(await charges(page)).toEqual([]);
        // and a normal touch afterwards still works
        await touch.start(a.x, a.y);
        await touch.end();
        expect(await charges(page)).toEqual([{floor: 0, ci: 1}]);
        await page.context().close();
      }, 90_000);

      it('says before release what touching an occupied column does, and what a kicker or an empty budget does', async () => {
        const {page, touch} = await openTouch(app, vp, PLAIN);
        await page.evaluate(() => {
          (window as Any).__bp.toggle(2, 1, 'charge');
          (window as Any).__bp.toggle(3, 0, 'kick');
        });
        const a = await col(page, 2, 1), b = await col(page, 3, 0);
        await touch.start(a.x, a.y);
        // A second tap on a rigged column removes its charge (the owner's playtest, 2026-12-15); holding it opens the editor.
        expect(await pick(page)).toMatchObject({target: {floor: 2, ci: 1}, mode: 'remove'});
        const c = await callout(page);
        expect(c.cls).toContain('remove');
        expect(c.does).toBe('REMOVE CHARGE 1 · HOLD TO EDIT');
        expect(await charges(page), 'still there before release').toHaveLength(2);
        await touch.end();
        expect(await charges(page), 'release removes it').toEqual([{floor: 3, ci: 0}]);
        expect(await page.evaluate(() => (window as Any).__bp.editing)).toBeNull();
        // Undo puts it back, in its old place in the plan
        await page.click('#undoB');
        expect(await charges(page)).toEqual([{floor: 2, ci: 1}, {floor: 3, ci: 0}]);
        // holding the Kicker's column opens its editor and removes nothing
        await touch.start(b.x, b.y);
        expect((await callout(page)).does).toBe('REMOVE KICKER 2 · HOLD TO EDIT');
        await page.waitForTimeout(HOLD_MS + 250);
        expect(await page.evaluate(() => (window as Any).__bp.editing)).toEqual({floor: 3, ci: 0});
        expect((await callout(page)).shown, 'the callout makes way for the editor').toBe(false);
        await touch.end();
        expect(await charges(page), 'a hold removes nothing').toHaveLength(2);
        expect(await page.evaluate(() => (window as Any).__bp.editing), 'and the editor stays open').toEqual({floor: 3, ci: 0});
        await page.click('#eDone');
        // a cancelled touch on a rigged column removes nothing and opens nothing
        await touch.start(b.x, b.y);
        await touch.cancel();
        expect(await charges(page), 'cancel removes nothing').toEqual([{floor: 2, ci: 1}, {floor: 3, ci: 0}]);
        expect(await page.evaluate(() => (window as Any).__bp.editing), 'and opens nothing').toBeNull();
        // back to one charge for what follows
        await touch.start(a.x, a.y);
        await touch.end();
        expect(await charges(page)).toEqual([{floor: 3, ci: 0}]);
        // a kicker on a free column
        await page.click('#t-kick');
        const f = await col(page, 0, 0);
        await touch.start(f.x, f.y);
        expect((await callout(page)).does).toBe('ADD KICKER · $900');
        await touch.cancel();
        // no budget left: say so, and release changes nothing
        await page.evaluate(() => {
          const t = (window as Any).__bp.toggle;
          for (let f = 0; f < 3; f++) for (let c = 0; c < 3; c++) if (!((window as Any).__bp.sim.budgetLeft < 900)) t(f, c, 'kick');
        });
        const before = await charges(page);
        const left = await page.evaluate(() => (window as Any).__bp.sim.budgetLeft);
        expect(left).toBeLessThan(900);
        const free = (await screenColumns(page)).find((p) => !before.some((q) => q.floor === p.floor && q.ci === p.ci))!;
        await touch.start(free.x, free.y);
        expect(await pick(page)).toMatchObject({mode: 'nobudget'});
        expect((await callout(page)).does).toMatch(/NO BUDGET/);
        await touch.end();
        expect(await charges(page)).toEqual(before);
        await page.context().close();
      }, 90_000);

      it('cannot start, skip or break a detonation: random gestures leave the plan state alone, and a hold still fires', async () => {
        const {page, touch} = await openTouch(app, vp, PLAIN);
        let seed = 12345;
        const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
        const cols = await screenColumns(page);
        let gestures = 0;
        for (let g = 0; g < 120; g++) {
          const p = cols[Math.floor(rnd() * cols.length)];
          const jitter = () => (rnd() - 0.5) * 160;
          await touch.start(p.x + jitter(), p.y + jitter());
          for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) await touch.move(p.x + jitter() * 2, p.y + jitter() * 2);
          if (rnd() < 0.3) await touch.cancel();
          else await touch.end();
          gestures++;
        }
        expect(gestures).toBe(120);
        const st = await page.evaluate(() => ({state: (window as Any).__bp.sim.state, ticks: (window as Any).__bp.sim.ticks, detDisabled: (document.getElementById('det') as HTMLButtonElement).disabled, n: (window as Any).__bp.sim.charges.length}));
        expect(st.state).toBe('plan');
        expect(st.ticks).toBe(0);
        expect(st.detDisabled).toBe(st.n === 0);
        expect((await pick(page)).active).toBe(false);
        // the budget and the charge list stay consistent
        const ok = await page.evaluate(() => {
          const s = (window as Any).__bp.sim;
          return s.budgetLeft === s.level.budget - s.charges.reduce((a: number, c: Any) => a + (c.tool === 'kick' ? 900 : 500), 0);
        });
        expect(ok).toBe(true);
        await page.context().close();
      }, 180_000);

      it('keeps hold-to-detonate: a short touch on Detonate does not fire, a hold does, and a pick in progress then commits nothing', async () => {
        const {page, touch} = await openTouch(app, vp, 0);
        await page.evaluate(() => (window as Any).__bp.toggle(0, 0));
        const box = await page.locator('#det').boundingBox();
        const dx = box.x + box.width / 2, dy = box.y + box.height / 2;
        await touch.start(dx, dy, 1);
        await page.waitForTimeout(250);
        await touch.end(1);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => (window as Any).__bp.sim.state)).toBe('plan');
        // second finger down on a column, first finger holds Detonate
        const c = await col(page, 3, 2);
        await touch.start(c.x, c.y, 2);
        expect((await pick(page)).target).toEqual({floor: 3, ci: 2});
        await touch.start(dx, dy, 1);
        await page.waitForFunction(() => (window as Any).__bp.sim.state !== 'plan', null, {timeout: 3000});
        await page.waitForTimeout(100); // the pick is dropped on the next frame
        expect((await pick(page)).active, 'the pick ends when the collapse starts').toBe(false);
        await touch.end(2);
        await touch.end(1);
        expect(await charges(page), 'nothing added once the collapse started').toEqual([{floor: 0, ci: 0}]);
        await page.context().close();
      }, 90_000);
    });

  it('places on release with a mouse too, not on press', async () => {
    const page = await app.open(PHONE);
    await page.click('#startB');
    await page.waitForTimeout(150);
    const c = (await screenColumns(page)).find((p) => p.floor === 0 && p.ci === 1)!;
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    expect(await charges(page)).toEqual([]);
    await page.mouse.up();
    expect(await charges(page)).toEqual([{floor: 0, ci: 1}]);
    await page.context().close();
    expect(SMALL.width).toBe(360);
  }, 60_000);
});
