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

const SEARCH_BLURB =
  'A physics puzzle game about demolishing a building. You choose which columns of a small tower to rig with charges and when each one fires, then hold a button to detonate and watch it collapse onto an orange target zone. It looks like a dark blue phone screen with a tall concrete tower on a floating city block and orange controls. Also called a demolition puzzle, a destruction game or a physics toy.';
if (SEARCH_BLURB.length >= 600) throw new Error('claude:search must be under 600 characters');

/**
 * The playtest page makes no third-party requests: the fonts come from the
 * @fontsource packages (bundled by flow.ts), so the Google Fonts links in
 * index.html are removed from the built page, and it asks search engines to skip it.
 */
function playtestPage(): Plugin {
  return {
    name: 'bp-playtest-page',
    transformIndexHtml(html) {
      const out = html
        .replace(/<link[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*/g, '')
        .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">')
        // The host's search reads this; it says what the page is, in plain words, and names no person or purpose the page does not show.
        .replace('</title>', `</title>\n<meta name="claude:search" content="${SEARCH_BLURB}">`);
      if (!out.includes('claude:search')) throw new Error('the search description was not added: index.html has no </title>');
      if (/googleapis|gstatic/.test(out)) throw new Error('a Google Fonts reference is still in the playtest page');
      return out;
    },
  };
}

/** The look review page: no third-party requests (fonts are bundled by review.ts) and not for search engines. */
function reviewPage(): Plugin {
  return {
    name: 'bp-review-page',
    transformIndexHtml(html) {
      const out = html
        .replace(/<link[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*/g, '')
        .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">');
      if (/googleapis|gstatic/.test(out)) throw new Error('a Google Fonts reference is still in the review page');
      return out;
    },
  };
}

// `vite build --mode playtest` (npm run build:playtest) makes the playtest build: no test hook, self-hosted fonts, the facilitator screen.
// `vite build --mode review` (npm run build:review) makes the look review build: the game with a look picker, no test hook, self-hosted fonts.
// Relative base so the build also works from a file or a Capacitor WebView (Stage B), and from a host that only passes a #hash.
export default defineConfig(({mode}) => {
  const playtest = mode === 'playtest', review = mode === 'review';
  return {
    base: './',
    define: {__BP_PLAYTEST__: JSON.stringify(playtest), __BP_REVIEW__: JSON.stringify(review), __BP_BUILD_ID__: JSON.stringify(playtest ? buildId() : 'dev')},
    plugins: playtest ? [playtestPage()] : review ? [reviewPage()] : [],
    build: {outDir: playtest ? 'dist-playtest' : review ? 'dist-review' : 'dist', target: 'es2022', sourcemap: false},
  };
});
