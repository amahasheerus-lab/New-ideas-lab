import {execSync} from 'node:child_process';
import {readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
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
  'A physics puzzle game about demolishing a building. You tap the columns of a small tower to rig them with charges, hold a big red button until its ring fills, then let go and watch the tower fall into a target zone while a huge setting sun comes out from behind it. It looks like a flat, bold poster in orange, pink and purple, with chunky lettering. Also called a demolition puzzle, a destruction game or a physics toy.';
if (SEARCH_BLURB.length >= 600) throw new Error('claude:search must be under 600 characters');

/**
 * The playtest page, and the game's own page (app mode: the Android app and the owner's preview page), make no
 * third-party requests: the font comes from the @fontsource package (bundled by sun/main.ts), any Google Fonts
 * link is removed from the built page, and the page asks search engines to skip it.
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

/**
 * The sound check page is one self-contained file: after the build, its script
 * and stylesheet are put inside the page (as `index.html`) and the asset files removed.
 */
function singleFile(): Plugin {
  let outDir = '';
  return {
    name: 'bp-single-file',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      let html = readFileSync(path.join(outDir, 'soundcheck.html'), 'utf8');
      html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/g, (_, f) => '<script type="module">' + readFileSync(path.join(outDir, f), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>');
      html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/g, (_, f) => '<style>' + readFileSync(path.join(outDir, f), 'utf8') + '</style>');
      if (/src="\.\/assets|href="\.\/assets/.test(html)) throw new Error('soundcheck: an asset was not inlined');
      writeFileSync(path.join(outDir, 'index.html'), html);
      rmSync(path.join(outDir, 'soundcheck.html'));
      rmSync(path.join(outDir, 'assets'), {recursive: true, force: true});
      const left = readdirSync(outDir);
      if (left.join() !== 'index.html') throw new Error('soundcheck: unexpected files ' + left.join());
    },
  };
}

const REVIEW_BLURB =
  'A demolition puzzle game that can be switched between six visual styles while you play. You rig the columns of a small tower with charges, detonate it, then redraw the same plan as a dark blueprint, in daylight, at golden hour, as a toy diorama, as a cartoon or as lit 3D boxes. A line under the style buttons shows how smoothly the last collapse ran. Also called a look test or an art style comparison for a destruction game.';
if (REVIEW_BLURB.length >= 600) throw new Error('claude:search must be under 600 characters');

/**
 * The look review page: no third-party requests (fonts are bundled by review.ts), not for search engines, its own title and search description.
 * It is the game before the owner's design (classic.html), built as the review build's index.html.
 */
function reviewPage(): Plugin {
  let outDir = '';
  return {
    name: 'bp-review-page',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      renameSync(path.join(outDir, 'classic.html'), path.join(outDir, 'index.html'));
    },
    transformIndexHtml(html) {
      const out = html
        .replace(/<link[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*/g, '')
        .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">')
        .replace(/<title>[^<]*<\/title>/, `<title>BREAKPOINT looks</title>\n<meta name="claude:search" content="${REVIEW_BLURB}">`);
      if (!out.includes('claude:search')) throw new Error('the search description was not added: index.html has no <title>');
      if (/googleapis|gstatic/.test(out)) throw new Error('a Google Fonts reference is still in the review page');
      return out;
    },
  };
}

// `vite build --mode soundcheck` (npm run build:soundcheck) makes the sound check page, dist-soundcheck/index.html: no test hook, no game, nothing fetched.
// `vite build --mode playtest` (npm run build:playtest) makes the playtest build: the owner's design, no test hook, a self-hosted font, the facilitator screen.
// `vite build --mode review` (npm run build:review) makes the look review build: the game with a look picker, no test hook, self-hosted fonts.
// `vite build --mode android` (npm run build:android) makes the remote playtest build for the Android test app (Capacitor, `android/`): the playtest build
// with no facilitator, the information and consent on its first screen, questions at the end, and the session file sent from the phone.
// `vite build --mode app` (npm run build:app) makes the page of the game's own Android app (PLAN.md item 18; `android/` with BP_APP=game):
// the ordinary game, every site, stars kept on the phone, no playtest, nothing fetched.
// Relative base so the build also works from a file or a Capacitor WebView (Stage B), and from a host that only passes a #hash.
export default defineConfig(({mode}) => {
  const remote = mode === 'android', playtest = mode === 'playtest' || remote, review = mode === 'review', app = mode === 'app';
  if (mode === 'soundcheck')
    return {
      base: './',
      define: {__BP_PLAYTEST__: 'false', __BP_REVIEW__: 'false', __BP_REMOTE__: 'false', __BP_BUILD_ID__: JSON.stringify(buildId())},
      plugins: [singleFile()],
      build: {outDir: 'dist-soundcheck', target: 'es2022', sourcemap: false, emptyOutDir: true, assetsInlineLimit: 0, modulePreload: false, rollupOptions: {input: 'soundcheck.html'}},
    };
  return {
    base: './',
    define: {__BP_PLAYTEST__: JSON.stringify(playtest), __BP_REVIEW__: JSON.stringify(review), __BP_REMOTE__: JSON.stringify(remote), __BP_BUILD_ID__: JSON.stringify(playtest || app ? buildId() : 'dev')},
    plugins: playtest || app ? [playtestPage()] : review ? [reviewPage()] : [],
    build: {
      outDir: remote ? 'dist-android' : playtest ? 'dist-playtest' : review ? 'dist-review' : app ? 'dist-app' : 'dist',
      target: 'es2022',
      sourcemap: false,
      // index.html is the owner's design; classic.html is the game before it, kept for the look review build and its tests.
      rollupOptions: {input: playtest || app ? 'index.html' : review ? 'classic.html' : {index: 'index.html', classic: 'classic.html'}},
    },
  };
});
