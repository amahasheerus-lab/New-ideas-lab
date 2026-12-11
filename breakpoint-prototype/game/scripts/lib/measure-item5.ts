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
import {PHONE, SMALL} from './measure-item4.ts';

export {PHONE, SMALL};
export const VIEWPORTS = {'390x844': PHONE, '360x640': SMALL} as const;
export const SITES = ['SIGNAL HOUSE', 'PARKSIDE TOWER', 'TWIN CORE'] as const;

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
export async function measureTargets(page: Any, site: string, gesture: 'tap' | 'slide', R = 60): Promise<SiteTargets> {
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
