/**
 * Measures column picking in headless Chromium. Usage:
 *   node scripts/measure-item5.ts [label] [path to an existing dist/]
 * Writes reports/item5-<label>.json. Run it on an old build (git worktree) for "before".
 * The slide gesture only means something for the new build.
 */
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {GAME_DIR} from './lib/chromium.ts';
import {startApp} from './lib/app-page.ts';
import {measureAllTargets} from './lib/measure-item5.ts';

const label = process.argv[2] ?? 'after';
const app = await startApp(process.argv[3]);
const out: Record<string, unknown> = {label, note: 'sizes in CSS px (assumption: 1 pt = 1 CSS px); lattice step 1 px'};
out.tap = await measureAllTargets(app, 'tap');
if (label !== 'before') out.slide = await measureAllTargets(app, 'slide');
await app.close();
writeFileSync(path.join(GAME_DIR, `reports/item5-${label}.json`), JSON.stringify(out, null, 1) + '\n');
const sum = (g: Record<string, {site: string; min: Record<string, number>}[]>) => Object.entries(g).map(([vp, sites]) => vp + ': ' + sites.map((s) => `${s.site} min chordW ${s.min.chordW} chordH ${s.min.chordH} square ${s.min.square}`).join(' | '));
console.log('tap\n' + sum(out.tap as never).join('\n'));
if (out.slide) console.log('slide\n' + sum(out.slide as never).join('\n'));
