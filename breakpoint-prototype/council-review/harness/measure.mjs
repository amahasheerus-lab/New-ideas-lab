import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright');
import path from 'node:path';
const url = 'file://' + path.resolve('game.html');
const browser = await chromium.launch();
for (const [w, h] of [[360, 640], [375, 667], [390, 844], [430, 932]]) {
  const page = await browser.newPage({viewport: {width: w, height: h}, deviceScaleFactor: 2});
  await page.goto(url); await page.waitForFunction(() => !!window.__bp);
  await page.evaluate(() => document.fonts.ready);
  const m = await page.evaluate(() => {
    const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    document.getElementById('intro').classList.add('on');
    const start = box('#startB');
    document.getElementById('intro').classList.remove('on');
    const bp = window.__bp;
    return {sc: +bp.sc.toFixed(3), gb: box('#undoB'), chip: box('#chipZone'), tool: box('#t-charge'), det: box('#det'), seq: box('.seq'), start,
            sideTop: Math.round(document.querySelector('.side').getBoundingClientRect().top), sideBottom: Math.round(document.querySelector('.side').getBoundingClientRect().bottom),
            detCenterY: Math.round(document.getElementById('det').getBoundingClientRect().top + 56)};
  });
  const s = m.sc;
  console.log(`${w}x${h}: scale ${s}; column hit cell ~${(36 * s).toFixed(1)} px tall (floor pitch), hit radius ${(18 * s).toFixed(1)} px; column drawn ${(9 * s).toFixed(1)} px wide; charge marker ${(13 * s).toFixed(1)} px; charge number font ${(8 * s).toFixed(1)} px; DROP ZONE label font ${(7 * s).toFixed(1)} px; site-03 bay pitch ${(42 * s).toFixed(1)} px`);
  console.log(`   DOM: side buttons ${m.gb}, chip ${m.chip}, tool card ${m.tool}, detonate ${m.det}, sequence bar ${m.seq}, START button ${m.start}; side rail spans y ${m.sideTop}-${m.sideBottom} of ${h}; detonate centre y ${m.detCenterY}`);
  await page.close();
}
await browser.close();
