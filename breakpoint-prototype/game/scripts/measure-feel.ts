/**
 * Presentation pass (destruction feel): frame time during the busiest collapse,
 * on a phone-sized page with the CPU slowed down, and the peak level of that
 * collapse's sound rendered offline.
 *
 *   node scripts/measure-feel.ts frames [label] [distDir]   -> reports/feel-frames-<label>.json
 *   node scripts/measure-feel.ts audio                      -> reports/feel-audio.json
 *
 * `distDir` serves a build that is already made (for example one of an older
 * commit), so "before" and "after" are measured the same way.
 *
 * The busiest collapse (BUSY) is described in scripts/lib/measure-feel.ts.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {audioPeak, BUSY, holdDetonate, openBusy, VIEW} from './lib/measure-feel.ts';
import {GAME_DIR} from './lib/chromium.ts';

export const THROTTLE = 4;
/** Collapses measured per build, pooled. */
const RUNS = 5;

/** Times every animation-frame callback (the game's whole frame: input, simulation, effects and drawing) and the gaps between frames. */
const FRAME_RECORDER = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__frames = {on: false, work: [], gap: [], last: 0};
  window.requestAnimationFrame = (cb) => raf((t) => {
    const f = window.__frames, a = performance.now();
    cb(t);
    if (f.on) {
      f.work.push(performance.now() - a);
      if (f.last) f.gap.push(t - f.last);
      f.last = t;
    }
  });
})();`;

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(2);
};

const mean = (xs: number[]) => +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2);

async function frames(label: string, dist?: string): Promise<void> {
  const app = await startApp(dist);
  const runs = [];
  try {
    for (let run = 0; run < RUNS; run++) {
      const page = await openBusy(app, VIEW.dpr, FRAME_RECORDER);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', {rate: THROTTLE});
      await page.evaluate(() => ((window as Any).__frames.on = true));
      await holdDetonate(page);
      await page.waitForSelector('#sheet.on', {timeout: 120_000});
      const f = await page.evaluate(() => (window as Any).__frames);
      const ticks = await page.evaluate(() => (window as Any).__bp.sim.ticks);
      runs.push({frames: f.work.length, ticks, work: f.work as number[], gap: f.gap as number[]});
      await page.context().close();
    }
  } finally {
    await app.close();
  }
  const work = runs.flatMap((r) => r.work), gap = runs.flatMap((r) => r.gap);
  const out = {
    label,
    view: VIEW,
    cpuThrottle: THROTTLE,
    busy: BUSY,
    note: 'From the hold on DETONATE to the results sheet, ' + RUNS + ' runs pooled. work: time inside each animation-frame callback (the whole game frame). gap: time between frames as the page saw it.',
    frames: runs.map((r) => r.frames),
    ticks: runs.map((r) => r.ticks),
    work: {p50: pct(work, 50), p95: pct(work, 95), max: pct(work, 100), mean: mean(work)},
    gap: {p50: pct(gap, 50), p95: pct(gap, 95), max: pct(gap, 100), mean: mean(gap), over20ms: +(gap.filter((g) => g > 20).length / gap.length).toFixed(3)},
  };
  mkdirSync(path.join(GAME_DIR, 'reports'), {recursive: true});
  writeFileSync(path.join(GAME_DIR, 'reports', `feel-frames-${label}.json`), JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify({label, work: out.work, gap: out.gap, frames: out.frames}));
}

async function audio(): Promise<void> {
  const app = await startApp();
  try {
    const r = await audioPeak(app);
    const out = {note: 'The busy collapse played in Chromium with every voice call recorded, then replayed into an OfflineAudioContext through the same SoundEngine and master bus. stressPeakDb: 8 blasts 50 ms apart, a full-strength thud every 10 ms for 1.5 s, cracks, glass, full rumble and the settle patter.', busy: BUSY, ...r};
    writeFileSync(path.join(GAME_DIR, 'reports', 'feel-audio.json'), JSON.stringify(out, null, 2) + '\n');
    console.log(JSON.stringify(r));
  } finally {
    await app.close();
  }
}

const [cmd = 'frames', label = 'after', dist] = process.argv.slice(2);
if (cmd === 'frames') await frames(label, dist);
else if (cmd === 'audio') await audio();
else throw new Error('unknown command ' + cmd);
