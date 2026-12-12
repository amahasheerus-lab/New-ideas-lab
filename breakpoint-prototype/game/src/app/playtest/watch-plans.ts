/**
 * Watch-only mode: the plans it plays, per site. Same sites, same screen, no planning.
 *
 * The watch-only part plays all four plans of each site, in the order listed
 * (16 clips; Next goes to the site's next clip, and after the fourth to the next
 * site), so every participant sees the same demolitions in the same order. In the
 * free-choice period the clips rotate, never the same one twice in a row on a
 * site; WATCH AGAIN replays the clip just shown. Each plan carries the result the game
 * gives it; test/playtest-plans.test.ts re-runs them on the simulation and fails
 * if a result differs. Why these plans: DECISIONS.md, 2026-12-12, watch-only plans.
 *
 * Plan ids follow test/lib/plans.ts (C = Charge, K = Kicker, the digit is the
 * floor, L/M/R the column, "@ms" the firing time, "/compass" the aim).
 */
import type {Step} from '../tele.ts';

export interface WatchPlan {
  /** Plan id in the notation of test/lib/plans.ts. */
  id: string;
  steps: readonly Step[];
  /** What the game gives this plan on this site (re-checked by the test). */
  expect: {stars: number; cleared: boolean; hit: boolean};
  /** In words, for the analysis: why it is in the set. */
  why: string;
}

const c = (floor: number, ci: number): Step => ({floor, ci, tool: 'charge'});
const k = (floor: number, ci: number, at?: number, aim?: number): Step => ({floor, ci, tool: 'kick', at: at ?? null, aim: aim ?? null});

/** Indexed like LEVELS: Signal House, Plinth Block, Core Wall, Parkside Tower. */
export const WATCH_PLANS: readonly (readonly WatchPlan[])[] = [
  [
    {id: 'C0R', steps: [c(0, 2)], expect: {stars: 3, cleared: true, hit: false}, why: 'the intended par plan: three stars'},
    {id: 'C0L', steps: [c(0, 0)], expect: {stars: 0, cleared: false, hit: false}, why: 'the wrong side: the tower stays standing'},
    {id: 'C0R>C0L', steps: [c(0, 2), c(0, 0)], expect: {stars: 2, cleared: true, hit: false}, why: 'right side plus a needless second charge: two stars'},
    {id: 'K0R', steps: [k(0, 2)], expect: {stars: 2, cleared: true, hit: false}, why: 'a Kicker on the right side: two stars'},
  ],
  [
    {id: 'C1L', steps: [c(1, 0)], expect: {stars: 0, cleared: false, hit: false}, why: 'the wrong side: the block stays standing'},
    {id: 'C1R', steps: [c(1, 2)], expect: {stars: 3, cleared: true, hit: false}, why: 'the intended par plan: three stars'},
    {id: 'C1R>C2R', steps: [c(1, 2), c(2, 2)], expect: {stars: 2, cleared: true, hit: false}, why: 'two charges on the zone side: two stars'},
    {id: 'K1R', steps: [k(1, 2)], expect: {stars: 2, cleared: true, hit: false}, why: 'a Kicker on the zone side: two stars'},
  ],
  [
    {id: 'K1M', steps: [k(1, 1)], expect: {stars: 3, cleared: true, hit: false}, why: 'the intended lesson: a Kicker on the middle column'},
    {id: 'C0L', steps: [c(0, 0)], expect: {stars: 0, cleared: false, hit: false}, why: 'a charge on the near side: the building stays standing'},
    {id: 'K1L', steps: [k(1, 0)], expect: {stars: 1, cleared: true, hit: false}, why: 'a Kicker on the wrong side: one star'},
    {id: 'K1M@0/NE', steps: [k(1, 1, 0, 7)], expect: {stars: 3, cleared: true, hit: false}, why: 'the same lesson, fired at once and aimed up and right'},
  ],
  [
    {id: 'K0L', steps: [k(0, 0)], expect: {stars: 1, cleared: true, hit: true}, why: 'a Kicker toward the bakery: the neighbour is hit'},
    {id: 'C0R', steps: [c(0, 2)], expect: {stars: 3, cleared: true, hit: false}, why: 'the intended par plan: three stars'},
    {id: 'C1R', steps: [c(1, 2)], expect: {stars: 2, cleared: true, hit: false}, why: 'one floor up: two stars'},
    {id: 'K1R', steps: [k(1, 2)], expect: {stars: 3, cleared: true, hit: false}, why: 'a Kicker on the far side: three stars'},
  ],
];
