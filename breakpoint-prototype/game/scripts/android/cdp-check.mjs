/**
 * Used by smoke.sh in CI: connects to an Android app's WebView over the DevTools protocol.
 * The test app (`playtest`, the default): checks that the first screen is the remote
 * playtest's, that Capacitor reports the native Android platform, and that ticking the
 * boxes, typing a code and START bring the game's title in and keep it drawing.
 * The game app (`game`, PLAN.md item 18): checks the native platform, that there is no
 * playtest screen, that the sites list holds more than the count build's four sites,
 * that the title keeps drawing and that the page can keep stars on the phone.
 * Prints GitHub Actions ::notice:: and ::error:: lines; exits 1 on a failed check.
 *
 *   node cdp-check.mjs <port> [playtest|game]
 */
const port = process.argv[2] ?? '9222';
const mode = process.argv[3] ?? 'playtest';
const fail = (msg) => {
  console.log(`::error title=Android smoke::${msg}`);
  process.exitCode = 1;
};

const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find((p) => p.type === 'page');
if (!page) {
  fail('no page in the WebView');
  process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let next = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    waiting.get(d.id)(d);
    waiting.delete(d.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++next;
    waiting.set(id, resolve);
    ws.send(JSON.stringify({id, method, params}));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  return r.result?.result?.value;
};

if (mode === 'game') {
  const facts = await evaluate(`(async () => {
    const q = (s) => document.querySelector(s);
    const cap = window.Capacitor;
    const out = {
      url: location.href,
      userAgent: navigator.userAgent,
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      native: cap?.isNativePlatform?.() ?? false,
      platform: cap?.getPlatform?.() ?? null,
      playtestScreen: !!q('#ptSetup'),
      sites: document.querySelectorAll('#sitesList [data-site]').length,
      firstSite: q('#sitesList [data-site] b')?.textContent ?? null,
      lastSite: [...document.querySelectorAll('#sitesList [data-site] b')].pop()?.textContent ?? null,
    };
    try { localStorage.setItem('bp.smoke', '1'); out.storage = localStorage.getItem('bp.smoke') === '1'; localStorage.removeItem('bp.smoke'); } catch { out.storage = false; }
    let frames = 0;
    const t0 = performance.now();
    await new Promise((r) => { const f = () => { frames++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
    out.framesIn2s = frames;
    return out;
  })()`);
  ws.close();
  console.log(JSON.stringify(facts));
  if (!facts.native || facts.platform !== 'android') fail(`Capacitor reports native ${facts.native}, platform ${facts.platform}`);
  if (facts.playtestScreen) fail('the playtest screen is in the game app');
  if (facts.sites <= 4) fail(`the sites list holds ${facts.sites} sites`);
  if (!facts.storage) fail('the page cannot keep anything on the phone');
  if (facts.framesIn2s < 20) fail(`only ${facts.framesIn2s} frames drawn in 2 s`);
  const ua = /\(([^)]*)\)/.exec(facts.userAgent)?.[1] ?? facts.userAgent;
  console.log(`::notice title=Android smoke (game)::${facts.sites} sites, ${facts.firstSite} to ${facts.lastSite}; ${facts.platform}; ${ua}; viewport ${facts.viewport.join(' x ')}; ${facts.framesIn2s} frames in 2 s`);
  process.exit();
}

const facts = await evaluate(`(async () => {
  const q = (s) => document.querySelector(s);
  const setup = q('#ptSetup');
  const cap = window.Capacitor;
  const out = {
    url: location.href,
    userAgent: navigator.userAgent,
    setupOn: !!setup && setup.classList.contains('on'),
    title: q('#ptSetup h2')?.textContent ?? null,
    viewport: [innerWidth, innerHeight, devicePixelRatio],
    native: cap?.isNativePlatform?.() ?? false,
    platform: cap?.getPlatform?.() ?? null,
    facilitatorButton: !!q('#ptFacBtn'),
  };
  for (const b of document.querySelectorAll('#ptSetup input[type=checkbox]')) { b.checked = true; b.dispatchEvent(new Event('change')); }
  const code = q('#ptCode');
  code.value = 'T99';
  code.dispatchEvent(new Event('input'));
  out.startEnabled = !q('#ptStart').disabled;
  q('#ptStart').click();
  let frames = 0;
  const t0 = performance.now();
  await new Promise((r) => { const f = () => { frames++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
  out.framesIn2s = frames;
  out.setupHidden = !setup.classList.contains('on');
  out.detButton = !!q('#det');
  return out;
})()`);
ws.close();

console.log(JSON.stringify(facts));
if (!facts.setupOn) fail('the first screen is not on');
if (facts.title !== 'BREAKPOINT TEST') fail(`first screen title is ${facts.title}`);
if (!facts.native || facts.platform !== 'android') fail(`Capacitor reports native ${facts.native}, platform ${facts.platform}`);
if (facts.facilitatorButton) fail('the facilitator panel button is there');
if (!facts.startEnabled) fail('START stayed disabled after the boxes and a code');
if (!facts.setupHidden) fail('START did not start a session');
if (facts.framesIn2s < 20) fail(`only ${facts.framesIn2s} frames drawn in 2 s after START`);
const ua = /\(([^)]*)\)/.exec(facts.userAgent)?.[1] ?? facts.userAgent;
console.log(`::notice title=Android smoke::first screen ${facts.title}; ${facts.platform}; ${ua}; viewport ${facts.viewport.join(' x ')}; ${facts.framesIn2s} frames in 2 s after START`);
