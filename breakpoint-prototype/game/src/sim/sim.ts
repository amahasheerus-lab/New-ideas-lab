/**
 * The BREAKPOINT simulation: one demolition site, its plan and its collapse.
 *
 * A line-by-line port of the game logic in index.html (the reference
 * prototype, left untouched). Line references such as (L285) point there.
 * What changed, and why, is listed in DECISIONS.md:
 *
 *  - No DOM, audio, vibration, particles, screen shake or flash. The simulation
 *    reports what happened as events; presentation reacts to them.
 *  - Time is simulated, not read from a clock. Each call to tick() advances the
 *    world by one fixed tick (two physics steps). A caller decides how many ticks
 *    to run per drawn frame (see clock.ts), so frame rate cannot change outcomes.
 *  - Random numbers come from a seeded generator. Only physics noise (blast
 *    fragments, split pieces) draws from it; visual randomness never does.
 *  - Trigonometry and distances use deterministic maths (detmath.ts) by default.
 *
 * Passing `math: nativeMath`, a shared generator and `cosmeticDraws` reproduces
 * the prototype bit for bit; src/compat uses that to prove this port is faithful.
 */
import {Matter, setPhysicsMath} from './physics.ts';
import {aimVectors, detMath, type MathLike} from './detmath.ts';
import {Mulberry32, type Rng} from './rng.ts';
import {COST, CW, FH, LEVELS, ST, DEFAULT_TOOLS, type LevelDef, type Tool} from './levels.ts';
import {prototypeScore, scoreRound, type ScoreParts} from './scoring.ts';

const {Engine, Bodies, Body, Composite, Events} = Matter;

/** One physics step, in milliseconds of simulated time (L520). */
export const STEP_MS = 1000 / 120;
/** Physics steps per tick (L520). */
export const SUBSTEPS = 2;
/** Simulated seconds per tick: the prototype's frame at 60 fps. */
export const TICK = 1 / 60;
/** Seconds between charges, in placement order (L522). Still the default timing. */
export const FIRE_INTERVAL = 0.25;
/**
 * Charge timing is set in steps of this many simulated seconds (item 7). A power
 * of two, so every step is exact in binary and step 2i is exactly i * FIRE_INTERVAL.
 */
export const TIME_STEP = 0.125;
/** Latest firing time a player can set, in steps (2 s). */
export const MAX_TIME_STEPS = 16;
/** Kicker aims: compass directions, index k at k * 45 degrees clockwise from east on screen. */
export const AIMS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;
export type AimName = (typeof AIMS)[number];
/** Tap radius for picking a column, in world units (L257). */
export const PICK_RADIUS = 18;

/**
 * When a piece of the building touching a neighbour counts as a hit. A piece
 * larger than `bigArea` square units counts above `bigSpeed`, a smaller one
 * above `smallSpeed` (null: never), in world units per millisecond.
 */
export interface HitRule {
  bigArea: number;
  bigSpeed: number;
  smallSpeed: number | null;
}
/** The prototype's rule (L311). */
export const PROTOTYPE_HIT_RULE: HitRule = {bigArea: 60, bigSpeed: 0.08, smallSpeed: 0.35};

export type BodyKind = 'ground' | 'col' | 'slab' | 'rubble' | 'neighbor';
export type SimState = 'plan' | 'blast' | 'settle' | 'done';

export interface GameProps {
  kind: BodyKind;
  /** Width and height in world units. */
  w: number;
  h: number;
  /** Part of the building being demolished (counts for score and zone). */
  tower: boolean;
  /** Where the body was created. */
  home: {x: number; y: number};
  floor?: number;
  /** Column index within its floor. */
  ci?: number;
  /** Height of the glass facade hanging below a slab; 0 once shattered. */
  facade?: number;
  /** Neighbour's name. */
  nname?: string;
  /** Simulated time at which this piece was split off. */
  splitT?: number;
  toSplit?: boolean;
  landed?: boolean;
}
export type GameBody = Matter.Body & GameProps;

export interface Charge {
  body: GameBody;
  tool: Tool;
  /** Firing time in TIME_STEP steps; null fires at its place in the order, FIRE_INTERVAL apart (the default). */
  at: number | null;
  /** Kicker push direction, an index into AIMS; null pushes the site's automatic way (the default). */
  aim: number | null;
  done?: boolean;
  firedAt?: number;
}

export interface ColumnInfo {
  floor: number;
  ci: number;
  x: number;
  y: number;
}

export type TapOutcome = 'placed' | 'removed' | 'no-budget' | 'no-column' | 'not-planning' | 'reinforced' | 'no-tool';

export interface SimResult {
  stars: number;
  zone: number;
  standing: number;
  ok: boolean;
  neighborHit: boolean;
  score: number;
  /** The score's three parts; they add up to `score`. */
  parts: ScoreParts;
  left: number;
  liveScore: number;
  simT: number;
  charges: number;
  bodies: number;
}

export interface FireRecord {
  simT: number;
  i: number;
  tool: Tool;
  floor: number;
  ci: number;
}

export interface HitRecord {
  simT: number;
  nb: string;
  kind: BodyKind;
  area: number;
  w: number;
  h: number;
  ms: number;
}

export type SimEvent =
  /** `index` is the charge's place in the plan; `order` counts the blasts before this one (0 for the first to fire). */
  | {type: 'blast'; simT: number; index: number; order: number; total: number; tool: Tool; aim: number | null; floor: number; ci: number; x: number; y: number}
  | {type: 'split'; simT: number; kind: BodyKind; x: number; y: number}
  | {type: 'shatter'; simT: number; x: number; y: number; angle: number; w: number; h: number; facade: number}
  | {type: 'neighbourHit'; simT: number; name: string; x: number; y: number}
  | {type: 'impact'; simT: number; speed: number}
  | {type: 'landed'; simT: number; x: number; y: number; points: number; inZone: boolean}
  | {type: 'done'; simT: number; result: SimResult};

/**
 * Called wherever the prototype drew random numbers for looks only (window
 * lights, dust, sparks, chips, pop-ups). The game leaves this unset. The
 * prototype-replay harness sets it to draw from the shared generator, which is
 * the only way to reproduce the prototype's runs exactly.
 */
export interface CosmeticDraws {
  /** block(): 12 draws for lit windows (L199). */
  bodyCreated(): void;
  /** fire(): 26 dust puffs x 4 draws, then 14 sparks x 3 (L294-295). */
  blast(): void;
  /** split(): 8 dust puffs x 4 draws, then 5 chips x 3 (L337-338). */
  split(): void;
  /** shatter(): 14 glass chips x 6 draws (L343-346). */
  shatter(): void;
  /** Landed piece pop-up: one draw when it lands in the zone (L533). */
  landed(inZone: boolean): void;
}

export interface SimOptions {
  /** Site index into LEVELS, or a site definition. */
  level: number | LevelDef;
  /** Seed for physics noise. Defaults to the site's own seed. */
  noiseSeed?: number;
  /** Supply a generator instead of a seed (the replay harness shares one). */
  rng?: Rng;
  /** Defaults to deterministic maths. */
  math?: MathLike;
  cosmeticDraws?: CosmeticDraws;
  /** 'prototype' scores with the prototype's formula (compatibility mode only). */
  scoring?: 'prototype';
  /** The neighbour-hit rule; defaults to HIT_RULE. */
  hitRule?: HitRule;
}

/**
 * The game's neighbour-hit rule (item 8): a piece larger than dust that strikes
 * a neighbour faster than 0.2 units per ms, about the speed of a one-floor fall
 * (gravity scale 0.0005, 36 units). Dust never counts. The prototype's rule
 * counted large pieces touching at 0.08 and dust at 0.35 (council finding 4).
 */
export const HIT_RULE: HitRule = {bigArea: 60, bigSpeed: 0.2, smallSpeed: null};

export class Sim {
  readonly level: LevelDef;
  readonly levelIndex: number;
  readonly engine: Matter.Engine;
  readonly math: MathLike;
  readonly charges: Charge[] = [];
  readonly events: SimEvent[] = [];
  readonly fireLog: FireRecord[] = [];

  state: SimState = 'plan';
  spent = 0;
  /** Simulated seconds since detonation. */
  simT = 0;
  ticks = 0;
  fired = 0;
  liveScore = 0;
  private readonly legacyScoring: boolean;
  private readonly hitRule: HitRule;
  neighborHit = false;
  hit: HitRecord | null = null;
  result: SimResult | null = null;

  /** The aim a Kicker uses when none is set: toward the zone's side, east when the zone is centred (L283, L292). */
  readonly autoAim: number;
  private readonly aimVec = aimVectors(AIMS.length);
  private readonly rng: Rng;
  private readonly draws: CosmeticDraws | null;
  private settleT = 0;
  /** timeScale of the tick in progress; 1 except in prototype replay. */
  private ts = 1;
  private impactMax = 0;

  constructor(opts: SimOptions) {
    if (typeof opts.level === 'number') {
      this.levelIndex = opts.level;
      this.level = LEVELS[opts.level];
      if (!this.level) throw new Error(`no site ${opts.level}`);
    } else {
      this.levelIndex = -1;
      this.level = opts.level;
    }
    this.math = opts.math ?? detMath;
    this.rng = opts.rng ?? new Mulberry32(opts.noiseSeed ?? this.level.seed);
    this.draws = opts.cosmeticDraws ?? null;
    this.legacyScoring = opts.scoring === 'prototype';
    this.hitRule = opts.hitRule ?? HIT_RULE;
    setPhysicsMath(this.math);
    this.autoAim = (Math.sign((this.level.zone[0] + this.level.zone[1]) / 2 - (this.level.x0 + (this.level.bays * this.level.bay) / 2)) || 1) > 0 ? 0 : 4;

    // load() (L204-226)
    const L = this.level;
    const engine = Engine.create({positionIterations: 20, velocityIterations: 14});
    engine.gravity.scale = 0.0005;
    this.engine = engine;
    const ground = Bodies.rectangle(200, 30, 1400, 60, {isStatic: true, friction: 1}) as GameBody;
    Object.assign(ground, {kind: 'ground', w: 1400, h: 60, tower: false, home: {x: 200, y: 30}});
    Composite.add(engine.world, ground);
    for (let f = 0; f < L.floors; f++) {
      const yb = -f * FH;
      for (let c = 0; c <= L.bays; c++) {
        const col = this.block(L.x0 + c * L.bay, yb - (FH - ST) / 2, CW, FH - ST, 'col', {density: 0.003});
        col.floor = f;
        col.ci = c;
      }
      for (let c = 0; c < L.bays; c++) {
        const a = L.x0 + c * L.bay - (c === 0 ? CW / 2 : 0);
        const b = L.x0 + (c + 1) * L.bay + (c === L.bays - 1 ? CW / 2 : 0);
        const s = this.block((a + b) / 2, yb - FH + ST / 2, b - a, ST, 'slab', {density: 0.004});
        s.facade = FH - ST;
        s.floor = f;
      }
    }
    for (const n of L.neighbors) {
      const b = this.block(n.x + n.w / 2, -n.h / 2, n.w, n.h, 'neighbor', {density: 0.002});
      b.nname = n.name;
    }
    Events.on(engine, 'collisionStart', (ev) => this.onHit(ev));
  }

  /** All bodies, in the world's order. Read-only for callers. */
  get bodies(): readonly GameBody[] {
    return this.engine.world.bodies as GameBody[];
  }

  get budgetLeft(): number {
    return this.level.budget - this.spent;
  }

  // ---------- building ----------

  private block(x: number, y: number, w: number, h: number, kind: BodyKind, o: Matter.IBodyDefinition = {}): GameBody {
    // L196-202
    const b = Bodies.rectangle(x, y, w, h, Object.assign({friction: 0.9, frictionStatic: 1.6, restitution: 0.02, slop: 0.02, density: 0.003}, o)) as GameBody;
    b.w = w;
    b.h = h;
    b.kind = kind;
    b.tower = kind !== 'neighbor' && kind !== 'ground';
    b.home = {x, y};
    this.draws?.bodyCreated();
    Composite.add(this.engine.world, b);
    return b;
  }

  // ---------- planning ----------

  columns(): ColumnInfo[] {
    return this.bodies.filter((b) => b.kind === 'col').map((b) => ({floor: b.floor!, ci: b.ci!, x: b.position.x, y: b.position.y}));
  }

  private columnBody(floor: number, ci: number): GameBody | undefined {
    return this.bodies.find((b) => b.kind === 'col' && b.floor === floor && b.ci === ci);
  }

  /** Nearest column within the tap radius of a world point (L257-259). */
  pickColumn(x: number, y: number): ColumnInfo | null {
    let best: GameBody | null = null;
    let bd = PICK_RADIUS;
    for (const c of this.bodies) {
      if (c.kind !== 'col') continue;
      const d = this.math.hypot(c.position.x - x, c.position.y - y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best ? {floor: best.floor!, ci: best.ci!, x: best.position.x, y: best.position.y} : null;
  }

  /** A tap on a column: removes its charge if it has one, otherwise places one with `tool` (L260-265). */
  toggle(floor: number, ci: number, tool: Tool): TapOutcome {
    if (this.state !== 'plan') return 'not-planning';
    const body = this.columnBody(floor, ci);
    if (!body) return 'no-column';
    const at = this.charges.findIndex((c) => c.body === body);
    if (at >= 0) {
      this.spent -= COST[this.charges[at].tool];
      this.charges.splice(at, 1);
      return 'removed';
    }
    if (this.isReinforced(floor, ci)) return 'reinforced';
    if (!(this.level.tools ?? DEFAULT_TOOLS).includes(tool)) return 'no-tool';
    if (this.level.budget - this.spent < COST[tool]) return 'no-budget';
    this.charges.push({body, tool, at: null, aim: null});
    this.spent += COST[tool];
    return 'placed';
  }

  /** Whether a column is reinforced (item 8): it cannot be rigged. */
  isReinforced(floor: number, ci: number): boolean {
    return !!this.level.reinforced?.some(([f, c]) => f === floor && c === ci);
  }

  /** Index in the plan of the charge on a column, or -1. */
  chargeIndex(floor: number, ci: number): number {
    return this.charges.findIndex((c) => c.body.floor === floor && c.body.ci === ci);
  }

  /** Firing time of charge i, in TIME_STEP steps: its own, or its place in the order. */
  fireStep(i: number): number {
    const at = this.charges[i].at;
    return at === null ? i * (FIRE_INTERVAL / TIME_STEP) : at;
  }

  /** Firing time of charge i in simulated seconds after detonation. Unset, it is i * FIRE_INTERVAL, exactly as before item 7. */
  fireTime(i: number): number {
    const at = this.charges[i].at;
    return at === null ? i * FIRE_INTERVAL : at * TIME_STEP;
  }

  /** The direction (index into AIMS) the Kicker at plan index i pushes. */
  aimOf(i: number): number {
    return this.charges[i].aim ?? this.autoAim;
  }

  /** Plan indices in firing order: by firing time, then by place in the plan (charges due on the same tick fire in plan order). */
  firingOrder(): number[] {
    return this.charges.map((_, i) => i).sort((a, b) => this.fireTime(a) - this.fireTime(b) || a - b);
  }

  /**
   * Sets when the charge on a column fires, in TIME_STEP steps from 0 to
   * MAX_TIME_STEPS; null returns it to its place in the order. False if there
   * is no charge there, the value is out of range or the round has started.
   */
  setTiming(floor: number, ci: number, steps: number | null): boolean {
    const i = this.chargeIndex(floor, ci);
    if (this.state !== 'plan' || i < 0) return false;
    if (steps !== null && !(Number.isInteger(steps) && steps >= 0 && steps <= MAX_TIME_STEPS)) return false;
    this.charges[i].at = steps;
    return true;
  }

  /** Sets the direction the Kicker on a column pushes (index into AIMS); null returns it to the automatic direction. Charges cannot be aimed. */
  setAim(floor: number, ci: number, aim: number | null): boolean {
    const i = this.chargeIndex(floor, ci);
    if (this.state !== 'plan' || i < 0 || this.charges[i].tool !== 'kick') return false;
    if (aim !== null && !(Number.isInteger(aim) && aim >= 0 && aim < AIMS.length)) return false;
    this.charges[i].aim = aim;
    return true;
  }

  /** Removes the most recent charge (L554). */
  undo(): boolean {
    if (this.state !== 'plan' || !this.charges.length) return false;
    this.spent -= COST[this.charges.pop()!.tool];
    return true;
  }

  /** The stress view's value for a column, 0..1 (L237-241). */
  stress(floor: number, ci: number): number {
    let v = (this.level.floors - floor) / this.level.floors;
    for (const c of this.charges) if (c.body.floor === floor && Math.abs(c.body.ci! - ci) === 1) v += 0.35;
    return Math.min(1, v);
  }

  /** Starts the collapse (L276-279). Needs at least one charge. */
  detonate(): boolean {
    if (this.state !== 'plan' || !this.charges.length) return false;
    this.state = 'blast';
    this.simT = 0;
    return true;
  }

  // ---------- collapse ----------

  /**
   * Advances one tick: two physics steps, then charges, splits, landings and
   * the end check (L515-541). The game always calls tick() with no arguments.
   * The prototype-replay harness passes the prototype's frame time and slow-motion
   * time scale, which is how the prototype let frame rate change the physics.
   */
  tick(dt: number = TICK, ts: number = 1): void {
    if (this.state !== 'blast' && this.state !== 'settle') return;
    setPhysicsMath(this.math);
    const engine = this.engine;
    this.ts = ts;
    this.impactMax = 0;
    engine.timing.timeScale = ts;
    for (let s = 0; s < SUBSTEPS; s++) Engine.update(engine, STEP_MS);
    this.ticks++;
    this.simT += dt * ts;
    // In plan order, so charges due on the same tick fire in the order they were placed.
    this.charges.forEach((c, i) => {
      if (!c.done && this.simT >= this.fireTime(i)) {
        c.done = true;
        this.fire(c, i);
      }
    });
    if (this.fired === this.charges.length) this.state = 'settle';
    const L = this.level;
    for (const b of this.bodies.slice()) {
      if (b.toSplit) {
        b.toSplit = false;
        this.split(b);
      } else if (b.kind === 'slab' && b.facade && (Math.abs(b.angle) > 0.1 || this.math.hypot(b.position.x - b.home.x, b.position.y - b.home.y) > 10)) {
        this.shatter(b);
      }
    }
    for (const b of this.bodies) {
      if (!b.tower || b.landed || b.w * b.h < 100 || b.position.y < -16 || this.math.hypot(b.position.x - b.home.x, b.position.y - b.home.y) < 20) continue;
      b.landed = true;
      const inz = b.position.x > L.zone[0] && b.position.x < L.zone[1];
      const pts = Math.round(b.w * b.h * (inz ? 0.6 : 0.1));
      this.liveScore += pts;
      this.draws?.landed(inz);
      this.events.push({type: 'landed', simT: this.simT, x: b.position.x, y: b.position.y, points: pts, inZone: inz});
    }
    if (this.impactMax > 0) this.events.push({type: 'impact', simT: this.simT, speed: Math.min(1, this.impactMax)});
    if (this.state === 'settle') {
      const moving = this.bodies.some((b) => !b.isStatic && b.w * b.h > 60 && b.speed / (STEP_MS * ts) > 0.06);
      this.settleT = moving ? 0 : this.settleT + dt;
      if ((this.settleT > 0.6 && this.simT > 1.5) || this.simT > 8) this.finish();
    }
  }

  /** Runs ticks until the round ends; returns the result. */
  runToEnd(maxTicks = 100_000): SimResult {
    if (this.state === 'plan' && !this.detonate()) throw new Error('nothing to detonate: place a charge first');
    while (this.state !== 'done') {
      if (this.ticks >= maxTicks) throw new Error('simulation did not finish');
      this.tick();
    }
    return this.result!;
  }

  private fire(c: Charge, i: number): void {
    // L280-303
    const L = this.level;
    const rnd = () => this.rng.next();
    const b = c.body, p = {x: b.position.x, y: b.position.y};
    Composite.remove(this.engine.world, b);
    if (c.tool === 'cut') {
      // Item 8: a Cutter removes the column and nothing else: no fragments, no push, no random draw.
      this.fired++;
      c.firedAt = this.simT;
      this.fireLog.push({simT: this.simT, i, tool: c.tool, floor: b.floor!, ci: b.ci!});
      this.events.push({type: 'blast', simT: this.simT, index: i, order: this.fired - 1, total: this.charges.length, tool: c.tool, aim: null, floor: b.floor!, ci: b.ci!, x: p.x, y: p.y});
      return;
    }
    const dir = Math.sign(((L.zone[0] + L.zone[1]) / 2) - (L.x0 + L.bays * L.bay / 2)) || 0;
    for (let k = 0; k < 4; k++) {
      const s = 4 + rnd() * 4, f = this.block(p.x + (rnd() - 0.5) * 6, p.y + (rnd() - 0.5) * 16, s, s, 'rubble', {density: 0.002});
      Body.setVelocity(f, {x: dir * rnd() * 2.5 + (rnd() - 0.5) * 1.6, y: -1 - rnd() * 2.5});
    }
    for (const o of this.bodies) {
      if (o.isStatic) continue;
      const dx = o.position.x - p.x, dy = o.position.y - p.y, d = this.math.hypot(dx, dy);
      if (d < 46 && d > 0.1) {
        const k = (1 - d / 46) * 1.4;
        Body.setVelocity(o, {x: o.velocity.x + dx / d * k, y: o.velocity.y + dy / d * k});
      }
      if (c.tool === 'kick' && d < 90 && o.tower) {
        // The Kicker's push (L292), now in the direction set for it. Unaimed, it is
        // the automatic one, (dir || 1) east or west, and gives the same bits as L292:
        // (+-1 * 1.6) * m equals +-1 * (1.6 * m), and a zero vertical part is skipped.
        const a = this.aimVec[this.aimOf(i)], k = 1.6 * (1 - d / 90);
        Body.setVelocity(o, {x: o.velocity.x + a.x * k, y: a.y === 0 ? o.velocity.y : o.velocity.y + a.y * k});
      }
    }
    this.draws?.blast();
    this.fired++;
    this.liveScore += 250;
    c.firedAt = this.simT;
    this.fireLog.push({simT: this.simT, i, tool: c.tool, floor: b.floor!, ci: b.ci!});
    this.events.push({type: 'blast', simT: this.simT, index: i, order: this.fired - 1, total: this.charges.length, tool: c.tool, aim: c.tool === 'kick' ? this.aimOf(i) : null, floor: b.floor!, ci: b.ci!, x: p.x, y: p.y});
  }

  private onHit(ev: Matter.IEventCollision<Matter.Engine>): void {
    // L305-322
    for (const pr of ev.pairs) {
      const a = pr.bodyA as GameBody, b = pr.bodyB as GameBody;
      const rel = this.math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      const ms = rel / (STEP_MS * this.engine.timing.timeScale);
      const nb = a.kind === 'neighbor' ? a : b.kind === 'neighbor' ? b : null, other = nb === a ? b : a;
      const hr = this.hitRule;
      if (nb && other.tower && !this.neighborHit && (other.w * other.h > hr.bigArea ? ms > hr.bigSpeed : hr.smallSpeed !== null && ms > hr.smallSpeed)) {
        this.neighborHit = true;
        this.hit = {simT: this.simT, nb: nb.nname!, kind: other.kind, area: Math.round(other.w * other.h), w: other.w, h: other.h, ms: +ms.toFixed(3)};
        this.events.push({type: 'neighbourHit', simT: this.simT, name: nb.nname!, x: nb.position.x, y: nb.position.y});
      }
      for (const x of [a, b]) {
        if (!x.tower || x.isStatic) continue;
        if (ms > 0.3 && x.w * x.h > 150 && Math.max(x.w, x.h) > 16 && (!x.splitT || this.simT - x.splitT > 0.25)) x.toSplit = true;
      }
      if (ms > 0.18 && ms > this.impactMax) this.impactMax = ms;
    }
  }

  private split(b: GameBody): void {
    // L324-339
    if (this.engine.world.bodies.length > 240) return;
    const rnd = () => this.rng.next();
    const along = b.w >= b.h, w2 = along ? b.w / 2 : b.w, h2 = along ? b.h : b.h / 2;
    const c = this.math.cos(b.angle), s = this.math.sin(b.angle);
    const off = along ? {x: c * b.w / 4, y: s * b.w / 4} : {x: -s * b.h / 4, y: c * b.h / 4};
    for (const k of [-1, 1]) {
      const n = this.block(b.position.x + off.x * k, b.position.y + off.y * k, w2, h2, b.kind, {density: b.density});
      Body.setAngle(n, b.angle);
      Body.setVelocity(n, {x: b.velocity.x + k * (0.3 + rnd() * 0.5), y: b.velocity.y - rnd() * 0.4});
      Body.setAngularVelocity(n, b.angularVelocity + (rnd() - 0.5) * 0.06);
      n.splitT = this.simT;
      n.landed = b.landed;
    }
    Composite.remove(this.engine.world, b);
    this.draws?.split();
    this.events.push({type: 'split', simT: this.simT, kind: b.kind, x: b.position.x, y: b.position.y});
  }

  private shatter(b: GameBody): void {
    // L341-348: the glass chips are visual; the simulation only records that the facade is gone.
    this.draws?.shatter();
    this.events.push({type: 'shatter', simT: this.simT, x: b.position.x, y: b.position.y, angle: b.angle, w: b.w, h: b.h, facade: b.facade!});
    b.facade = 0;
  }

  private finish(): void {
    // L382-396
    const L = this.level;
    this.state = 'done';
    let inA = 0, upA = 0, all = 0;
    for (const b of this.bodies) {
      if (!b.tower) continue;
      const a = b.w * b.h;
      all += a;
      if (b.position.x > L.zone[0] && b.position.x < L.zone[1]) inA += a;
      if (b.position.y < -2 * FH) upA += a;
    }
    const zone = all ? inA / all : 0, standing = upA / Math.max(all, 1);
    const left = L.budget - this.spent;
    const end = {zone, standing, neighborHit: this.neighborHit, charges: this.charges.length, par: L.par};
    const {ok, stars, score, parts} = scoreRound(end);
    this.result = {stars, zone, standing, ok, neighborHit: this.neighborHit, score: this.legacyScoring ? prototypeScore({...end, left, liveScore: this.liveScore}) : score, parts, left, liveScore: this.liveScore, simT: this.simT, charges: this.charges.length, bodies: this.engine.world.bodies.length};
    this.events.push({type: 'done', simT: this.simT, result: this.result});
  }

  /** Takes and clears the events since the last call. */
  drainEvents(): SimEvent[] {
    return this.events.splice(0, this.events.length);
  }

  /**
   * A 32-bit FNV-1a hash of every body's kind, position, angle and velocity bits,
   * in world order. Equal hashes mean the same world to the last bit.
   */
  stateHash(): string {
    const f = new Float64Array(1), u = new Uint32Array(f.buffer);
    let h = 0x811c9dc5;
    const mix = (n: number) => {
      h = Math.imul(h ^ n, 0x01000193) >>> 0;
    };
    const mixF = (x: number) => {
      f[0] = x;
      mix(u[0]);
      mix(u[1]);
    };
    for (const b of this.bodies as (GameBody & {positionPrev: {x: number; y: number}; anglePrev: number})[]) {
      mix(b.kind.charCodeAt(0));
      mixF(b.position.x);
      mixF(b.position.y);
      mixF(b.angle);
      mixF(b.positionPrev.x);
      mixF(b.positionPrev.y);
      mixF(b.anglePrev);
    }
    mixF(this.simT);
    return h.toString(16).padStart(8, '0');
  }
}
