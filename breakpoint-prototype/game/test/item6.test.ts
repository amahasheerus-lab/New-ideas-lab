/**
 * Item 6 in headless Chromium: Retry keeps the plan, the star criteria are on
 * screen before and after the round, and there is one score whose breakdown adds up.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {COUNT_BUILD_SITES, LEVELS} from '../src/sim/levels.ts';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {PHONE, SMALL} from '../scripts/lib/measure-item4.ts';

/** The site with the bakery (item 8 reordered the sites); its columns are all riggable. */
const BAKERY = LEVELS.findIndex((L) => L.neighbors.length > 0 && !L.reinforced);
/** The criteria chips a site shows before the round (src/app/main.ts goalText), from its data. */
const chipsFor = (l: number): string[] => {
  const L = LEVELS[l];
  return ['★ Down · 60% in zone', '★★ 80% in zone' + (L.neighbors.length ? ' · spare the ' + L.neighbors.map((n) => n.name).join(' & ') : ''), `★★★ 90% · max ${L.par} charge${L.par === 1 ? '' : 's'}`];
};
const PLAN = [
  {floor: 0, ci: 0, tool: 'charge'},
  {floor: 1, ci: 1, tool: 'kick'},
  {floor: 0, ci: 2, tool: 'charge'},
];
const num = (s: string) => Number(s.replace(/[^0-9]/g, ''));

describe('item 6 in the browser', () => {
  let app: AppServer;
  beforeAll(async () => {
    app = await startApp();
  }, 120_000);
  afterAll(async () => {
    await app?.close();
  });

  async function begin(vp = PHONE, level = BAKERY): Promise<Any> {
    const page: Any = await app.open(vp);
    await page.click('#startB');
    await page.evaluate((l: number) => (window as Any).__bp.load(l), level);
    return page;
  }
  const rig = (page: Any, plan = PLAN) => page.evaluate((p: typeof PLAN) => p.forEach((s) => (window as Any).__bp.toggle(s.floor, s.ci, s.tool)), plan);
  const planOf = (page: Any) =>
    page.evaluate(() => (window as Any).__bp.sim.charges.map((c: Any) => ({floor: c.body.floor, ci: c.body.ci, tool: c.tool})));
  const detonate = async (page: Any) => {
    await page.evaluate(() => document.getElementById('det')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})));
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(600); // the sheet slides in
  };
  const text = (page: Any, sel: string): Promise<string> => page.locator(sel).innerText();
  /** Smallest computed font size, and whether everything stays inside the viewport, among the visible elements under `root` that hold text. */
  const textBounds = (page: Any, root: string) =>
    page.evaluate((r: string) => {
      let min = 99, out = 0, n = 0;
      const vw = innerWidth, vh = innerHeight;
      for (const el of document.querySelectorAll<HTMLElement>(r + ', ' + r + ' *')) {
        const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim());
        const box = el.getBoundingClientRect();
        if (!own || !box.width || getComputedStyle(el).position === 'absolute' && box.width <= 1) continue;
        n++;
        min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
        if (box.left < -0.5 || box.right > vw + 0.5 || box.top < -0.5 || box.bottom > vh + 0.5) out++;
      }
      return {min, out, n};
    }, root);

  it('shows the star criteria before the round, in 11 px text that fits, at both sizes', async () => {
    for (const vp of [PHONE, SMALL]) {
      const page = await begin(vp, BAKERY);
      const chips = await page.locator('#goals .chip').allInnerTexts();
      expect(chips).toEqual(chipsFor(BAKERY));
      expect(chips[1]).toContain('spare the bakery');
      const b = await textBounds(page, '#goals');
      expect(b.n).toBeGreaterThanOrEqual(3);
      expect(b.min).toBeGreaterThanOrEqual(11);
      expect(b.out).toBe(0);
      // every site's chips follow its own neighbours and par (item 8 changed the sites)
      // the classic screen plays the count build's four sites (src/app/main.ts)
      for (let l = 0; l < COUNT_BUILD_SITES; l++) {
        await page.evaluate((i: number) => (window as Any).__bp.load(i), l);
        expect(await page.locator('#goals .chip').allInnerTexts()).toEqual(chipsFor(l));
      }
      expect((await textBounds(page, '#goals')).out).toBe(0);
      // a neighbour tally, collateral money and a live score are not on screen
      expect(await page.locator('#scoreV, .score').count()).toBe(0);
      await page.context().close();
    }
  }, 90_000);

  it('turns the par chip red when more charges are rigged than par allows', async () => {
    const page = await begin(PHONE, 0);
    const par = LEVELS[0].par;
    const cols = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]].slice(0, par + 1);
    await rig(page, cols.slice(0, par).map(([floor, ci]) => ({floor, ci, tool: 'charge'})));
    expect(await page.locator('#g3').getAttribute('class')).toBe('chip');
    await rig(page, cols.slice(par).map(([floor, ci]) => ({floor, ci, tool: 'charge'})));
    expect(await page.locator('#g3').getAttribute('class')).toBe('chip bad');
    expect(await text(page, '#g3')).toBe(`${chipsFor(0)[2]} · ${par + 1} rigged`);
    await page.context().close();
  }, 60_000);

  it('Retry restores the plan just played: same charges, tools and order, ready to edit', async () => {
    const page = await begin(PHONE, BAKERY);
    await rig(page);
    const before = await planOf(page);
    expect(before).toEqual(PLAN);
    const budget = await text(page, '#budget');
    await detonate(page);
    await page.click('#retryB');
    await page.waitForTimeout(300);
    expect(await planOf(page)).toEqual(before);
    expect(await text(page, '#budget')).toBe(budget);
    expect(await page.evaluate(() => (window as Any).__bp.sim.state)).toBe('plan');
    expect(await page.locator('#det').isDisabled()).toBe(false);
    expect(await page.locator('#seqRow .sq').count()).toBe(3);
    expect(await page.locator('#sheet.on').count()).toBe(0);
    expect(await text(page, '#hint')).toContain('Plan restored');
    // ready to edit: remove the first charge and Retry again keeps the edited plan
    await page.evaluate(() => (window as Any).__bp.toggle(0, 0));
    const edited = await planOf(page);
    expect(edited).toEqual(PLAN.slice(1));
    await detonate(page);
    await page.click('#retryB');
    await page.waitForTimeout(300);
    expect(await planOf(page)).toEqual(edited);
    await page.context().close();
  }, 120_000);

  it('only Retry restores a plan: Next site, the site menu and a confirmed restart start empty', async () => {
    const page = await begin(PHONE, BAKERY);
    await rig(page);
    await detonate(page);
    await page.click('#nextB');
    await page.waitForTimeout(200);
    expect(await planOf(page)).toEqual([]);
    expect(await text(page, '#siteName')).toBe(LEVELS[(BAKERY + 1) % COUNT_BUILD_SITES].name);
    // back to site 2 through the menu: empty, not the old plan
    await page.click('#pauseB');
    await page.locator('.site').nth(BAKERY).click();
    expect(await planOf(page)).toEqual([]);
    await rig(page, [PLAN[0]]);
    await page.click('#resetB');
    await page.click('#cYes');
    expect(await planOf(page)).toEqual([]);
    await page.context().close();
  }, 120_000);

  it('after the round: criteria met or missed match the stars, one score, parts that add up', async () => {
    for (const vp of [PHONE, SMALL]) {
      const page = await begin(vp, BAKERY);
      await rig(page);
      await detonate(page);
      const r = await page.evaluate(() => (window as Any).__bp.sim.result);
      // criteria rows, in star order, marked to match the stars
      const rows = await page.locator('#rCrit .cr').evaluateAll((els: HTMLElement[]) => els.map((e) => e.classList.contains('yes')));
      expect(rows).toEqual([r.stars >= 1, r.stars >= 2, r.stars >= 3]);
      expect(await page.locator('#goals .chip').evaluateAll((els: HTMLElement[]) => els.map((e) => e.classList.contains('met')))).toEqual(rows);
      expect(await text(page, '#rCrit .cr:nth-child(2)')).toContain('spare the bakery');
      // one score, in points, equal to the simulation's, and the three parts add up to it
      const shown = num(await text(page, '#rScore'));
      expect(shown).toBe(r.score);
      const parts = [num(await text(page, '#rFoot')), num(await text(page, '#rClean')), num(await text(page, '#rPar'))];
      expect(parts).toEqual([r.parts.footprint, r.parts.clean, r.parts.par]);
      expect(parts[0] + parts[1] + parts[2]).toBe(shown);
      expect(await page.locator('#rScore, #scoreV, .score').count()).toBe(1);
      // nothing on the sheet the score does not use: no money, no collateral figure
      const sheet = await text(page, '#sheet');
      expect(sheet).not.toMatch(/\$|collateral|budget/i);
      expect(sheet).not.toMatch(/chain/i);
      // 11 px minimum, inside the viewport, buttons at least 44 px tall
      const b = await textBounds(page, '#sheet');
      expect(b.min).toBeGreaterThanOrEqual(11);
      expect(b.out).toBe(0);
      for (const id of ['#retryB', '#nextB']) expect((await page.locator(id).boundingBox()).height).toBeGreaterThanOrEqual(44);
      expect((await page.locator('#sheet').boundingBox()).y).toBeGreaterThan(vp.height * 0.3);
      await page.context().close();
    }
  }, 120_000);

  it('shows no second tally while the building falls', async () => {
    const page = await begin(PHONE, 0);
    await rig(page, [{floor: 0, ci: 0, tool: 'charge'}, {floor: 0, ci: 1, tool: 'charge'}]);
    await page.evaluate(() => document.getElementById('det')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})));
    await page.waitForTimeout(1500);
    expect(await page.locator('#scoreV, .score').count()).toBe(0);
    const visible = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.top *, .chips *, .side *, .hint, .seq *')].map((e) => e.textContent).join(' '));
    expect(visible).not.toMatch(/score/i);
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.context().close();
  }, 90_000);
});
