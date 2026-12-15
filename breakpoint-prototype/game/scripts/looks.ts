/**
 * Look review (presentation only): deterministic screenshots of every look, and a
 * pixel diff of two sets of screenshots.
 *
 *   node scripts/looks.ts shots <outDir> [distDir] [look,look,...]
 *       Four scenes per look at 393 x 647 pt, deviceScaleFactor 2, on a virtual
 *       clock (scripts/lib/looks-page.ts): <look>-plan-plinth.png (reinforced
 *       columns, a Charge and a Kicker, load colours on), <look>-plan-parkside.png
 *       (the bakery next door), <look>-collapse.png (the busiest collapse,
 *       150 frames after the hold ends) and <look>-result.png. `distDir` serves a build
 *       that is already made (the build the look work started from).
 *   node scripts/looks.ts diff <dirA> <dirB>
 *       Pixel diff of the PNGs the two directories share.
 */
import {mkdirSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {detonate, openClocked, playToResult, pngDiff, tick} from './lib/looks-page.ts';
import {BUSY} from './lib/measure-feel.ts';
import {GAME_DIR, loadPlaywright} from './lib/chromium.ts';

export const LOOK_NAMES = ['blueprint', 'daylight', 'golden', 'diorama', 'cartoon'];

type Step = [number, number, 'charge' | 'kick'];
const SCENES: Record<string, {site: number; plan: Step[]}> = {
  'plan-plinth': {site: 1, plan: [[1, 0, 'charge'], [2, 0, 'kick'], [1, 2, 'charge']]},
  'plan-parkside': {site: 3, plan: [[0, 0, 'kick'], [0, 1, 'charge'], [0, 2, 'charge'], [1, 0, 'charge']]},
};
/** Frames from the end of the hold to the mid-collapse shot. */
export const MID_FRAMES = 150;

async function rig(page: Any, site: number, plan: Step[]): Promise<void> {
  await page.evaluate(
    ([s, p]: [number, Step[]]) => {
      const bp = (window as Any).__bp;
      bp.load(s);
      for (const [f, c, t] of p) bp.toggle(f, c, t);
    },
    [site, plan],
  );
  await tick(page, 3);
}

async function shots(out: string, dist: string | undefined, looks: string[]): Promise<void> {
  mkdirSync(out, {recursive: true});
  const app = await startApp(dist);
  const errors: string[] = [];
  try {
    for (const look of looks) {
      const q = look === 'blueprint' ? '' : '&look=' + look;
      for (const [name, sc] of Object.entries(SCENES)) {
        const page = await openClocked(app, q);
        await rig(page, sc.site, sc.plan);
        // The site's hint covers the ground and the drop zone; the game hides it when the charges fire. Hidden here so the ground can be judged.
        await page.evaluate(() => (document.getElementById('hint')!.style.cssText = 'opacity:0;transition:none'));
        await page.screenshot({path: path.join(out, `${look}-${name}.png`)});
        errors.push(...page.errors.map((e: string) => `${look}/${name}: ${e}`));
        await page.context().close();
      }
      const page = await openClocked(app, q);
      await rig(page, BUSY.site, BUSY.plan.map(([f, c]) => [f, c, 'charge'] as Step));
      await detonate(page);
      await tick(page, MID_FRAMES);
      // CSS transitions and animations on the controls run on the real clock: let them finish (the canvas does not move meanwhile)
      await page.waitForTimeout(1800);
      await page.screenshot({path: path.join(out, `${look}-collapse.png`)});
      await playToResult(page);
      await tick(page, 40);
      // the sheet slides in with a CSS transition, which runs on the real clock
      await page.waitForTimeout(700);
      await page.screenshot({path: path.join(out, `${look}-result.png`)});
      errors.push(...page.errors.map((e: string) => `${look}/busy: ${e}`));
      await page.context().close();
      console.log('shots', look);
    }
  } finally {
    await app.close();
  }
  if (errors.length) throw new Error('page errors:\n' + errors.join('\n'));
}

async function diff(a: string, b: string): Promise<void> {
  const browser = await loadPlaywright().chromium.launch();
  const files = readdirSync(a).filter((f) => f.endsWith('.png') && readdirSync(b).includes(f));
  const rows = [];
  for (const f of files) rows.push({file: f, ...(await pngDiff(browser, path.join(a, f), path.join(b, f)))});
  await browser.close();
  console.log(JSON.stringify(rows, null, 1));
  if (!files.length) throw new Error('no shared PNGs');
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'shots') await shots(path.resolve(args[0] ?? path.join(GAME_DIR, 'reports/looks')), args[1] || undefined, args[2] ? args[2].split(',') : LOOK_NAMES);
else if (cmd === 'diff') await diff(path.resolve(args[0]), path.resolve(args[1]));
else {
  writeFileSync(process.stderr.fd, 'usage: node scripts/looks.ts shots <outDir> [distDir] [looks] | diff <dirA> <dirB>\n');
  process.exit(1);
}
