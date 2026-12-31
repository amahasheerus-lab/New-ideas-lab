/**
 * The typed boundary of the design's controller (game.js), for the page (main.ts) and the tests.
 * The controller is the owner's design, kept as JavaScript; these are the parts the rest of the game uses.
 */
import type {Sim, Tool} from '../../sim/index.ts';
import type {NeighbourDamage} from '../collateral.ts';

export type Screen = 'title' | 'plan' | 'fall' | 'result' | 'held' | 'sites' | 'wipe';
export type Face = 'shut' | 'hold' | 'locked' | 'next' | 'done' | 'again';

/** What the controller says about the screen around the canvas; each call carries only what changed, the page keeps the rest. */
export interface SunUi {
  screen?: Screen;
  face?: Face;
  site?: number;
  armed?: boolean;
  holding?: boolean;
  /** The button is held long enough: let go to fire. */
  full?: boolean;
  /** Early releases so far on this screen (the "Keep holding" cue). */
  early?: number;
  /** The blast doors over the button are open. */
  doors?: boolean;
  no?: string;
  name?: string;
  tip?: string;
  left?: number;
  used?: number;
  par?: number;
  stars?: number;
  score?: number;
  showMoney?: boolean;
  head?: string;
  sub?: string;
  /** Best stars per site. */
  all?: number[];
  /** The host's label for the button after a win, or null for the design's own. */
  label?: string | null;
  sound?: boolean;
  from?: string;
}

/** The sound the controller plays: the design's voices for the interface, the game's engine for the destruction (voices.ts). */
export interface SunVoices {
  readonly on: boolean;
  wake(): void;
  play(voice: string, v?: number): void;
  blast(x: number, first: boolean, kick: boolean): void;
  crack(x: number, big: boolean): void;
  thud(x: number, speed: number, size: number): void;
  glass(x: number): void;
  roar(level: number): void;
  slow(on: boolean): void;
  set(on: boolean): void;
  close(): void;
}

/** A contact with a neighbour, as shown: where, the neighbour's centre, and what it did. */
export interface TouchShown {
  x: number;
  y: number;
  nx: number;
  show: 'hit' | 'hit-again' | 'spared';
}

/** The bakery's damage, from the game's collateral code. */
export interface Neighbours {
  attach(sim: Sim): void;
  detach(): void;
  /** The contacts since the last call, with their sounds already played. */
  touches(): TouchShown[];
  damage(b: {id: number}): NeighbourDamage | null;
  /** Contacts the hit rule let off this round. */
  spared(): number;
  update(dt: number): void;
}

/** The playtest's host, as the controller asks it. */
export interface SunHost {
  onNext(site: number, auto: boolean): boolean;
  nextLabel(site: number): string | null;
}

export interface GameOptions {
  sound: SunVoices;
  log?: (type: string, fields: Record<string, unknown>) => void;
  host?: () => SunHost | null;
  nb?: Neighbours;
  /** After the ticks of a frame while the collapse runs: thuds, rumble and settling. */
  feel?: (sim: Sim) => void;
  /** The collapse has ended. */
  done?: (sim: Sim) => void;
  /** The title's demolition has ended; true when the page took it from there. */
  onTitleDone?: () => boolean;
  /** True while something covers the game (time does not run). */
  paused?: () => boolean;
  onFrame?: (game: Game) => void;
  /** No animation frames: the caller steps and draws. */
  manual?: boolean;
  scale?: number;
  /** How many of LEVELS this build plays, in order (PLAN.md item 18); absent: all of them. */
  sites?: number;
  /** Stars and best scores kept between visits; absent in the playtest builds. */
  progress?: {load(): {stars: number[]; best: number[]} | null; save(stars: number[], best: number[]): void};
}

export declare class Game {
  constructor(cv: HTMLCanvasElement, onUI: (ui: SunUi) => void, o: GameOptions);
  readonly mode: 'title' | 'plan' | 'fall' | 'result' | 'held' | 'sites';
  /** The sites list's scroll, in CSS pixels: the bands drawn behind it follow it. */
  scrollY: number;
  /** When the page was last touched, in game seconds: the battery saver draws every frame for a while after. */
  tTouch: number;
  readonly site: number | undefined;
  readonly sim: Sim | null;
  readonly title: {readonly state: 'plan' | 'fall' | 'done'} | null;
  /** Seconds the game has run. */
  readonly t: number;
  /** How full the button's ring is, 0 to 1. */
  readonly hold: number;
  /** How far the button's cap is pressed in, 0 to 1. */
  readonly press: number;
  /** The scale of the button and the bottom of the screen. */
  readonly k: number;
  readonly bump: number;
  readonly calm: boolean;
  readonly wipe: object | null;
  readonly stars: number[];
  readonly W: number;
  readonly H: number;
  destroy(): void;
  loadSite(site: number, cause: string): void;
  intro(): void;
  resetProgress(): void;
  showSites(cause: string): void;
  down_(x: number, y: number, pointer?: string): void;
  move_(x: number, y: number): void;
  up_(x?: number, y?: number): void;
  cancelDrag_(reason?: string): void;
  press_(pointer?: string): void;
  release_(): void;
  cancel_(): void;
  next(): void;
  retry(via?: string): void;
  openSites(): void;
  closeSites(): void;
  goSite(site: number): void;
  sound(on: boolean): void;
  /** Redraws the charges and the money after the plan changed outside a touch (the test hook). */
  sync(): void;
  fire(): void;
  step(dt: number): void;
  frame(): void;
  /** The column under a point on the canvas (CSS pixels), or null. */
  pick(x: number, y: number): {floor: number; ci: number} | null;
  readonly cam: {x: number; y: number; s: number; cx: number; cy: number};
}

export declare const COPY: readonly {readonly no: string; readonly name: string; readonly tip: string; readonly tip2?: string}[];
export declare function bandOf(painter: unknown, site: number, x: number, y: number, w: number, h: number, o: Record<string, unknown>): void;
export type {Tool};
