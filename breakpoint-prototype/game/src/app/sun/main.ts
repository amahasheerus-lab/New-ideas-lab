/**
 * BREAKPOINT "Let the sun in" (index.html): the page around the owner's design.
 * The design's controller (game.js) runs the title, the sites, the camera, the light and the touch;
 * this file gives it the game's destruction sounds, its collateral and motion watch, the playtest's
 * log and host, and draws the screen around the canvas from what the controller says. The screen
 * is the design's Main screen (Main.dc.html, version 1797371882-65e8, 2026-12-15), ported: its
 * template's conditions became `hidden` flags, its inline styles the classes in style.css.
 */
import '@fontsource-variable/anybody/standard.css';
import {HIT_RULE, Mulberry32, type Rng, type Sim, type Tool} from '../../sim/index.ts';
import {COUNT_BUILD_SITES, LEVELS} from '../../sim/levels.ts';
import {Collateral, watchNeighbours, type NeighbourTouch} from '../collateral.ts';
import {MotionWatch} from '../motion.ts';
import {GLASS_VOICES, Sfx, SoundEngine} from '../sfx.ts';
import {tele, type GameApi, type Host} from '../tele.ts';
import {Game, type Face, type Neighbours, type SunUi, type TouchShown} from './game.js';
import {SunSound} from './voices.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const app = $('app'), cv = $<HTMLCanvasElement>('cv'), hud = $('hud'), det = $<HTMLButtonElement>('det');
const cap = $('detCap'), capHi = $('detHi'), capLab = $('detLab'), ring = $('detRing');

// Cosmetic randomness (the bakery's cracks, the sound's variation) has its own generator, separate from the simulation's.
// `?cosmeticSeed=n` makes it repeatable for the tests; the playtest build ignores the address.
const seedParam = __BP_PLAYTEST__ ? null : new URLSearchParams(location.search).get('cosmeticSeed');
const cosmetic: Rng = new Mulberry32(seedParam !== null ? Number(seedParam) : Date.now() >>> 0);

// ---------- sound: the game's engine for the destruction, the design's voices for the rest ----------
const sfx = new Sfx(cosmetic);
const voices = new SunSound(sfx);
// Audio may start only inside a user gesture: any touch on the page unlocks it, the playtest's cards included.
document.addEventListener('pointerdown', () => voices.wake(), {capture: true});

// ---------- the bakery: contacts read from the physics without changing it, the damage they leave, and their sounds ----------
const watch = new MotionWatch();
const collateral = new Collateral(cosmetic);
const contacts: NeighbourTouch[] = [];
let unwatch: (() => void) | null = null;
let round: Sim | null = null;
const centre = (s: Sim) => s.level.x0 + (s.level.bays * s.level.bay) / 2;
const nb: Neighbours = {
  attach(sim) {
    unwatch?.();
    contacts.length = 0;
    unwatch = watchNeighbours(sim, (t) => contacts.push(t));
    collateral.reset(sim);
    watch.reset();
    sfx.stopRumble();
    round = sim;
  },
  detach() {
    unwatch?.();
    unwatch = null;
    contacts.length = 0;
    round = null;
    sfx.stopRumble();
  },
  touches() {
    const shown: TouchShown[] = [];
    for (const t of contacts.splice(0)) {
      const body = round?.bodies.find((b) => b.id === t.id);
      const show = collateral.touch(t, body?.angle ?? 0);
      if (!show) continue;
      // As in the game since P05: a counted hit crashes and sets off the alarm; anything else knocks.
      if (show === 'hit') {
        sfx.crash(t.nx);
        sfx.alarm(t.nx);
      } else if (show === 'hit-again') sfx.knock(t.x, 1);
      else sfx.knock(t.x, t.ms / HIT_RULE.bigSpeed);
      shown.push({x: t.x, y: t.y, nx: t.nx, show});
    }
    return shown;
  },
  damage: (b) => collateral.of(b) ?? null,
  spared: () => [...collateral.states.values()].reduce((n, d) => n + d.spared, 0),
  update: (dt) => collateral.update(dt),
};

// ---------- the playtest's host (none in the ordinary build) ----------
let host: Host | null = null;

// ---------- pausing: the playtest's cards cover the game, and time and sound stop under them ----------
let pausedNow = false;
function paused(): boolean {
  const p = !!document.querySelector('.ov.pt.on');
  if (p !== pausedNow) {
    pausedNow = p;
    sfx.setPaused(p);
    if (p) {
      game.cancel_();
      game.cancelDrag_('covered');
    }
  }
  return p;
}

// ---------- the screen around the canvas, from what the controller says ----------
const CREAM = '#FFF4DE', INK = '#1C1033', GOLD = '#FFC928';
/** Each site's ink on its own sky (the result's heading, a cleared band in the sites list). */
const INKS = ['#08222F', '#2B0A2B', '#0C0B33', '#2C0F22'];
/** The button's cap for each face: top, side, highlight, label ink, label. A face not here keeps the last cap, behind the doors. */
const CAPS: Partial<Record<Face, [string, string, string, string, string]>> = {
  hold: ['#FF3A1E', '#B5170F', '#FF6B4D', CREAM, 'HOLD'],
  next: [CREAM, '#D9973A', '#FFFFFF', INK, 'NEXT'],
  done: [CREAM, '#D9973A', '#FFFFFF', INK, 'SITES'],
  again: [GOLD, '#C07A00', '#FFE07A', INK, 'AGAIN'],
};
const DET_LABEL: Record<Face, string> = {hold: 'Hold, then let go to detonate', locked: 'Locked. Rig a column first', next: 'Next site', again: 'Try again', done: 'All sites', shut: 'Detonated'};
/**
 * The sites this build plays (PLAN.md item 18): all of LEVELS, or the frozen count build's first four in the playtest builds.
 * The list is made here, one band per site, four to a screen; past four it scrolls and the canvas follows (game.scrollY).
 */
const SITE_N = __BP_PLAYTEST__ ? COUNT_BUILD_SITES : LEVELS.length;
const NAMES = LEVELS.slice(0, SITE_N).map((l) => l.name);
const list = $('sitesList');
list.replaceChildren(...NAMES.map((name, i) => {
  const b = document.createElement('button');
  b.className = 'band';
  b.type = 'button';
  b.dataset.site = String(i);
  b.append(Object.assign(document.createElement('b'), {textContent: name}), document.createElement('span'));
  return b;
}));
/** Stars and best scores, kept on the device by site name, in the ordinary build only (each playtest session starts afresh). */
const PROGRESS_KEY = 'breakpoint.progress.v1';
const progress = __BP_PLAYTEST__ ? undefined : {
  load(): {stars: number[]; best: number[]} | null {
    try {
      const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null') as {stars?: Record<string, number>; best?: Record<string, number>} | null;
      return p ? {stars: NAMES.map((n) => p.stars?.[n] ?? 0), best: NAMES.map((n) => p.best?.[n] ?? 0)} : null;
    } catch {
      return null; // no storage here (a private window, a sandboxed frame): progress lasts the visit
    }
  },
  save(stars: number[], best: number[]): void {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({stars: Object.fromEntries(NAMES.map((n, i) => [n, stars[i]])), best: Object.fromEntries(NAMES.map((n, i) => [n, best[i]]))}));
    } catch {
      /* as above */
    }
  },
};
const STAR = 'M12 1.8l3 6.7 7.3.7-5.5 4.9 1.6 7.2L12 17.6l-6.4 3.7 1.6-7.2L1.7 9.2 9 8.5z';

// The sites list: three stars on each band, drawn once and recoloured.
const bands = [...document.querySelectorAll<HTMLButtonElement>('#sites .band')];
const bandStars = bands.map((b) => {
  const row = b.querySelector('span')!;
  return [0, 1, 2].map(() => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR);
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    row.append(svg);
    return path;
  });
});

const ui: SunUi = {screen: 'title', face: 'hold', site: -1, sound: true, early: 0, all: NAMES.map(() => 0)};
let capNow = CAPS.hold!;
let capSide = capNow[1];
let cueFor = 0;
const show = (id: string, on: boolean) => {
  const el = $(id);
  if (el.hidden === on) el.hidden = !on;
};
const text = (id: string, t: string) => {
  const el = $(id);
  if (el.textContent !== t) el.textContent = t;
};

function render(change: SunUi): void {
  Object.assign(ui, change);
  const u = ui, s = u.screen, result = s === 'result', held = s === 'held', all = u.all ?? NAMES.map(() => 0);
  const face = u.face ?? 'hold';
  if (CAPS[face]) capNow = CAPS[face]!;
  const c = capNow, ready = face === 'hold' && s === 'plan' ? !!u.doors : !!CAPS[face];
  capSide = c[1];

  // the site's number, name and tip
  show('sPlan', s === 'plan');
  text('sNo', u.no ?? '');
  text('sName', u.name ?? '');
  text('sTip', u.tip ?? '');
  // the result's heading, in the site's ink when it came down, cream when it is still up
  show('sHead', result || held);
  const head = u.head ?? '';
  text('sHeadT', head);
  text('sSub', u.sub ?? '');
  $('sHead').style.color = result ? INKS[u.site ?? 0] : CREAM;
  $('sHeadT').classList.toggle('long', head.length > 10);
  // the square buttons
  show('soundB', s === 'title');
  show('soundOn', u.sound !== false);
  show('soundOff', u.sound === false);
  $('soundB').setAttribute('aria-label', u.sound === false ? 'Turn sound on' : 'Turn sound off');
  show('pauseB', s === 'plan' || held);
  show('retryB', result && (u.stars ?? 0) > 0);
  // money, par and score
  const money = s === 'plan' && !!u.showMoney;
  show('sMoney', money);
  show('sPar', money);
  show('sScore', result);
  text('sLeft', '$' + (u.left ?? 0).toLocaleString('en-US'));
  const par = u.par || 1;
  text('sParT', par + (par > 1 ? ' charges' : ' charge'));
  text('sScoreT', (u.score ?? 0).toLocaleString('en-US'));
  // "Keep holding" after a release that came too early, shown afresh for each one; "Let go!" when the ring is full
  const cue = !u.holding && (u.early ?? 0) > 0 && (s === 'plan' || s === 'title');
  show('sCue', cue);
  if (cue && u.early !== cueFor) {
    const el = $('sCue');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }
  cueFor = cue ? (u.early ?? 0) : 0;
  show('sLetGo', !!u.full);
  // the button
  show('det', s !== 'sites');
  det.classList.toggle('open', ready);
  det.classList.toggle('locked', !ready && s === 'plan');
  det.setAttribute('aria-label', DET_LABEL[face]);
  cap.style.background = c[0];
  capHi.style.background = c[2];
  capLab.style.color = c[3];
  // After a win the host may name the button (the end of the playtest's part). FINISH, the longest, measured 76 of the cap's 87 px at 31 px.
  text('detLab', (face === 'next' || face === 'done') && u.label ? u.label : c[4]);
  // the sites list
  const opening = s === 'sites' && $('sites').hidden;
  show('sites', s === 'sites');
  app.classList.toggle('sites', s === 'sites');
  // Opening the list shows the site in play near the top (the list keeps four to a screen).
  if (opening) list.scrollTop = Math.max(0, ((u.site ?? 0) - 1) * (list.clientHeight / 4));
  bands.forEach((b, i) => {
    const n = all[i] ?? 0;
    b.style.color = n ? INKS[i % INKS.length] : CREAM;
    b.setAttribute('aria-label', NAMES[i] + ', ' + n + ' of 3 stars');
    bandStars[i].forEach((p, k) => {
      p.setAttribute('fill', k < n ? GOLD : 'none');
      p.setAttribute('stroke', k < n ? INK : n ? INKS[i % INKS.length] : CREAM);
    });
  });
  cv.setAttribute('aria-label', s === 'title' ? 'The word BREAKPOINT built as a tower on six rigged columns, in front of a huge sun' : (u.name ?? '') + ': a tower standing in front of the sun. Tap a column to rig a charge.');
}

// ---------- the parts that move every frame go straight to the elements ----------
const last = {cap: '', shadow: '', ring: '', k: '', hud: ''};
function paint(G: Game): void {
  const p = G.press;
  const capT = 'translateY(' + (p * 8).toFixed(2) + 'px)', shadow = '0 ' + (10 - 8 * p).toFixed(2) + 'px 0 ' + capSide;
  if (capT !== last.cap) cap.style.transform = last.cap = capT;
  if (shadow !== last.shadow) cap.style.boxShadow = last.shadow = shadow;
  const r = 'conic-gradient(#FFF4DE ' + (G.hold * 360).toFixed(1) + 'deg, transparent 0)';
  if (r !== last.ring) ring.style.background = last.ring = r;
  const k = G.k.toFixed(3);
  if (k !== last.k) {
    last.k = k;
    app.style.setProperty('--k', k);
    det.style.transform = 'scale(' + k + ')';
    det.style.bottom = (32 * G.k).toFixed(1) + 'px';
  }
  const h = G.calm || Math.abs(G.bump) < 0.05 ? 'none' : 'translateY(' + (-G.bump).toFixed(2) + 'px)';
  if (h !== last.hud) hud.style.transform = last.hud = h;
}

// ---------- the game ----------
const game = new Game(cv, render, {
  sound: voices,
  log: (type, fields) => tele.emit(type, fields),
  host: () => host,
  nb,
  feel(sim) {
    for (const h of watch.scan(sim)) if (h.strength > 0.15) sfx.thud(h.x, h.strength, h.size);
    sfx.rumble(watch.level);
    if (watch.settling()) sfx.settle(centre(sim));
  },
  done(sim) {
    if (!watch.settled && watch.peak > 0.05) sfx.settle(centre(sim));
    watch.settled = true;
    sfx.stopRumble();
  },
  // In the playtest the title is the how-to-play: when its demolition ends, the host begins the part.
  onTitleDone() {
    if (!host) return false;
    host.onIntroClosed();
    return !!game.wipe;
  },
  paused,
  onFrame: paint,
  sites: SITE_N,
  progress,
});
// The canvas draws the bands behind the list, so it follows the list's scroll (and draws every frame while it moves).
list.addEventListener('scroll', () => {
  game.scrollY = list.scrollTop;
  game.tTouch = game.t;
}, {passive: true});

// ---------- touch ----------
/** The pointer that is touching the scene, if any: a second finger does nothing until it lifts. */
let touching: number | null = null;
const at = (e: PointerEvent): [number, number] => {
  const r = cv.getBoundingClientRect(), k = cv.clientWidth / (r.width || 1);
  return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
};
cv.addEventListener('pointerdown', (e) => {
  if (e.button > 0 || touching !== null) return;
  touching = e.pointerId;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {
    // fine without
  }
  game.down_(...at(e), e.pointerType);
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId === touching) game.move_(...at(e));
});
cv.addEventListener('pointerup', (e) => {
  if (e.pointerId !== touching) return;
  touching = null;
  game.up_(...at(e));
});
cv.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== touching) return;
  touching = null;
  game.cancelDrag_('pointercancel');
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());

det.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  try {
    det.setPointerCapture(e.pointerId);
  } catch {
    // fine without
  }
  game.press_(e.pointerType);
});
det.addEventListener('pointerup', () => game.release_());
det.addEventListener('pointercancel', () => game.cancel_());
// After a normal release this does nothing (the release came first); it catches a capture lost any other way.
det.addEventListener('lostpointercapture', () => game.cancel_());
det.addEventListener('keydown', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (!e.repeat) game.press_('key');
});
det.addEventListener('keyup', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  game.release_();
});
det.addEventListener('contextmenu', (e) => e.preventDefault());

$('soundB').onclick = () => game.sound(!sfx.enabled);
$('pauseB').onclick = () => game.openSites();
$('closeB').onclick = () => game.closeSites();
$('retryB').onclick = () => game.retry('button');
bands.forEach((b, i) => (b.onclick = () => game.goSite(i)));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.cancel_();
    game.cancelDrag_('visibility');
    touching = null;
  }
  tele.emit('visibility', {state: document.visibilityState});
});
addEventListener('resize', () => tele.emit('resize', {w: innerWidth, h: innerHeight}));

// ---------- the playtest ----------
if (__BP_PLAYTEST__) {
  const api: GameApi = {
    loadSite: (site, cause) => game.loadSite(site, cause),
    // Watch-only was removed after P05: the design plays only.
    setMode: () => {},
    resetProgress: () => game.resetProgress(),
    showIntro: () => game.intro(),
    currentSite: () => game.site ?? 0,
    setHost: (h) => {
      host = h;
    },
    menuBar: () => $('closeB'),
    showSites: (cause) => game.showSites(cause),
  };
  void import('../playtest/flow.ts').then((m) => m.startPlaytest(api));
  // From log version 7 (the count build): how smoothly each collapse runs on this device, as one
  // `frames` event per collapse in the session log, from the detonation to the result (frames.ts).
  // A collapse left before its result (Retry, the list of sites) records nothing.
  void import('../frames.ts').then(({FrameRecorder}) => {
    const rec = new FrameRecorder();
    const raf = window.requestAnimationFrame.bind(window);
    let frameT = -1;
    window.requestAnimationFrame = (cb) =>
      raf((t) => {
        const a = performance.now();
        cb(t);
        const work = performance.now() - a;
        // several callbacks can share one frame; the first one of the frame steers the recorder
        if (t === frameT) return;
        frameT = t;
        const mode = game.mode, sim = game.sim;
        if (!rec.recording) {
          if (mode === 'fall' && sim) {
            const dprCap = (game as unknown as {D?: number}).D ?? Math.min(2, window.devicePixelRatio || 1);
            rec.begin({look: 'sun', site: game.site ?? 0, siteName: sim.level.name, charges: sim.charges.length, audio: sfx.enabled, dprCap});
          }
          return;
        }
        if (mode === 'fall') rec.frame(t, work);
        else if (mode === 'result') {
          const r = rec.end({dpr: window.devicePixelRatio || 1, w: innerWidth, h: innerHeight});
          // the log's own envelope carries the version (`v`) and the time (`at`), so the record's are left out
          if (r) {
            const {v: _v, at: _at, ...rest} = r;
            tele.emit('frames', rest);
          }
        } else rec.cancel();
      });
  });
}

// Test hook (`?test`): lets the browser tests read the game's state and rig plans without screen coordinates.
// The playtest build has none: `__BP_PLAYTEST__` is a build-time constant, so the block is removed from it.
if (!__BP_PLAYTEST__ && new URLSearchParams(location.search).has('test')) {
  (window as unknown as {__bp: object}).__bp = {
    game,
    get sim() {
      return game.sim;
    },
    get ui() {
      return {...ui};
    },
    sfx,
    voices,
    watch,
    collateral,
    SoundEngine,
    GLASS_VOICES,
    Mulberry32,
    /** Records what the game reports (the playtest layer's seam), for tests of the log's fields. */
    listen: (fn: (type: string, fields: object) => void) => tele.listen(fn),
    load: (i: number) => game.loadSite(i, 'test'),
    toggle: (floor: number, ci: number, tool: Tool = 'charge') => {
      const out = game.sim!.toggle(floor, ci, tool);
      game.sync();
      return out;
    },
    fire: () => game.fire(),
  };
}
