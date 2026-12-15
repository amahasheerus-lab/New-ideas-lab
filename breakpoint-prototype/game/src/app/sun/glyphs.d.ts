/** One outline: its advance width and height in design units, and its closed contours as flat x,y lists. */
export interface Glyph {
  w: number;
  h: number;
  c: number[][];
}
/** The design's letters (the title's ten, keyed by row and letter) and numerals, from Anybody (SIL Open Font License 1.1: OFL.txt). */
export declare const G: {readonly letters: Readonly<Record<string, Glyph>>; readonly num: Readonly<Record<string, Glyph>>};
