/**
 * Draws a neighbour's damage (collateral.ts) on top of the neighbour, in any
 * look: the colours and where the window and awning sit are parameters, so a
 * look that draws the neighbour differently passes its own.
 */
import type {NeighbourDamage} from './collateral.ts';

export interface DamageColours {
  /** Cracks in the wall. */
  crack: string;
  /** The dark inside seen through a broken window or a tear. */
  hole: string;
  /** Glass left in the window frame. */
  glass: string;
  /** The awning's cloth, for the torn flap. */
  awning: string;
  /** The dent's shadow. */
  dent: string;
}

/** Where the neighbour's window and awning are, as fractions of its width and height from its top-left corner (and px offsets), so the damage lands on them. */
export interface NeighbourLayout {
  /** Window: left and top offsets (units), width and height as fractions. */
  window: {x: number; y: number; w: number; h: number};
  /** Striped awning: top offset (units) and height (units). */
  awning: {y: number; h: number};
}

/** The prototype look's colours. */
export const DAMAGE_COLOURS: DamageColours = {crack: '#4A2412', hole: '#141729', glass: '#BFE6F5', awning: '#E25C3C', dent: 'rgba(20,23,41,.55)'};
/** The prototype look's bakery: window at (6, 19) from the top-left, 40% x 35%; awning 8 to 15 units down (render.ts drawNeighbour). */
export const NEIGHBOUR_LAYOUT: NeighbourLayout = {window: {x: 6, y: 19, w: 0.4, h: 0.35}, awning: {y: 8, h: 7}};

interface Pose {
  x: number;
  y: number;
  angle: number;
}

/**
 * Applies the jolt and the lean to `ctx` before the neighbour is drawn: a
 * sideways offset, and a rotation about the middle of its base. Wrap in save()/restore().
 */
export function applyNeighbourPose(ctx: CanvasRenderingContext2D, p: Pose, h: number, d: NeighbourDamage): void {
  if (!d.bump && !d.tilt) return;
  const bx = p.x - Math.sin(p.angle) * (h / 2), by = p.y + Math.cos(p.angle) * (h / 2);
  ctx.translate(d.bump, 0);
  ctx.translate(bx, by);
  ctx.rotate(d.tilt);
  ctx.translate(-bx, -by);
}

/** Draws the damage over a neighbour already drawn at pose `p`: broken window, torn awning, dent and cracks. Nothing if it was never hit. */
export function drawNeighbourDamage(ctx: CanvasRenderingContext2D, p: Pose, w: number, h: number, d: NeighbourDamage, colours: DamageColours = DAMAGE_COLOURS, layout: NeighbourLayout = NEIGHBOUR_LAYOUT): void {
  if (!d.hit) return;
  const s = d.seed;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Broken window: a jagged hole with shards left in the frame.
  const wx = -w / 2 + layout.window.x, wy = -h / 2 + layout.window.y, ww = w * layout.window.w, wh = h * layout.window.h;
  ctx.fillStyle = colours.hole;
  ctx.beginPath();
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, rr = 0.55 + 0.4 * s[k % s.length];
    const x = wx + ww / 2 + Math.cos(a) * (ww / 2) * rr, y = wy + wh / 2 + Math.sin(a) * (wh / 2) * rr;
    (k ? ctx.lineTo : ctx.moveTo).call(ctx, x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colours.glass;
  for (const [cx, cy, sx, sy] of [[wx, wy, 1, 1], [wx + ww, wy, -1, 1], [wx, wy + wh, 1, -1], [wx + ww, wy + wh, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + sx * ww * 0.3, cy);
    ctx.lineTo(cx, cy + sy * wh * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  // Torn awning: a gap from the struck side, and a flap hanging from it.
  const ay = -h / 2 + layout.awning.y, ah = layout.awning.h, tw = (w - 4) * 0.5 * d.tear;
  const ax = d.side > 0 ? w / 2 - 2 - tw : -w / 2 + 2;
  ctx.fillStyle = colours.hole;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax + tw, ay);
  ctx.lineTo(d.side > 0 ? ax + tw : ax, ay + ah);
  ctx.lineTo(d.side > 0 ? ax + tw * 0.3 : ax + tw * 0.7, ay + ah);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colours.awning;
  const hx = d.side > 0 ? ax : ax + tw;
  ctx.beginPath();
  ctx.moveTo(hx, ay);
  ctx.lineTo(hx + d.side * 3, ay);
  ctx.lineTo(hx + d.side * 1.5, ay + ah + 6 + 4 * d.tear);
  ctx.lineTo(hx - d.side * 1, ay + ah + 4);
  ctx.closePath();
  ctx.fill();
  // Dent where it was struck.
  ctx.fillStyle = colours.dent;
  ctx.beginPath();
  ctx.ellipse(d.dent.x, d.dent.y, d.dent.r, d.dent.r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cracks.
  ctx.strokeStyle = colours.crack;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const c of d.cracks) {
    ctx.beginPath();
    c.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
  }
  ctx.restore();
}
