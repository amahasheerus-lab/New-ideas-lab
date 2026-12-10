// Runs BREAKPOINT plans in headless Chromium against the instrumented copy.
// Usage: node run.mjs <jobs.json> <out.jsonl> [workers]
// A job is {id, level, plan: [[floor, column, 'charge'|'kick'], ...], seed, fps}.
import {createRequire} from 'node:module';
const {chromium} = createRequire(process.cwd() + '/')(process.env.PW_PATH || 'playwright');
import {readFileSync, appendFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const [jobsFile, outFile, workersArg] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const workers = Math.max(1, Math.min(+workersArg || 3, jobs.length));
writeFileSync(outFile, '');

const gameUrl = 'file://' + path.join(here, 'game.html') + '?nodraw=1';
const initScript = readFileSync(path.join(here, 'init.js'), 'utf8');

async function runInPage({level, plan, seed, fps, maxMs, jitterMs = 0, jitterSeed = 7}) {
  let js = jitterSeed >>> 0;
  const jr = () => { js = (js + 0x6D2B79F5) | 0; let t = Math.imul(js ^ (js >>> 15), 1 | js); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bp = window.__bp;
  if (bp.sound) document.getElementById('soundB').click(); // sound off: audio draws random numbers too
  window.__reseed(seed);
  window.__fireLog = []; window.__hitLog = null; window.__result = null;
  bp.load(level);
  const cv = document.getElementById('cv'), r = cv.getBoundingClientRect();
  const cols = bp.colsWorld();
  for (const [floor, ci, tool] of plan) {
    bp.setTool(tool);
    const c = cols.find((k) => k.floor === floor && k.ci === ci);
    const sx = r.left + (bp.W / 2 - 200 * bp.sc) + c.x * bp.sc, sy = r.top + bp.GY + c.y * bp.sc;
    cv.dispatchEvent(new PointerEvent('pointerdown', {clientX: sx, clientY: sy, bubbles: true, pointerId: 1}));
  }
  const got = bp.charges;
  const placedOk = got.length === plan.length && got.every((g, k) => g.floor === plan[k][0] && g.ci === plan[k][1] && g.tool === plan[k][2]);
  if (!placedOk) return {error: 'placement mismatch', got, spent: bp.spent};
  const det = document.getElementById('det');
  const t0 = window.__now();
  try { det.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerId: 1})); } catch (e) {}
  const dt = 1000 / fps;
  let tDet = null;
  while (bp.state !== 'done' && window.__now() - t0 < maxMs) {
    window.__tick(jitterMs ? Math.max(1, dt + (jr() * 2 - 1) * jitterMs) : dt);
    if (tDet === null && bp.state !== 'plan') tDet = window.__now();
  }
  const res = window.__result;
  return {result: res, fires: window.__fireLog, hit: window.__hitLog, holdMs: tDet === null ? null : tDet - t0, watchMs: res && tDet !== null ? res.t - tDet : null};
}

async function worker(browser, queue, wid) {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
  await ctx.addInitScript(initScript);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', () => {}); // synthetic pointer capture throws; harmless
  while (queue.length) {
    const job = queue.shift();
    const t = Date.now();
    let out;
    try {
      await page.goto(gameUrl); // fresh page per job: clock, ids and state start identical
      await page.waitForFunction(() => !!window.__bp);
      out = await page.evaluate(runInPage, {maxMs: 40000, ...job});
    }
    catch (e) { out = {error: String(e).slice(0, 300)}; }
    appendFileSync(outFile, JSON.stringify({...job, ...out, wallMs: Date.now() - t}) + '\n');
  }
  await ctx.close();
}

const browser = await chromium.launch();
const queue = jobs.slice();
const t0 = Date.now();
await Promise.all(Array.from({length: workers}, (_, i) => worker(browser, queue, i)));
await browser.close();
console.log(`${jobs.length} jobs in ${((Date.now() - t0) / 1000).toFixed(1)} s with ${workers} workers`);
