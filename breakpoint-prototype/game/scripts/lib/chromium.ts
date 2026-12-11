/** Shared helpers for scripts that run the simulation inside headless Chromium. */
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Bundles a browser entry (an ES module that sets globalThis.BP) into one script. */
export async function bundle(entry: string): Promise<string> {
  const out = await build({entryPoints: [path.join(GAME_DIR, entry)], bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022', logLevel: 'silent'});
  return out.outputFiles[0].text;
}

export interface PwPage {
  addScriptTag(o: {content: string}): Promise<unknown>;
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<R>;
  evaluate<R>(fn: () => R): Promise<R>;
  close(): Promise<void>;
}
export interface PwBrowser {
  newPage(): Promise<PwPage>;
  close(): Promise<void>;
  version(): string;
}
export interface Playwright {
  chromium: {launch(o?: object): Promise<PwBrowser>};
}

/**
 * Loads Playwright: from the project if installed, else from PW_PATH, else from
 * the copy pre-installed in the Claude Code cloud container.
 */
export function loadPlaywright(): Playwright {
  const req = createRequire(path.join(GAME_DIR, 'package.json'));
  for (const id of ['playwright', process.env.PW_PATH, '/opt/node-tools/node_modules/playwright']) {
    if (!id) continue;
    try {
      return req(id);
    } catch {
      // try the next location
    }
  }
  throw new Error('Playwright not found: install it or set PW_PATH to its package directory');
}
