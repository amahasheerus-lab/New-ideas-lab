/**
 * Seeded random numbers: mulberry32, the generator the council's harness put in
 * place of Math.random (council-review/harness/init.js). Integer-only, so every
 * engine produces the same sequence. Returns doubles in [0, 1).
 */
export interface Rng {
  next(): number;
}

export class Mulberry32 implements Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  next(): number {
    let s = this.s | 0;
    s = (s + 0x6d2b79f5) | 0;
    this.s = s;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
