/**
 * The seam between the game (main.ts) and the playtest layer (playtest/).
 * The game reports what happens through `tele.emit`; without a listener that
 * does nothing, so the ordinary build behaves as before. The playtest layer
 * installs the listener (it records the events) and a host (it decides what
 * Next does, which plan a watch-only round plays, and so on).
 */
import type {Tool} from '../sim/index.ts';

export type Fields = Record<string, unknown>;
export type Listener = (type: string, fields: Fields) => void;

/** One charge of a plan as the app keeps it: column, tool, and its timing and aim (null = default). */
export interface Step {
  floor: number;
  ci: number;
  tool: Tool;
  at?: number | null;
  aim?: number | null;
}

/** Whether the player plans (`play`) or a pre-made plan is played for them (`watch`). */
export type Mode = 'play' | 'watch';
/** How a touch picks a column: item 5's slide, or the nearest column to the finger. */
export type PickVariant = 'slide' | 'direct';

/** What the playtest layer provides to the game. */
export interface Host {
  /** The plan a watch-only round plays on `site`; `cause` is why the site loaded ('retry' replays the same one). */
  watchPlan(site: number, cause: string): Step[] | null;
  /** The Next button on the results sheet (`auto`: pressed by the watch-only countdown, not by a person). True when the host handled it. */
  onNext(site: number, auto: boolean): boolean;
  /** The hint under the tower in watch-only, e.g. with the clip's place in the part. */
  watchHint(site: number): string;
  /** The label of that button, or null for the game's own. */
  nextLabel(site: number): string | null;
  /** The player closed the how-to-play card. */
  onIntroClosed(): void;
}

/** What the game provides to the playtest layer. */
export interface GameApi {
  loadSite(site: number, cause: string, auto?: boolean): void;
  setMode(mode: Mode): void;
  setPickVariant(v: PickVariant): void;
  /** Forgets the stars and scores kept for this session's sites. */
  resetProgress(): void;
  showIntro(): void;
  currentSite(): number;
  setHost(h: Host): void;
  /** The element the playtest's own menu buttons go before (the menu's Resume button, or the sites list's Close). */
  menuBar(): HTMLElement;
  /** Opens the list of sites for free play (`cause` goes in the log). */
  showSites(cause: string): void;
}

let listener: Listener | null = null;
export const tele = {
  emit(type: string, fields: Fields = {}): void {
    listener?.(type, fields);
  },
  listen(l: Listener | null): void {
    listener = l;
  },
};
