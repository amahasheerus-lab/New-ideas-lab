/**
 * Look review (presentation only): where a look's frame time goes. Opens the
 * busiest collapse (scripts/lib/measure-feel.ts BUSY) on the virtual clock, stops
 * 150 frames after it fires, then redraws that same frame many times, forcing
 * the canvas to finish each time (a one-pixel read), with all of the look's
 * painters and with each painter switched off in turn.
 *
 *   node scripts/looks-profile.ts [looks]   -> reports/looks/profile.json
 *
 * Unthrottled and at DPR 3 (the renderer caps its canvas at DPR 2). The numbers
 * are for comparing parts of one look in one run, not a phone's frame time.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {detonate, MID_FRAMES, openClocked, tick} from './lib/looks-page.ts';
import {BUSY, VIEW} from './lib/measure-feel.ts';
import {GAME_DIR} from './lib/chromium.ts';

const REPS = 200;

async function profile(app: Any, look: string): Promise<Any> {
  const page = await openClocked(app, look === 'blueprint' ? '' : '&look=' + look, VIEW);
  await page.evaluate((b: typeof BUSY) => {
    const bp = (window as Any).__bp;
    bp.load(b.site);
    for (const [f, c] of b.plan) bp.toggle(f, c, 'charge');
  }, BUSY);
  await tick(page, 3);
  await detonate(page);
  await tick(page, MID_FRAMES);
  const out = await page.evaluate((reps: number) => {
    const bp = (window as Any).__bp, r = bp.renderer, cv = document.getElementById('cv') as HTMLCanvasElement, g = cv.getContext('2d')!;
    const frame = {dt: 0, alpha: 1, interpolate: false, stressOn: true, paused: true, sheetHeight: null};
    const time = () => {
      r.draw(frame);
      g.getImageData(0, 0, 1, 1);
      const ts: number[] = [];
      for (let i = 0; i < reps; i++) {
        const a = (window as Any).__realNow();
        r.draw(frame);
        g.getImageData(0, 0, 1, 1);
        ts.push((window as Any).__realNow() - a);
      }
      ts.sort((x, y) => x - y);
      return +ts[Math.floor(ts.length / 2)].toFixed(2);
    };
    const paint = r.look.paint ?? {};
    const res: Record<string, number> = {all: time()};
    for (const k of Object.keys(paint)) {
      if (typeof paint[k] !== 'function' || k === 'backdrop') continue;
      const keep = paint[k];
      paint[k] = undefined;
      res['without ' + k] = time();
      paint[k] = keep;
    }
    return {parts: bp.fx.parts.length, bodies: bp.sim.bodies.length, ms: res};
  }, REPS);
  await page.context().close();
  return {look, ...out};
}

const looks = process.argv[2] ? process.argv[2].split(',') : ['blueprint', 'daylight', 'golden', 'diorama', 'cartoon'];
const app = await startApp();
const rows = [];
try {
  for (const l of looks) {
    const r = await profile(app, l);
    rows.push(r);
    console.log(JSON.stringify(r));
  }
} finally {
  await app.close();
}
const dir = path.join(GAME_DIR, 'reports/looks');
mkdirSync(dir, {recursive: true});
writeFileSync(path.join(dir, 'profile.json'), JSON.stringify({note: 'Median ms to draw one mid-collapse frame and finish the canvas (one-pixel read), ' + REPS + ' redraws, unthrottled, ' + VIEW.width + ' x ' + VIEW.height + ' at DPR ' + VIEW.dpr + '. "without x": the same with that painter switched off (the blueprint drawing of that part is used instead, if any).', rows}, null, 1) + '\n');
