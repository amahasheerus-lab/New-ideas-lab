/** Settings of the playtest build. Values marked "assumption" are choices, not measurements; change them here. */
import {COUNT_BUILD_SITES, LEVELS} from '../../sim/levels.ts';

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
 * 6 when the game became the owner's design ("Let the sun in", DESIGN below; no session was counted on version 5).
 * The session's shape is the same; the game's events changed with the game:
 * - New: `title_load` (cause 'boot', 'intro' or 'again'), `title_skip`, `title_fire` (the title's demolition, which is
 *   the how-to-play: `part_begin` follows it), `det_locked` (a press on the button before anything is rigged),
 *   `retry` (`via` 'again': the button after STILL UP or no stars; 'button': the retry button after a win; `kept`: the
 *   plan came back with it) and `menu_open` with `via` 'end' (the list of sites after the last site, outside a part)
 *   or 'free' (free play opens on the list).
 * - `site_load` carries `hint` (the site shows a flashing column: sites 1 and 3) and no `plan` or `auto`; its causes
 *   are 'title', 'part_start', 'next', 'retry', 'menu' (from the list of sites) and 'test'.
 * - Picking: a tap rigs or clears a column; from site 3 on, a drag of 20 px or more from a column makes a kick aimed
 *   that way. `pick_down` has no `variant`; `would` is 'place', 'remove', 'refused' (steel) or null (off the
 *   building, and no `pick_up` follows). `pick_up` carries `aim` and its `outcome` is 'placed', 'removed', 'swapped'
 *   (a charge replaced by a kick: a `charge_remove` with `via: 'drag'` comes first), 'aimed' (a kick's aim changed:
 *   with an `aim_edit`, `via: 'drag'`), 'reinforced' or 'no-budget'. `pick_cancel` reasons: 'pointercancel',
 *   'covered' (a playtest card opened), 'visibility', 'menu' (the list of sites opened), 'wipe' (the screen changed)
 *   and 'fired' (the tower was detonated mid-touch). There is no `pick_move`, editor (`edit_open`, `edit_close`,
 *   `time_edit`), `tool_select` or `undo`, and `charge_remove.via` is 'tap' or 'drag'.
 * - The button: `det_down` and `det_end` carry `screen` ('title' or 'plan'); `det_end.why` is 'fired', 'released'
 *   (let go before the ring filled) or 'cancelled', with `fill` (0 to 1). `detonate.plan` entries have no `at`
 *   (charges fire together; the design has no timing).
 * - Free play opens on the list of sites without loading one, so `free_end.loads` and `sites` count only sites the
 *   player chose.
 * - `session_start` has `design`, `pickVariant` 'design' and no `versionSource` (the pick-variant table is gone).
 *
 * 7 for the count build (2026-12-17, after the final review; counting starts at P08). Only site 01 flashes its
 * answer (Core Wall no longer does), and sites 02 and 03 have neutral tips. A drag still makes a kick, but the site
 * aims it: the simulation's automatic aim, toward the zone, which the solver validated. `pick_up.aim` is that aim and
 * the new `pick_up.dragAim` is the drag's own direction (0–7, or null). A second drag from a kick changes nothing
 * (`pick_up.outcome` 'unchanged'), so there is no `aim_edit`. New event: `frames`, one for each collapse that
 * reaches its result (frames.ts `FrameRecord` without its own `v` and `at`, which the log's envelope carries: frame gaps p50, p95 and max, the shares over 20 and 33 ms, work p95,
 * the pixel ratios and the viewport). Fields were only added, so version 6 logs still read.
 */
export const LOG_VERSION = 7;

/** The owner's design the game is built from: its Claude Design project's version. */
export const DESIGN = 'let-the-sun-in 1797371882-65e8';

/** How a touch picks a column, as `session_start.pickVariant` records it: the design's (tap to rig, drag from a column to kick). */
export const PICK = 'design';

/** Sites per part: the count build's four, in order. */
export const SITE_COUNT = COUNT_BUILD_SITES;
/** The sites the playtest plays: the count build's four (the game itself has more, PLAN.md item 18). */
export const PLAYTEST_LEVELS = LEVELS.slice(0, SITE_COUNT);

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

/** How long the facilitator's hidden corner control must be held, in milliseconds (assumption: long enough that a stray touch never opens it). */
export const FACILITATOR_HOLD_MS = 1200;

/** localStorage keys. The playtest never touches the game's own `bp-proto` entry. */
export const STORE_PREFIX = 'bp-playtest/';
