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
