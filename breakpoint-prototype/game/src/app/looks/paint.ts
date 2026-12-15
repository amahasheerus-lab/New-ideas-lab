/**
 * Drawing helpers shared by the looks: textures, scenery and shapes.
 *
 * Scenery and textures use their own fixed-seed generator (`scenery`), never the
 * cosmetic generator and never the simulation's: drawing a look must not change
 * which dust or sparks a round gets, so a replay in another look is the same
 * collapse with the same effects.
 */
import {Mulberry32} from '../../sim/rng.ts';
import {GROUND_DEPTH, OX, OY} from './geom.ts';
import type {Kit, Pose} from './types.ts';
import type {GameBody} from '../../sim/sim.ts';

export {OX, OY, GROUND_DEPTH};

/** A fixed-seed generator for scenery and textures (separate from the cosmetic and simulation generators). */
export const scenery = (seed: number) => new Mulberry32(seed);

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** "#rrggbb" plus alpha to "rgba(...)". */
export function rgba(hex: string, a: number): string {
  const n = [1, 3, 5].map((k) => parseInt(hex.substr(k, 2), 16));
  return `rgba(${n[0]},${n[1]},${n[2]},${a})`;
}

/** A tile of `base` with soft speckles and a few hairline streaks: concrete, render or plaster. */
export function speckleTile(size: number, base: string, dark: string, light: string, seed: number, density = 1): HTMLCanvasElement {
  const [c, g] = canvas(size, size), r = scenery(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  const n = Math.round(size * size * 0.09 * density);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.06 + r.next() * 0.12;
    g.fillStyle = r.next() < 0.55 ? dark : light;
    const s = 1 + Math.floor(r.next() * 2);
    g.fillRect(Math.floor(r.next() * size), Math.floor(r.next() * size), s, s);
  }
  // a few short streaks (formwork lines, weathering)
  g.globalAlpha = 0.07;
  g.strokeStyle = dark;
  g.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const x = r.next() * size;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (r.next() - 0.5) * 4, size);
    g.stroke();
  }
  g.globalAlpha = 1;
  return c;
}

/** A brick tile: staggered courses with mortar joints, each brick a little different. */
export function brickTile(base: string[], mortar: string, seed: number): HTMLCanvasElement {
  const bw = 16, bh = 7, cols = 4, rows = 4, [c, g] = canvas(bw * cols, (bh + 1) * rows), r = scenery(seed);
  g.fillStyle = mortar;
  g.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < rows; j++) {
    const off = j % 2 ? bw / 2 : 0;
    for (let i = -1; i < cols; i++) {
      g.fillStyle = base[Math.floor(r.next() * base.length)];
      const x = i * bw + off;
      g.fillRect(x + 1, j * (bh + 1) + 1, bw - 1, bh);
      // the copy that wraps round the tile edge
      if (x + bw > c.width) g.fillRect(x + 1 - c.width, j * (bh + 1) + 1, bw - 1, bh);
    }
  }
  return c;
}

/** Patterns made lazily (a pattern needs a context) and kept per look. */
export class Patterns {
  private readonly made = new Map<string, CanvasPattern>();
  get(ctx: CanvasRenderingContext2D, key: string, make: () => HTMLCanvasElement, scale: number): CanvasPattern {
    let p = this.made.get(key);
    if (!p) {
      p = ctx.createPattern(make(), 'repeat')!;
      p.setTransform(new DOMMatrix().scale(scale));
      this.made.set(key, p);
    }
    return p;
  }
}

/** Makes a pattern follow a body: same texture on the same piece wherever it moves or turns. */
export function stick(pattern: CanvasPattern, p: Pose, scale: number): CanvasPattern {
  pattern.setTransform(new DOMMatrix().translate(p.x, p.y).rotate((p.angle * 180) / Math.PI).scale(scale));
  return pattern;
}

/** Runs `fn` in a body's own frame (origin at its centre, unrotated). */
export function local(ctx: CanvasRenderingContext2D, p: Pose, fn: () => void): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  fn();
  ctx.restore();
}

export function polyPath(ctx: CanvasRenderingContext2D | Path2D, v: number[]): void {
  const n = v.length / 2;
  ctx.moveTo(v[0], v[1]);
  for (let i = 1; i < n; i++) ctx.lineTo(v[2 * i], v[2 * i + 1]);
  ctx.closePath();
}

/** A polygon with rounded corners (radius r, capped at a third of each edge). */
export function roundPolyPath(ctx: CanvasRenderingContext2D, v: number[], r: number): void {
  const n = v.length / 2;
  const mid = (i: number) => {
    const j = (i + 1) % n;
    return [(v[2 * i] + v[2 * j]) / 2, (v[2 * i + 1] + v[2 * j + 1]) / 2];
  };
  const m0 = mid(n - 1);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, len = Math.hypot(v[2 * j] - v[2 * i], v[2 * j + 1] - v[2 * i + 1]);
    ctx.arcTo(v[2 * i], v[2 * i + 1], mid(i)[0], mid(i)[1], Math.min(r, len / 3));
  }
  ctx.closePath();
}

/** The top surface of the ground between depths d0 and d1 (0 at the front edge, GROUND_DEPTH at the back), from x0 to x1. */
export function bandPath(ctx: CanvasRenderingContext2D | Path2D, x0: number, x1: number, d0: number, d1: number): void {
  ctx.moveTo(x0 + OX * d0, OY * d0);
  ctx.lineTo(x1 + OX * d0, OY * d0);
  ctx.lineTo(x1 + OX * d1, OY * d1);
  ctx.lineTo(x0 + OX * d1, OY * d1);
  ctx.closePath();
}

/**
 * Sun shadows on the ground's top surface: each body's outline projected along
 * the light. A point h units above the ground lands h*kx to the side and h*kd
 * units deep. All shadows go in one path and one fill, so overlaps do not darken twice.
 */
export function castShadows(k: Kit, bodies: (each: (b: GameBody, p: Pose) => void) => void, kx: number, kd: number, colour: string): void {
  const ctx = k.ctx, path = new Path2D(), q: number[] = [];
  const put = (x: number, y: number, first: boolean) => {
    const h = Math.max(0, -y), d = h * kd, sx = x + h * kx + OX * d, sy = OY * d;
    if (first) path.moveTo(sx, sy);
    else path.lineTo(sx, sy);
  };
  bodies((b, p) => {
    let v = p.v;
    // A slab and the glazed wall hanging under it are one solid block: its shadow is the block's, not a sliver.
    if (b.kind === 'slab' && b.facade) {
      const c = Math.cos(p.angle), s = Math.sin(p.angle), hw = b.w / 2, top = -b.h / 2, bot = b.h / 2 + b.facade;
      q.length = 0;
      for (const [lx, ly] of [[-hw, top], [hw, top], [hw, bot], [-hw, bot]]) q.push(p.x + lx * c - ly * s, p.y + lx * s + ly * c);
      v = q;
    }
    const n = v.length / 2;
    for (let i = 0; i < n; i++) put(v[2 * i], v[2 * i + 1], i === 0);
    path.closePath();
  });
  ctx.save();
  ctx.beginPath();
  bandPath(ctx, k.wx0, k.wx1, 0, GROUND_DEPTH);
  ctx.clip();
  ctx.fillStyle = colour;
  ctx.fill(path);
  ctx.restore();
}

/** A soft cloud: overlapping radial puffs. */
export function cloud(g: CanvasRenderingContext2D, x: number, y: number, s: number, colour: string, alpha: number, seed: number): void {
  const r = scenery(seed);
  for (let i = 0; i < 7; i++) {
    const px = x + (r.next() - 0.5) * 70 * s, py = y + (r.next() - 0.5) * 12 * s, pr = (16 + r.next() * 18) * s;
    const gr = g.createRadialGradient(px, py, 0, px, py, pr);
    gr.addColorStop(0, rgba(colour, alpha));
    gr.addColorStop(0.6, rgba(colour, alpha * 0.6));
    gr.addColorStop(1, rgba(colour, 0));
    g.fillStyle = gr;
    g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
}

/** A row of distant buildings standing on `baseY`, flat silhouettes with an optional few windows. */
export function skyline(g: CanvasRenderingContext2D, W: number, baseY: number, colour: string, minH: number, maxH: number, seed: number, windows?: string): void {
  const r = scenery(seed);
  let x = -10;
  g.fillStyle = colour;
  const lit: [number, number][] = [];
  while (x < W + 10) {
    const w = 14 + r.next() * 30, h = minH + r.next() * (maxH - minH);
    g.fillRect(x, baseY - h, w + 1, h + 2);
    if (r.next() < 0.3) g.fillRect(x + w / 2 - 1, baseY - h - 8, 2, 8);
    if (windows) for (let k = 0; k < 4; k++) if (r.next() < 0.5) lit.push([x + 3 + r.next() * (w - 6), baseY - h + 4 + r.next() * (h - 8)]);
    x += w + (r.next() < 0.3 ? 4 + r.next() * 8 : 0);
  }
  if (windows) {
    g.fillStyle = windows;
    for (const [wx, wy] of lit) g.fillRect(Math.round(wx), Math.round(wy), 2, 2);
  }
}

/** Sun disc with a soft glow. */
export function sun(g: CanvasRenderingContext2D, x: number, y: number, r: number, core: string, glow: string, glowR: number): void {
  const gr = g.createRadialGradient(x, y, r * 0.6, x, y, glowR);
  gr.addColorStop(0, rgba(glow, 0.55));
  gr.addColorStop(0.35, rgba(glow, 0.18));
  gr.addColorStop(1, rgba(glow, 0));
  g.fillStyle = gr;
  g.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

/** A vertical gradient filling the rectangle. */
export function vgrad(g: CanvasRenderingContext2D, x: number, y0: number, w: number, y1: number, stops: [number, string][]): void {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  g.fillStyle = gr;
  g.fillRect(x, y0, w, y1 - y0);
}

/**
 * The load of a column shown as an engineer's overlay, not as paint: a bar in
 * the load colour down the middle of the column, outlined, so the material
 * stays visible at its sides. Drawn in the column's own frame.
 */
export function loadBar(ctx: CanvasRenderingContext2D, w: number, h: number, colour: string, outline: string): void {
  const bw = Math.max(3, w * 0.56), bh = h - 3;
  ctx.fillStyle = outline;
  ctx.fillRect(-bw / 2 - 0.9, -bh / 2 - 0.9, bw + 1.8, bh + 1.8);
  ctx.fillStyle = colour;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
}
