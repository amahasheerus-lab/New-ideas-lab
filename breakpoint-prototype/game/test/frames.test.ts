/**
 * The review build's on-device frame recorder (src/app/frames.ts, review.ts):
 * the statistics, the database path against a stub of the platform's host, and
 * the real review build in headless Chromium, in a plain browser (records kept
 * in memory, nothing sent anywhere) and with a stub host (one document per collapse).
 */
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {build, preview, type PreviewServer} from 'vite';
import {GAME_DIR, loadPlaywright} from '../scripts/lib/chromium.ts';
import {FrameDbSink, FrameRecorder, summaryLine, type FrameRecord} from '../src/app/frames.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const INFO = {look: 'golden', site: 3, siteName: 'PARKSIDE TOWER', charges: 5, audio: true, dprCap: 2};
const FIELDS = ['v', 'look', 'site', 'siteName', 'charges', 'audio', 'dprCap', 'at', 'frames', 'gapP50', 'gapP95', 'gapMax', 'over20', 'over33', 'workP95', 'dpr', 'viewport'].sort();

function record(gaps: number[]): FrameRecord {
  const r = new FrameRecorder();
  r.begin(INFO);
  let t = 1000;
  r.frame(t, 4);
  for (const g of gaps) r.frame((t += g), 6);
  return r.end({dpr: 3, w: 393, h: 647, at: new Date('2026-12-15T12:00:00Z')})!;
}

describe('frame recorder', () => {
  it('summarises the gaps between frames', () => {
    // 90 frames at 16.7 ms, 8 at 25 ms, 2 at 50 ms
    const r = record([...Array(90).fill(16.7), ...Array(8).fill(25), 50, 50]);
    expect(r.frames).toBe(101);
    expect(r.gapP50).toBe(16.7);
    expect(r.gapP95).toBe(25);
    expect(r.gapMax).toBe(50);
    expect(r.over20).toBe(0.1);
    expect(r.over33).toBe(0.02);
    expect(r.workP95).toBe(6);
    expect(Object.keys(r).sort()).toEqual(FIELDS);
    expect(JSON.stringify(r)).not.toMatch(/agent|Mozilla|platform/i);
    expect(summaryLine(r, 'saved')).toBe('last collapse: 25 ms p95 · 10% slow · saved');
    expect(summaryLine(r, '')).toBe('last collapse: 25 ms p95 · 10% slow');
  });

  it('keeps nothing for a cancelled or empty collapse', () => {
    const r = new FrameRecorder();
    r.begin(INFO);
    r.frame(1, 1);
    r.frame(18, 1);
    r.cancel();
    expect(r.end({dpr: 1, w: 1, h: 1})).toBeNull();
    r.begin(INFO);
    r.frame(1, 1);
    expect(r.end({dpr: 1, w: 1, h: 1})).toBeNull();
    expect(r.records).toHaveLength(0);
  });
});

/** A stand-in for the platform's `window.claude`: a database that records writes. */
function host(opts: {owner?: boolean; fail?: string[]} = {}) {
  const writes: {path: string; body: Any}[] = [];
  const fail = [...(opts.fail ?? [])];
  const db = {
    doc: (p: string) => ({
      set: async (body: object) => {
        const code = fail.shift();
        if (code) throw Object.assign(new Error(code), {code});
        writes.push({path: p, body: JSON.parse(JSON.stringify(body))});
      },
      update: async () => {},
    }),
  };
  const user = {isOwner: async () => opts.owner ?? true};
  return {writes, claude: {use: async (n: string) => (n === 'db' ? db : n === 'user' ? user : null)}};
}
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('frame records to the page database', () => {
  it('stays off and sends nothing in a plain browser', async () => {
    const sink = new FrameDbSink(undefined);
    await settle();
    expect(sink.state).toBe('off');
    sink.save(record(Array(20).fill(16.7)));
    expect(sink.saved).toBe(0);
  });

  it('writes one document per collapse under frames/ as the owner', async () => {
    const h = host();
    const sink = new FrameDbSink(h.claude, 5);
    sink.save(record(Array(20).fill(16.7)));
    sink.save(record(Array(30).fill(33.3)));
    await settle();
    expect(sink.state).toBe('ready');
    expect(h.writes.map((w) => w.path)).toEqual(['frames/20261215120000000-001', 'frames/20261215120000000-002']);
    expect(Object.keys(h.writes[0].body).sort()).toEqual(FIELDS);
    expect(h.writes[1].body.over20).toBe(1);
    expect(sink.saved).toBe(2);
  });

  it('does not write for a viewer who is not the owner', async () => {
    const h = host({owner: false});
    const sink = new FrameDbSink(h.claude, 5);
    await settle();
    sink.save(record(Array(20).fill(16.7)));
    await settle();
    expect(sink.state).toBe('off');
    expect(h.writes).toHaveLength(0);
  });

  it('retries a passing failure once, and stops on a lasting one', async () => {
    const a = host({fail: ['unavailable']});
    const s1 = new FrameDbSink(a.claude, 5);
    s1.save(record(Array(20).fill(16.7)));
    await settle(60);
    expect(a.writes).toHaveLength(1);
    expect(s1.state).toBe('ready');
    const b = host({fail: ['quota_exceeded']});
    const s2 = new FrameDbSink(b.claude, 5);
    s2.save(record(Array(20).fill(16.7)));
    await settle(60);
    expect(b.writes).toHaveLength(0);
    expect(s2.state).toBe('off');
    expect(s2.reason).toBe('the page is full');
  });
});

describe('review build records collapses in the browser', () => {
  let outDir = '';
  let server: PreviewServer;
  let browser: Any;
  let origin = '';

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'bp-review-'));
    await build({root: GAME_DIR, mode: 'review', logLevel: 'warn', build: {outDir, emptyOutDir: true}});
    server = await preview({root: GAME_DIR, mode: 'review', build: {outDir}, preview: {port: 4230, strictPort: false, host: '127.0.0.1'}});
    origin = new URL(server.resolvedUrls!.local[0]).origin;
    browser = await loadPlaywright().chromium.launch();
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    server?.httpServer.close();
    if (outDir) rmSync(outDir, {recursive: true, force: true});
  });

  /** Plays one collapse on site 1 with two charges, in `look`; returns the status line and what the stub host received. */
  async function play(stubHost: boolean, look = 'daylight') {
    const ctx = await browser.newContext({viewport: {width: 393, height: 647}, deviceScaleFactor: 1});
    const page = await ctx.newPage();
    const requests: string[] = [], errors: string[] = [];
    page.on('request', (r: Any) => requests.push(r.url()));
    page.on('pageerror', (e: Error) => errors.push(e.message));
    if (stubHost)
      await page.addInitScript(() => {
        const w = window as Any;
        w.__writes = [];
        const db = {doc: (p: string) => ({set: async (body: object) => void w.__writes.push({path: p, body}), update: async () => {}})};
        w.claude = {use: async (n: string) => (n === 'db' ? db : n === 'user' ? {isOwner: async () => true} : null)};
      });
    await page.goto(origin + '/', {waitUntil: 'networkidle'});
    const note = await page.textContent('#lookStat');
    await page.click('#startB');
    await page.click(`.lookbar button[data-look=${look}]`);
    const W = 393, H = 647, GY = H - 248, sc = Math.min(W / 430, (GY - 150) / 320);
    for (const c of [0, 1]) {
      await page.mouse.click(W / 2 - 200 * sc + (120 + c * 48) * sc, GY - 14 * sc);
      await page.waitForTimeout(150);
    }
    const d = await page.locator('#det').boundingBox();
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForSelector('#sheet.on', {timeout: 60_000});
    await page.waitForFunction(() => /last collapse/.test(document.getElementById('lookStat')!.textContent ?? ''));
    await page.waitForTimeout(stubHost ? 300 : 0);
    const line = await page.textContent('#lookStat');
    const writes = await page.evaluate(() => (window as Any).__writes ?? null);
    const hook = await page.evaluate(() => typeof (window as Any).__bp);
    await ctx.close();
    return {note, line, writes, requests: requests.filter((u) => !u.startsWith(origin)), errors, hook};
  }

  it('in a plain browser: shows the note and the line, keeps the record to itself', async () => {
    const r = await play(false);
    expect(r.note).toBe('This page measures how smoothly each look runs on your phone.');
    expect(r.line).toMatch(/^last collapse: \d+ ms p95 · \d+% slow$/);
    expect(r.writes).toBeNull();
    expect(r.requests).toEqual([]);
    expect(r.errors).toEqual([]);
    expect(r.hook).toBe('undefined');
  }, 120_000);

  it('inside the platform as the owner: one document per collapse, with the look it was played in', async () => {
    const r = await play(true, 'golden');
    expect(r.line).toMatch(/^last collapse: \d+ ms p95 · \d+% slow · saved$/);
    expect(r.writes).toHaveLength(1);
    const {path: p, body} = r.writes[0];
    expect(p).toMatch(/^frames\/\d{17}-001$/);
    expect(Object.keys(body).sort()).toEqual(FIELDS);
    expect(body).toMatchObject({v: 1, look: 'golden', site: 0, siteName: 'SIGNAL HOUSE', charges: 2, audio: true, viewport: {w: 393, h: 647}, dpr: 1, dprCap: 1});
    expect(body.frames).toBeGreaterThan(30);
    expect(body.gapP95).toBeGreaterThan(0);
    expect(r.requests).toEqual([]);
    expect(r.errors).toEqual([]);
  }, 120_000);
});
