/**
 * Look review (presentation only): can the planning information still be read
 * in each look? Measured on the rendered frames, not on the colour tokens alone.
 *
 *   node scripts/looks-perceive.ts [looks]   -> reports/looks/perception.json
 *
 * For each look, on the virtual clock of scripts/lib/looks-page.ts at
 * 393 x 647 pt, DPR 2, with the Plinth Block plan of scripts/looks.ts (three
 * charges, reinforced columns), it samples pixels of each cue and of what the cue
 * sits on, and reports the WCAG contrast ratio:
 *
 * - load: the calmest and the most loaded uncharged column (load view on) against
 *   what is beside it (painted looks: the wall beside the column; overlay looks:
 *   the column's own concrete beside the load bar);
 * - reinforced: a reinforced column against what is beside it, and against an
 *   ordinary column with the load view on and off;
 * - drop zone: the zone's tint on the ground against the ground outside it, and
 *   its stripe against its gap and against the kerb outside the zone;
 * - charge markers: fill against what is beside the marker, number against fill;
 * - star chips and the site title (page text): text against the chip, chip
 *   against the scene.
 *
 * Colour vision: the look's load ramp (calm 0, critical 1) and the calm and loaded
 * column colours measured on screen, simulated for protanopia, deuteranopia and
 * tritanopia (Machado et al. 2009), and the CIEDE2000 difference between calm and loaded.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {startApp, type Any} from './lib/app-page.ts';
import {openClocked, tick} from './lib/looks-page.ts';
import {GAME_DIR} from './lib/chromium.ts';
import {contrast, de2000, hex, parse, simulate, toLab, VISIONS, type RGB} from './lib/colour.ts';
import {LOOKS} from '../src/app/looks/index.ts';
import type {Look} from '../src/app/looks/types.ts';
import {CW} from '../src/sim/levels.ts';
import {OX, OY} from '../src/app/looks/geom.ts';

const PLAN: [number, number, 'charge' | 'kick'][] = [[1, 0, 'charge'], [2, 0, 'kick'], [1, 2, 'charge']];

interface Probe {
  /** CSS px on screen; the sample is the mean of a patch `w` x `h` device px around it. */
  x: number;
  y: number;
  w?: number;
  h?: number;
}

/** Reads the mean colour of each probe from a screenshot (decoded in the browser). */
async function sample(page: Any, png: Buffer, probes: Probe[], dpr: number): Promise<RGB[]> {
  return page.evaluate(
    async ([src, ps, d]: [string, Probe[], number]) => {
      const im = new Image();
      await new Promise((ok) => ((im.onload = ok), (im.src = src)));
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const g = c.getContext('2d')!;
      g.drawImage(im, 0, 0);
      return ps.map((p) => {
        const w = p.w ?? 3, h = p.h ?? 3, x0 = Math.round(p.x * d - (w - 1) / 2), y0 = Math.round(p.y * d - (h - 1) / 2);
        const px = g.getImageData(x0, y0, w, h).data, s = [0, 0, 0];
        for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) s[k] += px[i + k];
        return s.map((v) => Math.round(v / (w * h)));
      });
    },
    ['data:image/png;base64,' + png.toString('base64'), probes, dpr],
  );
}

const r2 = (x: number) => +x.toFixed(2);
const pair = (name: string, a: RGB, b: RGB, note?: string) => ({cue: name, colour: hex(a), against: hex(b), ratio: r2(contrast(a, b)), ...(note ? {note} : {})});

async function measureLook(app: Any, look: Look): Promise<Any> {
  const page = await openClocked(app, look.name === 'blueprint' ? '' : '&look=' + look.name);
  const dpr = 2;
  await page.evaluate((p: typeof PLAN) => {
    const bp = (window as Any).__bp;
    bp.load(1);
    for (const [f, c, t] of p) bp.toggle(f, c, t);
  }, PLAN);
  await tick(page, 3);
  await page.evaluate(() => (document.getElementById('hint')!.style.cssText = 'opacity:0;transition:none'));
  // World points to screen, and what the round looks like
  const geo = await page.evaluate(
    ([cw, ox, oy]: number[]) => {
      const bp = (window as Any).__bp, sim = bp.sim, r = bp.renderer, S = (x: number, y: number) => r.toScreen(x, y);
      const cols = sim.columns().map((c: Any) => ({...c, reinforced: sim.isReinforced(c.floor, c.ci), charged: sim.chargeIndex(c.floor, c.ci) >= 0, load: sim.stress(c.floor, c.ci)}));
      const free = cols.filter((c: Any) => !c.reinforced && !c.charged);
      const calm = free.reduce((a: Any, b: Any) => (b.load < a.load ? b : a));
      const loaded = free.reduce((a: Any, b: Any) => (b.load > a.load ? b : a));
      const reinf = cols.find((c: Any) => c.reinforced && c.floor === 2) ?? cols.find((c: Any) => c.reinforced);
      const plain = free.find((c: Any) => c.floor === reinf.floor) ?? calm;
      const [z0] = sim.level.zone;
      const pt = (c: Any, dx = 0) => S(c.x + dx, c.y);
      const charges = sim.charges.map((c: Any) => ({tool: c.tool, at: S(c.body.position.x, c.body.position.y)}));
      return {
        scale: r.sc,
        calm: {load: calm.load, at: pt(calm), beside: pt(calm, cw / 2 + 2), edge: pt(calm, cw / 2 - 0.55)},
        loaded: {load: loaded.load, at: pt(loaded), beside: pt(loaded, cw / 2 + 2), edge: pt(loaded, cw / 2 - 0.55)},
        reinf: {at: pt(reinf), beside: pt(reinf, -(cw / 2 + 2))},
        plain: {at: pt(plain)},
        zoneIn: S(z0 + 10 + ox * 2, oy * 2),
        zoneOut: S(z0 - 12 + ox * 2, oy * 2),
        kerbOut: S(z0 - 12, 2),
        charges,
      };
    },
    [CW, OX, OY],
  );
  const shot = async () => page.screenshot();
  const on = await shot();
  await page.click('#stressB');
  await tick(page, 2);
  const off = await shot();
  await page.click('#stressB');
  await tick(page, 2);
  const chip = await page.locator('#g1').boundingBox(), title = await page.locator('#siteName').boundingBox();
  const chipText = parse(await page.$eval('#g1', (e: Element) => getComputedStyle(e).color));
  const titleText = parse(await page.$eval('#siteName', (e: Element) => getComputedStyle(e).color));
  const overlay = look.loadView === 'overlay';
  // Overlay looks: the load bar against the column's concrete beside it (a strip 1 device px wide).
  const besideProbe = (c: Any): Probe => (overlay ? {...c.edge, w: 1, h: 7} : c.beside);
  const probesOn: Probe[] = [
    geo.calm.at, besideProbe(geo.calm),
    geo.loaded.at, besideProbe(geo.loaded),
    geo.reinf.at, geo.reinf.beside, geo.plain.at,
    {...geo.zoneIn, w: 5, h: 3}, {...geo.zoneOut, w: 5, h: 3}, {...geo.kerbOut, w: 3, h: 1},
    // beside the marker, outside its halo; to the left of a Kicker, whose arrow points right by default
    ...geo.charges.map((c: Any) => ({x: c.at.x + (c.tool === 'kick' ? -17 : 17), y: c.at.y})),
    {x: chip.x + 4, y: chip.y + chip.height / 2, w: 3, h: 7}, {x: chip.x - 4, y: chip.y + chip.height / 2},
    {x: title.x + 3, y: title.y + title.height / 2, w: 3, h: 9},
  ];
  const s = await sample(page, on, probesOn, dpr);
  const [calm, calmBeside, loaded, loadedBeside, reinf, reinfBeside, plainOn, zoneIn, zoneOut, kerbOut] = s;
  const markerBack = s.slice(10, 10 + geo.charges.length);
  const [chipBg, chipScene, titleBack] = s.slice(10 + geo.charges.length);
  const [plainOff, reinfOff] = await sample(page, off, [geo.plain.at, geo.reinf.at], dpr);
  await page.context().close();
  const Z = look.zone, M = look.marker;
  const ramp = {calm: parse(look.heat(0)), mid: parse(look.heat(0.55)), loaded: parse(look.heat(1))};
  const cvd = (a: RGB, b: RGB) => Object.fromEntries(VISIONS.map((v) => [v, r2(de2000(toLab(simulate(a, v)), toLab(simulate(b, v))))]));
  return {
    look: look.name,
    loadView: look.loadView,
    contrast: [
      pair('calm column (load ' + r2(geo.calm.load) + ')', calm, calmBeside, overlay ? 'load bar against the column concrete beside it' : 'column against the wall beside it'),
      pair('loaded column (load ' + r2(geo.loaded.load) + ')', loaded, loadedBeside, overlay ? 'load bar against the column concrete beside it' : 'column against the wall beside it'),
      pair('calm against loaded column', calm, loaded),
      pair('reinforced column', reinf, reinfBeside, 'against what is beside it'),
      pair('reinforced against ordinary column, load view on', reinf, plainOn),
      pair('reinforced against ordinary column, load view off', reinfOff, plainOff),
      pair('drop zone tint', zoneIn, zoneOut, 'on the ground, against the ground outside the zone'),
      pair('drop zone stripe against its gap', parse(Z.stripe), parse(Z.gap)),
      pair('drop zone stripe against the kerb outside', parse(Z.stripe), kerbOut),
      ...geo.charges.map((c: Any, i: number) => pair(`charge marker ${i + 1} (${c.tool})`, parse(c.tool === 'kick' ? M.kick : M.charge), markerBack[i], 'fill against what is beside the marker')),
      pair('charge number on a Charge', parse(M.number), parse(M.charge)),
      pair('charge number on a Kicker', parse(M.number), parse(M.kick)),
      pair('star chip text', chipText, chipBg),
      pair('star chip against the scene', chipBg, chipScene),
      pair('site title', titleText, titleBack, 'against the scene behind it'),
    ],
    colourVision: {
      note: 'CIEDE2000 between calm and loaded; ramp = the look load colours at 0 and 1; screen = the calmest and most loaded uncharged column as drawn.',
      ramp: {calm: hex(ramp.calm), mid: hex(ramp.mid), loaded: hex(ramp.loaded), dE00: cvd(ramp.calm, ramp.loaded), dE00CalmMid: cvd(ramp.calm, ramp.mid)},
      screen: {calm: hex(calm), loaded: hex(loaded), loads: [r2(geo.calm.load), r2(geo.loaded.load)], dE00: cvd(calm, loaded)},
      simulated: Object.fromEntries(VISIONS.slice(1).map((v) => [v, {calm: hex(simulate(ramp.calm, v)), loaded: hex(simulate(ramp.loaded, v))}])),
    },
  };
}

const want = process.argv[2] ? process.argv[2].split(',') : Object.keys(LOOKS);
const app = await startApp();
const out = [];
try {
  for (const name of want) {
    out.push(await measureLook(app, (LOOKS as Any)[name]));
    console.log('perceived', name);
  }
} finally {
  await app.close();
}
const dir = path.join(GAME_DIR, 'reports/looks');
mkdirSync(dir, {recursive: true});
writeFileSync(path.join(dir, 'perception.json'), JSON.stringify({view: {width: 393, height: 647, dpr: 2}, site: 'PLINTH BLOCK (site 2)', plan: PLAN, looks: out}, null, 1) + '\n');
for (const l of out) {
  console.log('\n' + l.look);
  for (const c of l.contrast) console.log('  ' + c.ratio.toFixed(2).padStart(6) + '  ' + c.cue);
  console.log('  dE00 ramp', JSON.stringify(l.colourVision.ramp.dE00), 'screen', JSON.stringify(l.colourVision.screen.dE00));
}
