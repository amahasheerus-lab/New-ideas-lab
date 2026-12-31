/**
 * BREAKPOINT "Let the sun in": the first minute (title drop), the sites, one button.
 * The collapse is the game's own simulation; everything here is camera, light, timing and touch.
 * Ported from the owner's design (Claude Design project "BREAKPOINT: Let the sun in",
 * version 1797371882-65e8, 2026-12-15). The design's controller, kept as JavaScript so a new
 * version of the design can be ported by comparing the two. Changes from the design are marked
 * "game:" and come from the game, not the design: its sound engine for the destruction, its
 * playtest log and host, the bakery's damage, and a column lookup the simulation keeps private.
 * game.d.ts gives the rest of the game a typed boundary.
 */
import { Sim, Playback, LEVELS, COST } from '../../sim/index.ts';
import { A } from './art.js';
import { S } from './scene.js';
import { TitleSim } from './title.js';

const E = { Sim, Clock: Playback, LEVELS, COST };
const root = globalThis;
/* game: the simulation keeps its column lookup private; the same search, done here */
const colBody = (sim, floor, ci) => sim.bodies.find(b => b.kind === 'col' && b.floor === floor && b.ci === ci);
const { lerp, clamp, INK, CREAM, RED, GOLD, EX, EY, DEPTH } = A;
const out3 = t => 1 - Math.pow(1 - clamp(t), 3), io = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const back = t => { t = clamp(t); const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const HOLD = 1.0, HOLD_TITLE = .75;
const COPY = [
  { no: '01', name: 'SIGNAL HOUSE', tip: 'Cut the flashing column.', tip2: 'Now hold the button.' },
  { no: '02', name: 'PLINTH BLOCK', tip: 'Same job: bring it down in the zone.' },
  { no: '03', name: 'CORE WALL', tip: 'New: drag a column sideways to kick it.' },
  { no: '04', name: 'PARKSIDE TOWER', tip: 'Mind the bakery.' },
];
/* count build (log version 7): only the tutorial site flashes its answer; tips 02 and 03 no longer give theirs away */
const HINT = { 0: [0, 2] };
/* 20-stage build (PLAN.md item 18): a site after the count build's four takes its number, name and tip from its definition and
   the four worlds in turn; a site may offer the Charge alone (a drag then places a Charge) */
const copyOf = i => COPY[i] || { no: String(i + 1).padStart(2, '0'), name: E.LEVELS[i].name, tip: E.LEVELS[i].tip };
const worldOf = i => S.SITES[i % S.SITES.length].world;
const kicks = lv => !lv.tools || lv.tools.includes('kick');

class Game {
  constructor(cv, onUI, o) {
    this.cv = cv; this.ctx = cv.getContext('2d'); this.P = new A.CanvasPainter(this.ctx); this.onUI = onUI || (() => {}); this.o = o || {};
    const mq = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)'); this.calm = !!(mq && mq.matches);
    this.snd = this.o.sound; this.t = 0; this.n = this.o.sites || E.LEVELS.length; this.stars = Array(this.n).fill(0); this.best = Array(this.n).fill(0); this.finals = Array(this.n).fill(null); this.ui = {}; this.restore_(); this.seed = 7;
    this.cam = { x: 0, y: 0, s: 1, cx: 195, cy: 604, r: 0 }; this.sun = { x: 195, y: 250, r: 140 }; this.shake = 0; this.bump = 0; this.bumpV = 0; this.iris = 0; this.hold = 0; this.press = 0;
    this.size(); this.toTitle(); this.snap(); this.last = 0; this.loop = this.loop.bind(this); if (!this.o.manual) this.raf = root.requestAnimationFrame(this.loop);
  }
  destroy() { if (this.raf) root.cancelAnimationFrame(this.raf); this.raf = 0; this.dead = true; this.snd.close(); if (this.o.nb) this.o.nb.detach(); }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  say(p) { Object.assign(this.ui, p); this.onUI({ ...this.ui }); }
  /* game: the playtest log and the playtest's host; both absent in the ordinary build */
  log(type, fields) { if (this.o.log) this.o.log(type, fields || {}); }
  host() { return this.o.host ? this.o.host() : null; }
  now() { return root.performance ? root.performance.now() : Date.now(); }
  planOf() { return this.sim.charges.map(c => ({ floor: c.body.floor, ci: c.body.ci, tool: c.tool, aim: c.aim })); }
  /* game: the playtest's controls */
  loadSite(i, cause) { this.wipe = null; this.go(() => this.toSite(i, null, cause), worldOf(i)); }
  intro() { this.wipe = null; if (this.mode === 'title' && this.title.state === 'plan') { this.log('title_load', { cause: 'intro' }); return; } this.go(() => this.toTitle('intro'), 'title'); }
  resetProgress() { this.stars = Array(this.n).fill(0); this.best = Array(this.n).fill(0); this.finals = Array(this.n).fill(null); this.keep_(); this.say({ all: this.stars.slice() }); }
  /* 20-stage build: stars and best scores stay on the device between visits; the playtest builds pass no store */
  restore_() { const p = this.o.progress && this.o.progress.load(); if (!p) return; for (let i = 0; i < this.n; i++) { this.stars[i] = p.stars[i] || 0; this.best[i] = p.best[i] || 0; } this.ui.all = this.stars.slice(); }
  keep_() { if (this.o.progress) this.o.progress.save(this.stars.slice(), this.best.slice()); }
  /* game: the playtest's free play opens on the sites, from wherever the part ended (a collapse cut short stops here) */
  showSites(cause) { this.wipe = null; this.holding = false; this.btnDown = false; this.cancelDrag_('menu'); if (this.mode === 'fall') { this.slowOn = false; this.snd.slow(false); this.snd.roar(0); } if (this.site === undefined) this.site = 0; this.prevMode = undefined; this.mode = 'sites'; this.log('menu_open', { via: cause || 'host' }); this.say({ screen: 'sites', from: cause || 'host', holding: false, full: false }); }
  titleDone() { /* game: in the playtest the host loads the first site, so the part begins there */ if (this.o.onTitleDone && this.o.onTitleDone()) return; this.go(() => this.toSite(0, null, 'title'), 'signal'); }
  buzz(p) { try { if (this.snd.on && root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* not on this phone */ } }
  size() {
    const w = this.cv.clientWidth || 390, h = this.cv.clientHeight || 844, d = Math.min(2, root.devicePixelRatio || 1) * (this.o.scale || 1); if (w === this.W && h === this.H && d === this.D) return false;
    this.W = w; this.H = h; this.D = d; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.bot = clamp(h * .2844, 190, 240); this.k = this.bot / 240; this.G = h - this.bot; this.q = clamp(this.G / 604, .46, 1.12); this.btn = { x: w / 2, y: h - 181 * this.k }; return true;
  }
  clearFx() { this.dustF = []; this.dustB = []; this.bits = []; this.blasts = []; this.pops = []; this.packs = []; }

  /* ---- title ---- */
  toTitle(cause) {
    if (this.o.nb) this.o.nb.detach(); this.log('title_load', { cause: cause || 'boot' });
    this.clearFx(); this.skip = false; this.mode = 'title'; this.world = 'title'; this.site = undefined; this.sim = null; this.title = new TitleSim(); this.lit = 0; this.flood = 0; this.hold = 0; this.gauge = null; this.number = null; this.rays = 0; this.cheer = 0;
    this.packs = this.title.packs().map((p, i) => ({ x: p.x, y: p.y, floor: 1, ci: 0, n: 0, wire: this.calm ? 1 : 0, born: this.calm ? -9 : this.t + .86 + i * .045, tap: (i - 2.5) * 10, lane: Math.abs(i - 2.5) - .5, k: .74, i }));
    this.build = this.calm ? null : { t0: this.t, left: 0 }; if (this.build) { const n = { deck: 0, letter: 0 }; for (const b of this.title.bodies) { if (b.kind === 'ground' || b.kind === 'col') continue; const i = n[b.kind]++, row = Math.floor(i / 5), c = i % 5; b.at = b.kind === 'deck' ? [.04, .36, .70][row] + c * .012 : [.12, .46][row] + c * .05; b.off = -2000; this.build.left++; } }
    this.down = false; this.res = undefined; this.say({ screen: 'title', armed: true, holding: false, full: false, early: 0, face: this.calm ? 'hold' : 'shut', site: -1 });
  }
  /* ---- a site ---- */
  toSite(i, plan, cause) {
    this.clearFx(); this.build = null; this.mode = 'plan'; this.site = i; this.world = worldOf(i); this.title = null; this.sim = new E.Sim({ level: i }); this.lv = this.sim.level; this.firstBlastT = null; this.nope = null; this.lastGlass = -1;
    if (this.o.nb) this.o.nb.attach(this.sim); /* game: the bakery's damage watches this round */
    this.log('site_load', { site: i, name: this.lv.name, cause: cause || 'load', restored: !!(plan && plan.length), hint: !!HINT[i] }); this.clock = null; this.lit = 0; this.flood = 0; this.hold = 0; this.number = null; this.rays = 0; this.cheer = 0; this.down = false; this.res = null; this.shown = 0; this.ghost = 0; this.landN = 0; this.focus = null; this.drag = null;
    this.gauge = { fill: 0, stars: [0, 0, 0], pop: [0, 0, 0], alpha: 1 }; this.tSite = this.t; this.doorsOpen = false;
    const c = copyOf(i); this.say({ screen: 'plan', site: i, full: false, early: 0, no: c.no, name: c.name, tip: c.tip, armed: false, holding: false, doors: false, face: 'locked', left: this.lv.budget, used: 0, par: this.lv.par, stars: 0, score: 0, showMoney: i > 0 });
    if (plan) { for (const c of plan) { this.sim.toggle(c.floor, c.ci, c.tool); if (c.aim !== null) this.sim.setAim(c.floor, c.ci, c.aim); } this.sync(); }
  }
  /* 20-stage build: a neighbour on the zone side (to the right of the building) is framed too, so the plan shows it,
     but the plan is never wider than Parkside Tower's (298), so the columns stay as big to touch: a far neighbour shows in part (26 at least) */
  nearRight() { const l = this.lv, e = l.x0 + l.bays * l.bay; return l.neighbors.filter(nb => nb.x >= e); }
  planCam() { const l = this.lv, r = this.nearRight(); if (r.length) { const top = this.H * .185, near = Math.min(...r.map(nb => nb.x)) + 26; let a = l.x0 - 40, b = Math.max(...r.map(nb => nb.x + nb.w)) + 14; if (b - a > 298) { a = Math.min(l.x0 - 14, Math.max(a, near - 298)); b = a + Math.max(298, near - a); } const s = Math.min(this.W / (b - a), (this.G - top) / (l.floors * 36 + 24)); return { x: (a + b) / 2, y: 0, s, cx: this.W * .5, cy: this.G, r: 0 }; }
    const n = l.neighbors.length, top = this.H * .185, s = n ? Math.min(this.W / 298, (this.G - top) / (l.floors * 36 + 24)) : Math.min(this.W / 226, (this.G - top) / (l.floors * 36 + 26)); return { x: l.x0 + l.bays * l.bay / 2, y: 0, s, cx: this.W * (n ? .525 : .41), cy: this.G, r: 0 }; }
  wideCam() { const l = this.lv, a = Math.min(l.x0 - 70, ...l.neighbors.map(n => n.x - 12)), b = Math.max(l.zone[1] + 14, ...this.nearRight().map(n => n.x + n.w + 12)), s = Math.min(this.W / (b - a), 1.4); return { x: (a + b) / 2, y: 0, s, cx: this.W / 2, cy: this.G, r: 0 }; }
  targets() {
    const W = this.W, G = this.G; let cam, sun;
    /* game: the list opened over the title (free play after a part that ended there) has no site behind it yet: the camera stays */
    if (this.mode === 'sites' && !this.lv) { cam = { ...this.cam }; sun = { ...this.sun }; }
    else if (this.mode === 'title') { const s = Math.min(W / 372, G / 400, 1.3); cam = { x: 0, y: 0, s, cx: W / 2 - 7 * s, cy: G, r: 0 }; sun = { x: W / 2, y: G - 352 * s, r: 138 * s }; if (this.title.state !== 'plan') sun = { x: W / 2, y: G - 322 * s, r: 128 * s }; }
    else if (this.mode === 'plan' || this.mode === 'held') { cam = this.planCam(); sun = { x: W * .61, y: G - 306 * this.q, r: 112 * this.q }; if (this.lv.neighbors.length) sun.x = W * .60, sun.y = G - 318 * this.q; }
    else { cam = this.wideCam(); sun = { x: W / 2, y: G - 304 * this.q, r: 116 * this.q }; const f = this.clock ? this.clock.rate : 1; if (this.mode === 'fall' && !this.down) { const p = this.planCam(), k = clamp((this.t - this.tBlast) / 2.6); cam.s = lerp(p.s * .86, cam.s, io(k)); cam.x = lerp(p.x + 10, cam.x, io(k)); cam.cx = lerp(p.cx, cam.cx, io(k)); sun.x = lerp(W * .61, W / 2, io(k)); } }
    return { cam, sun };
  }
  snap() { const { cam, sun } = this.targets(); Object.assign(this.cam, cam); Object.assign(this.sun, sun); }

  /* ---- touch on the tower ---- */
  pick(px, py) {
    const c = this.cam, l = this.lv, x = (px - c.cx) / c.s + c.x, y = (py - c.cy) / c.s, f = Math.floor(-y / 36 + .02), ci = Math.round((x - 2 - l.x0) / l.bay) || 0; /* game: || 0, so the log never says -0 */
    if (f < 0 && y < 16 && ci >= 0 && ci <= l.bays) return Math.abs(x - (l.x0 + ci * l.bay)) < 26 ? { floor: 0, ci } : null;
    if (f < 0 || f >= l.floors || ci < 0 || ci > l.bays || Math.abs(x - 2 - (l.x0 + ci * l.bay)) > 25) return null; return { floor: f, ci };
  }
  down_(x, y, pointer) { this.snd.wake(); this.tTouch = this.t; if (this.mode === 'title' && this.title.state !== 'plan') this.skip = true; if (this.mode !== 'plan' || this.wipe) return; const c = this.pick(x, y);
    /* game: every touch on the scene while planning is logged, on the building or not */
    { const s = this.sim, i = c ? s.chargeIndex(c.floor, c.ci) : -1; this.log('pick_down', { x: Math.round(x), y: Math.round(y), pointer: pointer || null, target: c ? { floor: c.floor, ci: c.ci } : null, would: !c ? null : i >= 0 ? 'remove' : s.isReinforced(c.floor, c.ci) ? 'refused' : 'place' }); }
    if (!c) return; this.drag = { x, y, c, aim: null, dragAim: null, t0: this.now(), moves: 0, path: 0, lx: x, ly: y }; this.focus = { ...c, t: this.t }; this.snd.play('touch'); this.buzz(4); }
  move_(x, y) { const d = this.drag; if (!d) return; d.moves++; d.path += Math.hypot(x - d.lx, y - d.ly); d.lx = x; d.ly = y; d.px = x; d.py = y; const dx = x - d.x, dy = y - d.y, L = Math.hypot(dx, dy); if (L > 20 && !kicks(this.lv)) d.noKick = true; if (this.site >= 2 && kicks(this.lv) && L > 20) { d.dragAim = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8; if (d.aim === null) { d.aim = this.sim.autoAim; this.snd.play('touch'); this.buzz(5); } } else if (this.site >= 2 && L < 14) { d.aim = null; d.dragAim = null; } }
  /* game: a touch the browser took away (a system gesture) commits nothing, as in the design; the log says so */
  cancelDrag_(reason) { const d = this.drag; this.drag = null; this.focus = null; if (d) this.log('pick_cancel', { reason: reason || 'pointercancel', target: { floor: d.c.floor, ci: d.c.ci }, ms: Math.round(this.now() - d.t0), moves: d.moves, path: Math.round(d.path) }); }
  up_(x, y) {
    const d = this.drag; this.drag = null; this.focus = null; if (!d || this.mode !== 'plan') return; const s = this.sim, { floor, ci } = d.c, idx = s.chargeIndex(floor, ci), tool = d.aim === null ? 'charge' : 'kick';
    /* game: what the release did, for the log */
    const was = idx >= 0 ? s.charges[idx] : null, up = outcome => this.log('pick_up', { x: Math.round(x === undefined ? d.lx : x), y: Math.round(y === undefined ? d.ly : y), target: { floor, ci }, committed: outcome === 'placed' || outcome === 'removed' || outcome === 'aimed' || outcome === 'swapped', outcome, tool, aim: d.aim, dragAim: d.dragAim, ms: Math.round(this.now() - d.t0), moves: d.moves, path: Math.round(d.path) });
    /* count build: a kick keeps the site's aim, so a second drag from it changes nothing */
    if (idx >= 0 && d.aim !== null && s.charges[idx].tool === 'kick') { this.snd.play('touch'); this.sync(floor + ':' + ci); up('unchanged'); return; }
    if (idx >= 0) { s.toggle(floor, ci, tool); this.log('charge_remove', { floor, ci, tool: was.tool, via: d.aim === null ? 'tap' : 'drag', refund: E.COST[was.tool] }); if (d.aim === null) { this.snd.play('off'); this.buzz(8); this.sync(); up('removed'); return; } }
    const r = s.toggle(floor, ci, tool);
    if (d.noKick && r === 'placed') this.say({ tip: 'No Kickers on this site: Charges only.' });
    if (r === 'placed') { this.snd.play('clack'); this.buzz(14); this.sync(floor + ':' + ci); const b = colBody(s, floor, ci).position; this.puff(b.x, b.y, 5, 5, 26); this.pops.push({ x: b.x, y: b.y - 22, t: 0, text: '$' + E.COST[tool] }); this.shake = Math.max(this.shake, 2.4); up(was ? 'swapped' : 'placed'); }
    else if (r === 'reinforced') { this.snd.play('thud', .1); this.buzz([6, 30, 6]); this.nope = { floor, ci, t: this.t }; this.say({ tip: 'Steel. That one can’t be cut.' }); up('reinforced'); }
    else if (r === 'no-budget') { this.snd.play('miss'); this.say({ tip: 'Out of money. Tap a charge to take it back.' }); if (was) this.sync(); up('no-budget'); }
    else up(r);
  }
  sync(fresh) {
    const s = this.sim, old = new Map(this.packs.map(p => [p.key, p])), n = s.charges.length;
    this.packs = s.charges.map((c, i) => { const b = c.body, key = b.floor + ':' + b.ci, o = old.get(key), kick = c.tool === 'kick'; return { key, x: b.position.x, y: b.position.y, floor: b.floor, ci: b.ci, kick, aim: kick ? s.aimOf(i) : 0, n: n > 1 ? i + 1 : 0, wire: o && key !== fresh ? o.wire : 0, born: o && key !== fresh ? o.born : this.t, tap: (i - (n - 1) / 2) * 12, lane: i, i }; });
    { const by = [...this.packs].sort((a, b) => a.x - b.x || b.y - a.y), n2 = by.length; by.forEach((p, i) => { p.tap = (i - (n2 - 1) / 2) * 12; p.lane = p.x < this.lv.x0 + this.lv.bays * this.lv.bay / 2 + 14 ? i : n2 - 1 - i; }); }
    this.say({ left: s.budgetLeft, used: n, armed: n > 0, face: n ? 'hold' : 'locked', tip: n && this.site === 0 ? COPY[0].tip2 : copyOf(this.site).tip }); this.ghost = 0; if (n === 0 && this.doorsOpen) { this.doorsOpen = false; this.snd.play('doors'); this.say({ doors: false }); }
  }
  /* ---- the button ---- */
  press_(pointer) {
    this.snd.wake(); this.tTouch = this.t; if (this.mode === 'title' && this.title.state !== 'plan') { this.skip = true; this.log('title_skip', {}); return; } if (this.wipe) return; this.btnDown = true;
    if (this.mode === 'result') return; if (this.mode === 'title' && this.title.state === 'plan' && !this.build || this.mode === 'plan' && this.sim.charges.length) { this.holding = true; this.beepAt = 0; this.holdT0 = this.now(); this.say({ holding: true }); this.buzz(10); this.log('det_down', { screen: this.mode, charges: this.sim ? this.sim.charges.length : 0, pointer: pointer || null }); }
    else if (this.mode === 'plan') { this.snd.play('thud', .05); this.say({ tip: copyOf(this.site).tip }); this.lock = this.t; this.log('det_locked', { pointer: pointer || null }); }
  }
  release_() {
    if (!this.btnDown) return; this.btnDown = false;
    if (this.mode === 'result' || this.mode === 'held') { if (this.t - this.tResult > .35) this.next(); return; }
    if (!this.holding) return; this.snd.wake(); this.tTouch = this.t;
    if (this.hold >= 1) return this.fire();
    /* game: an early release, the measure of S4's accidental-detonation check */
    this.log('det_end', { why: 'released', screen: this.mode, heldMs: Math.round(this.now() - this.holdT0), fill: Math.round(clamp(this.hold) * 100) / 100 });
    this.holding = false; this.say({ holding: false, full: false, early: (this.ui.early || 0) + 1 }); if (this.hold > .05) this.snd.play('fizz');
  }
  cancel_() { if (!this.btnDown) return; this.btnDown = false; if (this.holding) { this.log('det_end', { why: 'cancelled', screen: this.mode, heldMs: Math.round(this.now() - this.holdT0), fill: Math.round(clamp(this.hold) * 100) / 100 }); this.holding = false; this.say({ holding: false, full: false }); } }
  next() { this.snd.play('next'); this.buzz(12); if (this.mode === 'held') return this.retry('again'); const r = this.res; if (r && r.stars === 0) return this.retry('again');
    /* game: in the playtest the host decides what NEXT does (the next site, or the end of the part) */
    const h = this.host(); if (h && h.onNext(this.site, false)) return;
    const i = this.site + 1; if (i >= this.n) { this.prevMode = undefined; this.log('menu_open', { via: 'end' }); return this.say({ screen: 'sites', from: 'end' }), this.mode = 'sites'; } this.go(() => this.toSite(i, null, 'next'), worldOf(i)); }
  retry(via) { /* a drop that failed comes back with its charges still on it */ const i = this.site, won = this.res && this.res.stars > 0, plan = won || i === 0 ? null : this.planOf(); if (via) this.log('retry', { via, kept: !!plan }); this.go(() => this.toSite(i, plan, 'retry'), this.world); }
  openSites() { if (this.wipe || this.mode === 'fall' || this.mode === 'title') return; this.cancelDrag_('menu'); /* game: a touch cut short is logged */ if (this.mode !== 'sites') this.log('menu_open', { via: 'pause' }); this.prevMode = this.mode === 'sites' ? this.prevMode : this.mode; this.mode = 'sites'; this.snd.play('touch'); this.say({ screen: 'sites' }); }
  closeSites() { if (this.prevMode === 'plan') { this.log('menu_close', { via: 'resume' }); this.mode = 'plan'; this.say({ screen: 'plan' }); } else this.goSite(this.site); }
  goSite(i) { this.snd.wake(); this.snd.play('next'); if (this.mode === 'sites' && i === this.site && this.prevMode === 'plan') return this.closeSites(); if (this.mode === 'sites') this.log('menu_close', { via: 'site', site: i }); this.go(() => this.toSite(i, null, 'menu'), worldOf(i)); }
  again() { this.go(() => this.toTitle('again'), 'title'); }
  go(fn, world) { if (this.wipe) return; this.cancelDrag_('wipe'); /* game: a touch cut short is logged */ this.wipe = { t: 0, fn, world, done: false }; this.snd.play('wipe'); this.say({ screen: 'wipe' }); }
  sound(on) { this.snd.set(on); this.say({ sound: on }); this.log('sound', { on }); }

  /* ---- fire ---- */
  fire() {
    this.cancelDrag_('fired'); /* game: a touch cut short is logged */ this.holding = false; this.tBlast = this.t; this.iris = 0; this.say({ holding: false, full: false, screen: 'fall', face: 'shut', armed: false }); this.buzz([40, 30, 90, 40, 140]);
    this.log('det_end', { why: 'fired', screen: this.mode, heldMs: Math.round(this.now() - this.holdT0), fill: 1 });
    if (this.mode === 'title') { this.log('title_fire', {}); this.title.detonate(); this.owed = 0; return; }
    this.log('detonate', { how: 'hold', charges: this.sim.charges.length, plan: this.planOf(), budgetLeft: this.sim.budgetLeft });
    this.mode = 'fall'; for (const b of this.sim.bodies) if (b.kind === 'col') b.hot = this.sim.stress(b.floor, b.ci) * .92; this.sim.detonate(); this.clock = new E.Clock(this.sim, this.calm ? null : undefined, () => { for (const b of this.sim.bodies) b.prev = { x: b.position.x, y: b.position.y, a: b.angle }; }); this.al = 1; this.cheer = 0; this.total = this.sim.bodies.reduce((a, b) => a + (b.tower ? b.w * b.h : 0), 0); this.snd.slow(true); this.slowOn = true; this.groans = 0; this.roar = 0;
  }
  puff(x, y, n, r, sp, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = o.flat ? (this.rnd() < .5 ? Math.PI : 0) + (this.rnd() - .5) * .7 : this.rnd() * 6.283, v = sp * (.4 + this.rnd() * .8), L = this[o.back ? 'dustB' : 'dustF']; if (L.length > 110) L.shift(); L.push({ x: x + (this.rnd() - .5) * r, y: Math.min(-1, y + (this.rnd() - .5) * r), z: o.back ? DEPTH + 4 : 0, r: r * (.55 + this.rnd() * .8), k: 0, t: 0, life: (o.life || .9) * (.7 + this.rnd() * .7), vx: Math.cos(a) * v, vy: o.flat ? -Math.abs(Math.sin(a)) * v * .5 - 6 : Math.sin(a) * v - 10 }); } }
  chunk(x, y, n, cols, sp, o) { o = o || {}; for (let i = 0; i < n; i++) { if (this.bits.length > 150) this.bits.shift(); const a = this.rnd() * 6.283, v = sp * (.3 + this.rnd()), w = (o.w || 5) * (.5 + this.rnd()); this.bits.push({ x: x + (this.rnd() - .5) * (o.dx || 20), y: y + (this.rnd() - .5) * (o.dy || 14), z: this.rnd() * 10, w, h: w * (.4 + this.rnd() * .6), a: a, va: (this.rnd() - .5) * 14, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v * .8 - sp * .35, c: cols[i % cols.length], t: 0, life: o.life || 99 }); } }
  kick_(v) { this.shake = Math.min(13, Math.max(this.shake, v)); this.bumpV = -Math.min(260, v * 26); }
  /* game: what a contact with the bakery looks like (its sound is played by the game's collateral code):
     a counted hit throws glass and pink plaster and raises dust at its foot; a further hit or a touch the rule lets off, a little dust */
  touchFx(c) {
    if (c.show === 'hit') { this.chunk(c.x, c.y, 8, ['#FFFFFF', '#BFE6F5', '#FF5A86', '#E8B7C6'], 90, { w: 4, dx: 16, dy: 12 }); this.puff(c.x, c.y, 4, 9, 36); this.puff(c.nx, -2, 6, 12, 90, { flat: 1, life: 1.2 }); this.kick_(6); }
    else if (c.show === 'hit-again') { this.puff(c.x, c.y, 2, 7, 22); this.chunk(c.x, c.y, 3, ['#E8B7C6', '#FF5A86'], 50, { w: 3 }); }
    else if (c.show === 'spared') this.puff(c.x, c.y, 1, 6, 14);
  }
  events(list) {
    for (const e of list) {
      /* game: the destruction sounds are the game's (blast, crack, glass; thuds and rumble from its motion watch) */
      if (e.type === 'blast') { if (this.firstBlastT === null) this.firstBlastT = this.t; this.blasts.push({ x: e.x, y: e.y, t: 0, R: 46, i: e.index || 0 }); this.snd.blast(e.x, !e.order, e.tool === 'kick'); this.kick_(12); this.flash = e.order ? 0 : .075; this.puff(e.x, e.y, 9, 11, 74); this.puff(e.x, -2, 8, 11, 120, { flat: 1 }); this.chunk(e.x, e.y, 14, ['col', 'slab', 'wall', RED], 210); const p = this.packs.find(q => q.floor === e.floor && q.ci === e.ci); if (p) p.gone = true; for (const q of this.packs) q.wire = 0; }
      else if (e.type === 'shatter') { const c = Math.cos(e.angle), s = Math.sin(e.angle), X = e.x - s * 18, Y = e.y + c * 18; this.chunk(X, Y, 7, ['wall', 'wall2', 'glass2', 'wall'], 46, { w: 12, dx: e.w * .7, dy: 18 }); this.chunk(X, Y, 5, ['#FFFFFF', 'glass2'], 80, { w: 3, dx: e.w * .7, dy: 16, life: 1.1 }); this.puff(X, Y, 2, 8, 16); if (this.t - this.lastGlass > .06) { this.lastGlass = this.t; this.snd.glass(e.x); } }
      else if (e.type === 'landed') { const big = Math.min(1, e.points / 230 + .25); this.puff(e.x, -2, 5, 10 + 6 * big, 88, { flat: 1, life: 1.2 }); this.puff(e.x, -4, 3, 15, 40, { back: 1, life: 1.5 }); if (e.inZone) { this.snd.play('pluck', this.landN++); this.gaugePop = 1; } this.kick_(3.2 + 4 * big); }
      else if (e.type === 'impact') { const n = this.t; if (!this.lastThud || n - this.lastThud > .06) { this.lastThud = n; if (e.speed > .55) { this.kick_(8 * e.speed); this.buzz(Math.round(22 * e.speed)); } } }
      else if (e.type === 'split') { this.puff(e.x, e.y, 2, 7, 22); this.chunk(e.x, e.y, 3, ['slab', 'slabS'], 60, { w: 4 }); this.snd.crack(e.x, e.kind !== 'rubble'); }
      else if (e.type === 'neighbourHit') { this.hitNb = this.t; this.puff(e.x, -30, 6, 10, 40); this.buzz(40); }
      else if (e.type === 'done') this.finish(e.result);
      else if (e.type === 'burst') { this.blasts.push({ x: e.x, y: e.y, t: 0, R: 96, i: 3, d: .26 }); this.snd.blast(e.x, true, false); this.kick_(13); this.flash = .075; this.puff(e.x, e.y, 16, 24, 190); for (const k of [-110, 0, 110]) this.puff(k, -2, 7, 18, 150, { flat: 1, life: 1.2 }); this.chunk(e.x, e.y, 26, ['deck', 'side', RED, 'deck'], 330, { w: 7, dx: 180, dy: 60 }); this.buzz([60, 20, 120]); }
    }
  }
  sunOut() { this.down = true; this.tSun = this.t; this.flood = this.sun.r; this.snd.play('sun'); }
  finish(r) {
    this.res = r; this.mode = r.ok ? 'result' : 'held'; this.snd.roar(0); this.tResult = this.t; this.number0 = this.shown; this.starN = 0; this.snd.slow(false); this.finals[this.site] = this.sim;
    /* game: the result as the playtest log records it (the same fields as before), and the settling patter */
    if (this.o.done) this.o.done(this.sim);
    this.log('result', { stars: r.stars, zone: Math.round(r.zone * 1000) / 1000, standing: Math.round(r.standing * 1000) / 1000, cleared: r.ok, hit: r.neighborHit, spared: this.o.nb ? this.o.nb.spared() : 0, score: r.score, charges: r.charges, par: this.lv.par, simT: Math.round(r.simT * 100) / 100 });
    { const h = this.host(), lab = h && r.ok && r.stars ? h.nextLabel(this.site) : null; this.say({ label: lab || null }); }
    if (!r.ok) { this.snd.play('held'); this.say({ screen: 'held', face: 'again', head: 'STILL UP', sub: this.site === 0 ? 'Wrong column. Try the one that flashes.' : 'It needs a different cut. Your charges are still on it.', armed: true }); return; }
    if (!this.down) this.sunOut(); const first = r.stars > this.stars[this.site]; this.stars[this.site] = Math.max(this.stars[this.site], r.stars); this.best[this.site] = Math.max(this.best[this.site], r.score); this.keep_();
    const n = r.charges, w = 'Down in ' + r.simT.toFixed(1) + 's with ' + n + (n === 1 ? ' charge' : ' charges'), hit = r.neighborHit;
    this.say({ screen: 'result', face: r.stars ? (this.site < this.n - 1 ? 'next' : 'done') : 'again', armed: true, stars: r.stars, score: r.score, all: this.stars.slice(), head: hit ? 'OOPS, ' + (this.lv.neighbors.length === 1 ? this.lv.neighbors[0].name.toUpperCase() : 'NEIGHBOURS') : r.stars === 3 ? 'SUN’S OUT' : r.stars === 2 ? 'SO CLOSE' : r.stars === 1 ? 'IT’S DOWN' : 'MISSED IT', sub: hit ? 'It came down on the neighbours. One star at most.' : r.stars === 3 ? w + '.' : r.stars === 0 ? 'Only ' + Math.round(r.zone * 100) + '% in the zone. You need 60.' : w + (r.zone >= .9 ? '. Use fewer for three stars.' : '. Get 90% in the zone for three stars.') });
  }

  /* ---- time ---- */
  step(dt) {
    this.t += dt; const t = this.t; let sdt = dt;
    if (this.build) { const B = this.build; for (const b of this.title.bodies) { if (b.at === undefined) continue; const k = (t - B.t0 - b.at) / .19; if (k < 0) { b.off = -2000; continue; } if (k < 1) { b.off = -560 * (1 - k * k); continue; } if (!b.set) { b.set = true; B.left--; if (b.kind === 'letter') { this.snd.thud(b.position.x, .3, .6); this.kick_(3.4); const y = b.position.y + b.h / 2; this.puff(b.position.x - 22, y, 1, 7, 26, { life: .5 }); this.puff(b.position.x + 22, y, 1, 7, 26, { life: .5 }); } } const a = (k - 1) * .19; b.off = -7 * Math.abs(Math.sin(a * 22)) * Math.exp(-a * 15); }
      if (t - B.t0 > 1.3) { for (const b of this.title.bodies) { b.off = 0; b.at = undefined; } this.build = null; this.snd.play('doors'); this.say({ face: 'hold' }); } }
    if (this.mode === 'title' && this.title.state !== 'plan') {
      const slow = this.title.simT > .62 && this.title.simT < .92 && !this.calm ? .34 : 1; sdt = dt * slow; this.owed = (this.owed || 0) + sdt; let n = 0;
      while (this.owed >= 1 / 60 && n++ < 6) { for (const b of this.title.bodies) b.prev = { x: b.position.x, y: b.position.y, a: b.angle }; this.title.tick(); this.owed -= 1 / 60; } this.al = clamp(this.owed * 60);
      const ev = this.title.events.splice(0); for (const e of ev) if (e.type === 'blast') { this.snd.crack(e.x, true); this.kick_(5); this.blasts.push({ x: e.x, y: e.y, t: 0, R: 30, i: e.i }); this.puff(e.x, -3, 4, 10, 80, { flat: 1 }); this.chunk(e.x, e.y, 5, ['deck', 'side'], 130); this.packs[e.i].gone = true; this.buzz(18); } else if (e.type === 'impact') { if (!this.lastThud || t - this.lastThud > .07) { this.lastThud = t; this.snd.thud(e.x, e.speed, 1); this.kick_(6 * e.speed); this.puff(e.x, -2, 4, 11, 70, { flat: 1 }); } } else this.events([e]);
      for (const p of this.packs) p.wire = 0; if (this.title.burst && !this.down) this.sunOut(); if ((this.title.simT > 2.7 || this.skip && this.title.simT > 1.15) && !this.wipe) this.titleDone();
    }
    if (this.mode === 'fall' && this.clock) {
      /* game: real seconds since the first blast, kept here (the clock keeps its own count private) */
      const rate = this.clock.rate; sdt = dt * rate; if (this.slowOn && rate > .9 && this.firstBlastT !== null && this.t - this.firstBlastT > 1) { this.slowOn = false; this.snd.slow(false); }
      let f = this.clock.frame(dt); if (this.down && this.roar < .07 && this.mode === 'fall') { /* nothing left to watch: hurry the last settling along */ for (let i = 0; i < 3 && this.sim.state !== 'done'; i++) f = this.clock.frame(dt); } this.al = f.alpha;
      /* game: contacts with the bakery (damage, crash, alarm), then thuds, rumble and settling from the game's motion watch */
      if (this.o.nb) for (const c of this.o.nb.touches()) this.touchFx(c);
      if (this.o.feel && this.sim.state !== 'done') this.o.feel(this.sim);
      this.events(this.sim.drainEvents());
      { let e = 0; for (const b of this.sim.bodies) if (b.tower) e += b.speed * b.w * b.h; const v = clamp(e / this.total / 1.7) * (.35 + .65 * rate) + (this.slowOn && this.sim.fired ? .2 : 0); this.roar = (this.roar || 0) + (Math.min(1, v) - (this.roar || 0)) * .2; this.snd.roar(this.mode === 'fall' ? this.roar : 0); for (const [i, at] of [[0, .28], [1, 1.15]]) if (this.groans === i && this.sim.fired && t - this.tBlast > at) { this.groans++; this.snd.play('groan'); } }
      if (this.mode === 'fall') { let z = 0, up = 0; for (const b of this.sim.bodies) if (b.tower) { const a = b.w * b.h; if (b.landed && b.position.x > this.lv.zone[0] && b.position.x < this.lv.zone[1]) z += a; if (b.position.y < -72) up += a; } this.live = z / this.total; if (!this.down && up / this.total < .26 && this.sim.simT > .8) this.sunOut(); }
    }
    /* light */
    if (this.down) { const k = clamp((t - this.tSun) / 1.15); this.flood = k >= 1 ? 9999 : this.sun.r + io(k) * Math.hypot(this.W, this.H); this.lit = out3((t - this.tSun) / .8); }
    /* score on the sun */
    if (this.mode === 'fall' && this.down) { this.shown += ((this.live || 0) - this.shown) * (1 - Math.exp(-dt * 5)); this.gauge.fill = this.shown; }
    if (this.mode === 'result' && this.res) {
      const r = this.res, k = clamp((t - this.tResult) / .7); this.shown = lerp(this.number0, r.zone, out3(k)); this.gauge.fill = this.shown; this.cheer = r.stars ? Math.min(1, this.cheer + dt * 4) * (t - this.tResult > 3.2 ? Math.max(0, 1 - (t - this.tResult - 3.2)) : 1) : 0;
      for (let i = 0; i < 3; i++) { const at = this.tResult + .62 + i * .3; if (i === this.starN && t >= at && i < 3) { this.starN++; const ok = i < r.stars; this.gauge.stars[i] = ok ? 1 : -1; if (ok) { this.gauge.popT = this.gauge.popT || []; this.gauge.popT[i] = t; this.snd.play('star', i); this.kick_(5); this.buzz(26); } else this.snd.play('miss'); } if (this.gauge.popT && this.gauge.popT[i]) this.gauge.pop[i] = 1.15 * Math.exp(-(t - this.gauge.popT[i]) * 7) * Math.cos((t - this.gauge.popT[i]) * 18); }
      if (r.stars === 3 && t - this.tResult > 1.3) this.rays = Math.min(1, this.rays + dt * 2.2);
    }
    /* holding the button: spark up the cable, camera leans in, iris closes */
    const H = this.mode === 'title' ? HOLD_TITLE : HOLD;
    if (this.holding) { this.hold += dt / H; const gap = lerp(.24, .062, clamp(this.hold)); this.beepAt -= dt; if (this.beepAt <= 0) { this.beepAt = gap; this.snd.play('beep', clamp(this.hold)); this.beat = t; this.buzz(this.hold >= 1 ? 12 : 6); } if (this.hold >= 1) { if (!this.ui.full) { this.say({ full: true }); this.snd.play('full'); } this.hold = 1; this.shake = Math.max(this.shake, 1.5); } }
    else if (this.mode === 'plan' || this.mode === 'title' && this.title.state === 'plan') this.hold = Math.max(0, this.hold - dt * 3.4); else this.hold = 0;
    this.iris += ((this.hold > 0 ? this.hold : 0) - this.iris) * (1 - Math.exp(-dt * 16));
    const pr = this.btnDown ? 1 : 0; this.press += (pr - this.press) * (1 - Math.exp(-dt * (pr ? 34 : 18)));
    /* cables and packs */
    for (const p of this.packs) { if (p.gone) continue; const a = t - p.born; p.pop = a < .24 ? lerp(1.9, 1, back(a / .24)) : 1; if (a < 0) { p.wire = 0; p.hide = true; continue; } p.hide = false; if (this.mode === 'title' && this.title.state === 'plan' && p.wire < 1) p.wire = Math.min(1, p.wire + dt / .22); if (a > .12 && p.wire < 1 && (this.mode === 'plan')) { if (p.wire === 0) this.snd.play('wire'); p.wire = Math.min(1, p.wire + dt / .3); if (p.wire >= 1 && !this.doorsOpen) { this.doorsOpen = true; this.snd.play('doors'); this.kick_(2); this.buzz(20); this.say({ doors: true }); } } }
    if (this.mode === 'plan' && this.site === 0 && this.packs.length === 1 && this.packs[0].ci === 2 && this.packs[0].wire >= 1) this.ghost = Math.min(1, this.ghost + dt * 1.6);
    /* particles */
    for (const L of [this.dustF, this.dustB]) { for (const d of L) { d.t += sdt; const k = d.t / d.life; d.k = k < .22 ? out3(k / .22) : 1 - Math.pow((k - .22) / .78, 1.7); d.x += d.vx * sdt; d.y = Math.min(0, d.y + d.vy * sdt); const f = Math.exp(-sdt * 3.4); d.vx *= f; d.vy = d.vy * f - 5 * sdt; } for (let i = L.length - 1; i >= 0; i--) if (L[i].t >= L[i].life) L.splice(i, 1); }
    for (const b of this.bits) { b.t += sdt; if (b.rest) continue; b.vy += 500 * sdt; b.x += b.vx * sdt; b.y += b.vy * sdt; b.a += b.va * sdt; if (b.y > -b.h * .35) { b.y = -b.h * .35; if (Math.abs(b.vy) < 46) { b.rest = true; b.a = Math.round(b.a / Math.PI) * Math.PI; } else { b.vy *= -.28; b.vx *= .5; b.va *= .4; } } } this.bits = this.bits.filter(b => b.t < b.life);
    for (const b of this.blasts) b.t += sdt / (b.d || .5); this.blasts = this.blasts.filter(b => b.t < 1); for (const p of this.pops) p.t += dt / .8; this.pops = this.pops.filter(p => p.t < 1);
    if (this.o.nb) this.o.nb.update(dt); /* game: the bakery's jolt and lean */
    this.flash = Math.max(0, (this.flash || 0) - dt); this.shake *= Math.exp(-dt * 6.5); this.bumpV += (-this.bump * 520 - this.bumpV * 17) * dt; this.bump += this.bumpV * dt;
    /* camera */
    const { cam, sun } = this.targets(), kf = this.mode === 'fall' || this.mode === 'title' ? 7 : 5, k = 1 - Math.exp(-dt * kf); for (const q of ['x', 'y', 's', 'cx', 'cy']) this.cam[q] += (cam[q] - this.cam[q]) * k; for (const q of ['x', 'y', 'r']) this.sun[q] += (sun[q] - this.sun[q]) * (1 - Math.exp(-dt * 4));
    if (this.wipe) { const w = this.wipe; w.t += dt; if (!w.done && w.t > .62) { w.done = true; w.fn(); this.snap(); } if (w.t > 1.62) this.wipe = null; }
  }

  /* ---- draw ---- */
  frame() {
    const x = this.ctx, P = this.P, D = this.D, t = this.t; x.setTransform(D, 0, 0, D, 0, 0); if (this.mode === 'sites') return this.drawSites();
    const sh = this.calm ? 0 : this.shake, jx = sh * Math.sin(t * 61) * .8, jy = sh * Math.sin(t * 73 + 1), h = this.hold, cam = { ...this.cam }; cam.cx += jx; cam.cy += jy; cam.r = this.calm ? 0 : sh * .0011 * Math.sin(t * 47);
    if (h > 0 && !this.calm) { const z = 1 + (this.mode === 'title' ? .018 : .06) * h * h; cam.s *= z; cam.cx += Math.sin(t * 70) * h * h * 1.3; cam.cy += (1 - z) * 0; }
    const st = { W: this.W, H: this.H, world: this.world, site: this.site, level: this.lv && this.sim ? this.lv : { zone: null }, sim: this.sim, title: this.title, al: this.al === undefined ? 1 : this.al, lit: this.lit, flood: this.flood, seed: this.site || 0, cam, t, sun: { ...this.sun, r: this.sun.r * (1 + (h > 0 ? .05 * Math.exp(-(t - (this.beat || 0)) * 14) : 0)) }, gauge: this.gauge, rays: this.rays, spin: t * .05, pull: io(this.iris * .5 + this.iris * .5), breathe: Math.sin(t * .9), march: this.mode === 'plan' ? t * .7 % 1 : 0, packs: this.packs.filter(p => !p.hide).map(p => ({ ...p, size: (p.k || .62) * cam.s })), btn: { x: this.btn.x, y: this.btn.y, wx: 0 }, blink: h > 0 ? Math.sin(t * (14 + 40 * h)) > 0 : Math.sin(t * 7) > .1, spark: h, dustFront: this.dustF, dustBack: this.dustB, bits: this.bits, blasts: this.blasts, duck: this.mode === 'fall' && !this.down ? 1 : 0, cheer: this.cheer };
    if (this.sim && this.o.nb) st.damage = b => this.o.nb.damage(b); /* game: the bakery's damage */
    if (this.sim) { const s = this.sim; st.stress = s.state === 'plan' ? b => clamp(s.stress(b.floor, b.ci) + (h > 0 ? .12 * h * Math.sin(t * 50 + b.ci) : 0)) : null; st.heat = 1; if (!this.lv.neighbors.length) st.trees = [[this.lv.x0 - 66, 34, 44], [this.lv.zone[1] - 4, 44, 40], [this.lv.zone[1] + 26, 40, 50]]; else st.trees = [[this.lv.zone[1] - 30, 44, 42], [this.lv.zone[1] + 2, 42, 52], [-4, 40, 48]]; st.crewAt = this.mode === 'plan' ? 0 : (this.lv.neighbors.length ? 0 : this.lv.x0 - 62);
      if (this.mode === 'plan' && this.site === 0 && this.ghost > 0 && h === 0) { const l = this.lv; st.ghost = { k: out3(this.ghost), a: .8 + .2 * Math.sin(t * 5), dir: 1, px: l.x0 + l.bays * l.bay + 4.5, x0: l.x0 - 4.5, x1: l.x0 + l.bays * l.bay + 4.5, h: l.floors * 36 }; } }
    if ((this.mode === 'result' || this.mode === 'fall' && this.down) && this.res !== undefined) { const p = this.gaugePop = (this.gaugePop || 0) * .9, txt = Math.round(this.shown * 100) + '%', a = this.mode === 'result' ? t - this.tResult : 0, sq = this.mode === 'result' ? .34 * Math.exp(-Math.max(0, a - .6) * 9) * (a > .6 ? Math.cos((a - .6) * 22) : 0) : p * .1; st.number = { text: txt, h: Math.min(this.sun.r * .8, this.sun.r * 1.62 / (A.numWidth(txt, 100) / 100)), sx: 1 + sq, sy: 1 - sq, fill: A.WORLDS[this.world].sun.text }; }
    { const hc = HINT[this.site]; if (hc && this.mode === 'plan' && !this.packs.length && !this.drag) st.flashCol = { floor: hc[0], ci: hc[1], k: .5 + .5 * Math.sin(t * 6.6) }; }
    S.drawScene(P, st); const T = st.T;
    /* what to touch */
    if (this.mode === 'plan' && h < .02 && !this.wipe) {
      const hc = HINT[this.site]; if (hc && !this.packs.length && !this.drag && t - this.tSite > .5) { const b = colBody(this.sim, hc[0], hc[1]), q = T(b.position.x + 1, b.position.y, 0), s = cam.s, w = 4.5 * s + 4, hh = 14 * s + 4;
        P.line([q[0] - w, q[1] - hh, q[0] + w, q[1] - hh, q[0] + w, q[1] + hh, q[0] - w, q[1] + hh, q[0] - w, q[1] - hh], 3.6, CREAM);
        if (this.site !== 2) { const k = (t * 1.05) % 1; P.arc(q[0], q[1], 16 + 30 * out3(k), 0, 6.2832, 5 * (1 - k), CREAM); }
        else pull(P, q, 66 * io(clamp(((t * .62) % 1 - .14) / .46)), 0, clamp((1 - (t * .62) % 1) * 5)); }
      const fo = this.focus; if (fo) { const b = colBody(this.sim, fo.floor, fo.ci); if (b) { const q = T(b.position.x, b.position.y, 0), s = cam.s, e = 1 + .5 * Math.exp(-(t - fo.t) * 22), w = (4.5 * s + 5) * e, hh = (14 * s + 5) * e; P.line([q[0] - w, q[1] - hh, q[0] + w, q[1] - hh, q[0] + w, q[1] + hh, q[0] - w, q[1] + hh, q[0] - w, q[1] - hh], 4.5, '#FFFFFF'); if (this.drag && this.drag.aim !== null) { const d = this.drag, a = d.aim * Math.PI / 4, L = Math.min(92, Math.hypot(d.px - d.x, d.py - d.y)); pull(P, [q[0], q[1]], L, a, 1); A.charge(P, T, b.position.x, b.position.y, cam.s * .74, { kick: true, aim: d.aim, blink: true }); } } }
      if (this.nope && t - this.nope.t < .5) { const b = colBody(this.sim, this.nope.floor, this.nope.ci), q = T(b.position.x, b.position.y, 0), j = Math.sin((t - this.nope.t) * 60) * 4 * (1 - (t - this.nope.t) * 2), s = cam.s, w = 4.5 * s + 4, hh = 14 * s + 4; P.line([q[0] - w + j, q[1] - hh, q[0] + w + j, q[1] - hh, q[0] + w + j, q[1] + hh, q[0] - w + j, q[1] + hh, q[0] - w + j, q[1] - hh], 4, GOLD); }
    }
    for (const p of this.pops) { const q = T(p.x, p.y, 0), k = out3(p.t); P.poly([q[0] - 30, q[1] - 30 * k - 13, q[0] + 30, q[1] - 30 * k - 13, q[0] + 30, q[1] - 30 * k + 13, q[0] - 30, q[1] - 30 * k + 13], INK, p.t > .7 ? (1 - p.t) / .3 : 1); A.num(P, p.text, q[0], q[1] - 30 * k, 13, CREAM); }
    if (this.flash > 0 && !this.calm) { x.save(); x.globalCompositeOperation = 'difference'; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, this.W, this.H); x.restore(); }
    if (this.wipe) this.cloud(this.wipe);
  }
  cloud(w) { /* layered waves of the next site's sky: rise over one scene, settle to show the next */
    const P = this.P, W = this.W, H = this.H, t = w.t, up = t < .62, sky = A.WORLDS[w.world].shade.sky, cols = [A.WORLDS[w.world].shade.sun, sky[4], sky[3], sky[2], sky[1], sky[0]];
    cols.forEach((c, j) => { const lag = j * .05, k = up ? io((t - lag * .6) / .46) : 1 - io((t - .70 - (cols.length - 1 - j) * .06) / .62), y = lerp(H + 90, -110, k) + j * 4, n = 6, l = []; for (let i = -1; i <= n + 1; i++) { const X = W * (i + (j % 2) * .5) / n, r = W / n * (.62 + .22 * A.hash(i + 2, j, 4)); l.push([X, y + 10 * Math.sin(i * 2.3 + j + t * 4) + 20, r]); } P.circs(l, c); P.poly([0, y + 22, W, y + 22, W, H + 10, 0, H + 10], c); });
  }
  drawSites() { /* every site a band of sky, four to a screen; past four the list scrolls (main.ts sets scrollY) */
    const P = this.P, W = this.W, H = this.H, h = H / 4, y0 = this.scrollY || 0; if (!this.mini) this.mini = [];
    for (let i = 0; i < this.n; i++) { const y = h * i - y0; if (y >= H || y + h <= 0) continue; const m = this.mini[i] || (this.mini[i] = new E.Sim({ level: i })); bandOf(P, i, 0, y, W, h, { sim: this.finals[i] && this.stars[i] ? this.finals[i] : m, stars: this.stars[i], t: this.t, best: this.best[i] }); }
  }
  loop(now) { if (this.dead) return; this.raf = root.requestAnimationFrame(this.loop); if (root.document.hidden) { this.last = now; return; }
    /* game: the playtest's cards and panels pause the game; time does not run under them */
    if (this.o.paused && this.o.paused()) { this.last = now; return; }
    /* nothing is moving but the blink: save the battery */ const calmNow = !this.wipe && !this.build && !this.btnDown && !this.hold && !this.drag && this.t - (this.tTouch || 0) > 1.5 && (this.mode === 'title' && this.title.state === 'plan' || this.mode === 'plan' || this.mode === 'sites' || this.mode === 'held'); if (calmNow && now - this.last < 46) return; const dt = Math.min(.05, (now - (this.last || now)) / 1000); this.last = now; if (this.size()) this.snap(); this.step(dt); this.frame(); if (this.o.onFrame) this.o.onFrame(this); }
}
/* a fingertip dragging a gold band away from the column */
function pull(P, q, L, a, al) {
  if (al <= 0) return; const c = Math.cos(a), s = Math.sin(a), X = (u, v) => [q[0] + u * c - v * s, q[1] + u * s + v * c];
  if (L > 8) { const e = L + 21; P.poly([...X(0, -6), ...X(e, -6), ...X(e, -15), ...X(e + 20, 0), ...X(e, 15), ...X(e, 6), ...X(0, 6)], INK, al * .9); P.poly([...X(0, -3.4), ...X(e + 2.4, -3.4), ...X(e + 2.4, -9.4), ...X(e + 15.4, 0), ...X(e + 2.4, 9.4), ...X(e + 2.4, 3.4), ...X(0, 3.4)], GOLD, al); }
  const f = X(L, 0); P.circ(f[0], f[1], 17, INK, al * .9); P.circ(f[0], f[1], 14, CREAM, al); P.circ(f[0], f[1], 8, '#FFD9A8', al);
}
function bandOf(P, i, x, y, w, h, o) {
  const lv = E.LEVELS[i], done = o.stars > 0, G = y + h - 13, s = Math.min((h - 46) / (lv.floors * 36 + 10), .82), wide = done ? .62 : 1, cam = { x: done ? 225 : 168, y: 0, s: done ? w * .5 / 310 : s, cx: x + w * (done ? .70 : .74), cy: G, r: 0 };
  P.clipPolys([[x, y, x + w, y, x + w, y + h + .5, x, y + h + .5]], () => { S.drawScene(P, { W: x + w, H: y + h, world: worldOf(i), site: i, level: lv, sim: o.sim, al: 1, lit: done ? 1 : 0, flood: done ? 9999 : 0, seed: i, cam, sun: { x: x + w * (done ? .72 : .80), y: y + h * .44, r: h * .27 }, gauge: null, stress: null, packs: [], btn: { x: 0, y: 0, wx: 0 }, t: 0, trees: [] }); });
}
export { Game, bandOf, COPY };
