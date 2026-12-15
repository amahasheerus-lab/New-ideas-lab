/**
 * Where a column sits on screen in the game page, for scripts that tap it.
 * The app is at most 480 px wide, the canvas fills it, and the world maps to the
 * screen as in index.html L186-194 and L253.
 */
import {FH, LEVELS, ST} from '../../src/sim/levels.ts';

export interface Viewport {
  width: number;
  height: number;
}

export const PHONE: Viewport = {width: 390, height: 844};

/** Page coordinates of the column at (floor, ci) on site `level`. */
export function columnPoint(level: number, floor: number, ci: number, vp: Viewport = PHONE): {x: number; y: number} {
  const L = LEVELS[level];
  const W = Math.min(vp.width, 480), H = vp.height;
  const GY = H - 248;
  const sc = Math.min(W / 430, (GY - 150) / 320);
  const wx = L.x0 + ci * L.bay, wy = -floor * FH - (FH - ST) / 2;
  const left = (vp.width - W) / 2;
  return {x: left + W / 2 - 200 * sc + wx * sc, y: GY + wy * sc};
}

/** The owner's design (index.html): the app's box as its stylesheet sizes it, max(340px, min(520px, 60vh)) wide and centred, at least 480 px tall. */
export function sunBox(vp: Viewport = PHONE): {left: number; width: number; height: number} {
  const width = Math.min(vp.width, Math.max(340, Math.min(520, 0.6 * vp.height)));
  return {left: (vp.width - width) / 2, width, height: Math.max(480, vp.height)};
}

/** Page coordinates of the column at (floor, ci) on site `level` of the design's game while planning (game.js, size() and planCam()). */
export function sunColumnPoint(level: number, floor: number, ci: number, vp: Viewport = PHONE): {x: number; y: number} {
  const L = LEVELS[level], {left, width: W, height: H} = sunBox(vp);
  const bot = Math.min(240, Math.max(190, H * 0.2844)), G = H - bot, top = H * 0.185, n = L.neighbors.length;
  const s = n ? Math.min(W / 298, (G - top) / (L.floors * FH + 24)) : Math.min(W / 226, (G - top) / (L.floors * FH + 26));
  const camX = L.x0 + (L.bays * L.bay) / 2, cx = W * (n ? 0.525 : 0.41);
  const wx = L.x0 + ci * L.bay, wy = -floor * FH - (FH - ST) / 2;
  return {x: left + (wx - camX) * s + cx, y: G + wy * s};
}
