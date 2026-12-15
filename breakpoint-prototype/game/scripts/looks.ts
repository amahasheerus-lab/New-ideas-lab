/**
 * Look review (presentation only): deterministic screenshots of every look, and a
 * pixel diff of two sets of screenshots.
 *
 *   node scripts/looks.ts shots <outDir> [distDir] [look,look,...]
 *       Five scenes per look at 393 x 647 pt, deviceScaleFactor 2, on a virtual
 *       clock (scripts/lib/looks-page.ts): <look>-plan-plinth.png (reinforced
 *       columns, a Charge and a Kicker, load colours on), <look>-plan-parkside.png
 *       (the bakery next door), <look>-collapse.png (the busiest collapse,
 *       150 frames after the hold ends), <look>-result.png and <look>-collateral.png
 *       (a Kicker throws Parkside Tower onto the bakery: its damage, one second after the hit).
 *       `distDir` serves a build
 *       that is already made (the build the look work started from).
 *   node scripts/looks.ts review <outDir>
 *       Builds the review build (vite --mode review), opens it at 393 x 647 pt,
 *       rigs two charges by tapping, detonates, switches the look on the results
 *       sheet, presses Retry, and checks: no test hook, no outside request, the
 *       plan restored after the switch. Screenshots of the picker go to outDir.
 *   node scripts/looks.ts sheet [dir]
 *       One contact sheet, contact-sheet.png in dir: a column per look, a row per scene.
 *   node scripts/looks.ts diff <dirA> <dirB>
 *       Pixel diff of the PNGs the two directories share.
 */
import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {build, preview} from 'vite';
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {detonate, MID_FRAMES, openClocked, playToResult, pngDiff, tick} from './lib/looks-page.ts';
import {BUSY} from './lib/measure-feel.ts';
import {GAME_DIR, loadPlaywright} from './lib/chromium.ts';
import {parsePlanId} from '../test/lib/plans.ts';

export const LOOK_NAMES = ['blueprint', 'daylight', 'golden', 'diorama', 'cartoon', 'lit3d'];

type Step = [number, number, 'charge' | 'kick'];
const SCENES: Record<string, {site: number; plan: Step[]}> = {
  'plan-plinth': {site: 1, plan: [[1, 0, 'charge'], [2, 0, 'kick'], [1, 2, 'charge']]},
  'plan-parkside': {site: 3, plan: [[0, 0, 'kick'], [0, 1, 'charge'], [0, 2, 'charge'], [1, 0, 'charge']]},
};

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
      // A Kicker that throws the tower onto the bakery: the neighbour's damage (collateral.ts) in this look.
      {
        const page = await openClocked(app, q);
        await rig(page, 3, parsePlanId('K0L', 3) as Step[]);
        await detonate(page);
        // until the bakery is hit (collateral.ts), then one more second of play
        for (let n = 0; n < 1200; n += 5) {
          if (await page.evaluate(() => [...(window as Any).__bp.collateral.states.values()].some((d: Any) => d.hit))) break;
          await tick(page, 5);
        }
        await tick(page, 60);
        await page.waitForTimeout(1800);
        await page.screenshot({path: path.join(out, `${look}-collateral.png`)});
        errors.push(...page.errors.map((e: string) => `${look}/collateral: ${e}`));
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

async function review(out: string): Promise<void> {
  mkdirSync(out, {recursive: true});
  await build({root: GAME_DIR, mode: 'review', logLevel: 'warn'});
  const server = await preview({root: GAME_DIR, mode: 'review', build: {outDir: 'dist-review'}, preview: {port: 4321, strictPort: false, host: '127.0.0.1'}});
  const url = server.resolvedUrls!.local[0];
  const browser = await loadPlaywright().chromium.launch();
  const report: Record<string, unknown> = {};
  try {
    const ctx = await (browser as Any).newContext({viewport: {width: 393, height: 647}, deviceScaleFactor: 2});
    const page = await ctx.newPage();
    const outside: string[] = [], errors: string[] = [];
    page.on('request', (r: Any) => r.url().startsWith(url) || outside.push(r.url()));
    page.on('pageerror', (e: Error) => errors.push(e.message));
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.click('#startB');
    await page.waitForTimeout(300);
    report.testHook = await page.evaluate(() => typeof (window as Any).__bp);
    report.buttons = await page.$$eval('.lookbar button', (bs: HTMLElement[]) =>
      bs.map((x) => ({label: x.textContent, pressed: x.getAttribute('aria-pressed'), w: Math.round(x.getBoundingClientRect().width), h: Math.round(x.getBoundingClientRect().height)})),
    );
    await page.screenshot({path: path.join(out, 'review-plan-blueprint.png')});
    // Site 1, ground floor, left and middle columns: the column maths of scripts/lib/screen.ts at this viewport.
    const W = 393, H = 647, GY = H - 248, sc = Math.min(W / 430, (GY - 150) / 320);
    for (const c of [0, 1]) {
      await page.mouse.click(W / 2 - 200 * sc + (120 + c * 48) * sc, GY - 14 * sc);
      await page.waitForTimeout(200);
    }
    report.rigged = await page.$$eval('#seqRow button', (x: Element[]) => x.length);
    const d = await page.locator('#det').boundingBox();
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForTimeout(800);
    await page.click('.lookbar button[data-look=cartoon]');
    await page.waitForTimeout(300);
    await page.screenshot({path: path.join(out, 'review-result-cartoon.png')});
    await page.click('#retryB');
    await page.waitForTimeout(400);
    report.restoredAfterSwitch = await page.$$eval('#seqRow button', (x: Element[]) => x.length);
    report.urlAfterSwitch = page.url().slice(url.length);
    await page.click('.lookbar button[data-look=golden]');
    await page.waitForTimeout(300);
    await page.screenshot({path: path.join(out, 'review-retry-golden.png')});
    report.outsideRequests = outside;
    report.pageErrors = errors;
    report.fontsLoaded = await page.evaluate(() => [...(document as Any).fonts].filter((f: Any) => f.status === 'loaded').map((f: Any) => f.family + ' ' + f.weight));
  } finally {
    await browser.close();
    server.httpServer.close();
  }
  console.log(JSON.stringify(report, null, 1));
  if (report.testHook !== 'undefined' || (report.outsideRequests as string[]).length || (report.pageErrors as string[]).length || report.restoredAfterSwitch !== report.rigged) throw new Error('review build check failed');
}

const SCENE_ROWS: [string, string][] = [
  ['plan-plinth', 'Planning, load view on (Plinth Block: reinforced columns)'],
  ['plan-parkside', 'Planning (Parkside Tower and the bakery)'],
  ['collapse', 'Mid-collapse (busiest collapse)'],
  ['result', 'Result'],
  ['collateral', 'Bakery hit: its damage, 1 s after'],
];

async function sheet(dir: string): Promise<void> {
  const {LOOKS} = await import('../src/app/looks/index.ts');
  const looks = LOOK_NAMES.filter((l) => readdirSync(dir).includes(`${l}-result.png`));
  const img = (f: string) => 'data:image/png;base64,' + readFileSync(path.join(dir, f)).toString('base64');
  const cell = (l: string, s: string) => (readdirSync(dir).includes(`${l}-${s}.png`) ? `<img src="${img(`${l}-${s}.png`)}">` : '<div class="none">not taken</div>');
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#0B0D1A;color:#F3EEE4;font:600 15px system-ui,sans-serif}
    table{border-collapse:separate;border-spacing:10px} th{text-align:left;padding:4px} td img{display:block;width:262px;height:431px;border-radius:6px}
    th.row{writing-mode:vertical-rl;transform:rotate(180deg);font-weight:500;color:#A9AEC8;width:20px} small{display:block;font-weight:400;color:#A9AEC8;width:262px}
  </style><table><tr><th></th>${looks.map((l) => `<th>${(LOOKS as Any)[l].label}<small>${(LOOKS as Any)[l].blurb}</small></th>`).join('')}</tr>
  ${SCENE_ROWS.map(([s, name]) => `<tr><th class="row">${name}</th>${looks.map((l) => `<td>${cell(l, s)}</td>`).join('')}</tr>`).join('')}</table>`;
  const browser: Any = await loadPlaywright().chromium.launch();
  const page = await browser.newPage({viewport: {width: 300 + looks.length * 272, height: 800}});
  await page.setContent(html);
  await page.screenshot({path: path.join(dir, 'contact-sheet.png'), fullPage: true});
  await browser.close();
  console.log('contact sheet', looks.join(', '));
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'shots') await shots(path.resolve(args[0] ?? path.join(GAME_DIR, 'reports/looks')), args[1] || undefined, args[2] ? args[2].split(',') : LOOK_NAMES);
else if (cmd === 'sheet') await sheet(path.resolve(args[0] ?? path.join(GAME_DIR, 'reports/looks')));
else if (cmd === 'review') await review(path.resolve(args[0] ?? path.join(GAME_DIR, 'reports/looks')));
else if (cmd === 'diff') await diff(path.resolve(args[0]), path.resolve(args[1]));
else {
  writeFileSync(process.stderr.fd, 'usage: node scripts/looks.ts shots <outDir> [distDir] [looks] | diff <dirA> <dirB>\n');
  process.exit(1);
}
