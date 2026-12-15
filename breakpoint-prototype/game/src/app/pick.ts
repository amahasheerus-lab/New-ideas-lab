/**
 * Column picking by touch (backlog item 5). No DOM and no simulation here: it
 * turns a finger's path into the column that releasing would pick.
 *
 * Why it is not a plain "nearest column to the finger": on screen the columns sit
 * only 27 to 33 px apart vertically (floor spacing x world scale), so no map from
 * finger position to column can give every column a 44 px target. Instead:
 *   1. Touch-down acquires the nearest column within ACQUIRE_PX of the finger.
 *   2. That acquisition anchors the finger. From then on the target moves one
 *      column for every `stepX` / `stepY` px of finger travel, each at least
 *      TARGET_PX, so the finger has a TARGET_PX x TARGET_PX cell for every
 *      column (the anchor's own cell is centred on the touch-down point).
 *   3. A cell outside the building is no target; releasing there picks nothing.
 * Units are CSS px; assumption: 1 pt = 1 CSS px, as in DECISIONS.md (item 4).
 */

/** Smallest target for any column, px (the 44 pt guideline). */
export const TARGET_PX = 44;
/** How far from a column's centre a touch-down still acquires it, px. An assumption, to be tuned in study S4. */
export const ACQUIRE_PX = 44;
/**
 * How long a finger must rest on a rigged column to open its charge's editor
 * instead of removing the charge on release, ms. Assumption: 500 ms, well over
 * a deliberate tap and in the range of common long-press timeouts; the playtest's
 * `pick_up.ms` on rigged columns can tune it.
 */
export const HOLD_MS = 500;
/** How far the finger may travel during that hold and still count as resting, px. Assumption: a fingertip's wobble, well under one 44 px target. */
export const HOLD_SLOP_PX = 10;

export interface ColumnPoint {
  floor: number;
  ci: number;
  /** Drawn centre, in the same px space as the finger. */
  x: number;
  y: number;
}

export interface PickTarget {
  floor: number;
  ci: number;
}

export interface PickConfig {
  /** Floors in the building and columns per floor. */
  floors: number;
  columns: number;
  /** Finger travel per column step, px (use `steps()`). */
  stepX: number;
  stepY: number;
  acquire?: number;
}

/** Finger travel per step: the drawn spacing, but never under TARGET_PX. */
export function steps(drawnBayPx: number, drawnFloorPx: number): {stepX: number; stepY: number} {
  return {stepX: Math.max(TARGET_PX, drawnBayPx), stepY: Math.max(TARGET_PX, drawnFloorPx)};
}

/** What the app needs of a picker: the column a release would pick, and whether a column has been acquired. */
export interface Picker {
  target: PickTarget | null;
  anchor: {x: number; y: number; floor: number; ci: number} | null;
  down(x: number, y: number): PickTarget | null;
  move(x: number, y: number): PickTarget | null;
}

/**
 * The direct alternative for the playtest's S4 comparison: the target is always
 * the column whose drawn centre is nearest the finger, within `acquire` px, with
 * no anchoring and no sliding step. On screen the columns are only 27 to 33 px
 * apart vertically, so this gives each a target smaller than 44 px tall; that is
 * what the comparison with `ColumnPicker` is for. Same acquire distance as
 * `ColumnPicker`, so a bare tap behaves alike in both.
 */
export class DirectPicker implements Picker {
  target: PickTarget | null = null;
  anchor: {x: number; y: number; floor: number; ci: number} | null = null;
  private readonly acquire: number;
  private readonly columns: () => readonly ColumnPoint[];

  constructor(columns: () => readonly ColumnPoint[], acquire: number = ACQUIRE_PX) {
    this.columns = columns;
    this.acquire = acquire;
  }

  down(x: number, y: number): PickTarget | null {
    this.anchor = null;
    return this.move(x, y);
  }

  move(x: number, y: number): PickTarget | null {
    let best: ColumnPoint | null = null, bd = this.acquire;
    for (const p of this.columns()) {
      const d = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    // `anchor` says only that a column has been reached, as the app uses it for its prompt.
    if (best && !this.anchor) this.anchor = {x, y, floor: best.floor, ci: best.ci};
    return (this.target = best ? {floor: best.floor, ci: best.ci} : null);
  }
}

export class ColumnPicker implements Picker {
  /** The column that releasing now would pick, or null (off every target). */
  target: PickTarget | null = null;
  /** Where the finger acquired a column; null until it has. */
  anchor: {x: number; y: number; floor: number; ci: number} | null = null;
  private readonly cfg: Required<PickConfig>;
  private readonly columns: () => readonly ColumnPoint[];

  /** `columns` gives the drawn centres; it is asked only while no column has been acquired. */
  constructor(cfg: PickConfig, columns: () => readonly ColumnPoint[]) {
    this.cfg = {acquire: ACQUIRE_PX, ...cfg};
    this.columns = columns;
  }

  down(x: number, y: number): PickTarget | null {
    this.anchor = null;
    this.target = null;
    return this.update(x, y);
  }

  move(x: number, y: number): PickTarget | null {
    return this.update(x, y);
  }

  private update(x: number, y: number): PickTarget | null {
    const c = this.cfg;
    if (!this.anchor) {
      let best: ColumnPoint | null = null, bd = c.acquire;
      for (const p of this.columns()) {
        const d = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      if (best) this.anchor = {x, y, floor: best.floor, ci: best.ci};
    }
    const a = this.anchor;
    if (!a) return (this.target = null);
    const ci = a.ci + Math.floor((x - a.x) / c.stepX + 0.5);
    const floor = a.floor - Math.floor((y - a.y) / c.stepY + 0.5);
    return (this.target = floor >= 0 && floor < c.floors && ci >= 0 && ci < c.columns ? {floor, ci} : null);
  }
}
