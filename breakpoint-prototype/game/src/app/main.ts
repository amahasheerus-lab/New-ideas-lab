/**
 * BREAKPOINT app: wires the simulation to the screen (index.html L169-571).
 * Game logic lives in ../sim. This file reads its state and events to draw and
 * play sounds, and calls its API for taps, undo and detonation.
 */
import './style.css';
import {AIMS, HIT_RULE, LEVELS, MAX_TIME_STEPS, Mulberry32, Playback, POINTS, resultText, STAR_ZONE, Sim, type Rng, type SimEvent, type SimResult, type Tool, type LevelDef} from '../sim/index.ts';
import {COST, COUNT_BUILD_SITES, FH} from '../sim/levels.ts';

/**
 * The classic screen (the game before the owner's design, kept for the look review build and its tests) plays the
 * count build's four sites: it predates the sites that offer the Charge alone and the kiosks on the zone side (PLAN.md item 18).
 */
const SITES = LEVELS.slice(0, COUNT_BUILD_SITES);
import {WATCH_AUTO_NEXT_MS} from './playtest/config.ts';
import {ColumnPicker, DirectPicker, HOLD_MS, HOLD_SLOP_PX, steps, type Picker, type PickTarget} from './pick.ts';
import {tele, type GameApi, type Host, type Mode, type PickVariant, type Step} from './tele.ts';
import {Effects} from './effects.ts';
import {Collateral, watchNeighbours, type NeighbourTouch} from './collateral.ts';
import {MotionWatch} from './motion.ts';
import {Renderer} from './render.ts';
import {LOOKS, lookByName} from './looks/index.ts';
import type {Look} from './looks/types.ts';
import {GLASS_VOICES, Sfx, SoundEngine} from './sfx.ts';

const $ = (id: string) => document.getElementById(id)!;
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const app = $('app'), cv = $('cv') as HTMLCanvasElement, det = $('det') as HTMLButtonElement;

// Cosmetic randomness has its own generator, separate from the simulation's.
// `?cosmeticSeed=n` makes the looks repeatable (the comparison script uses it):
// site i then starts its cosmetic stream at n + i.
const seedParam = __BP_PLAYTEST__ ? null : new URLSearchParams(location.search).get('cosmeticSeed');
let gen: Rng = new Mulberry32(seedParam !== null ? Number(seedParam) : Date.now() >>> 0);
const cosmetic: Rng = {next: () => gen.next()};

interface Store {
  seen?: number;
  /** Score formula version. Best scores from an older formula are not comparable and are dropped. */
  scoring?: number;
  /** Site list version. Item 8 replaced the sites, so stars saved on the old ones are dropped. */
  sites?: number;
  [site: string]: {stars: number; score: number} | number | undefined;
}
let store: Store = {};
// The playtest build keeps stars and scores in memory only, so one participant's progress never reaches the next.
if (!__BP_PLAYTEST__)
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
if (store.sites !== 2) {
  for (const k of Object.keys(store)) if (/^s\d+$/.test(k)) delete store[k];
  store.sites = 2;
}
const save = () => {
  if (__BP_PLAYTEST__) return;
  try {
    localStorage.setItem('bp-proto', JSON.stringify(store));
  } catch {
    // storage unavailable
  }
};

const fx = new Effects(cosmetic);
const sfx = new Sfx(cosmetic);
const watch = new MotionWatch();
// Reduced motion: no shake and no camera punch (the particles, sound and results are unchanged).
const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
fx.reducedMotion = !!motionQuery?.matches;
motionQuery?.addEventListener?.('change', (e) => (fx.reducedMotion = e.matches));
// Audio may start only inside a user gesture (a host page can refuse it anywhere else): any touch or click unlocks it, and nothing else creates the context.
document.addEventListener('pointerdown', () => sfx.audio(), {capture: true});
const renderer = new Renderer(cv, app, cosmetic, fx);
// Collateral you can see: touches on a neighbour, read from the physics without changing it, and the damage they leave.
const collateral = new Collateral(cosmetic);
renderer.damage = (b) => collateral.of(b);
/** Removes this round's touch listener. */
let unwatchNeighbours: (() => void) | null = null;
/** Touches reported during this frame's ticks, shown after them. */
const touches: NeighbourTouch[] = [];
/** The "SPARED" label shows once per round. */
let sparedShown = false;

// ---------- looks (presentation only; the playtest build always draws blueprint) ----------
/** Draws the game in another look from the next frame on: colours, materials and backdrop. The round, the plan and the cosmetic stream are untouched. */
function setLook(look: Look): void {
  renderer.setLook(look);
  for (const [k, v] of Object.entries(look.css)) document.documentElement.style.setProperty(k, v);
  app.dataset.look = look.name;
}
if (!__BP_PLAYTEST__) {
  const asked = new URLSearchParams(location.search).get('look');
  if (asked && LOOKS[asked as keyof typeof LOOKS]) setLook(lookByName(asked));
}
// The review build adds a look picker; it keeps the round and the plan, so Retry replays the same collapse in the new look.
if (__BP_REVIEW__)
  void import('./review.ts').then((m) =>
    m.startReview({
      looks: Object.values(LOOKS) as Look[],
      current: () => renderer.look.name,
      setLook: (name) => setLook(lookByName(name)),
      // what the frame recorder needs to know about the round (read only)
      status: () => ({state: sim.state, sheet: $('sheet').classList.contains('on'), site: lvlIdx, siteName: sim.level.name, charges: sim.charges.length, audio: sfx.enabled, dprCap: renderer.DPR}),
    }),
  );

let sim: Sim;
let playback: Playback;
let lvlIdx = 0;
let tool: Tool = 'charge';
let stressOn = true;
/** When the last glass sound started (performance.now() ms): a row of facades breaking in one tick sounds as one break. */
let lastGlass = 0;
/** Seconds of running time until the results sheet opens; 0 when none is due. Counted in frames, so a pause holds it. */
let sheetIn = 0;
/** The plan last detonated on this site, kept so Retry can put it back. */
let lastPlan: {site: number; steps: Step[]} | null = null;
const collapsing = () => sim.state === 'blast' || sim.state === 'settle';
/** The game stands still while a menu, the intro or the restart question is open. */
const paused = () => ['menu', 'intro', 'confirm'].some((id) => $(id).classList.contains('on')) || (__BP_PLAYTEST__ && app.querySelector('.ov.pt.on') !== null);

// ---------- playtest layer (inert in the ordinary build) ----------
let host: Host | null = null;
let mode: Mode = 'play';
// The classic page's pick: item 5's slide, or `?pick=direct` for the nearest column to the finger (the playtest no longer chooses: it plays the owner's design).
const pickVariant: PickVariant = !__BP_PLAYTEST__ && new URLSearchParams(location.search).get('pick') === 'direct' ? 'direct' : 'slide';
/** Watch-only: seconds since the plan was shown; the plan fires itself after WATCH_LEAD_IN_S, with the detonate ring filling over WATCH_RING_S. */
let watchT = 0;
let watchArmed = false;
/** Watch-only: seconds the results card has been showing (counting only while nothing pauses the game); at WATCH_AUTO_NEXT_MS it does what NEXT does. */
let watchNextT = 0;
const nextBtn = document.getElementById('nextB') as HTMLButtonElement;
const WATCH_LEAD_IN_S = 2.5;
const WATCH_RING_S = 0.6;
const makePicker = (): Picker => {
  const L = sim.level;
  return pickVariant === 'direct'
    ? new DirectPicker(drawnColumns)
    : new ColumnPicker({floors: L.floors, columns: L.bays + 1, ...steps(L.bay * renderer.sc, FH * renderer.sc)}, drawnColumns);
};

/** Test hook only (`?test`): a site definition to load instead of LEVELS[i], for features no shipped site uses yet. */
let testSite: LevelDef | null = null;

function load(i: number, plan?: readonly Step[], cause = 'load', auto = false): void {
  lvlIdx = i;
  sheetIn = 0;
  if (seedParam !== null) gen = new Mulberry32(Number(seedParam) + i);
  endGesture('site_load');
  sim = new Sim({level: testSite ?? i});
  unwatchNeighbours?.();
  touches.length = 0;
  unwatchNeighbours = watchNeighbours(sim, (t) => touches.push(t));
  collateral.reset(sim);
  sparedShown = false;
  buildPickMap();
  renderer.attach(sim);
  playback = new Playback(sim, undefined, () => renderer.snapshot());
  fx.reset();
  watch.reset();
  sfx.stopRumble();
  const L = sim.level;
  $('siteNo').textContent = 'SITE 0' + (i + 1);
  $('siteName').textContent = L.name;
  // Watch-only: the host's pre-made plan stands in for the player's, and nothing is editable.
  watchArmed = false;
  watchT = 0;
  if (mode === 'watch') {
    plan = host?.watchPlan(i, cause) ?? undefined;
    watchArmed = !!plan?.length;
  }
  // Retry puts the plan just played back, in order, ready to edit; every other load starts empty.
  for (const st of plan ?? []) sim.toggle(st.floor, st.ci, st.tool);
  for (const st of plan ?? []) {
    if (st.at != null) sim.setTiming(st.floor, st.ci, st.at);
    if (st.aim != null) sim.setAim(st.floor, st.ci, st.aim);
  }
  watchNextT = 0;
  nextBtn.style.setProperty('--auto', '0');
  editing = null;
  history = [];
  $('hint').textContent = mode === 'watch' ? host?.watchHint(i) ?? 'Watch the crew’s plan' : plan?.length ? 'Plan restored: edit it, or hold DETONATE' : i === 0 ? 'Touch a column, then lift to rig a charge' : L.tip;
  $('hint').style.opacity = '1';
  $('sheet').classList.remove('on');
  holdCue.classList.remove('on');
  goals = 'plan';
  setHud();
  tele.emit('site_load', {
    site: i,
    name: L.name,
    cause,
    restored: mode === 'play' && !!plan?.length,
    plan: mode === 'watch' ? planOf(plan ?? []) : undefined,
    // Watch-only: whether the countdown moved on to this load (true) or a person did (false).
    auto: mode === 'watch' ? auto : undefined,
  });
}

/** A plan as the log keeps it: one short record per charge, in placement order. */
const planOf = (steps: readonly Step[]) => steps.map((st) => ({floor: st.floor, ci: st.ci, tool: st.tool, at: st.at ?? null, aim: st.aim ?? null}));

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

// ---------- timing and aim (item 7) ----------
/** The charge being edited, by column; null when the editor is closed. */
let editing: {floor: number; ci: number} | null = null;
/** Seconds, as the timeline shows them: two decimals, three when the step needs it (0.125). */
const secs = (t: number) => {
  const s = t.toFixed(3);
  return (s.endsWith('0') ? s.slice(0, -1) : s) + 's';
};
const AIM_WORDS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const AIM_HELP = ['right', 'down and right', 'down', 'down and left', 'left', 'up and left', 'up', 'up and right'];
/** An arrow pointing along aim k (k * 45 degrees clockwise from east, as the simulation's AIMS). */
const arrow = (k: number, size: number, colour = '#F3EEE4') =>
  // Rotated with an SVG attribute, not an inline style: a page under a strict content-security policy blocks style attributes.
  '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(' + k * 45 + ' 12 12)"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="' + colour + '" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
/** 1-based place of plan index i in the firing order (what the tower's markers and the editor call it). */
const rankOf = (i: number) => sim.firingOrder().indexOf(i) + 1;
const toolName = (t: Tool) => (t === 'kick' ? 'KICKER' : 'CHARGE');

function timelineHtml(): string {
  if (!sim.charges.length) return '<span class="empty">No charges yet</span>';
  return sim
    .firingOrder()
    .map((i) => {
      const c = sim.charges[i], kick = c.tool === 'kick', on = editing && c.body.floor === editing.floor && c.body.ci === editing.ci;
      const label = (kick ? 'Kicker ' : 'Charge ') + rankOf(i) + ', fires at ' + secs(sim.fireTime(i)) + (kick ? ', pushes ' + AIM_WORDS[sim.aimOf(i)] : '') + '. Edit';
      return (
        '<button class="sq" data-f="' + c.body.floor + '" data-c="' + c.body.ci + '" aria-pressed="' + !!on + '" aria-label="' + label + '"><span><i class="' + (kick ? 'k' : '') + '"></i>' +
        (kick ? arrow(sim.aimOf(i), 12, '#FFC857') : '') + '<b>' + secs(sim.fireTime(i)) + '</b></span></button>'
      );
    })
    .join('');
}

/** Pad cells in screen order (row by row); -1 is the centre. */
const PAD = [5, 6, 7, 4, -1, 0, 3, 2, 1];
function buildPad(): void {
  $('ePad').innerHTML = PAD.map((k) =>
    k < 0 ? '<div class="pc" id="ePadC"></div>' : '<button data-aim="' + k + '" aria-label="Aim ' + AIM_WORDS[k] + ' (' + AIM_HELP[k] + ')" aria-pressed="false">' + arrow(k, 22) + '</button>',
  ).join('');
}

/** Opens (or refreshes) the editor for the charge on a column: from its chip in the SEQUENCE bar, or by holding its column. */
function openEditor(floor: number, ci: number, via: 'chip' | 'hold'): void {
  if (mode === 'watch') return;
  editing = {floor, ci};
  setHud();
  const i = sim.chargeIndex(floor, ci);
  if (i >= 0) tele.emit('edit_open', {floor, ci, tool: sim.charges[i].tool, step: sim.fireStep(i), aim: sim.charges[i].tool === 'kick' ? sim.aimOf(i) : null, via});
}

// ---------- adding, removing and Undo ----------
/** A change to the plan that Undo can take back: a charge placed, or one removed (with where it stood in the plan, so it comes back in the same place). */
type PlanChange = {kind: 'place'; floor: number; ci: number} | {kind: 'remove'; index: number; step: Step};
/** This round's changes, oldest first; cleared when a site loads. */
let history: PlanChange[] = [];
const stepOf = (c: {body: {floor?: number; ci?: number}; tool: Tool; at: number | null; aim: number | null}): Step => ({floor: c.body.floor!, ci: c.body.ci!, tool: c.tool, at: c.at, aim: c.aim});

/** Puts the plan back exactly as `plan` (placement order, timing and aim), through the simulation's own planning calls. */
function setPlan(plan: readonly Step[]): void {
  while (sim.charges.length) sim.undo();
  for (const st of plan) sim.toggle(st.floor, st.ci, st.tool);
  for (const st of plan) {
    if (st.at != null) sim.setTiming(st.floor, st.ci, st.at);
    if (st.aim != null) sim.setAim(st.floor, st.ci, st.aim);
  }
}

/** Removes the charge on a column, refunding it. `via`: a second tap on the column, or the editor's Remove. */
function removeCharge(floor: number, ci: number, via: 'tap' | 'editor'): boolean {
  const i = sim.chargeIndex(floor, ci);
  if (i < 0 || sim.state !== 'plan') return false;
  const step = stepOf(sim.charges[i]);
  if (sim.toggle(floor, ci, step.tool) !== 'removed') return false;
  history.push({kind: 'remove', index: i, step});
  tele.emit('charge_remove', {floor, ci, tool: step.tool, via, refund: COST[step.tool]});
  if (editing && editing.floor === floor && editing.ci === ci) editing = null;
  const col = sim.columns().find((c) => c.floor === floor && c.ci === ci);
  if (col) fx.pop(col.x, col.y - 20, 'REMOVED +$' + COST[step.tool], '#4FE3F0', 13);
  sfx.remove(col?.x ?? 200);
  sfx.vibrate(8);
  setHud();
  return true;
}

/** Undo takes back the last change: a placed charge comes off, a removed one goes back where it was. With no change recorded (a plan restored by Retry), it removes the last charge, as before. */
function undo(): void {
  if (mode === 'watch' || sim.state !== 'plan') return;
  while (history.length) {
    const h = history.pop()!;
    if (h.kind === 'place') {
      const i = sim.chargeIndex(h.floor, h.ci);
      if (i < 0) continue;
      sim.toggle(h.floor, h.ci, sim.charges[i].tool);
      tele.emit('undo', {charges: sim.charges.length, undid: 'place', floor: h.floor, ci: h.ci});
    } else {
      if (sim.chargeIndex(h.step.floor, h.step.ci) >= 0) continue;
      const plan = sim.charges.map(stepOf);
      plan.splice(Math.min(h.index, plan.length), 0, h.step);
      setPlan(plan);
      tele.emit('undo', {charges: sim.charges.length, undid: 'remove', floor: h.step.floor, ci: h.step.ci});
    }
    if (editing && sim.chargeIndex(editing.floor, editing.ci) < 0) editing = null;
    setHud();
    return;
  }
  const n = sim.charges.length;
  if (sim.undo()) {
    tele.emit('undo', {charges: n - 1, undid: 'place'});
    if (editing && sim.chargeIndex(editing.floor, editing.ci) < 0) editing = null;
    setHud();
  }
}
function closeEditor(): void {
  if (!editing) return;
  tele.emit('edit_close', {floor: editing.floor, ci: editing.ci});
  editing = null;
  setHud();
}

function setEditor(): void {
  const el = $('edit');
  const i = editing ? sim.chargeIndex(editing.floor, editing.ci) : -1;
  if (i < 0 || sim.state !== 'plan') {
    editing = null;
    el.classList.remove('on');
    return;
  }
  const c = sim.charges[i], kick = c.tool === 'kick', step = sim.fireStep(i);
  el.classList.add('on');
  $('eWhat').textContent = toolName(c.tool) + ' ' + rankOf(i) + ' · ' + (c.body.floor === 0 ? 'GROUND' : 'FLOOR ' + c.body.floor) + ' · COL ' + (c.body.ci! + 1);
  $('eNote').textContent = 'FIRES AT' + (c.at === null ? ' · IN ORDER' : '') + (kick ? ' · AIM ' + AIMS[sim.aimOf(i)] : '');
  $('eTime').textContent = secs(sim.fireTime(i));
  ($('eEarly') as HTMLButtonElement).disabled = step <= 0;
  ($('eLate') as HTMLButtonElement).disabled = step >= MAX_TIME_STEPS;
  $('eDel').setAttribute('aria-label', 'Remove, refunds $' + COST[c.tool]);
  $('hint').style.opacity = '0';
  for (const b of $('ePad').querySelectorAll<HTMLButtonElement>('button')) {
    b.disabled = !kick;
    b.setAttribute('aria-pressed', String(kick && +b.dataset.aim! === sim.aimOf(i)));
  }
  $('ePadC').innerHTML = kick ? '<svg width="22" height="22" viewBox="0 0 34 34" aria-hidden="true"><rect x="9" y="9" width="16" height="16" rx="3" transform="rotate(45 17 17)" fill="#FFC857"/></svg>' : 'KICK<br>ONLY';
}

/** Moves the edited charge's firing time one step earlier (-1) or later (+1). */
function nudgeTime(d: number): void {
  if (!editing) return;
  const i = sim.chargeIndex(editing.floor, editing.ci);
  if (i < 0) return;
  const from = sim.fireStep(i);
  const to = Math.min(MAX_TIME_STEPS, Math.max(0, Math.round(from) + d));
  if (sim.setTiming(editing.floor, editing.ci, to)) {
    tele.emit('time_edit', {floor: editing.floor, ci: editing.ci, tool: sim.charges[i].tool, from, to, direction: d < 0 ? 'earlier' : 'later'});
    sfx.vibrate(4);
    setHud();
  }
}

function setHud(): void {
  setGoals();
  $('budget').textContent = '$' + sim.budgetLeft.toLocaleString('en-US');
  // Rebuilding the chips would drop the keyboard focus: it goes back to the same charge's chip.
  const focused = document.activeElement instanceof HTMLElement && document.activeElement.matches('#seqRow button.sq') ? document.activeElement.dataset : null;
  $('seqRow').innerHTML = timelineHtml();
  if (focused) $('seqRow').querySelector<HTMLElement>('button.sq[data-f="' + focused.f + '"][data-c="' + focused.c + '"]')?.focus();
  setEditor();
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
  picker: Picker;
  /** Finger position in canvas px. */
  x: number;
  y: number;
  /** For the log: when it began, how many move events and how far (px) the finger travelled, and the last target reported. */
  t0: number;
  moves: number;
  path: number;
  last: string;
  /** The long-press timer, while the finger rests on a rigged column. */
  hold: number;
}
const key = (t: PickTarget | null) => (t ? t.floor + ',' + t.ci : '-');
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
  const at = sim.chargeIndex(t.floor, t.ci);
  if (at >= 0) return {mode: 'remove', text: 'REMOVE ' + toolName(sim.charges[at].tool) + ' ' + rankOf(at) + ' · HOLD TO EDIT'};
  const name = tool === 'kick' ? 'KICKER' : 'CHARGE';
  if (sim.isReinforced(t.floor, t.ci)) return {mode: 'nobudget', text: 'REINFORCED · CANNOT RIG'};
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
      const ch = sim.charges[sim.chargeIndex(f, c)];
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

/** Ends the pick. A `cancel` reason logs a cancelled gesture (nothing committed); a release logs its own up event. */
function endGesture(cancel?: string): void {
  if (!gesture) return;
  clearTimeout(gesture.hold);
  if (cancel) tele.emit('pick_cancel', {reason: cancel, x: Math.round(gesture.x), y: Math.round(gesture.y), target: gesture.picker.target, ms: Math.round(performance.now() - gesture.t0), moves: gesture.moves, path: Math.round(gesture.path)});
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
  if (mode === 'watch' || sim.state !== 'plan' || gesture || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const r = cv.getBoundingClientRect();
  gesture = {
    id: e.pointerId,
    x: e.clientX - r.left,
    y: e.clientY - r.top,
    picker: makePicker(),
    t0: performance.now(),
    moves: 0,
    path: 0,
    last: '',
    hold: 0,
  };
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {
    // synthetic events have no active pointer to capture
  }
  gesture.picker.down(gesture.x, gesture.y);
  gesture.last = key(gesture.picker.target);
  const t = gesture.picker.target;
  tele.emit('pick_down', {x: Math.round(gesture.x), y: Math.round(gesture.y), pointer: e.pointerType, target: t, would: t ? pickMode(t).mode : null, variant: pickVariant});
  showPick();
  // Resting on a rigged column opens its editor (the release would otherwise remove the charge).
  if (t && sim.chargeIndex(t.floor, t.ci) >= 0) {
    const g = gesture, k = key(t);
    g.hold = window.setTimeout(() => {
      if (gesture !== g || key(g.picker.target) !== k || g.path > HOLD_SLOP_PX || sim.state !== 'plan' || paused() || sim.chargeIndex(t.floor, t.ci) < 0) return;
      endGesture();
      tele.emit('pick_up', {x: Math.round(g.x), y: Math.round(g.y), target: t, committed: true, outcome: 'edit', tool, ms: Math.round(performance.now() - g.t0), moves: g.moves, path: Math.round(g.path), hold: true});
      $('hint').style.opacity = '0';
      sfx.vibrate(12);
      openEditor(t.floor, t.ci, 'hold');
    }, HOLD_MS);
  }
});
cv.addEventListener('pointermove', (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const r = cv.getBoundingClientRect();
  const nx = e.clientX - r.left, ny = e.clientY - r.top;
  gesture.path += Math.hypot(nx - gesture.x, ny - gesture.y);
  gesture.moves++;
  gesture.x = nx;
  gesture.y = ny;
  gesture.picker.move(gesture.x, gesture.y);
  // One move event per change of target (a move that changes nothing is only counted).
  const k = key(gesture.picker.target);
  if (k !== gesture.last) {
    gesture.last = k;
    const t = gesture.picker.target;
    tele.emit('pick_move', {x: Math.round(nx), y: Math.round(ny), target: t, would: t ? pickMode(t).mode : null, ms: Math.round(performance.now() - gesture.t0)});
  }
  showPick();
});
cv.addEventListener('pointerup', (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const g = gesture, t = g.picker.target;
  endGesture();
  const outcome = t && sim.state === 'plan' ? commitPick(t) : 'none';
  tele.emit('pick_up', {x: Math.round(g.x), y: Math.round(g.y), target: t, committed: outcome === 'placed' || outcome === 'removed', outcome, tool, ms: Math.round(performance.now() - g.t0), moves: g.moves, path: Math.round(g.path)});
});
// A cancelled pointer (a system gesture, a palm, the page losing focus) picks nothing.
cv.addEventListener('pointercancel', (e) => {
  if (gesture && e.pointerId === gesture.id) endGesture('pointercancel');
});
cv.addEventListener('lostpointercapture', (e) => {
  if (gesture && e.pointerId === gesture.id) endGesture('lostpointercapture');
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  endGesture('visibility');
  tele.emit('visibility', {state: document.visibilityState});
});

/** What the release did: 'placed' (a new charge), 'removed' (a rigged column's charge taken off), 'no-budget', 'reinforced' (nothing placed), or 'none'. */
function commitPick(t: PickTarget): 'placed' | 'removed' | 'no-budget' | 'reinforced' | 'none' {
  const col = sim.columns().find((c) => c.floor === t.floor && c.ci === t.ci);
  if (!col) return 'none';
  // A second tap on a rigged column removes its charge (Undo puts it back); a free one gets a new charge.
  if (sim.chargeIndex(t.floor, t.ci) >= 0) {
    $('hint').style.opacity = '0';
    return removeCharge(t.floor, t.ci, 'tap') ? 'removed' : 'none';
  }
  editing = null;
  const out = sim.toggle(t.floor, t.ci, tool);
  if (out === 'no-budget' || out === 'reinforced') {
    fx.pop(col.x, col.y - 20, out === 'reinforced' ? 'REINFORCED' : 'NO BUDGET', '#FF8FA8', 14);
    return out;
  }
  if (out === 'placed') {
    history.push({kind: 'place', floor: t.floor, ci: t.ci});
    sfx.vibrate(8);
  }
  $('hint').style.opacity = '0';
  setHud();
  return out === 'placed' ? 'placed' : 'none';
}

// ---------- detonation (L269-279) ----------
let holdStart = 0;
/** Ends a hold. `why` is logged when a hold was running: 'fired' (it reached the end), 'released', 'cancelled' or 'paused'. */
const endHold = (why = 'released') => {
  if (holdStart) tele.emit('det_end', {why, heldMs: Math.round(performance.now() - holdStart)});
  holdStart = 0;
  det.style.setProperty('--p', '0');
};
det.addEventListener('pointerdown', (e) => {
  if (det.disabled || mode === 'watch') return;
  sfx.audio();
  holdStart = performance.now();
  tele.emit('det_down', {charges: sim.charges.length, pointer: e.pointerType});
  det.setPointerCapture(e.pointerId);
});
/** Letting go before the ring fills fires nothing (as before); a short cue by the button says to hold it. */
const holdCue = $('holdCue');
function showHoldCue(): void {
  holdCue.textContent = 'HOLD TO FIRE';
  holdCue.classList.remove('on');
  void holdCue.offsetWidth; // restart the animation
  holdCue.classList.add('on');
}
holdCue.addEventListener('animationend', () => {
  holdCue.classList.remove('on');
  holdCue.textContent = '';
});
det.addEventListener('pointerup', () => {
  const early = holdStart > 0 && sim.state === 'plan';
  endHold('released');
  if (early) showHoldCue();
});
det.addEventListener('pointercancel', () => endHold('cancelled'));
det.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !det.disabled && mode === 'play') {
    e.preventDefault();
    sfx.audio();
    detonate('key');
  }
});
function detonate(how: 'hold' | 'key' | 'auto'): void {
  if (how === 'hold' && holdStart) endHold('fired');
  endHold();
  lastPlan = {site: lvlIdx, steps: sim.charges.map((c) => ({floor: c.body.floor!, ci: c.body.ci!, tool: c.tool, at: c.at, aim: c.aim}))};
  editing = null;
  tele.emit('detonate', {how, charges: sim.charges.length, plan: planOf(lastPlan.steps), budgetLeft: sim.budgetLeft});
  // The hint sits over the ground and the drop zone: it goes once the charges fire, so the whole collapse can be seen.
  $('hint').style.opacity = '0';
  sim.detonate();
  setHud();
}

// ---------- reacting to the simulation's events (L294-348, L533) ----------
function onEvent(e: SimEvent): void {
  switch (e.type) {
    case 'blast':
      fx.blast(e.x, e.y, e.order === 0, e.tool === 'kick');
      sfx.blast(e.x, e.order === 0, e.tool === 'kick');
      sfx.vibrate(e.order === 0 ? 60 : 30);
      if (e.floor === 0) fx.pop(e.x, e.y - 26, e.tool === 'kick' ? 'KICK!' : 'CLEAN SHEAR', '#FF5B2E', 15, true);
      break;
    case 'split':
      fx.split(e.x, e.y, e.kind !== 'rubble');
      sfx.crack(e.x, e.kind !== 'rubble');
      break;
    case 'shatter': {
      fx.shatter(e.x, e.y, e.angle, e.w, e.h, e.facade);
      const now = performance.now();
      if (now - lastGlass > 60) {
        lastGlass = now;
        sfx.glass(e.x);
      }
      break;
    }
    case 'neighbourHit':
      goals = 'hit';
      setGoals();
      fx.pop(e.x, e.y - 40, 'COLLATERAL', '#FF2E63', 18, true);
      sfx.vibrate(40);
      break;
    case 'impact':
      // Thuds, shake and the dust cloud come from MotionWatch, which knows where each hit was and how big the piece is.
      break;
    case 'landed':
      // No '+points' pop-ups: the score has no per-fragment tally.
      break;
    case 'done':
      if (!watch.settled && watch.peak > 0.05) sfx.settle(sim.level.x0 + (sim.level.bays * sim.level.bay) / 2);
      watch.settled = true;
      sfx.stopRumble();
      finish(e.result);
      break;
  }
}

/**
 * After the ticks of a frame: contacts with a neighbour. A hit the rule counts
 * breaks its window, tears its awning, cracks and dents it, with glass, dust, a
 * crash and an alarm; a touch the rule lets off jolts it and knocks, and the
 * first one in a round says SPARED, so the player can see where the line is.
 */
function showTouches(): void {
  for (const t of touches.splice(0)) {
    const nb = sim.bodies.find((b) => b.id === t.id), angle = nb?.angle ?? 0;
    const show = collateral.touch(t, angle);
    const d = collateral.of({id: t.id});
    if (!show || !d) continue;
    const top = t.ny - d.h / 2;
    if (show === 'hit') {
      // glass from the window, dust and chips from the wall, a cloud at its foot
      fx.shatter(t.nx - d.w / 2 + 6 + d.w * 0.2, top + 19, angle, d.w * 0.4, 0, d.h * 0.35);
      fx.split(t.x, t.y, true);
      fx.impact(t.nx, 0, 0.9, 0.7, true);
      sfx.crash(t.nx);
      sfx.alarm(t.nx);
    } else if (show === 'hit-again') {
      fx.split(t.x, t.y, false);
      sfx.knock(t.x, 1);
    } else {
      sfx.knock(t.x, t.ms / HIT_RULE.bigSpeed);
      if (!sparedShown && !sim.neighborHit) {
        sparedShown = true;
        fx.pop(t.nx, top - 16, 'SPARED', '#4FE3F0', 14);
      }
    }
  }
}

/** After the ticks of a frame: impacts become thuds, shake and ground dust; how much is moving drives the rumble and holds up the shake. */
function feel(): void {
  for (const h of watch.scan(sim)) {
    fx.impact(h.x, h.y, h.strength, h.size, h.ground);
    if (h.strength > 0.15) sfx.thud(h.x, h.strength, h.size);
  }
  fx.motion(watch.level);
  sfx.rumble(watch.level);
  if (watch.settling()) sfx.settle(sim.level.x0 + (sim.level.bays * sim.level.bay) / 2);
}

// ---------- results: the star criteria met or missed, then the score and its three parts ----------
const pts = (n: number) => n.toLocaleString('en-US');
function renderResults(r: SimResult, best: number): void {
  const L = sim.level;
  const hit = r.neighborHit, over = r.charges > L.par;
  const x = (bad: boolean, t: string) => (bad ? '<span class="x">' + t + '</span>' : t);
  const nb = L.neighbors.length > 0;
  // Touched but not hard enough to count: the results say so, so the line the rule draws can be seen.
  const touched = !hit && collateral.anySpared;
  // Same words as the chips before the round; the right-hand side is what happened.
  const rows = [
    {ok: r.stars >= 1, label: goalText(0), got: x(!r.ok, r.ok ? pct(r.zone) : 'standing') + (r.ok ? '' : ' · ' + pct(r.zone))},
    {ok: r.stars >= 2, label: goalText(1), got: x(r.zone < STAR_ZONE[1], pct(r.zone)) + (nb ? ' · ' + x(hit, hit ? 'hit' : touched ? 'touched, spared' : 'spared') : '')},
    {ok: r.stars >= 3, label: goalText(2), got: x(r.zone < STAR_ZONE[2], pct(r.zone)) + ' · ' + x(over, r.charges + (r.charges === 1 ? ' charge' : ' charges'))},
  ];
  $('rCrit').innerHTML = rows
    .map((w) => '<div class="cr ' + (w.ok ? 'yes' : 'no') + '" role="listitem"><i aria-hidden="true">' + (w.ok ? '✓' : '✗') + '</i><span>' + w.label + '</span><b>' + w.got + '<small class="sr">' + (w.ok ? ' met' : ' missed') + '</small></b></div>')
    .join('');
  $('rZone').textContent = pct(r.zone);
  $('rZoneS').textContent = pct(r.zone) + ' of ' + pts(POINTS.footprint);
  $('rFoot').textContent = '+' + pts(r.parts.footprint);
  $('rCleanS').textContent = L.neighbors.length ? (hit ? 'a neighbour was hit' : touched ? 'touched, but spared' : 'neighbours spared') : 'nothing nearby';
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
  $('nextB').textContent = host?.nextLabel(lvlIdx) ?? (lvlIdx < SITES.length - 1 ? 'NEXT SITE →' : 'BACK TO SITE 01');
  tele.emit('result', {
    stars: r.stars,
    zone: Math.round(r.zone * 1000) / 1000,
    standing: Math.round(r.standing * 1000) / 1000,
    cleared: r.ok,
    hit: r.neighborHit,
    // Contacts with a neighbour that the hit rule let off (version 5).
    spared: [...collateral.states.values()].reduce((n, d) => n + d.spared, 0),
    score: r.score,
    charges: r.charges,
    par: sim.level.par,
    simT: Math.round(r.simT * 100) / 100,
  });
  sheetIn = 0.5;
  setHud();
}

/** The highlighted column for the renderer: its world position and what releasing would do. */
function pickTargetForDraw(): {x: number; y: number; mode: 'add' | 'edit' | 'nobudget'} | null {
  const t = gesture?.picker.target;
  if (!t) return null;
  const c = sim.columns().find((k) => k.floor === t.floor && k.ci === t.ci);
  const m = pickMode(t).mode;
  // The renderer rings a rigged column in its 'edit' colour.
  return c ? {x: c.x, y: c.y, mode: m === 'remove' ? 'edit' : m} : null;
}

// ---------- loop (L511-548) ----------
let last = performance.now();
let wasPaused = false;
/** Where playback was between two ticks at the last frame, kept for drawing a paused frame. */
let lastAlpha = 1;
function frame(now: number): void {
  const stopped = paused();
  // A pick never outlives the planning state or a pause, so it cannot commit into either.
  if (gesture && (stopped || sim.state !== 'plan')) endGesture(stopped ? 'paused' : 'state');
  // While paused no time passes for the simulation or the effects: no frames reach
  // Playback, so a pause cannot change a result.
  const dt = stopped ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  if (stopped !== wasPaused) {
    wasPaused = stopped;
    sfx.setPaused(stopped);
    if (stopped) endHold('paused');
  }
  if (!stopped && holdStart && sim.state === 'plan') {
    const p = Math.min(1, (now - holdStart) / 600);
    det.style.setProperty('--p', String(p));
    if (p >= 1) detonate('hold');
  }
  // Watch-only: the plan stands for a moment, then the ring fills and it fires itself. A pause holds the count.
  if (watchArmed && mode === 'watch' && !stopped && sim.state === 'plan') {
    watchT += dt;
    const p = Math.min(1, Math.max(0, (watchT - WATCH_LEAD_IN_S) / WATCH_RING_S));
    det.style.setProperty('--p', String(p));
    if (p >= 1) {
      watchArmed = false;
      detonate('auto');
    }
  }
  let alpha = lastAlpha;
  if (collapsing()) {
    if (!stopped) alpha = lastAlpha = playback.frame(dt).alpha;
    q('.slow').style.display = playback.rate < 0.9 ? 'block' : 'none';
    for (const e of sim.drainEvents()) onEvent(e);
    showTouches();
    if (collapsing()) feel();
  }
  if (sheetIn > 0 && (sheetIn -= dt) <= 0) $('sheet').classList.add('on');
  // Watch-only moves on by itself after its results card has shown for a while. `dt` is 0 whenever the
  // game is paused (a menu, the facilitator's panel, any overlay) and the loop does not run while the page is hidden.
  if (mode === 'watch' && !stopped && $('sheet').classList.contains('on')) {
    watchNextT += dt;
    const p = Math.min(1, watchNextT / (WATCH_AUTO_NEXT_MS / 1000));
    nextBtn.style.setProperty('--auto', String(p));
    if (p >= 1) {
      watchNextT = 0;
      goNext(true);
    }
  }
  if (!stopped) {
    fx.update(dt);
    collateral.update(dt);
  }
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
    selected: editing,
  });
  requestAnimationFrame(frame);
}

// ---------- UI wiring (L550-570) ----------
$('t-charge').onclick = () => {
  if (tool !== 'charge') tele.emit('tool_select', {tool: 'charge'});
  tool = 'charge';
  setHud();
};
$('t-kick').onclick = () => {
  if (tool !== 'kick') tele.emit('tool_select', {tool: 'kick'});
  tool = 'kick';
  setHud();
};
$('stressB').onclick = () => {
  stressOn = !stressOn;
  $('stressB').setAttribute('aria-pressed', String(stressOn));
};
$('undoB').onclick = undo;
// The editor (item 7)
buildPad();
$('eEarly').onclick = () => nudgeTime(-1);
$('eLate').onclick = () => nudgeTime(1);
$('ePad').onclick = (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-aim]');
  if (!b || b.disabled || !editing) return;
  const was = sim.aimOf(sim.chargeIndex(editing.floor, editing.ci));
  if (sim.setAim(editing.floor, editing.ci, +b.dataset.aim!)) {
    tele.emit('aim_edit', {floor: editing.floor, ci: editing.ci, from: was, to: +b.dataset.aim!});
    sfx.vibrate(4);
    setHud();
  }
};
$('eDel').onclick = () => {
  if (editing) removeCharge(editing.floor, editing.ci, 'editor');
};
$('eDone').onclick = closeEditor;
$('edit').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeEditor();
});
$('seqRow').onclick = (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button.sq');
  if (!b || sim.state !== 'plan' || mode === 'watch') return;
  const f = +b.dataset.f!, c = +b.dataset.c!;
  if (editing && editing.floor === f && editing.ci === c) closeEditor();
  else openEditor(f, c, 'chip');
};
// Restart asks first, and does nothing mid-collapse (the button is disabled then too).
$('resetB').onclick = () => {
  if (mode === 'watch' || collapsing() || !sim.charges.length) return;
  const n = sim.charges.length;
  $('cText').textContent = 'This clears your ' + n + ' charge' + (n === 1 ? '' : 's') + ' and starts ' + sim.level.name + ' again.';
  $('confirm').classList.add('on');
  $('cNo').focus();
};
$('cNo').onclick = () => $('confirm').classList.remove('on');
$('cYes').onclick = () => {
  $('confirm').classList.remove('on');
  if (!collapsing()) load(lvlIdx, undefined, 'restart');
};
$('soundB').onclick = () => {
  if (sfx.enabled) sfx.stopRumble();
  sfx.enabled = !sfx.enabled;
  tele.emit('sound', {on: sfx.enabled});
  $('soundB').setAttribute('aria-pressed', String(sfx.enabled));
  $('wave').style.display = sfx.enabled ? '' : 'none';
};
$('retryB').onclick = () => load(lvlIdx, lastPlan?.site === lvlIdx ? lastPlan.steps : undefined, 'retry');
/** What NEXT does: the host's say (the next clip, site or the end of a part), or the next site. `auto` is true when the watch-only countdown pressed it. */
function goNext(auto: boolean): void {
  if (host?.onNext(lvlIdx, auto)) return;
  load((lvlIdx + 1) % SITES.length, undefined, 'next', auto);
}
$('nextB').onclick = () => goNext(false);
$('startB').onclick = () => {
  $('intro').classList.remove('on');
  sfx.audio();
  store.seen = 1;
  save();
  host?.onIntroClosed();
};
$('howB').onclick = () => {
  $('menu').classList.remove('on');
  $('intro').classList.add('on');
  tele.emit('menu_close', {via: 'how_to_play'});
};
$('closeB').onclick = () => {
  $('menu').classList.remove('on');
  tele.emit('menu_close', {via: 'resume'});
};
$('pauseB').onclick = () => {
  tele.emit('menu_open');
  $('siteList').innerHTML = SITES.map((l, i) => {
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
  tele.emit('menu_close', {via: 'site'});
  load(+b.dataset.i!, undefined, 'menu');
};
// Test hook (`?test`): lets the browser tests read the app's state and rig plans
// without screen coordinates. It adds nothing to the game itself.
// The playtest build has no hook: `__BP_PLAYTEST__` is a build-time constant, so the block is removed from it.
if (!__BP_PLAYTEST__ && !__BP_REVIEW__ && new URLSearchParams(location.search).has('test')) {
  (window as unknown as {__bp: object}).__bp = {
    get sim() {
      return sim;
    },
    renderer,
    fx,
    sfx,
    watch,
    collateral,
    undo,
    /** Records what the game reports (the playtest layer's seam), for tests of the log's fields. */
    listen: (fn: (type: string, fields: object) => void) => tele.listen(fn),
    // For rendering the same sound graph offline (scripts/measure-feel.ts).
    SoundEngine,
    GLASS_VOICES,
    Mulberry32,
    toggle: (floor: number, ci: number, t: Tool = 'charge') => {
      const out = sim.toggle(floor, ci, t);
      setHud();
      return out;
    },
    setTiming: (floor: number, ci: number, steps: number | null) => {
      const ok = sim.setTiming(floor, ci, steps);
      setHud();
      return ok;
    },
    setAim: (floor: number, ci: number, aim: number | null) => {
      const ok = sim.setAim(floor, ci, aim);
      setHud();
      return ok;
    },
    get editing() {
      return editing;
    },
    load: (i: number, plan?: readonly Step[]) => {
      testSite = null;
      load(i, plan);
    },
    loadSite: (def: LevelDef) => {
      testSite = def;
      load(0);
    },
    setLook: (name: string) => setLook(lookByName(name)),
    pick: () => ({active: !!gesture, target: gesture?.picker.target ?? null, anchor: gesture?.picker.anchor ?? null, mode: gesture?.picker.target ? pickMode(gesture.picker.target).mode : null}),
  };
}
window.addEventListener('resize', () => {
  endGesture('resize');
  renderer.resize();
  tele.emit('resize', {w: innerWidth, h: innerHeight});
});
renderer.resize();
load(0, undefined, 'init');
// The playtest build opens on the facilitator's screen instead.
if (!__BP_PLAYTEST__ && !store.seen) $('intro').classList.add('on');
requestAnimationFrame(frame);

if (__BP_PLAYTEST__) {
  const api: GameApi = {
    loadSite: (site, cause, auto) => load(site, undefined, cause, auto),
    setMode: (m) => {
      mode = m;
      watchArmed = false;
      watchNextT = 0;
      nextBtn.style.setProperty('--auto', '0');
      app.classList.toggle('watch', m === 'watch');
      // Watch-only has no planning: nothing that plans can be reached, by touch, keyboard or screen reader.
      for (const id of ['t-charge', 't-kick', 'det', 'undoB', 'resetB']) m === 'watch' ? $(id).setAttribute('inert', '') : $(id).removeAttribute('inert');
      $('retryB').textContent = m === 'watch' ? 'WATCH AGAIN' : 'RETRY';
      $('retryB').setAttribute('aria-label', m === 'watch' ? 'Watch this plan again' : 'Retry site');
      endGesture('mode');
    },
    resetProgress: () => {
      store = {};
    },
    showIntro: () => $('intro').classList.add('on'),
    currentSite: () => lvlIdx,
    setHost: (h) => {
      host = h;
    },
    menuBar: () => document.querySelector<HTMLElement>('#menu .sec')!,
    // Free play as it was before the design: the current site again, with the menu open on the site list.
    showSites: (cause) => {
      load(lvlIdx, undefined, cause);
      $('pauseB').click();
    },
  };
  void import('./playtest/flow.ts').then((m) => m.startPlaytest(api));
}
