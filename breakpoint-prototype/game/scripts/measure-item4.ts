/**
 * Measures the item 4 fixes in headless Chromium. Usage:
 *   node scripts/measure-item4.ts [label] [path to an existing dist/]
 * Writes reports/item4-<label>.json. Run it on an old build (git worktree) for "before".
 */
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {GAME_DIR} from './lib/chromium.ts';
import {startApp} from './lib/app-page.ts';
import {canvasFonts, pauseMidCollapse, PHONE, SMALL, startButtonHeight, tapAfterRetry, worstFlashWindow} from './lib/measure-item4.ts';

const label = process.argv[2] ?? 'after';
const app = await startApp(process.argv[3]);
const out: Record<string, unknown> = {label};
out.startButtonHeightPx = {'390x844': await startButtonHeight(app, PHONE), '360x640': await startButtonHeight(app, SMALL)};
out.tapAfterRetry = [];
for (const d of [100, 300, 700]) (out.tapAfterRetry as unknown[]).push(await tapAfterRetry(app, d));
out.pause = await pauseMidCollapse(app);
out.flashes = await worstFlashWindow(app);
out.canvasText = {'390x844': await canvasFonts(app, PHONE), '360x640': await canvasFonts(app, SMALL)};
await app.close();
writeFileSync(path.join(GAME_DIR, `reports/item4-${label}.json`), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
