import {execSync} from 'node:child_process';
import {defineConfig, type Plugin} from 'vite';

/** A short name for this build, written into every playtest session: the commit and the date, plus "+dirty" for uncommitted changes. */
function buildId(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD', {stdio: ['ignore', 'pipe', 'ignore']}).toString().trim();
    const dirty = execSync('git status --porcelain -- .', {stdio: ['ignore', 'pipe', 'ignore']}).toString().trim() ? '+dirty' : '';
    return `${sha}${dirty}-${new Date().toISOString().slice(0, 10)}`;
  } catch {
    return 'no-git-' + new Date().toISOString().slice(0, 10);
  }
}

/**
 * The playtest page makes no third-party requests: the fonts come from the
 * @fontsource packages (bundled by flow.ts), so the Google Fonts links in
 * index.html are removed from the built page, and it asks search engines to skip it.
 */
function playtestPage(): Plugin {
  return {
    name: 'bp-playtest-page',
    transformIndexHtml(html) {
      const out = html.replace(/<link[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*/g, '').replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">');
      if (/googleapis|gstatic/.test(out)) throw new Error('a Google Fonts reference is still in the playtest page');
      return out;
    },
  };
}

// `vite build --mode playtest` (npm run build:playtest) makes the playtest build: no test hook, self-hosted fonts, the facilitator screen.
// Relative base so the build also works from a file or a Capacitor WebView (Stage B), and from a host that only passes a #hash.
export default defineConfig(({mode}) => {
  const playtest = mode === 'playtest';
  return {
    base: './',
    define: {__BP_PLAYTEST__: JSON.stringify(playtest), __BP_BUILD_ID__: JSON.stringify(playtest ? buildId() : 'dev')},
    plugins: playtest ? [playtestPage()] : [],
    build: {outDir: playtest ? 'dist-playtest' : 'dist', target: 'es2022', sourcemap: false},
  };
});
