/**
 * BREAKPOINT app: wires the simulation to the screen (index.html L169-571).
 * Game logic lives in ../sim. This file reads its state and events to draw and
 * play sounds, and calls its API for taps, undo and detonation.
 */
import './style.css';
import {LEVELS, Mulberry32, Playback, resultText, Sim, type Rng, type SimEvent, type SimResult, type Tool} from '../sim/index.ts';
import {Effects} from './effects.ts';
import {Renderer} from './render.ts';
import {Sfx} from './sfx.ts';

const $ = (id: string) => document.getElementById(id)!;
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const app = $('app'), cv = $('cv') as HTMLCanvasElement, det = $('det') as HTMLButtonElement;

// Cosmetic randomness has its own generator, separate from the simulation's.
// `?cosmeticSeed=n` makes the looks repeatable (the comparison script uses it):
// site i then starts its cosmetic stream at n + i.
const seedParam = new URLSearchParams(location.search).get('cosmeticSeed');
let gen: Rng = new Mulberry32(seedParam !== null ? Number(seedParam) : Date.now() >>> 0);
const cosmetic: Rng = {next: () => gen.next()};

interface Store {
  seen?: number;
  [site: string]: {stars: number; score: number} | number | undefined;
}
let store: Store = {};
try {
  store = JSON.parse(localStorage.getItem('bp-proto') || '{}');
} catch {
  store = {};
}
const save = () => {
  try {
    localStorage.setItem('bp-proto', JSON.stringify(store));
  } catch {
    // storage unavailable
  }
};

const fx = new Effects(cosmetic);
const sfx = new Sfx(cosmetic);
const renderer = new Renderer(cv, app, cosmetic, fx);

let sim: Sim;
let playback: Playback;
let lvlIdx = 0;
let tool: Tool = 'charge';
let stressOn = true;
let lastCrunch = 0;
/** Seconds of running time until the results sheet opens; 0 when none is due. Counted in frames, so a pause holds it. */
let sheetIn = 0;
const collapsing = () => sim.state === 'blast' || sim.state === 'settle';
/** The game stands still while a menu, the intro or the restart question is open. */
const paused = () => ['menu', 'intro', 'confirm'].some((id) => $(id).classList.contains('on'));

function load(i: number): void {
  lvlIdx = i;
  sheetIn = 0;
  if (seedParam !== null) gen = new Mulberry32(Number(seedParam) + i);
  sim = new Sim({level: i});
  renderer.attach(sim);
  playback = new Playback(sim, undefined, () => renderer.snapshot());
  fx.reset();
  const L = sim.level;
  $('siteNo').textContent = 'SITE 0' + (i + 1);
  $('siteName').textContent = L.name;
  $('chipN').style.display = L.neighbors.length ? '' : 'none';
  $('chipN').className = 'chip g';
  $('chipN').textContent = 'Spare the ' + L.neighbors.map((n) => n.name).join(' & ');
  $('hint').textContent = i === 0 ? 'Tap a column to rig a charge' : L.tip;
  $('hint').style.opacity = '1';
  $('sheet').classList.remove('on');
  q('.score').style.display = 'none';
  setHud();
}

function setHud(): void {
  $('budget').textContent = '$' + sim.budgetLeft.toLocaleString('en-US');
  $('seqRow').innerHTML = sim.charges.length
    ? sim.charges.map((c, i) => '<span class="sq"><i class="' + (c.tool === 'kick' ? 'k' : '') + '"></i>' + (i * 0.25).toFixed(2) + 's</span>').join('')
    : '<span class="empty">No charges yet</span>';
  det.disabled = !sim.charges.length || sim.state !== 'plan';
  ($('resetB') as HTMLButtonElement).disabled = collapsing();
  (['charge', 'kick'] as const).forEach((t) => $('t-' + t).setAttribute('aria-pressed', String(tool === t)));
}

// ---------- planning input (L254-267) ----------
cv.addEventListener('pointerdown', (e) => {
  if (sim.state !== 'plan') return;
  const r = cv.getBoundingClientRect(), p = renderer.toWorld(e.clientX - r.left, e.clientY - r.top);
  const col = sim.pickColumn(p.x, p.y);
  if (!col) return;
  const out = sim.toggle(col.floor, col.ci, tool);
  if (out === 'no-budget') {
    fx.pop(col.x, col.y - 20, 'NO BUDGET', '#FF8FA8', 14);
    return;
  }
  if (out === 'placed') sfx.vibrate(8);
  $('hint').style.opacity = '0';
  setHud();
});

// ---------- detonation (L269-279) ----------
let holdStart = 0;
const endHold = () => {
  holdStart = 0;
  det.style.setProperty('--p', '0');
};
det.addEventListener('pointerdown', (e) => {
  if (det.disabled) return;
  sfx.audio();
  holdStart = performance.now();
  det.setPointerCapture(e.pointerId);
});
det.addEventListener('pointerup', endHold);
det.addEventListener('pointercancel', endHold);
det.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !det.disabled) {
    e.preventDefault();
    sfx.audio();
    detonate();
  }
});
function detonate(): void {
  endHold();
  sim.detonate();
  q('.score').style.display = 'block';
  setHud();
}

// ---------- reacting to the simulation's events (L294-348, L533) ----------
function onEvent(e: SimEvent): void {
  switch (e.type) {
    case 'blast':
      fx.blast(e.x, e.y);
      sfx.boom(e.index === 0);
      sfx.vibrate(e.index === 0 ? 60 : 30);
      if (e.floor === 0) fx.pop(e.x, e.y - 26, e.tool === 'kick' ? 'KICK!' : 'CLEAN SHEAR', '#FF5B2E', 15, true);
      if (e.total >= 2 && e.index + 1 === e.total) fx.pop(200, -sim.level.floors * 36 - 30, 'CHAIN ×' + e.total, '#FFD47A', 30);
      break;
    case 'split':
      fx.split(e.x, e.y);
      break;
    case 'shatter':
      fx.shatter(e.x, e.y, e.angle, e.w, e.h, e.facade);
      break;
    case 'neighbourHit':
      $('chipN').className = 'chip bad';
      $('chipN').textContent = e.name.toUpperCase() + ' HIT';
      fx.pop(e.x, e.y - 40, 'COLLATERAL', '#FF2E63', 18, true);
      sfx.vibrate(40);
      break;
    case 'impact': {
      const now = performance.now();
      if (now - lastCrunch > 70) {
        lastCrunch = now;
        sfx.crunch(e.speed);
      }
      break;
    }
    case 'landed':
      if (e.inZone && cosmetic.next() < 0.4) fx.pop(e.x, e.y - 14, '+' + e.points, '#F3EEE4', 13);
      break;
    case 'done':
      finish(e.result);
      break;
  }
}

// ---------- results (L382-410) ----------
function finish(r: SimResult): void {
  const L = sim.level;
  const k = 's' + lvlIdx, prev = (store[k] as {stars: number; score: number} | undefined) || {stars: 0, score: 0};
  const best = {stars: Math.max(prev.stars, r.stars), score: Math.max(prev.score, r.score)};
  store[k] = best;
  save();
  const t = resultText(r);
  $('rTag').textContent = t.tag;
  $('rTitle').textContent = t.title;
  $('rStars').innerHTML = [0, 1, 2]
    .map(
      (i) =>
        '<svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="' +
        (i < r.stars ? '#FF5B2E' : '#D8D0C2') +
        '" stroke="#141729" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    )
    .join('');
  $('rStars').setAttribute('aria-label', r.stars + ' of 3 stars');
  $('rStars').setAttribute('role', 'img');
  $('rZone').textContent = Math.round(r.zone * 100) + '%';
  $('rCol').textContent = r.neighborHit ? '$12,000' : '$0';
  $('rColS').textContent = r.neighborHit ? 'a neighbour was hit' : L.neighbors.length ? 'neighbours untouched' : 'nothing nearby';
  $('rBud').textContent = '$' + r.left.toLocaleString('en-US');
  $('rBudS').textContent = r.charges + ' charge' + (r.charges === 1 ? '' : 's') + ' · par ' + L.par;
  $('rScore').textContent = r.score.toLocaleString('en-US');
  $('rBest').textContent = 'best ' + best.score.toLocaleString('en-US');
  $('nextB').textContent = lvlIdx < LEVELS.length - 1 ? 'NEXT SITE →' : 'BACK TO SITE 01';
  sheetIn = 0.5;
  setHud();
}

// ---------- loop (L511-548) ----------
let last = performance.now();
let wasPaused = false;
/** Where playback was between two ticks at the last frame, kept for drawing a paused frame. */
let lastAlpha = 1;
function frame(now: number): void {
  const stopped = paused();
  // While paused no time passes for the simulation or the effects: no frames reach
  // Playback, so a pause cannot change a result.
  const dt = stopped ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  if (stopped !== wasPaused) {
    wasPaused = stopped;
    sfx.setPaused(stopped);
    if (stopped) endHold();
  }
  if (!stopped && holdStart && sim.state === 'plan') {
    const p = Math.min(1, (now - holdStart) / 600);
    det.style.setProperty('--p', String(p));
    if (p >= 1) detonate();
  }
  let alpha = lastAlpha;
  if (collapsing()) {
    if (!stopped) alpha = lastAlpha = playback.frame(dt).alpha;
    q('.slow').style.display = playback.rate < 0.9 ? 'block' : 'none';
    for (const e of sim.drainEvents()) onEvent(e);
    $('scoreV').textContent = sim.liveScore.toLocaleString('en-US');
  }
  if (sheetIn > 0 && (sheetIn -= dt) <= 0) $('sheet').classList.add('on');
  if (!stopped) fx.update(dt);
  const sheet = $('sheet');
  renderer.draw({
    dt,
    alpha,
    // Once the round has ended there is no next tick to draw towards.
    interpolate: collapsing(),
    paused: stopped,
    stressOn,
    sheetHeight: sheet.classList.contains('on') ? sheet.offsetHeight : null,
  });
  requestAnimationFrame(frame);
}

// ---------- UI wiring (L550-570) ----------
$('t-charge').onclick = () => {
  tool = 'charge';
  setHud();
};
$('t-kick').onclick = () => {
  tool = 'kick';
  setHud();
};
$('stressB').onclick = () => {
  stressOn = !stressOn;
  $('stressB').setAttribute('aria-pressed', String(stressOn));
};
$('undoB').onclick = () => {
  if (sim.undo()) setHud();
};
// Restart asks first, and does nothing mid-collapse (the button is disabled then too).
$('resetB').onclick = () => {
  if (collapsing() || !sim.charges.length) return;
  const n = sim.charges.length;
  $('cText').textContent = 'This clears your ' + n + ' charge' + (n === 1 ? '' : 's') + ' and starts ' + sim.level.name + ' again.';
  $('confirm').classList.add('on');
  $('cNo').focus();
};
$('cNo').onclick = () => $('confirm').classList.remove('on');
$('cYes').onclick = () => {
  $('confirm').classList.remove('on');
  if (!collapsing()) load(lvlIdx);
};
$('soundB').onclick = () => {
  sfx.enabled = !sfx.enabled;
  $('soundB').setAttribute('aria-pressed', String(sfx.enabled));
  $('wave').style.display = sfx.enabled ? '' : 'none';
};
$('retryB').onclick = () => load(lvlIdx);
$('nextB').onclick = () => load((lvlIdx + 1) % LEVELS.length);
$('startB').onclick = () => {
  $('intro').classList.remove('on');
  sfx.audio();
  store.seen = 1;
  save();
};
$('howB').onclick = () => {
  $('menu').classList.remove('on');
  $('intro').classList.add('on');
};
$('closeB').onclick = () => $('menu').classList.remove('on');
$('pauseB').onclick = () => {
  $('siteList').innerHTML = LEVELS.map((l, i) => {
    const s = (store['s' + i] as {stars: number} | undefined)?.stars || 0;
    return (
      '<button class="site" data-i="' + i + '"><span><small class="mono">SITE 0' + (i + 1) + ' · ' + l.floors + ' FLOORS</small><b>' + l.name + '</b></span><span class="s" aria-label="' + s + ' of 3 stars">' + '★'.repeat(s) + '☆'.repeat(3 - s) + '</span></button>'
    );
  }).join('');
  $('menu').classList.add('on');
};
$('siteList').onclick = (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.site');
  if (!b) return;
  $('menu').classList.remove('on');
  load(+b.dataset.i!);
};
// Test hook (`?test`): lets the browser tests read the app's state and rig plans
// without screen coordinates. It adds nothing to the game itself.
if (new URLSearchParams(location.search).has('test')) {
  (window as unknown as {__bp: object}).__bp = {
    get sim() {
      return sim;
    },
    renderer,
    fx,
    toggle: (floor: number, ci: number, t: Tool = 'charge') => {
      const out = sim.toggle(floor, ci, t);
      setHud();
      return out;
    },
    load,
  };
}
window.addEventListener('resize', () => renderer.resize());
renderer.resize();
load(0);
if (!store.seen) $('intro').classList.add('on');
requestAnimationFrame(frame);
