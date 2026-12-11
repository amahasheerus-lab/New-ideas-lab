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
  /** Budget left. */
  left: number;
  /** Points tallied during the collapse. */
  liveScore: number;
}

export interface Scored {
  /** The structure came down: less than 30% still above two floors. */
  ok: boolean;
  stars: number;
  score: number;
}

export function scoreRound(e: EndState): Scored {
  const ok = e.standing < 0.3;
  let stars = 0;
  if (ok && e.zone >= 0.6) stars = 1;
  if (stars && e.zone >= 0.8 && !e.neighborHit) stars = 2;
  if (stars === 2 && e.zone >= 0.9 && e.charges <= e.par) stars = 3;
  if (e.neighborHit) stars = Math.min(stars, 1);
  const score = ok
    ? Math.round(e.zone * 10000 + (e.neighborHit ? 0 : 2500) + e.left + e.liveScore)
    : Math.round(e.liveScore / 2);
  return {ok, stars, score};
}

/** The results sheet's tag and title (L397-398). */
export function resultText(r: {ok: boolean; neighborHit: boolean; zone: number; simT: number}): {tag: string; title: string} {
  const tag = !r.ok ? 'STRUCTURE HELD' : r.neighborHit ? 'DOWN, WITH DAMAGE' : 'SITE CLEARED';
  const title = !r.ok ? 'STILL STANDING' : r.zone < 0.6 ? 'MISSED THE ZONE' : 'DOWN IN ' + r.simT.toFixed(1) + 's';
  return {tag, title};
}
