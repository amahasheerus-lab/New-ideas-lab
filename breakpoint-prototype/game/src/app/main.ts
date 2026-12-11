/**
 * BREAKPOINT app: wires the simulation to the screen (index.html L169-571).
 * Game logic lives in ../sim. This file reads its state and events to draw and
 * play sounds, and calls its API for taps, undo and detonation.
 */
import './style.css';
import {LEVELS, Mulberry32, Playback, POINTS, resultText, STAR_ZONE, Sim, type Rng, type SimEvent, type SimResult, type Tool} from '../sim/index.ts';
import {COST, FH} from '../sim/levels.ts';
import {ColumnPicker, steps, type PickTarget} from './pick.ts';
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
  /** Score formula version. Best scores from an older formula are not comparable and are dropped. */
  scoring?: number;
  [site: string]: {stars: number; score: number} | number | undefined;
}
let store: Store = {};
try {
  store = JSON.parse(localStorage.getItem('bp-proto') || '{}');
} catch {
  store = {};
}
// Item 6 changed the score formula (version 2). Stars stay; old bests were on another scale.
if (store.scoring !== 2) {
  for (const k of Object.keys(store)) {
    const v = store[k];
    if (v && typeof v === 'object') v.score = 0;
  }
  store.scoring = 2;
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
/** The plan last detonated on this site, kept so Retry can put it back. */
let lastPlan: {site: number; steps: {floor: number; ci: number; tool: Tool}[]} | null = null;
const collapsing = () => sim.state === 'blast' || sim.state === 'settle';
/** The game stands still while a menu, the intro or the restart question is open. */
const paused = () => ['menu', 'intro', 'confirm'].some((id) => $(id).classList.contains('on'));

function load(i: number, plan?: readonly {floor: number; ci: number; tool: Tool}[]): void {
  lvlIdx = i;
  sheetIn = 0;
  if (seedParam !== null) gen = new Mulberry32(Number(seedParam) + i);
  endGesture();
  sim = new Sim({level: i});
  buildPickMap();
  renderer.attach(sim);
  playback = new Playback(sim, undefined, () => renderer.snapshot());
  fx.reset();
  const L = sim.level;
  $('siteNo').textContent = 'SITE 0' + (i + 1);
  $('siteName').textContent = L.name;
  // Retry puts the plan just played back, in order, ready to edit; every other load starts empty.
  for (const st of plan ?? []) sim.toggle(st.floor, st.ci, st.tool);
  $('hint').textContent = plan?.length ? 'Plan restored: edit it, or hold DETONATE' : i === 0 ? 'Touch a column, then lift to rig a charge' : L.tip;
  $('hint').style.opacity = '1';
  $('sheet').classList.remove('on');
  goals = 'plan';
  setHud();
}

// ---------- star criteria (on screen before, during and after the round) ----------
type GoalState = 'plan' | 'hit' | 'done';
let goals: GoalState = 'plan';
let goalStars = 0;
const pct = (x: number) => Math.round(x * 100) + '%';
const names = () => sim.level.neighbors.map((n) => n.name).join(' & ');

/** The words for star criterion i (0 to 2): the star rules, as the chips before the round and the results rows after it show them. */
function goalText(i: number): string {
  const L = sim.level;
  return [
    '★ Down · ' + pct(STAR_ZONE[0]) + ' in zone',
    '★★ ' + pct(STAR_ZONE[1]) + ' in zone' + (L.neighbors.length ? ' · spare the ' + names() : ''),
    '★★★ ' + pct(STAR_ZONE[2]) + ' · max ' + L.par + ' charge' + (L.par === 1 ? '' : 's'),
  ][i];
}

/** The three criteria as chips. Before the round they are plain; a neighbour hit shows at once; afterwards each is met or missed. */
function setGoals(): void {
  const L = sim.level, n = sim.charges.length, over = n > L.par;
  const g = [$('g1'), $('g2'), $('g3')];
  g.forEach((el, i) => {
    el.textContent = goalText(i) + (i === 2 && goals === 'plan' && over ? ' · ' + n + ' rigged' : '');
    el.className = 'chip' + (goals === 'done' ? (goalStars > i ? ' met' : ' miss') : '');
  });
  if (goals === 'hit') {
    g[1].textContent = '★★ ' + names().toUpperCase() + ' HIT';
    g[1].className = 'chip bad';
  }
  if (goals === 'plan' && over) g[2].className = 'chip bad';
}

function setHud(): void {
  setGoals();
  $('budget').textContent = '$' + sim.budgetLeft.toLocaleString('en-US');
  $('seqRow').innerHTML = sim.charges.length
    ? sim.charges.map((c, i) => '<span class="sq"><i class="' + (c.tool === 'kick' ? 'k' : '') + '"></i>' + (i * 0.25).toFixed(2) + 's</span>').join('')
    : '<span class="empty">No charges yet</span>';
  det.disabled = !sim.charges.length || sim.state !== 'plan';
  ($('resetB') as HTMLButtonElement).disabled = collapsing();
  (['charge', 'kick'] as const).forEach((t) => $('t-' + t).setAttribute('aria-pressed', String(tool === t)));
}

// ---------- planning input (L254-267, reworked in item 5) ----------
// Touch-down highlights the column a release would pick, a callout above the finger
// says what it would do, sliding re-aims, and release commits. Releasing off the
// building or cancelling the pointer commits nothing. See pick.ts for the mapping.
type PickMode = 'add' | 'remove' | 'nobudget';
interface Gesture {
  id: number;
  picker: ColumnPicker;
  /** Finger position in canvas px. */
  x: number;
  y: number;
}
let gesture: Gesture | null = null;
let pickCells: HTMLElement[][] = [];
const pickEl = $('pick');
/** Gap between the finger and the callout, px. An assumption (a 44 px fingertip pad has a 22 px radius; the rest is margin) for S4 to check. */
const CALLOUT_GAP = 56;

function buildPickMap(): void {
  const L = sim.level, map = $('pickMap');
  map.style.gridTemplateColumns = 'repeat(' + (L.bays + 1) + ',7px)';
  map.innerHTML = '';
  pickCells = Array.from({length: L.floors}, () => []);
  for (let f = L.floors - 1; f >= 0; f--)
    for (let c = 0; c <= L.bays; c++) {
      const i = document.createElement('i');
      map.appendChild(i);
      pickCells[f][c] = i;
    }
}

/** What releasing on this column would do, for the highlight and the callout. */
function pickMode(t: PickTarget): {mode: PickMode; text: string} {
  const at = sim.charges.findIndex((c) => c.body.floor === t.floor && c.body.ci === t.ci);
  if (at >= 0) {
    const c = sim.charges[at];
    return {mode: 'remove', text: 'REMOVE ' + (c.tool === 'kick' ? 'KICKER ' : 'CHARGE ') + (at + 1) + ' · +$' + COST[c.tool]};
  }
  const name = tool === 'kick' ? 'KICKER' : 'CHARGE';
  if (sim.budgetLeft < COST[tool]) return {mode: 'nobudget', text: 'NO BUDGET · ' + name + ' $' + COST[tool]};
  return {mode: 'add', text: 'ADD ' + name + ' · $' + COST[tool]};
}

function showPick(): void {
  const g = gesture;
  if (!g) return;
  const t = g.picker.target;
  const info = t ? pickMode(t) : null;
  pickEl.className = 'pick on ' + (info ? info.mode : 'none');
  $('pickWhere').textContent = t ? (t.floor === 0 ? 'GROUND FLOOR' : 'FLOOR ' + t.floor) + ' · COLUMN ' + (t.ci + 1) : 'NO COLUMN';
  $('pickDo').textContent = info ? info.text : g.picker.anchor ? 'LIFT TO CANCEL' : 'SLIDE ONTO A COLUMN';
  pickCells.forEach((row, f) =>
    row.forEach((el, c) => {
      const ch = sim.charges.find((k) => k.body.floor === f && k.body.ci === c);
      el.className = (t && t.floor === f && t.ci === c ? 't ' : '') + (ch ? (ch.tool === 'kick' ? 'k' : 'c') : '');
    }),
  );
  // Above the finger, clear of the thumb; the map is dropped if there is no room for it.
  const mapEl = $('pickMap');
  mapEl.style.display = '';
  let w = pickEl.offsetWidth, h = pickEl.offsetHeight, top = g.y - CALLOUT_GAP - h;
  if (top < 4) {
    mapEl.style.display = 'none';
    w = pickEl.offsetWidth;
    h = pickEl.offsetHeight;
    top = Math.max(4, g.y - CALLOUT_GAP - h);
  }
  pickEl.style.left = Math.round(Math.min(Math.max(8, g.x - w / 2), renderer.W - w - 8)) + 'px';
  pickEl.style.top = Math.round(top) + 'px';
}

function endGesture(): void {
  if (!gesture) return;
  try {
    cv.releasePointerCapture(gesture.id);
  } catch {
    // not captured
  }
  gesture = null;
  pickEl.className = 'pick';
}

/** The columns' drawn centres in canvas px (the camera and shake as last drawn). */
const drawnColumns = () => sim.columns().map((c) => ({floor: c.floor, ci: c.ci, ...renderer.toScreen(c.x, c.y)}));

cv.addEventListener('pointerdown', (e) => {
  if (sim.state !== 'plan' || gesture || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const r = cv.getBoundingClientRect(), L = sim.level;
  gesture = {
    id: e.pointerId,
    x: e.clientX - r.left,
    y: e.clientY - r.top,
    picker: new ColumnPicker({floors: L.floors, columns: L.bays + 1, ...steps(L.bay * renderer.sc, FH * renderer.sc)}, drawnColumns),
  };
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {
    // synthetic events have no active pointer to capture
  }
  gesture.picker.down(gesture.x, gesture.y);
  showPick();
});
cv.addEventListener('pointermove', (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const r = cv.getBoundingClientRect();
  gesture.x = e.clientX - r.left;
  gesture.y = e.clientY - r.top;
  gesture.picker.move(gesture.x, gesture.y);
  showPick();
});
cv.addEventListener('pointerup', (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const t = gesture.picker.target;
  endGesture();
  if (t && sim.state === 'plan') commitPick(t);
});
// A cancelled pointer (a system gesture, a palm, the page losing focus) picks nothing.
cv.addEventListener('pointercancel', (e) => {
  if (gesture && e.pointerId === gesture.id) endGesture();
});
cv.addEventListener('lostpointercapture', (e) => {
  if (gesture && e.pointerId === gesture.id) endGesture();
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', endGesture);

function commitPick(t: PickTarget): void {
  const col = sim.columns().find((c) => c.floor === t.floor && c.ci === t.ci);
  if (!col) return;
  const out = sim.toggle(t.floor, t.ci, tool);
  if (out === 'no-budget') {
    fx.pop(col.x, col.y - 20, 'NO BUDGET', '#FF8FA8', 14);
    return;
  }
  if (out === 'placed') sfx.vibrate(8);
  $('hint').style.opacity = '0';
  setHud();
}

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
  lastPlan = {site: lvlIdx, steps: sim.charges.map((c) => ({floor: c.body.floor!, ci: c.body.ci!, tool: c.tool}))};
  sim.detonate();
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
      break;
    case 'split':
      fx.split(e.x, e.y);
      break;
    case 'shatter':
      fx.shatter(e.x, e.y, e.angle, e.w, e.h, e.facade);
      break;
    case 'neighbourHit':
      goals = 'hit';
      setGoals();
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
      // No '+points' pop-ups: the score has no per-fragment tally.
      break;
    case 'done':
      finish(e.result);
      break;
  }
}

// ---------- results: the star criteria met or missed, then the score and its three parts ----------
const pts = (n: number) => n.toLocaleString('en-US');
function renderResults(r: SimResult, best: number): void {
  const L = sim.level;
  const hit = r.neighborHit, over = r.charges > L.par;
  const x = (bad: boolean, t: string) => (bad ? '<span class="x">' + t + '</span>' : t);
  const nb = L.neighbors.length > 0;
  // Same words as the chips before the round; the right-hand side is what happened.
  const rows = [
    {ok: r.stars >= 1, label: goalText(0), got: x(!r.ok, r.ok ? pct(r.zone) : 'standing') + (r.ok ? '' : ' · ' + pct(r.zone))},
    {ok: r.stars >= 2, label: goalText(1), got: x(r.zone < STAR_ZONE[1], pct(r.zone)) + (nb ? ' · ' + x(hit, hit ? 'hit' : 'spared') : '')},
    {ok: r.stars >= 3, label: goalText(2), got: x(r.zone < STAR_ZONE[2], pct(r.zone)) + ' · ' + x(over, r.charges + (r.charges === 1 ? ' charge' : ' charges'))},
  ];
  $('rCrit').innerHTML = rows
    .map((w) => '<div class="cr ' + (w.ok ? 'yes' : 'no') + '" role="listitem"><i aria-hidden="true">' + (w.ok ? '✓' : '✗') + '</i><span>' + w.label + '</span><b>' + w.got + '<small class="sr">' + (w.ok ? ' met' : ' missed') + '</small></b></div>')
    .join('');
  $('rZone').textContent = pct(r.zone);
  $('rZoneS').textContent = pct(r.zone) + ' of ' + pts(POINTS.footprint);
  $('rFoot').textContent = '+' + pts(r.parts.footprint);
  $('rCleanS').textContent = L.neighbors.length ? (hit ? 'a neighbour was hit' : 'neighbours spared') : 'nothing nearby';
  $('rClean').textContent = '+' + pts(r.parts.clean);
  $('rParS').textContent = r.charges + ' of ' + L.par + ' charge' + (L.par === 1 ? '' : 's');
  $('rPar').textContent = '+' + pts(r.parts.par);
  $('rScore').textContent = pts(r.score);
  $('rBest').textContent = r.ok ? '· best ' + pts(best) : '· still standing: no points';
  goals = 'done';
  goalStars = r.stars;
  setGoals();
}

// ---------- results (L382-410) ----------
function finish(r: SimResult): void {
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
  renderResults(r, best.score);
  $('nextB').textContent = lvlIdx < LEVELS.length - 1 ? 'NEXT SITE →' : 'BACK TO SITE 01';
  sheetIn = 0.5;
  setHud();
}

/** The highlighted column for the renderer: its world position and what releasing would do. */
function pickTargetForDraw(): {x: number; y: number; mode: PickMode} | null {
  const t = gesture?.picker.target;
  if (!t) return null;
  const c = sim.columns().find((k) => k.floor === t.floor && k.ci === t.ci);
  return c ? {x: c.x, y: c.y, mode: pickMode(t).mode} : null;
}

// ---------- loop (L511-548) ----------
let last = performance.now();
let wasPaused = false;
/** Where playback was between two ticks at the last frame, kept for drawing a paused frame. */
let lastAlpha = 1;
function frame(now: number): void {
  const stopped = paused();
  // A pick never outlives the planning state or a pause, so it cannot commit into either.
  if (gesture && (stopped || sim.state !== 'plan')) endGesture();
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
    target: pickTargetForDraw(),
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
$('retryB').onclick = () => load(lvlIdx, lastPlan?.site === lvlIdx ? lastPlan.steps : undefined);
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
    pick: () => ({active: !!gesture, target: gesture?.picker.target ?? null, anchor: gesture?.picker.anchor ?? null, mode: gesture?.picker.target ? pickMode(gesture.picker.target).mode : null}),
  };
}
window.addEventListener('resize', () => {
  endGesture();
  renderer.resize();
});
renderer.resize();
load(0);
if (!store.seen) $('intro').classList.add('on');
requestAnimationFrame(frame);
