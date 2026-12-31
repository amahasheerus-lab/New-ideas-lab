/**
 * Browser measurements for backlog item 5 (column picking). Each function drives
 * the app in headless Chromium with synthetic pointer events and reads what the
 * game did. Used by scripts/measure-item5.ts (before/after report) and test/item5.test.ts.
 *
 * "Effective target size" of a column = the set of finger positions (CSS px, 1 px
 * lattice) from which the gesture ends with a charge on that column. Two gestures:
 *   - tap: finger goes down and comes up at the same point;
 *   - slide: finger goes down exactly on the column's drawn centre, then moves to
 *     the point and comes up there (only the new build has a meaningful result).
 * It is measured as the game answers, not computed from its constants.
 */
import type {Any, AppServer} from './app-page.ts';
import {COUNT_BUILD_SITES, LEVELS} from '../../src/sim/levels.ts';
import {PHONE, SMALL} from './measure-item4.ts';

export {PHONE, SMALL};
export const VIEWPORTS = {'390x844': PHONE, '360x640': SMALL} as const;
/** The classic screen's sites: the count build's four (src/app/main.ts). */
export const SITES = LEVELS.slice(0, COUNT_BUILD_SITES).map((L) => L.name);

export interface TargetSize {
  floor: number;
  ci: number;
  /** Drawn centre in page px. */
  x: number;
  y: number;
  /** Width and height of the bounding box of the region, px. */
  boxW: number;
  boxH: number;
  /** Extent of the unbroken run through the centre, along each axis, px. */
  chordW: number;
  chordH: number;
  /** Side of the largest axis-aligned square wholly inside the region, px. */
  square: number;
  /** Pixels in the region. */
  area: number;
}

export interface SiteTargets {
  site: string;
  columns: TargetSize[];
  /** Smallest value over the site's columns. */
  min: {chordW: number; chordH: number; square: number};
}

/** Opens a site in the planning state with the camera settled. */
export async function openSite(app: AppServer, vp: {width: number; height: number}, level: number, query = '?test&cosmeticSeed=1'): Promise<Any> {
  const page = await app.open(vp, query);
  await page.click('#startB');
  await page.evaluate((l: number) => (window as Any).__bp.load(l), level);
  await page.waitForTimeout(150);
  return page;
}

/** Drawn centre of every column in page px (camera and shake as last drawn). */
export const screenColumns = (page: Any): Promise<{floor: number; ci: number; x: number; y: number}[]> =>
  page.evaluate(() => {
    const bp = (window as Any).__bp, r = bp.renderer;
    const left = document.getElementById('cv')!.getBoundingClientRect().left;
    return bp.sim.columns().map((c: Any) => ({floor: c.floor, ci: c.ci, x: left + r.W / 2 - 200 * r.sc + c.x * r.sc, y: r.GY + r.camY + c.y * r.sc}));
  });

/**
 * Scans a (2R+1)^2 lattice around each column's centre with synthetic touch
 * pointer events and records which column ends up charged.
 */
export async function measureTargets(page: Any, site: string, gesture: 'tap' | 'slide', R = 32): Promise<SiteTargets> {
  const cols = await screenColumns(page);
  const labels: Int16Array[] = await page.evaluate(
    ({cols, gesture, R}: {cols: {x: number; y: number}[]; gesture: string; R: number}) => {
      const bp = (window as Any).__bp, cv = document.getElementById('cv')!;
      const ev = (type: string, x: number, y: number) =>
        cv.dispatchEvent(new PointerEvent(type, {clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true}));
      const n = 2 * R + 1, out: number[][] = [];
      for (let k = 0; k < cols.length; k++) {
        const c = cols[k], lab: number[] = new Array(n * n).fill(-1);
        for (let dy = -R; dy <= R; dy++)
          for (let dx = -R; dx <= R; dx++) {
            const x = c.x + dx, y = c.y + dy;
            if (gesture === 'tap') {
              ev('pointerdown', x, y);
              ev('pointerup', x, y);
            } else {
              ev('pointerdown', c.x, c.y);
              ev('pointermove', x, y);
              ev('pointerup', x, y);
            }
            const ch = bp.sim.charges;
            if (ch.length === 1) {
              const b = ch[0].body;
              lab[(dy + R) * n + dx + R] = bp.sim.columns().findIndex((q: Any) => q.floor === b.floor && q.ci === b.ci);
              bp.sim.undo();
            } else if (ch.length > 1) throw new Error('more than one charge from one gesture');
          }
        out.push(lab);
      }
      return out;
    },
    {cols, gesture, R},
  );
  const sim = await page.evaluate(() => (window as Any).__bp.sim.columns().map((c: Any) => ({floor: c.floor, ci: c.ci})));
  const n = 2 * R + 1;
  const columns: TargetSize[] = cols.map((c, k) => {
    const want = sim.findIndex((q: Any) => q.floor === c.floor && q.ci === c.ci);
    const lab = labels[k];
    const has = (dx: number, dy: number) => dx >= -R && dx <= R && dy >= -R && dy <= R && lab[(dy + R) * n + dx + R] === want;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++)
        if (has(dx, dy)) {
          area++;
          x0 = Math.min(x0, dx), x1 = Math.max(x1, dx), y0 = Math.min(y0, dy), y1 = Math.max(y1, dy);
        }
    const run = (ax: number, ay: number) => {
      if (!has(0, 0)) return 0;
      let a = 0, b = 0;
      while (has(ax * (a + 1), ay * (a + 1))) a++;
      while (has(-ax * (b + 1), -ay * (b + 1))) b++;
      return a + b + 1;
    };
    // largest square: dynamic programming over the mask
    const dp = new Int32Array(n * n);
    let square = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (lab[i * n + j] !== want) continue;
        dp[i * n + j] = i && j ? 1 + Math.min(dp[(i - 1) * n + j], dp[i * n + j - 1], dp[(i - 1) * n + j - 1]) : 1;
        square = Math.max(square, dp[i * n + j]);
      }
    return {floor: c.floor, ci: c.ci, x: +c.x.toFixed(2), y: +c.y.toFixed(2), boxW: area ? x1 - x0 + 1 : 0, boxH: area ? y1 - y0 + 1 : 0, chordW: run(1, 0), chordH: run(0, 1), square, area};
  });
  const min = (f: (t: TargetSize) => number) => Math.min(...columns.map(f));
  return {site, columns, min: {chordW: min((t) => t.chordW), chordH: min((t) => t.chordH), square: min((t) => t.square)}};
}

/** Every column of every site at both viewports, for one gesture. */
export async function measureAllTargets(app: AppServer, gesture: 'tap' | 'slide'): Promise<Record<string, SiteTargets[]>> {
  const out: Record<string, SiteTargets[]> = {};
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    out[name] = [];
    for (let i = 0; i < SITES.length; i++) {
      const page = await openSite(app, vp, i);
      out[name].push(await measureTargets(page, SITES[i], gesture));
      await page.context().close();
    }
  }
  return out;
}

// ---------- real touch input ----------

export interface Touch {
  start(x: number, y: number, id?: number): Promise<void>;
  move(x: number, y: number, id?: number): Promise<void>;
  end(id?: number): Promise<void>;
  /** The system cancels the touch (a palm, a system gesture). */
  cancel(): Promise<void>;
}

/**
 * Opens a site in a touch-enabled context and returns a driver that sends real
 * touch events through the DevTools protocol (they become pointer events with
 * pointerType "touch", and a cancel becomes "pointercancel").
 */
export async function openTouch(app: AppServer, vp: {width: number; height: number}, level: number, query = '?test&cosmeticSeed=1'): Promise<{page: Any; touch: Touch}> {
  const ctx = await app.browser.newContext({viewport: vp, deviceScaleFactor: 1, hasTouch: true});
  const page = await ctx.newPage();
  await page.goto(app.url + query, {waitUntil: 'load'});
  await page.click('#startB');
  await page.evaluate((l: number) => (window as Any).__bp.load(l), level);
  await page.waitForTimeout(150);
  // The touch pointers the page has seen go down and not yet up or cancelled (see cancel()).
  await page.evaluate(() => {
    const down = ((window as Any).__bpTouchDown = new Set<number>());
    const track = (type: string, f: (id: number) => void) => addEventListener(type, (e) => (e as PointerEvent).pointerType === 'touch' && f((e as PointerEvent).pointerId), true);
    track('pointerdown', (id) => down.add(id));
    track('pointerup', (id) => down.delete(id));
    track('pointercancel', (id) => down.delete(id));
  });
  const cdp = await ctx.newCDPSession(page);
  const active = new Map<number, {x: number; y: number}>();
  const send = (type: string) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: [...active].map(([id, p]) => ({x: p.x, y: p.y, id}))});
  const touch: Touch = {
    async start(x, y, id = 1) {
      active.set(id, {x, y});
      await send('touchStart');
    },
    async move(x, y, id = 1) {
      active.set(id, {x, y});
      await send('touchMove');
    },
    async end(id = 1) {
      active.delete(id);
      await send('touchEnd');
    },
    async cancel() {
      active.clear();
      // Chromium answers a touchCancel before the page has handled it, and under CPU load
      // the page then still showed the gesture when read (27 of 300 repeats with four busy
      // cores). So wait until the page has no touch pointer down. If the browser had
      // already cancelled the pointer (a touch that started a pan), there is nothing to wait for.
      const down = await page.evaluate(() => (window as Any).__bpTouchDown.size);
      await send('touchCancel');
      if (down > 0) await page.waitForFunction(() => (window as Any).__bpTouchDown.size === 0, null, {timeout: 5000});
    },
  };
  return {page, touch};
}

/** Cheap check of the target size: the unbroken run through each column's centre along both axes, for the slide gesture. */
export async function measureCross(page: Any, R = 30): Promise<{floor: number; ci: number; chordW: number; chordH: number; corners: boolean}[]> {
  const cols = await screenColumns(page);
  return page.evaluate(
    ({cols, R}: {cols: {floor: number; ci: number; x: number; y: number}[]; R: number}) => {
      const bp = (window as Any).__bp, cv = document.getElementById('cv')!;
      const ev = (type: string, x: number, y: number) => cv.dispatchEvent(new PointerEvent(type, {clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true}));
      /** The column a slide from the centre of `c` to (dx, dy) would pick, read before release. */
      const pick = (c: {x: number; y: number}, dx: number, dy: number) => {
        ev('pointerdown', c.x, c.y);
        ev('pointermove', c.x + dx, c.y + dy);
        const t = bp.pick().target;
        ev('pointercancel', c.x + dx, c.y + dy);
        return t;
      };
      return cols.map((c) => {
        const same = (dx: number, dy: number) => {
          const t = pick(c, dx, dy);
          return !!t && t.floor === c.floor && t.ci === c.ci;
        };
        const run = (ax: number, ay: number) => {
          if (!same(0, 0)) return 0;
          let a = 0, b = 0;
          while (a < R && same(ax * (a + 1), ay * (a + 1))) a++;
          while (b < R && same(-ax * (b + 1), -ay * (b + 1))) b++;
          return a + b + 1;
        };
        // the corners of the 44 px cell (offsets -22..21)
        const corners = same(-22, -22) && same(21, -22) && same(-22, 21) && same(21, 21);
        return {floor: c.floor, ci: c.ci, chordW: run(1, 0), chordH: run(0, 1), corners};
      });
    },
    {cols, R},
  );
}
