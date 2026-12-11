/** The picker's rules, without a browser. The browser tests check the app's use of it. */
import {describe, expect, it} from 'vitest';
import {ColumnPicker, steps, TARGET_PX, type ColumnPoint} from '../src/app/pick.ts';
import {FH, LEVELS} from '../src/sim/levels.ts';

/** A drawn building at the given world scale, floor 0 lowest, as the renderer lays it out. */
function building(level: number, sc: number, ox = 20, oy = 500) {
  const L = LEVELS[level], cols: ColumnPoint[] = [];
  for (let f = 0; f < L.floors; f++) for (let c = 0; c <= L.bays; c++) cols.push({floor: f, ci: c, x: ox + c * L.bay * sc, y: oy - (f + 0.5) * FH * sc});
  const st = steps(L.bay * sc, FH * sc);
  return {cols, picker: new ColumnPicker({floors: L.floors, columns: L.bays + 1, ...st}, () => cols), ...st, L};
}
const at = (cols: ColumnPoint[], f: number, c: number) => cols.find((p) => p.floor === f && p.ci === c)!;

describe('column picker', () => {
  it('uses steps of at least 44 px on every site at both phone sizes', () => {
    for (const sc of [0.907, 0.756]) for (let i = 0; i < LEVELS.length; i++) {
      const b = building(i, sc);
      expect(b.stepX).toBeGreaterThanOrEqual(TARGET_PX);
      expect(b.stepY).toBeGreaterThanOrEqual(TARGET_PX);
    }
  });

  it('acquires the nearest column on touch-down, and nothing far from any column', () => {
    const b = building(1, 0.756), p = at(b.cols, 3, 1);
    expect(b.picker.down(p.x + 5, p.y - 6)).toEqual({floor: 3, ci: 1});
    expect(b.picker.down(p.x + 200, p.y)).toBeNull();
    expect(b.picker.anchor).toBeNull();
  });

  it('gives every column a 44 x 44 px cell around where the finger started', () => {
    for (const sc of [0.907, 0.756]) for (let i = 0; i < LEVELS.length; i++) {
      const b = building(i, sc), L = b.L;
      for (const start of b.cols) {
        for (const goal of b.cols) {
          // the finger lands on `start`, then moves by the steps that reach `goal`, plus any offset inside the cell
          const ex = (goal.ci - start.ci) * b.stepX, ey = -(goal.floor - start.floor) * b.stepY;
          for (const [dx, dy] of [[0, 0], [-21.9, 21.9], [21.9, -21.9], [-21.9, -21.9], [21.9, 21.9]]) {
            b.picker.down(start.x, start.y);
            expect(b.picker.move(start.x + ex + dx, start.y + ey + dy)).toEqual({floor: goal.floor, ci: goal.ci});
          }
        }
      }
      expect(L.floors).toBeGreaterThan(0);
    }
  });

  it('is off every target beyond the building, and picks again when the finger returns', () => {
    const b = building(0, 0.756), p = at(b.cols, 0, 0);
    b.picker.down(p.x, p.y);
    expect(b.picker.move(p.x - 60, p.y)).toBeNull(); // left of column 0
    expect(b.picker.move(p.x, p.y + 60)).toBeNull(); // below the ground floor
    expect(b.picker.move(p.x, p.y)).toEqual({floor: 0, ci: 0});
  });

  it('acquires when a finger that started off the building slides onto it', () => {
    const b = building(0, 0.756), p = at(b.cols, 2, 1);
    expect(b.picker.down(p.x, p.y - 150)).toBeNull();
    expect(b.picker.move(p.x + 4, p.y - 5)).toEqual({floor: 2, ci: 1});
  });

  it('keeps the anchor once acquired, whatever the drawn columns do', () => {
    const b = building(2, 0.756);
    let calls = 0;
    const picker = new ColumnPicker({floors: b.L.floors, columns: b.L.bays + 1, ...steps(b.L.bay * 0.756, FH * 0.756)}, () => (calls++, b.cols));
    const p = at(b.cols, 1, 1);
    picker.down(p.x, p.y);
    const n = calls;
    picker.move(p.x + 50, p.y);
    picker.move(p.x + 5, p.y - 3);
    expect(calls).toBe(n);
    expect(picker.target).toEqual({floor: 1, ci: 1});
  });
});
