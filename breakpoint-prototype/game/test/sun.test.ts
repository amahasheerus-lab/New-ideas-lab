/**
 * The owner's design (index.html, "Let the sun in") in headless Chromium at phone size: the title's
 * demolition, the first site's hint and plan, an early release, a detonation and its result, NEXT,
 * a reinforced column, the sites list, and what the game reports to the playtest's log on the way.
 * It checks the wiring between the screen, the touch, the design's controller and the simulation.
 */
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {startApp, type Any, type AppServer} from '../scripts/lib/app-page.ts';
import {PHONE, sunColumnPoint} from '../scripts/lib/screen.ts';

describe('the owner’s design (index.html)', () => {
  let app: AppServer;
  let page: Any;
  const errors: string[] = [];
  const events: {type: string; [k: string]: unknown}[] = [];

  beforeAll(async () => {
    app = await startApp();
    const ctx = await app.browser.newContext({viewport: PHONE, deviceScaleFactor: 1});
    page = await ctx.newPage();
    page.on('pageerror', (e: Error) => errors.push(e.message));
    page.on('console', (m: Any) => m.type() === 'error' && errors.push(m.text()));
    await page.exposeFunction('__rec', (type: string, f: object) => events.push({type, ...f}));
    await page.goto(app.sunUrl + '?test&cosmeticSeed=1', {waitUntil: 'load'});
    await page.evaluate(() => (window as Any).__bp.listen((t: string, f: object) => (window as Any).__rec(t, f)));
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  const visible = (sel: string): Promise<boolean> => page.locator(sel).isVisible();
  const text = (sel: string): Promise<string> => page.locator(sel).innerText();
  const game = (expr: string): Promise<Any> => page.evaluate('(() => { const g = window.__bp.game; return ' + expr + '; })()');
  const press = async (ms: number) => {
    const b = await page.locator('#det').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  /** Waits for a site's planning screen, after the wipe that brings it in. */
  const planning = (site: number) => page.waitForFunction((i: number) => {
    const g = (window as Any).__bp.game;
    return g.mode === 'plan' && g.site === i && !g.wipe;
  }, site, {timeout: 20_000});
  const tap = async (site: number, floor: number, ci: number) => {
    const p = sunColumnPoint(site, floor, ci, PHONE);
    await page.mouse.click(p.x, p.y);
  };

  it('opens on the title: the word on six rigged stilts, the sound button, and a button that opens once the letters land', async () => {
    expect(await game('g.mode')).toBe('title');
    expect(await visible('#soundB')).toBe(true);
    expect(await visible('#pauseB')).toBe(false);
    expect(await visible('#sPlan')).toBe(false);
    await page.waitForSelector('#det.open', {timeout: 5000});
    expect(await text('#detLab')).toBe('HOLD');
  });

  it('a hold on the title brings the word down and leads to Signal House', async () => {
    await press(900);
    await planning(0);
    expect(await text('#sName')).toBe('SIGNAL HOUSE');
    expect(await text('#sTip')).toBe('Cut the flashing column.');
    expect(await page.locator('#det').getAttribute('class')).toContain('locked');
    // site 1 has no money or par: the first site teaches the button, not the budget
    expect(await visible('#sMoney')).toBe(false);
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['det_down', 'det_end', 'title_fire', 'site_load']));
    expect(events.find((e) => e.type === 'site_load')).toMatchObject({site: 0, cause: 'title', restored: false, hint: true});
  }, 30_000);

  it('a tap rigs the flashing column; the doors open; an early release says keep holding', async () => {
    await tap(0, 0, 2);
    expect(await game('g.sim.charges.length')).toBe(1);
    expect(await text('#sTip')).toBe('Now hold the button.');
    await page.waitForSelector('#det.open', {timeout: 3000});
    expect(events.filter((e) => e.type === 'pick_up').at(-1)).toMatchObject({target: {floor: 0, ci: 2}, committed: true, outcome: 'placed', tool: 'charge'});
    await press(300);
    expect(await visible('#sCue')).toBe(true);
    expect(events.filter((e) => e.type === 'det_end').at(-1)).toMatchObject({why: 'released', screen: 'plan'});
  });

  it('a full hold detonates; the result shows the stars, the score and NEXT', async () => {
    await press(1150);
    expect(events.filter((e) => e.type === 'detonate').at(-1)).toMatchObject({how: 'hold', charges: 1, plan: [{floor: 0, ci: 2, tool: 'charge', aim: null}]});
    await page.waitForSelector('#sHead:not([hidden])', {timeout: 60_000});
    const r = events.filter((e) => e.type === 'result').at(-1)!;
    expect(r).toMatchObject({cleared: true, hit: false, spared: 0, charges: 1, par: 1});
    expect(r.stars).toBeGreaterThan(0);
    expect(await visible('#sScore')).toBe(true);
    expect(await visible('#retryB')).toBe(true);
    expect(await text('#detLab')).toBe('NEXT');
    expect((await game('g.stars'))[0]).toBe(r.stars);
  }, 90_000);

  it('NEXT goes to Plinth Block, with its money and par; its steel columns refuse a charge', async () => {
    await page.waitForTimeout(500);
    await press(120);
    await planning(1);
    expect(await text('#sName')).toBe('PLINTH BLOCK');
    expect(await text('#sLeft')).toBe('$2,800');
    expect(await text('#sParT')).toBe('1 charge');
    await tap(1, 0, 0);
    expect(await game('g.sim.charges.length')).toBe(0);
    expect(await text('#sTip')).toBe('Steel. That one can’t be cut.');
    expect(events.filter((e) => e.type === 'pick_up').at(-1)).toMatchObject({target: {floor: 0, ci: 0}, outcome: 'reinforced', committed: false});
    await tap(1, 1, 0);
    expect(await text('#sLeft')).toBe('$2,300');
    // a second tap takes it back
    await tap(1, 1, 0);
    expect(await text('#sLeft')).toBe('$2,800');
    expect(events.filter((e) => e.type === 'charge_remove').at(-1)).toMatchObject({floor: 1, ci: 0, via: 'tap', refund: 500});
  }, 30_000);

  it('the pause button opens the sites, with the stars won; closing it returns to the plan', async () => {
    await page.click('#pauseB');
    expect(await visible('#sites')).toBe(true);
    expect(await visible('#det')).toBe(false);
    const stars = (await game('g.stars'))[0];
    expect(await page.locator('#sites .band').first().getAttribute('aria-label')).toBe(`SIGNAL HOUSE, ${stars} of 3 stars`);
    await page.click('#closeB');
    expect(await visible('#sites')).toBe(false);
    expect(await game('g.mode')).toBe('plan');
    expect(events.filter((e) => e.type.startsWith('menu_')).map((e) => e.type + ':' + e.via)).toEqual(['menu_open:pause', 'menu_close:resume']);
  });

  it('threw no errors', () => {
    expect(errors).toEqual([]);
  });
});
