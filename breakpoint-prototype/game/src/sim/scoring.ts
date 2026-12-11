/**
 * Round scoring, as in index.html finish() (L382-398). Pure functions, so the
 * rules can be tested and changed (backlog item 6) without running physics.
 */

export interface EndState {
  /** Share of the tower's area whose centre lies inside the zone, 0..1. */
  zone: number;
  /** Share of the tower's area still above two floors, 0..1. */
  standing: number;
  neighborHit: boolean;
  /** Charges in the plan. */
  charges: number;
  par: number;
}

/** Points per part of the score. Each part belongs to one star criterion (item 6). */
export const POINTS = {
  /** Awarded in proportion to the share of rubble in the zone (stars 1 to 3 set thresholds on it). */
  footprint: 10000,
  /** Star 2 needs no neighbour hit. */
  clean: 2500,
  /** Star 3 needs charges within par. */
  par: 1500,
} as const;

/** Share of rubble in the zone that each star needs. The star rules are unchanged from the prototype. */
export const STAR_ZONE = [0.6, 0.8, 0.9] as const;
/** The structure counts as down when less than this share of it is still above two floors. */
export const DOWN_BELOW = 0.3;

export interface ScoreParts {
  footprint: number;
  clean: number;
  par: number;
}

export interface Scored {
  /** The structure came down: less than 30% still above two floors. */
  ok: boolean;
  stars: number;
  /** The sum of `parts`; 0 when the structure held. */
  score: number;
  parts: ScoreParts;
}

export function scoreRound(e: EndState): Scored {
  const ok = e.standing < DOWN_BELOW;
  let stars = 0;
  if (ok && e.zone >= 0.6) stars = 1;
  if (stars && e.zone >= 0.8 && !e.neighborHit) stars = 2;
  if (stars === 2 && e.zone >= 0.9 && e.charges <= e.par) stars = 3;
  if (e.neighborHit) stars = Math.min(stars, 1);
  // One score, in points, that is the sum of three parts. A held structure scores nothing.
  const parts: ScoreParts = ok
    ? {footprint: Math.round(e.zone * POINTS.footprint), clean: e.neighborHit ? 0 : POINTS.clean, par: e.charges <= e.par ? POINTS.par : 0}
    : {footprint: 0, clean: 0, par: 0};
  return {ok, stars, score: parts.footprint + parts.clean + parts.par, parts};
}

/**
 * The prototype's score (index.html L394-396): zone share, a no-damage bonus, the
 * budget left (money) and a tally that paid for every blast and landed fragment.
 * Kept only for the compatibility mode that proves the extraction was faithful.
 */
export function prototypeScore(e: EndState & {left: number; liveScore: number}): number {
  const ok = e.standing < 0.3;
  return ok ? Math.round(e.zone * 10000 + (e.neighborHit ? 0 : 2500) + e.left + e.liveScore) : Math.round(e.liveScore / 2);
}

/** The results sheet's tag and title (L397-398). */
export function resultText(r: {ok: boolean; neighborHit: boolean; zone: number; simT: number}): {tag: string; title: string} {
  const tag = !r.ok ? 'STRUCTURE HELD' : r.neighborHit ? 'DOWN, WITH DAMAGE' : 'SITE CLEARED';
  const title = !r.ok ? 'STILL STANDING' : r.zone < 0.6 ? 'MISSED THE ZONE' : 'DOWN IN ' + r.simT.toFixed(1) + 's';
  return {tag, title};
}
