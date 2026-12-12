/** Settings of the playtest build. Values marked "assumption" are choices, not measurements; change them here. */
import {LEVELS} from '../../sim/levels.ts';

/** Version of the event log's shape; written into the first event of every session. */
export const LOG_VERSION = 1;

/** Sites per part: all of them, in order. */
export const SITE_COUNT = LEVELS.length;

/**
 * The free-choice period at the end: the longest it runs, in milliseconds.
 * Assumption: 4 minutes is long enough to see whether a participant stays with
 * one mode, short enough for a 20 to 30 minute session. The participant may stop sooner.
 */
export const FREE_CHOICE_MAX_MS = 4 * 60_000;

/** A participant code: letters, digits and hyphens, 2 to 12 characters. A code, not a name. */
export const CODE_PATTERN = /^[A-Za-z0-9-]{2,12}$/;

/** The longest a facilitator note may be, in characters. The log keeps free text from facilitator notes only. */
export const NOTE_MAX = 500;

/** The most characters one `notes` event holds (the end screen's Session notes box); longer text is split at line breaks into several events. */
export const SESSION_NOTES_MAX = 5000;

/** How long the facilitator's hidden corner control must be held, in milliseconds (assumption: long enough that a stray touch never opens it). */
export const FACILITATOR_HOLD_MS = 1200;

/** localStorage keys. The playtest never touches the game's own `bp-proto` entry. */
export const STORE_PREFIX = 'bp-playtest/';
