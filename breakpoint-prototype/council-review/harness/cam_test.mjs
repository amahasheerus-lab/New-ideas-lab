import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import path from 'node:path';
const {chromium} = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright');
const url = 'file://' + path.resolve('game_cam.html');
const browser = await chromium.launch();
const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
await ctx.addInitScript(readFileSync('init.js', 'utf8'));
const page = await ctx.newPage(); page.on('pageerror', () => {});
for (const frames of [0, 6, 12, 18, 24, 36, 60]) {
  await page.goto(url); await page.waitForFunction(() => !!window.__bp);
  await page.evaluate(() => { const bp = window.__bp; if (bp.sound) document.getElementById('soundB').click(); window.__reseed(3); bp.load(1);
    const cv = document.getElementById('cv'), r = cv.getBoundingClientRect();
    for (const [f, ci] of [[0, 2], [0, 1]]) { const c = bp.colsWorld().find((k) => k.floor === f && k.ci === ci);
      cv.dispatchEvent(new PointerEvent('pointerdown', {clientX: r.left + bp.W / 2 - 200 * bp.sc + c.x * bp.sc, clientY: r.top + bp.GY + c.y * bp.sc, bubbles: true})); }
    try { document.getElementById('det').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); } catch (e) {}
    let n = 0; while (bp.state !== 'done' && n++ < 3000) window.__tick(1000 / 60); });
  await page.waitForTimeout(650); // the results sheet slides in after a real 500 ms timer
  const camAtResults = await page.evaluate(() => { for (let i = 0; i < 120; i++) window.__tick(1000 / 60); return window.__bp.camY; });
  const out = await page.evaluate((frames) => {
    const bp = window.__bp; document.getElementById('retryB').click();
    for (let i = 0; i < frames; i++) window.__tick(1000 / 60);
    const cv = document.getElementById('cv'), r = cv.getBoundingClientRect();
    const target = bp.colsWorld().find((k) => k.floor === 0 && k.ci === 2);
    // tap where the column is DRAWN (the drawing includes the camera offset)
    cv.dispatchEvent(new PointerEvent('pointerdown', {clientX: r.left + bp.W / 2 - 200 * bp.sc + target.x * bp.sc, clientY: r.top + bp.GY + bp.camY + target.y * bp.sc, bubbles: true}));
    return {camY: Math.round(bp.camY), got: bp.charges[0] || null};
  }, frames);
  console.log(`camera at results ${Math.round(camAtResults)} px; tap ${Math.round(frames / 60 * 1000)} ms after Retry: camera ${out.camY} px, intended ground floor right column -> got ${out.got ? `floor ${out.got.floor}, column ${out.got.ci}` : 'nothing'}`);
}
await browser.close();
