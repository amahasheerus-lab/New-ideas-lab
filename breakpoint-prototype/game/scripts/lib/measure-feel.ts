/**
 * Browser measurements for the presentation pass (destruction feel). Each
 * function drives the app through the `?test` hook in headless Chromium.
 * Used by scripts/measure-feel.ts (report) and test/feel.test.ts.
 */
import type {Any, AppServer} from './app-page.ts';

/**
 * The busiest collapse: of the 16 plans that fill each site's budget from the
 * ground up or from the top down, with a Charge or a Kicker first, Parkside
 * Tower with five Charges on the ground and first floors ends with the most
 * bodies (56), splits (4) and shattered facades (14).
 */
export const BUSY = {site: 3, plan: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]] as [number, number][]};
/** 393 x 647 pt at DPR 3: an iPhone 15-class screen in a browser with its bars showing. */
export const VIEW = {width: 393, height: 647, dpr: 3};

export async function holdDetonate(page: Any): Promise<void> {
  const box = await page.locator('#det').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
}

/** Opens the app at VIEW (DPR `dpr`), rigs BUSY and returns the page, ready to detonate. `query` adds to the URL (for example `&look=daylight`). */
export async function openBusy(app: AppServer, dpr = VIEW.dpr, init?: string, query = ''): Promise<Any> {
  const ctx = await app.browser.newContext({viewport: {width: VIEW.width, height: VIEW.height}, deviceScaleFactor: dpr});
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  await page.goto(app.url + '?test&cosmeticSeed=1' + query, {waitUntil: 'load'});
  await page.click('#startB');
  await page.evaluate((b: typeof BUSY) => {
    const bp = (window as Any).__bp;
    bp.load(b.site);
    for (const [f, c] of b.plan) bp.toggle(f, c, 'charge');
  }, BUSY);
  await page.waitForTimeout(300);
  return page;
}

export interface AudioPeak {
  /** Voice calls made during the collapse, by voice. */
  calls: Record<string, number>;
  seconds: number;
  sampleRate: number;
  /** Highest absolute sample over both channels, and in dBFS. */
  peak: number;
  peakDb: number;
  /** Same, for a stress case: 8 blasts 50 ms apart with a thud every 10 ms and full rumble. */
  stressPeakDb: number;
}

/**
 * Plays BUSY in the page while recording every voice the game asks for (with
 * its time), then replays those calls into an OfflineAudioContext through the
 * game's own SoundEngine and master bus, and reads the peak level.
 */
export async function audioPeak(app: AppServer): Promise<AudioPeak> {
  const page = await openBusy(app, 1);
  await page.evaluate(() => {
    const w = window as Any;
    w.__calls = [];
    w.__bp.sfx.record = (c: Any) => w.__calls.push(c);
  });
  await holdDetonate(page);
  await page.waitForSelector('#sheet.on', {timeout: 120_000});
  await page.waitForTimeout(500);
  const out = await page.evaluate(async () => {
    const w = window as Any, bp = w.__bp, calls = w.__calls as {ms: number; voice: string; args: unknown[]}[];
    const count: Record<string, number> = {};
    for (const c of calls) count[c.voice] = (count[c.voice] ?? 0) + 1;
    const sr = 48000;
    const render = async (sched: (e: Any) => void, seconds: number) => {
      const off = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
      const eng = new bp.SoundEngine(off, new bp.Mulberry32(7));
      sched(eng);
      const buf = await off.startRendering();
      let peak = 0;
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      }
      return peak;
    };
    const t0 = calls.length ? calls[0].ms : 0;
    const seconds = (calls.length ? (calls[calls.length - 1].ms - t0) / 1000 : 0) + 4;
    const peak = await render((eng) => {
      for (const c of calls) eng[c.voice](...c.args, 0.05 + (c.ms - t0) / 1000);
    }, seconds);
    const stress = await render((eng) => {
      for (let k = 0; k < 8; k++) eng.blast(200, k === 0, k % 3 === 2, 0.05 + k * 0.05);
      for (let k = 0; k < 150; k++) eng.thud(150 + (k % 5) * 25, 1, 1, 0.05 + k * 0.01);
      for (let k = 0; k < 6; k++) eng.crack(200, true, 0.1 + k * 0.07);
      for (let k = 0; k < 4; k++) eng.glass(200, 0.1 + k * 0.1);
      eng.rumble(1, 0.05);
      eng.settle(200, 0.8);
    }, 4);
    return {calls: count, seconds, sampleRate: sr, peak, stress};
  });
  await page.context().close();
  const db = (x: number) => +(20 * Math.log10(Math.max(x, 1e-9))).toFixed(2);
  return {calls: out.calls, seconds: +out.seconds.toFixed(2), sampleRate: out.sampleRate, peak: +out.peak.toFixed(4), peakDb: db(out.peak), stressPeakDb: db(out.stress)};
}
