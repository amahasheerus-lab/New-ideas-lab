/**
 * Canvas renderer, ported from index.html (L186-194, L236-243, L412-508).
 * It only reads the simulation: bodies, charges and the stress view. The look is
 * the prototype's. One addition: between two simulation ticks it draws bodies
 * part-way from their previous pose to their current one, because playback runs
 * fewer ticks than frames in slow motion (the prototype stepped physics every frame).
 *
 * Every colour and material comes from a look (./looks). The default look,
 * blueprint, has no painters, so it is drawn by exactly the code below; other
 * looks swap colours and may replace the drawing of a part with their own painter.
 */
import type {GameBody, Sim} from '../sim/sim.ts';
import type {Rng} from '../sim/rng.ts';
import {CW, FH} from '../sim/levels.ts';
import type {Effects} from './effects.ts';
import type {NeighbourDamage} from './collateral.ts';
import {applyNeighbourPose, DAMAGE_COLOURS, drawNeighbourDamage} from './damage-draw.ts';
import {blueprint} from './looks/blueprint.ts';
import type {Kit, Look, Pose} from './looks/types.ts';
import type {Scene3D} from './lit3d-gl.ts';

import {OX, OY} from './looks/geom.ts';
/** "#rrggbb" to "r,g,b". */
const rgbOf = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.substr(k, 2), 16)).join(',');

interface Snapshot {
  x: number;
  y: number;
  angle: number;
  v: number[];
}

export interface FrameInfo {
  dt: number;
  /** How far playback is from the previous tick to the current one, 0..1. */
  alpha: number;
  /** Draw between ticks (only while the collapse is running). */
  interpolate: boolean;
  stressOn: boolean;
  /** The game is paused: draw the frame as it is, with no shake. */
  paused?: boolean;
  /** Height of the results sheet when it is showing, else null (L448). */
  sheetHeight: number | null;
  /** The column a finger would pick on release, highlighted (world position of its centre). */
  target?: {x: number; y: number; mode: 'add' | 'edit' | 'nobudget'} | null;
  /** The charge open in the editor (item 7), ringed. */
  selected?: {floor: number; ci: number} | null;
}

export class Renderer {
  W = 0;
  H = 0;
  DPR = 1;
  sc = 1;
  GY = 0;
  camY = 0;
  /** The shake offset of the last drawn frame, in screen px. */
  private shX = 0;
  private shY = 0;
  /** The camera punch of the last drawn frame: zoom factor about a screen point. */
  private zoom = 1;
  private zcx = 0;
  private zcy = 0;
  /** Soft round sprites for the ground dust cloud, one per dust colour (drawn once, then stamped). */
  private puffs: HTMLCanvasElement[] = [];
  /** The ground dust cloud is drawn at a quarter of the screen's resolution into this band, then scaled up once: soft dust needs no detail, and it saves most of the fill. */
  private cloudCv: HTMLCanvasElement | null = null;
  private cloudCtx: CanvasRenderingContext2D | null = null;
  /** Chunk colours seen this frame, for drawing every opaque chunk of a colour in one fill. */
  private readonly chunkPaths = new Map<string, Path2D>();
  private readonly ctx: CanvasRenderingContext2D;
  private grid: HTMLCanvasElement | null = null;
  private readonly lit = new WeakMap<object, boolean[]>();
  private prev = new Map<number, Snapshot>();
  private readonly pose: Pose = {x: 0, y: 0, angle: 0, v: []};
  private sim: Sim | null = null;
  /** A neighbour's damage this round (collateral.ts), drawn over it; set by the app. */
  damage: ((b: GameBody) => NeighbourDamage | undefined) | null = null;
  /** The look being drawn. */
  look: Look = blueprint;
  /** Which puff sprite goes with each dust colour (the look's fx.dust). */
  private dustIndex = new Map<string, number>();
  /** The look's static backdrop (sky, scenery), drawn at resize; null for looks without one. */
  private backdrop: HTMLCanvasElement | null = null;
  /** The WebGL scene under the canvas, for looks drawn in 3D (lit3d); loaded on demand, null otherwise. */
  private scene3d: Scene3D | null = null;
  /** The tilt-shift bands over the canvas, for looks that have them. */
  private tilt: HTMLElement[] = [];

  private readonly cv: HTMLCanvasElement;
  private readonly app: HTMLElement;
  private readonly rng: Rng;
  private readonly effects: Effects;

  constructor(cv: HTMLCanvasElement, app: HTMLElement, rng: Rng, effects: Effects) {
    this.cv = cv;
    this.app = app;
    this.rng = rng;
    this.effects = effects;
    this.ctx = cv.getContext('2d')!;
  }

  /** Changes the look: colours, effects palette, dust sprites and backdrop. Nothing about the round changes. */
  setLook(look: Look): void {
    this.look = look;
    this.effects.pal = look.fx;
    for (const e of this.tilt) e.remove();
    this.tilt = [];
    this.scene3d?.dispose();
    this.scene3d = null;
    // (never in the playtest build, which always draws blueprint)
    if (look.paint?.scene3d && !__BP_PLAYTEST__)
      void import('./lit3d-gl.ts').then((m) => {
        if (this.look !== look || this.scene3d) return;
        const s = new m.Scene3D(this.cv);
        // No WebGL: the look stays flat (drawn by the 2D painters in its colours).
        if (!s.ok) return s.dispose();
        this.scene3d = s;
        this.resize();
      });
    if (look.paint?.tiltShift) {
      let at: Element = this.cv;
      for (const side of ['top', 'bottom']) {
        const d = document.createElement('div');
        d.className = 'tilt ' + side;
        d.setAttribute('aria-hidden', 'true');
        at.after(d);
        at = d;
        this.tilt.push(d);
      }
    }
    if (this.W) this.resize();
  }

  /** Sizes the canvas to the app and rebuilds the dot grid (L186-194). */
  resize(): void {
    const r = this.app.getBoundingClientRect();
    this.W = r.width;
    this.H = r.height;
    this.DPR = Math.min(2, window.devicePixelRatio || 1);
    const {W, H, DPR} = this;
    this.cv.width = W * DPR;
    this.cv.height = H * DPR;
    this.GY = H - 248;
    this.sc = Math.min(W / 430, (this.GY - 150) / 320);
    const look = this.look;
    if (look.gridDot) {
      const grid = document.createElement('canvas');
      grid.width = grid.height = 22 * DPR;
      const g = grid.getContext('2d')!;
      g.fillStyle = look.gridDot;
      g.beginPath();
      g.arc(DPR, DPR, DPR, 0, 7);
      g.fill();
      this.grid = grid;
    } else this.grid = null;
    this.backdrop = null;
    if (look.paint?.backdrop) {
      const bd = document.createElement('canvas');
      bd.width = Math.round(W * DPR);
      bd.height = Math.round(H * DPR);
      const g = bd.getContext('2d')!;
      g.scale(DPR, DPR);
      look.paint.backdrop(g, W, H, this.GY, this.sc);
      this.backdrop = bd;
    }
    this.scene3d?.resize(Math.round(W * DPR), Math.round(H * DPR), look.paint?.scene3d ?? look.bg);
    this.dustIndex = new Map(look.fx.dust.map((c, i) => [c, i]));
    this.puffs = look.fx.dust.map(rgbOf).map((rgb) => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const p = c.getContext('2d')!;
      const gr = p.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(0.45, 'rgba(' + rgb + ',.7)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      p.fillStyle = gr;
      p.fillRect(0, 0, 32, 32);
      return c;
    });
  }

  /** Where world point (0, 0) lands on screen before the punch, and the scale, as last drawn. */
  private origin(): {ox: number; oy: number} {
    return {ox: this.W / 2 - 200 * this.sc + this.shX, oy: this.GY + this.camY + this.shY};
  }

  /**
   * Screen pixels to world units, inverting exactly what draw() last did, camera
   * offset and shake included. (The prototype's L253 left them out, so taps missed
   * for half a second after Retry while the camera eased back.)
   */
  toWorld(px: number, py: number): {x: number; y: number} {
    const {ox, oy} = this.origin(), z = this.zoom;
    const ux = this.zcx + (px - this.zcx) / z, uy = this.zcy + (py - this.zcy) / z;
    return {x: (ux - ox) / this.sc, y: (uy - oy) / this.sc};
  }

  /** World units to screen px (canvas space), including the camera offset and shake last drawn. The inverse of toWorld. */
  toScreen(wx: number, wy: number): {x: number; y: number} {
    const {ox, oy} = this.origin(), z = this.zoom;
    return {x: this.zcx + (ox + wx * this.sc - this.zcx) * z, y: this.zcy + (oy + wy * this.sc - this.zcy) * z};
  }

  /** Smallest text drawn on the canvas, in screen px (about 11 pt; an assumption: 1 pt = 1 CSS px). */
  static readonly MIN_TEXT_PX = 11;

  /** A world-unit font size that is no smaller than MIN_TEXT_PX on screen at `scale` times the world scale. */
  private fontSize(world: number, scale = 1): number {
    return Math.max(world, Renderer.MIN_TEXT_PX / (this.sc * scale));
  }

  /** A new round: lit windows are decided now, in body order, as the prototype did in block() (L199). */
  attach(sim: Sim): void {
    this.sim = sim;
    this.prev = new Map();
    for (const b of sim.bodies) if (b.kind !== 'ground') this.litOf(b);
  }

  private litOf(b: GameBody): boolean[] {
    let l = this.lit.get(b);
    if (!l) {
      l = Array.from({length: 12}, () => this.rng.next() < 0.25);
      this.lit.set(b, l);
    }
    return l;
  }

  /** Remembers where every body is, just before a tick moves it. */
  snapshot(): void {
    this.prev.clear();
    for (const b of this.sim!.bodies) {
      const v: number[] = [];
      for (const p of b.vertices) v.push(p.x, p.y);
      this.prev.set(b.id, {x: b.position.x, y: b.position.y, angle: b.angle, v});
    }
  }

  private poseOf(b: GameBody, f: FrameInfo): Pose {
    const o = this.pose, vs = b.vertices;
    o.v.length = vs.length * 2;
    const s = f.interpolate ? this.prev.get(b.id) : undefined;
    if (!s) {
      o.x = b.position.x;
      o.y = b.position.y;
      o.angle = b.angle;
      for (let i = 0; i < vs.length; i++) {
        o.v[2 * i] = vs[i].x;
        o.v[2 * i + 1] = vs[i].y;
      }
      return o;
    }
    const a = f.alpha;
    o.x = s.x + (b.position.x - s.x) * a;
    o.y = s.y + (b.position.y - s.y) * a;
    o.angle = s.angle + (b.angle - s.angle) * a;
    for (let i = 0; i < vs.length; i++) {
      o.v[2 * i] = s.v[2 * i] + (vs[i].x - s.v[2 * i]) * a;
      o.v[2 * i + 1] = s.v[2 * i + 1] + (vs[i].y - s.v[2 * i + 1]) * a;
    }
    return o;
  }

  private prism(p: Pose, front: string | CanvasPattern | CanvasGradient | null, top: string, side: string): void {
    const ctx = this.ctx, v = p.v, n = v.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = v[2 * i], ay = v[2 * i + 1], j = (i + 1) % n, cx = v[2 * j], cy = v[2 * j + 1];
      const nx = cy - ay, ny = -(cx - ax);
      if (nx * OX + ny * OY <= 0) continue;
      ctx.fillStyle = ny < -Math.abs(nx) * 0.3 ? top : side;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + OX, cy + OY);
      ctx.lineTo(ax + OX, ay + OY);
      ctx.closePath();
      ctx.fill();
    }
    if (front) {
      ctx.fillStyle = front;
      ctx.beginPath();
      for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, v[2 * i], v[2 * i + 1]);
      ctx.closePath();
      ctx.fill();
    }
    const ow = this.look.paint?.outline;
    if (ow) this.outlinePrism(v, ow, this.look.paint!.outlineColour ?? '#000');
  }

  /** A look's bold outline round a prism: the front and every visible side face, in one stroke. */
  private outlinePrism(v: number[], width: number, colour: string): void {
    const ctx = this.ctx, n = v.length / 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const ax = v[2 * i], ay = v[2 * i + 1], j = (i + 1) % n, cx = v[2 * j], cy = v[2 * j + 1];
      if ((cy - ay) * OX - (cx - ax) * OY <= 0) continue;
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + OX, ay + OY);
      ctx.lineTo(cx + OX, cy + OY);
      ctx.lineTo(cx, cy);
    }
    for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, v[2 * i], v[2 * i + 1]);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }

  private drawFacade(b: GameBody, p: Pose): void {
    const ctx = this.ctx, lit = this.litOf(b);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const y0 = b.h / 2, w = b.w, facade = b.facade!, F = this.look.facade, paint = this.look.paint?.facade;
    if (paint) paint(this.kit!, w, y0, facade, lit);
    else {
      ctx.fillStyle = F.wall;
      ctx.fillRect(-w / 2 + 3, y0, w - 6, facade);
      const n = Math.max(1, Math.floor((w - 6) / 12)), gap = (w - 6) / n;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = lit[i % 12] ? F.lit : F.dark;
        ctx.fillRect(-w / 2 + 3 + i * gap + gap / 2 - 3.5, y0 + 6, 7, facade - 12);
      }
    }
    ctx.restore();
  }

  private drawNeighbour(b: GameBody, p: Pose): void {
    const ctx = this.ctx, N = this.look.neighbour;
    if (this.look.paint?.neighbour) return this.look.paint.neighbour(this.kit!, b, p);
    this.prism(p, N.front, N.top, N.side);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const w = b.w, h = b.h;
    ctx.fillStyle = N.awning;
    ctx.fillRect(-w / 2 - 3, -h / 2 - 6, w + 6, 7);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? N.awning : N.stripe;
      ctx.fillRect(-w / 2 + 2 + (i * (w - 4)) / 6, -h / 2 + 8, (w - 4) / 6, 7);
    }
    ctx.fillStyle = N.window;
    ctx.fillRect(-w / 2 + 6, -h / 2 + 19, w * 0.4, h * 0.35);
    ctx.fillStyle = N.door;
    ctx.fillRect(w / 2 - 18, h / 2 - h * 0.48, 11, h * 0.48);
    ctx.restore();
  }

  /** Draws one frame (L442-508). */
  draw(f: FrameInfo): void {
    const sim = this.sim;
    if (!sim) return;
    const ctx = this.ctx, {W, H, DPR, sc, GY} = this, fx = this.effects, L = sim.level, look = this.look, paint = look.paint;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const s3 = this.scene3d;
    if (s3) ctx.clearRect(0, 0, W, H);
    else if (this.backdrop) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.backdrop, 0, 0);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    } else {
      ctx.fillStyle = look.bg;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.grid && !s3) {
      ctx.fillStyle = ctx.createPattern(this.grid, 'repeat')!;
      ctx.save();
      ctx.scale(1 / DPR, 1 / DPR);
      ctx.fillRect(0, 0, W * DPR, H * DPR);
      ctx.restore();
    }
    if (look.halo && !s3) {
      ctx.fillStyle = look.halo;
      ctx.beginPath();
      ctx.arc(W / 2, GY - 120, Math.min(W, 520) * 0.62, 0, 7);
      ctx.fill();
    }
    // Smooth shake and the camera punch come from the effects (both are zero under reduced motion); a paused frame holds still.
    this.shX = f.paused ? 0 : fx.shakeX;
    this.shY = f.paused ? 0 : fx.shakeY;
    const camT = f.sheetHeight !== null ? Math.min(0, H - f.sheetHeight - 30 - GY) : 0;
    this.camY += (camT - this.camY) * Math.min(1, f.dt * 5);
    const {ox, oy} = this.origin();
    this.zoom = f.paused ? 1 : 1 + fx.punch;
    this.zcx = ox + fx.punchX * sc;
    this.zcy = oy + fx.punchY * sc;
    const z = this.zoom;
    ctx.setTransform(DPR * sc * z, 0, 0, DPR * sc * z, DPR * (this.zcx * (1 - z) + ox * z), DPR * (this.zcy * (1 - z) + oy * z));
    const kit = paint ? this.makeKit(sim) : null;
    const G = look.ground, Z = look.zone, T = look.tree, B = look.body, M = look.marker;
    if (s3)
      s3.render({
        sim,
        look,
        bodies: (each) => {
          for (const b of sim.bodies) if (b.kind !== 'ground') each(b, this.poseOf(b, f));
        },
        a: DPR * sc * z,
        bx: DPR * (this.zcx * (1 - z) + ox * z),
        by: DPR * (this.zcy * (1 - z) + oy * z),
        wx0: kit!.wx0,
        wx1: kit!.wx1,
        wyBottom: kit!.wyBottom,
        stressOn: f.stressOn,
        lit: (b) => this.litOf(b),
        damage: (b) => this.damage?.(b),
      });
    // ground diorama
    const gx0 = -20, gx1 = 420, D = 4;
    if (s3) {
      // drawn by the 3D scene
    } else if (paint?.ground) paint.ground(kit!);
    else {
      ctx.fillStyle = G.top;
      ctx.beginPath();
      ctx.moveTo(gx0, 0);
      ctx.lineTo(gx1, 0);
      ctx.lineTo(gx1 + OX * D, OY * D);
      ctx.lineTo(gx0 + OX * D, OY * D);
      ctx.fill();
      ctx.fillStyle = G.side;
      ctx.beginPath();
      ctx.moveTo(gx1, 0);
      ctx.lineTo(gx1 + OX * D, OY * D);
      ctx.lineTo(gx1 + OX * D, OY * D + 52);
      ctx.lineTo(gx1, 52);
      ctx.fill();
      ctx.fillStyle = G.lip;
      ctx.fillRect(gx0, 0, gx1 - gx0, 8);
      ctx.fillStyle = G.soil;
      ctx.fillRect(gx0, 8, gx1 - gx0, 44);
      ctx.fillStyle = G.strata;
      ctx.fillRect(gx0, 24, gx1 - gx0, 4);
      ctx.fillRect(gx0, 40, gx1 - gx0, 3);
    }
    // zone
    const [z0, z1] = L.zone;
    if (s3) {
      ctx.fillStyle = look.zone.label;
      ctx.font = '700 ' + this.fontSize(7) + 'px "IBM Plex Mono", monospace';
      ctx.fillText('DROP ZONE', z0 + 3, 18);
    } else if (paint?.zone) paint.zone(kit!, z0, z1);
    else {
      ctx.fillStyle = Z.fill;
      ctx.beginPath();
      ctx.moveTo(z0, 0);
      ctx.lineTo(z1, 0);
      ctx.lineTo(z1 + OX * D, OY * D);
      ctx.lineTo(z0 + OX * D, OY * D);
      ctx.fill();
      ctx.strokeStyle = Z.edge;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let x = z0; x < z1; x += 10) {
        ctx.fillStyle = (x - z0) % 20 ? Z.gap : Z.stripe;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 10, 0);
        ctx.lineTo(x + 6, 6);
        ctx.lineTo(x - 4, 6);
        ctx.fill();
    }
    ctx.fillStyle = Z.label;
    ctx.font = '700 ' + this.fontSize(7) + 'px "IBM Plex Mono", monospace';
    ctx.fillText('DROP ZONE', z0 + 3, 18);
    }
    if (paint?.shadows && !s3)
      paint.shadows(kit!, (each) => {
        for (const b of sim.bodies) if (b.kind !== 'ground') each(b, this.poseOf(b, f));
      });
    // trees
    for (const [tx, ts] of [[8, 1], [404, 0.85], [386, 0.7]]) {
      if (L.neighbors.some((n) => tx > n.x - 10 && tx < n.x + n.w + 10)) continue;
      if (paint?.tree) {
        paint.tree(kit!, tx, ts);
        continue;
      }
      ctx.strokeStyle = T.trunk;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, 0);
      ctx.lineTo(tx, -16 * ts);
      ctx.stroke();
      ctx.fillStyle = T.dark;
      ctx.beginPath();
      ctx.arc(tx, -22 * ts, 11 * ts, 0, 7);
      ctx.fill();
      ctx.fillStyle = T.light;
      ctx.beginPath();
      ctx.arc(tx - 3 * ts, -25 * ts, 7 * ts, 0, 7);
      ctx.fill();
    }
    const bs = sim.bodies;
    if (!s3) for (const b of bs) if (b.kind === 'slab' && b.facade) this.drawFacade(b, this.poseOf(b, f));
    for (const b of bs) {
      if (b.kind === 'ground') continue;
      if (s3) {
        // The 3D scene draws the neighbour (with its jolt and lean); its damage is drawn over it here.
        const d = b.kind === 'neighbor' ? this.damage?.(b) : undefined;
        if (d?.hit) {
          const p = this.poseOf(b, f);
          ctx.save();
          applyNeighbourPose(ctx, p, b.h, d);
          drawNeighbourDamage(ctx, p, b.w, b.h, d, {...DAMAGE_COLOURS, awning: look.neighbour.awning, ...look.damage});
          ctx.restore();
        }
        continue;
      }
      const p = this.poseOf(b, f);
      if (b.kind === 'neighbor') {
        // Its jolt, lean and damage (collateral.ts). The torn awning takes the look's awning colour; a look can pass its own colours and layout.
        const d = this.damage?.(b);
        ctx.save();
        if (d) applyNeighbourPose(ctx, p, b.h, d);
        this.drawNeighbour(b, p);
        if (d) drawNeighbourDamage(ctx, p, b.w, b.h, d, {...DAMAGE_COLOURS, awning: look.neighbour.awning, ...look.damage});
        ctx.restore();
        continue;
      }
      const reinforced = b.kind === 'col' && b.floor !== undefined && sim.isReinforced(b.floor, b.ci!);
      if (paint?.body) {
        const load = b.kind === 'col' && f.stressOn && sim.state === 'plan' && !reinforced ? sim.stress(b.floor!, b.ci!) : null;
        paint.body(kit!, b, p, {kind: b.kind, reinforced, load});
        continue;
      }
      let front = b.kind === 'col' ? B.col : b.kind === 'rubble' ? B.rubble : B.slab;
      if (b.kind === 'col' && f.stressOn && sim.state === 'plan') front = look.heat(sim.stress(b.floor!, b.ci!));
      // Reinforced columns (item 8) are darker concrete and never take the stress colour: they cannot be rigged.
      if (reinforced) front = B.reinforced;
      this.prism(p, front, B.top, B.side);
    }
    if (sim.state === 'plan') {
      // Numbered in firing order (item 7: timing can differ from placement order).
      const order = sim.firingOrder();
      sim.charges.forEach((c, i) => {
        const p = c.body.position;
        const sel = !!f.selected && f.selected.floor === c.body.floor && f.selected.ci === c.body.ci;
        // Marker large enough to hold a legible number: at least 15 px across on screen.
        const m = Math.max(1, 15 / (13 * sc));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(m, m);
        ctx.fillStyle = M.halo;
        ctx.beginPath();
        ctx.arc(0, 0, 11 + Math.sin(performance.now() / 180) * 1.5, 0, 7);
        ctx.fill();
        if (c.tool === 'kick') {
          // The Kicker's aim: an arrow from the marker in the direction it pushes (presentation maths only).
          const a = (sim.aimOf(i) * Math.PI) / 4, ux = Math.cos(a), uy = Math.sin(a);
          const tip = 21, head = 5;
          const path = () => {
            ctx.beginPath();
            ctx.moveTo(ux * 9, uy * 9);
            ctx.lineTo(ux * tip, uy * tip);
            ctx.moveTo(ux * tip - (ux * head - uy * head * 0.8), uy * tip - (uy * head + ux * head * 0.8));
            ctx.lineTo(ux * tip, uy * tip);
            ctx.lineTo(ux * tip - (ux * head + uy * head * 0.8), uy * tip - (uy * head - ux * head * 0.8));
          };
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          path();
          ctx.strokeStyle = M.arrowOutline;
          ctx.lineWidth = 4.5;
          ctx.stroke();
          path();
          ctx.strokeStyle = M.arrow;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        if (sel) {
          ctx.strokeStyle = M.selected;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 12.5, 0, 7);
          ctx.stroke();
        }
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = c.tool === 'kick' ? M.kick : M.charge;
        ctx.strokeStyle = M.outline;
        ctx.lineWidth = 1.5;
        ctx.fillRect(-6.5, -6.5, 13, 13);
        ctx.strokeRect(-6.5, -6.5, 13, 13);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = M.number;
        ctx.font = '700 ' + this.fontSize(8, m) + 'px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(order.indexOf(i) + 1), 0, 3);
        ctx.textAlign = 'start';
        ctx.restore();
      });
    }
    // the ground dust cloud, in front of the rubble
    if (fx.parts.some((p) => p.t === 'cloud')) this.drawCloud(fx);
    // chunks: rotating quads; the opaque ones are drawn in one fill per colour, the fading ones (at the very end) one by one
    this.chunkPaths.clear();
    for (const p of fx.parts) {
      if (p.t !== 'chunk') continue;
      const a = Math.min(1, (1 - p.age / p.life) * 4);
      let path: Path2D;
      if (a < 1) {
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = p.c;
        path = new Path2D();
      } else {
        path = this.chunkPaths.get(p.c) ?? new Path2D();
        this.chunkPaths.set(p.c, path);
      }
      const s = p.s! / 2, q = s * p.k!, c = Math.cos(p.a!), n = Math.sin(p.a!);
      path.moveTo(p.x - s * c + q * n, p.y - s * n - q * c);
      path.lineTo(p.x + s * c + q * n, p.y + s * n - q * c);
      path.lineTo(p.x + s * c - q * n, p.y + s * n + q * c);
      path.lineTo(p.x - s * c - q * n, p.y - s * n + q * c);
      path.closePath();
      if (a < 1) ctx.fill(path);
    }
    ctx.globalAlpha = 1;
    for (const [c, path] of this.chunkPaths) {
      ctx.fillStyle = c;
      ctx.fill(path);
    }
    // particles
    for (const p of fx.parts) {
      const k = 1 - p.age / p.life;
      if (p.t === 'cloud' || p.t === 'chunk') continue;
      if (p.t === 'ring') {
        const u = p.age / p.life;
        ctx.globalAlpha = Math.max(0, 1 - u) * 0.8;
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 4 * (1 - u) + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + p.r! * Math.sqrt(u), 0, 7);
        ctx.stroke();
      } else if (p.t === 'dust') {
        ctx.globalAlpha = Math.max(0, k) * 0.8;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r! * (1 + p.age * 1.4), 0, 7);
        ctx.fill();
      } else if (p.t === 'spark') {
        ctx.globalAlpha = Math.max(0, k);
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else {
        ctx.globalAlpha = Math.max(0, Math.min(1, k * 2));
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.s!, p.s!);
      }
    }
    ctx.globalAlpha = 1;
    for (const p of fx.pops) {
      const k = p.age / 1.4, y = p.y - k * 24;
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      const size = this.fontSize(p.size);
      const colour = look.pops.map[p.color] ?? p.color;
      ctx.font = '900 ' + size + 'px "Big Shoulders Display", Impact, sans-serif';
      ctx.textAlign = 'center';
      if (p.big) {
        const w = ctx.measureText(p.text).width + 10;
        if (paint?.popBox) paint.popBox(kit!, p.x, y, w, size, colour);
        else {
          ctx.fillStyle = colour;
          ctx.fillRect(p.x - w / 2, y - size * 0.85, w, size * 1.1);
        }
        ctx.fillStyle = look.pops.ink;
      } else ctx.fillStyle = colour;
      if (paint?.popText) paint.popText(kit!, p.text, p.x, y, size, p.big ? look.pops.ink : colour, !!p.big);
      else ctx.fillText(p.text, p.x, y);
      ctx.textAlign = 'start';
    }
    ctx.globalAlpha = 1;
    if (f.target && sim.state === 'plan') this.drawTarget(f.target);
    if (fx.flash > 0) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.fillStyle = 'rgba(' + look.flash + ',' + fx.flash + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (paint?.overlay) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      paint.overlay(kit!);
    }
  }

  /** What a look's painters get this frame. */
  private kit: Kit | null = null;
  private makeKit(sim: Sim): Kit {
    const a = this.toWorld(0, 0), b = this.toWorld(this.W, this.H);
    this.kit = {
      ctx: this.ctx,
      W: this.W,
      H: this.H,
      DPR: this.DPR,
      sc: this.sc,
      GY: this.GY,
      sim,
      wx0: a.x - 60,
      wx1: b.x + 60,
      wyBottom: b.y + 20,
      now: performance.now(),
      prism: (p, front, top, side) => this.prism(p, front, top, side),
    };
    return this.kit;
  }

  /** The ground dust cloud: puffs drawn at quarter resolution into a band around the ground, then scaled up onto the screen in one draw. */
  private drawCloud(fx: Effects): void {
    const Q = 0.25, {W, DPR, sc} = this, z = this.zoom;
    const top = Math.floor(this.toScreen(0, -200).y), bottom = Math.ceil(this.toScreen(0, 40).y);
    const bw = Math.ceil(W * Q), bh = Math.max(1, Math.ceil((bottom - top) * Q));
    if (!this.cloudCv) {
      this.cloudCv = document.createElement('canvas');
      this.cloudCtx = this.cloudCv.getContext('2d')!;
    }
    const cv = this.cloudCv, oc = this.cloudCtx!;
    if (cv.width < bw || cv.height < bh) {
      cv.width = Math.max(cv.width, bw);
      cv.height = Math.max(cv.height, bh);
    }
    oc.setTransform(1, 0, 0, 1, 0, 0);
    oc.clearRect(0, 0, bw, bh);
    const {ox, oy} = this.origin();
    oc.setTransform(Q * sc * z, 0, 0, Q * sc * z, Q * (this.zcx * (1 - z) + ox * z), Q * (this.zcy * (1 - z) + oy * z - top));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of fx.parts) {
      if (p.t !== 'cloud') continue;
      // fades in quickly, then thins out slowly
      const u = p.age / p.life;
      oc.globalAlpha = Math.min(1, p.age * 5) * (1 - u) * (1 - u) * 0.55;
      const r = p.r! * (1 + p.age * 0.9);
      oc.drawImage(this.puffs[this.dustIndex.get(p.c) ?? 0], p.x - r, p.y - r * 0.8, r * 2, r * 1.6);
      x0 = Math.min(x0, p.x - r);
      x1 = Math.max(x1, p.x + r);
      y0 = Math.min(y0, p.y - r * 0.8);
      y1 = Math.max(y1, p.y + r * 0.8);
    }
    oc.globalAlpha = 1;
    // Only the part of the band the puffs cover is scaled up onto the screen.
    const a = this.toScreen(x0, y0), b = this.toScreen(x1, y1);
    const sx0 = Math.max(0, Math.floor(a.x * Q)), sx1 = Math.min(bw, Math.ceil(b.x * Q));
    const sy0 = Math.max(0, Math.floor((a.y - top) * Q)), sy1 = Math.min(bh, Math.ceil((b.y - top) * Q));
    if (sx1 <= sx0 || sy1 <= sy0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(cv, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0 / Q, top + sy0 / Q, (sx1 - sx0) / Q, (sy1 - sy0) / Q);
    ctx.restore();
  }

  /** The highlight on the column a release would pick. Drawn in screen px, so it is the same size at every scale. */
  private drawTarget(t: NonNullable<FrameInfo['target']>): void {
    const ctx = this.ctx, {DPR, sc} = this, c = this.toScreen(t.x, t.y);
    const T = this.look.target, col = t.mode === 'edit' ? T.edit : t.mode === 'nobudget' ? T.nobudget : T.add;
    // about a column and its floor, but never under 26 x 30 px
    const w = Math.max(26, (CW + 14) * sc), h = Math.max(30, (FH - 2) * sc);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 140);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.14 + 0.1 * pulse;
    ctx.beginPath();
    ctx.roundRect(c.x - w / 2, c.y - h / 2, w, h, 6);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.outline;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
