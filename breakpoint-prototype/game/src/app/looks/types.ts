/**
 * A look: every colour, material and background choice the renderer and the
 * effects make, so the same game (same sites, same physics, same plan) can be
 * drawn in different styles. Presentation only: nothing here reads or changes
 * the simulation, and nothing here draws from the cosmetic generator (looks that
 * need texture or scenery use their own fixed-seed generator, see paint.ts).
 *
 * `blueprint` (the game's own look) sets only tokens and no painters, so the
 * renderer takes exactly the path it took before looks existed.
 */
import type {GameBody, Sim} from '../../sim/sim.ts';

export type LookName = 'blueprint' | 'daylight' | 'golden' | 'diorama' | 'cartoon' | 'lit3d';

/** Where a body is drawn this frame: centre, angle and corners (x0, y0, x1, y1, ...), in world units. */
export interface Pose {
  x: number;
  y: number;
  angle: number;
  v: number[];
}

/** What a painter gets: the canvas, the screen and the frame. World painters run with the world transform set. */
export interface Kit {
  ctx: CanvasRenderingContext2D;
  /** Screen size in CSS px, device pixel ratio, world scale. */
  W: number;
  H: number;
  DPR: number;
  sc: number;
  /** Screen y of the ground line (before the camera moves). */
  GY: number;
  sim: Sim;
  /** World x range the screen shows, with a margin (for scenery that fills the width). */
  wx0: number;
  wx1: number;
  /** World y of the screen's bottom edge, with a margin. */
  wyBottom: number;
  /** Clock (ms), for anything that pulses. */
  now: number;
  /** The extruded side faces and front of a body, in the look's colours (the renderer's own prism). */
  prism(p: Pose, front: string | CanvasPattern | CanvasGradient | null, top: string, side: string): void;
}

export interface BodyPaint {
  /** 'col' | 'slab' | 'rubble' */
  kind: GameBody['kind'];
  reinforced: boolean;
  /** Load 0..1 when the load view is on and the round is being planned, else null. */
  load: number | null;
}

export interface Look {
  name: LookName;
  /** Short label for the look picker. */
  label: string;
  /** One line on what the look is. */
  blurb: string;

  /** Screen background. */
  bg: string;
  /** Dot grid colour, or null for none. */
  gridDot: string | null;
  /** The large disc behind the building, or null. */
  halo: string | null;

  ground: {top: string; side: string; lip: string; soil: string; strata: string};
  zone: {fill: string; edge: string; stripe: string; gap: string; label: string};
  tree: {trunk: string; dark: string; light: string};
  facade: {wall: string; lit: string; dark: string};
  body: {col: string; rubble: string; slab: string; reinforced: string; top: string; side: string};
  /** Load colour for 0..1 (calm to critical). */
  heat(v: number): string;
  /** How load is shown with the load view on: painted on the columns, or an engineer's bar over their material. */
  loadView: 'paint' | 'overlay';
  neighbour: {front: string; top: string; side: string; awning: string; stripe: string; window: string; door: string};
  marker: {halo: string; charge: string; kick: string; outline: string; number: string; selected: string; arrow: string; arrowOutline: string};
  target: {add: string; edit: string; nobudget: string; outline: string};
  /** Colours for a hit neighbour's damage (damage-draw.ts) other than the defaults; the torn awning always takes neighbour.awning. */
  damage?: {crack?: string; hole?: string; glass?: string; dent?: string};
  /** Flash colour as "r,g,b". */
  flash: string;
  /** Effects' colours (effects.ts picks from these with the same draws in every look). */
  fx: FxPalette;
  /** Pop-up labels: colour replacements (blueprint colour -> this look's), and the text colour on a filled label. */
  pops: {map: Record<string, string>; ink: string};
  /** CSS custom properties the page follows (the app background and the reinforced swatch in the how-to card). */
  css: Record<string, string>;

  /**
   * Optional painters. Each one replaces the renderer's blueprint drawing of
   * that part; a look without them draws like blueprint, in its own colours.
   */
  paint?: {
    /** Static backdrop in screen space (sky, sun, clouds, skyline), drawn once per resize into a cached canvas. */
    backdrop?(g: CanvasRenderingContext2D, W: number, H: number, GY: number, sc: number): void;
    /** World space, before the ground (for example soft shadows on the ground are drawn after it, see shadows). */
    ground?(k: Kit): void;
    /** Shadows of the bodies on the ground, world space, after the ground and the drop zone. */
    shadows?(k: Kit, bodies: (each: (b: GameBody, p: Pose) => void) => void): void;
    zone?(k: Kit, z0: number, z1: number): void;
    tree?(k: Kit, x: number, s: number): void;
    /** Facade strip under a slab, in the slab's own frame (origin at its centre, unrotated). */
    facade?(k: Kit, w: number, y0: number, h: number, lit: boolean[]): void;
    body?(k: Kit, b: GameBody, p: Pose, how: BodyPaint): void;
    neighbour?(k: Kit, b: GameBody, p: Pose): void;
    /** Filled pop-up label (a blast's name): background shape behind the text. */
    popBox?(k: Kit, x: number, y: number, w: number, size: number, colour: string): void;
    /** Text of a pop-up label. */
    popText?(k: Kit, text: string, x: number, y: number, size: number, colour: string, big: boolean): void;
    /** Screen space, after everything else (grading, haze). */
    overlay?(k: Kit): void;
    /** Stroke width for outlines (cartoon), world units; 0 or absent for none. */
    outline?: number;
    outlineColour?: string;
    /** A tilt-shift blur at the top and bottom of the screen (CSS backdrop blur over the canvas). */
    tiltShift?: boolean;
    /** Draw the ground, the drop zone, the building and the neighbours as lit 3D boxes in WebGL (lit3d-gl.ts), behind the 2D canvas; the value is the CSS background (the sky) behind them. */
    scene3d?: string;
  };
}

export interface FxPalette {
  dust: [string, string, string];
  concrete: [string, string, string, string, string];
  /** Dust from a split piece, chips from it, glass chips (lit window, pane), sparks (two), rings (charge, kicker). */
  splitDust: string;
  chip: string;
  glassLit: string;
  glass: string;
  sparks: [string, string];
  ring: string;
  ringKick: string;
}
