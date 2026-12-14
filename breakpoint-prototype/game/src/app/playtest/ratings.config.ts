/**
 * The short rating screen shown after each part.
 *
 * Confirmed by Claude on 2026-12-14 under the owner's delegation, after the first sessions
 * (version 1 was confirmed on 2026-12-12; version 2 adds `satisfying`; see DECISIONS.md);
 * the owner may still change them before the next session.
 * These items are in plain words, written for this prototype. They are not
 * taken from any published questionnaire or scale, and nothing recorded with
 * them may be described as one, or by the name of any published instrument.
 * Change them here only. Any change that alters meaning needs a new `RATINGS_VERSION`,
 * which is written into every session's log so ratings from different versions
 * are never pooled by mistake.
 */
import type {Mode} from '../tele.ts';

export const RATINGS_VERSION = '2';

/** The response scale: whole numbers from 1 to this value, each button labelled only at the two ends. */
export const SCALE = {min: 1, max: 5, low: 'Not at all', high: 'Very much'} as const;

export interface RatingItem {
  /** Stable key in the log. */
  id: string;
  /** The statement, per mode (watching and playing may need different words). */
  text: Record<Mode, string>;
  /** Which parts ask it. */
  modes: readonly Mode[];
}

export const RATING_ITEMS: readonly RatingItem[] = [
  {id: 'enjoy', text: {play: 'I enjoyed this part.', watch: 'I enjoyed this part.'}, modes: ['play', 'watch']},
  {id: 'satisfying', text: {play: 'Watching the buildings fall was satisfying.', watch: 'Watching the buildings fall was satisfying.'}, modes: ['play', 'watch']},
  {id: 'more', text: {play: 'I would like to carry on with this.', watch: 'I would like to carry on with this.'}, modes: ['play', 'watch']},
  {id: 'curious', text: {play: 'I wanted to see what would happen next.', watch: 'I wanted to see what would happen next.'}, modes: ['play', 'watch']},
  {id: 'why', text: {play: 'I could tell why each building fell the way it did.', watch: 'I could tell why each building fell the way it did.'}, modes: ['play', 'watch']},
  {id: 'control', text: {play: 'What I did made a difference to how the building fell.', watch: 'What I did made a difference to how the building fell.'}, modes: ['play']},
  {id: 'touch', text: {play: 'It was easy to put a charge on the column I meant.', watch: 'It was easy to put a charge on the column I meant.'}, modes: ['play']},
];

/** The items a part asks, in order. */
export const itemsFor = (mode: Mode): readonly RatingItem[] => RATING_ITEMS.filter((i) => i.modes.includes(mode));
