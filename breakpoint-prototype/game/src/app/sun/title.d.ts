/** The title's demolition (title.js): the word BREAKPOINT on six stilts, its own small physics world, separate from the game's simulation. */
export declare class TitleSim {
  /** 'plan' until detonate(), then 'fall', then 'done'. */
  state: 'plan' | 'fall' | 'done';
  /** Seconds simulated since detonate(). */
  simT: number;
  /** The packs' anchors, one per stilt. */
  packs(): {x: number; y: number}[];
  detonate(): void;
  tick(): void;
  readonly bodies: unknown[];
  readonly events: {type: string; [k: string]: unknown}[];
  burst: boolean;
}
