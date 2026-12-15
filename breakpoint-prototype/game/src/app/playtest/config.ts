/** Settings of the playtest build. Values marked "assumption" are choices, not measurements; change them here. */
import {LEVELS} from '../../sim/levels.ts';

/** Version of the event log's shape; written into the first event of every session. */
/**
 * 2 after the first two pilot sessions (which were version 1): the watch part plays four
 * clips per site and logs which one (`clip`, `planId`) on `site_load` and `detonate`,
 * and codes are stored in upper case. Fields were only added, so version 1 logs still read.
 * 3 after the first real sessions: watch-only moves on by itself, so a watch-mode `site_load`
 * and a watch part's `part_end` carry `auto` (true: the countdown moved on, false: a person
 * tapped NEXT or WATCH AGAIN or jumped), and `session_start` carries `versionSource`
 * ('table': order and pick variant as the code's row in VERSION_TABLE, 'chosen': set by hand).
 * 4 after the first two real sessions were made pilots: the 'satisfying' rating item (ratings version 2),
 * the new VERSION_TABLE (counting starts at P05), and the game layer's presentation pass (a stronger
 * destruction sound and motion, a clearer how-to-play card). No event changed shape; the version
 * marks which logs were played on that build.
 * 5 after the owner's playtest (P05): a second tap on a rigged column removes its charge, so
 * `pick_up.outcome` can be 'removed' (and 'edit' only after a hold, with `hold: true`), `pick_down.would`
 * is 'remove' instead of 'edit', `charge_remove` carries `via: 'tap' | 'editor'` and `refund`,
 * `edit_open` carries `via: 'chip' | 'hold'` and names the charge's firing step `step` (up to version 4 it was `at`,
 * which replaced the event's own time), `undo` carries `undid: 'place' | 'remove'` (Undo can put a
 * removed charge back), and `result` carries `spared` (contacts with a neighbour the hit rule let off).
 * Also from version 5 the session has no watch-only part (the owner's decision of 2026-12-15): `session_start.modeOrder`
 * is ['play'], there is one rating, and the last period is free play only: `free_start` has no `first`, and
 * `free_end` carries `sites` (distinct sites loaded), `loads` and `results` instead of `msPlay`, `msWatch`,
 * `switches` and `lastMode`; a player who stops at the offer gives `free_end` with reason 'declined' and `totalMs` 0.
 */
export const LOG_VERSION = 5;

/** Sites per part: all of them, in order. */
export const SITE_COUNT = LEVELS.length;

/**
 * The free-play period at the end: the longest it runs, in milliseconds.
 * Assumption: 4 minutes is long enough to see whether a participant carries on,
 * short enough for a 20 to 30 minute session. The participant may stop sooner.
 */
export const FREE_CHOICE_MAX_MS = 4 * 60_000;

/** A participant code like P05, T01 or P03B: one or two letters, two or three digits, an optional letter. A code, not a name. Stored in upper case. */
export const CODE_PATTERN = /^[A-Za-z]{1,2}[0-9]{2,3}[A-Za-z]?$/;

/** The longest a facilitator note may be, in characters. The log keeps free text from facilitator notes only. */
export const NOTE_MAX = 500;

/** The most characters one `notes` event holds (the end screen's Session notes box); longer text is split at line breaks into several events. */
export const SESSION_NOTES_MAX = 5000;

/**
 * Watch-only moves on by itself this long after a clip's results card has shown, in milliseconds,
 * doing exactly what NEXT does (the countdown fills the NEXT button). Assumption: the first two
 * real players stopped at the first clip and never found NEXT; 5 s is long enough to read the
 * result and short enough not to feel stuck. It holds while anything pauses the game.
 */
export const WATCH_AUTO_NEXT_MS = 5000;

/**
 * How a facilitator-screen code picks the version: one line per code. Since log version 5 the session
 * is the full game only (the watch-only part was removed), so only the pick variant varies.
 * P01 to P05 are used and not in the table: P02 and P03 are pilots, P04 a check run, P05 the owner's
 * own sessions (check runs), and P01 was never recorded. The variants alternate in pairs from P06,
 * so P06 to P09 give 2 of each, P06 to P13 4 of each, and P06 to P17 6 of each.
 */
export const VERSION_TABLE: Readonly<Record<string, {pick: 'slide' | 'direct'}>> = {
  P06: {pick: 'direct'},
  P07: {pick: 'direct'},
  P08: {pick: 'slide'},
  P09: {pick: 'slide'},
  P10: {pick: 'direct'},
  P11: {pick: 'direct'},
  P12: {pick: 'slide'},
  P13: {pick: 'slide'},
  P14: {pick: 'direct'},
  P15: {pick: 'direct'},
  P16: {pick: 'slide'},
  P17: {pick: 'slide'},
};

/** The version for a code, ignoring case and one trailing restart letter (P06B is P06); null if the code is not in the table. */
export function versionFor(code: string): {pick: 'slide' | 'direct'} | null {
  const c = code.trim().toUpperCase();
  if (Object.hasOwn(VERSION_TABLE, c)) return VERSION_TABLE[c];
  const base = c.replace(/[A-Z]$/, '');
  return base !== c && Object.hasOwn(VERSION_TABLE, base) ? VERSION_TABLE[base] : null;
}

/** How long the facilitator's hidden corner control must be held, in milliseconds (assumption: long enough that a stray touch never opens it). */
export const FACILITATOR_HOLD_MS = 1200;

/** localStorage keys. The playtest never touches the game's own `bp-proto` entry. */
export const STORE_PREFIX = 'bp-playtest/';
