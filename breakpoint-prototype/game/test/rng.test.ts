import {describe, expect, it} from 'vitest';
import {Mulberry32} from '../src/sim/rng.ts';

describe('seeded random numbers', () => {
  it('reproduces the council harness generator (init.js) exactly', () => {
    const r = new Mulberry32(1);
    expect(Array.from({length: 5}, () => r.next())).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522, 0.9810509674716741, 0.9683778982143849]);
  });

  it('treats the seed as an unsigned 32-bit integer', () => {
    const r = new Mulberry32(0xdeadbeef);
    expect(Array.from({length: 3}, () => r.next())).toEqual([0.9413696140982211, 0.26719574979506433, 0.772033357527107]);
  });

  it('stays in [0, 1)', () => {
    const r = new Mulberry32(42);
    for (let i = 0; i < 100000; i++) {
      const x = r.next();
      expect(x >= 0 && x < 1).toBe(true);
    }
  });
});
