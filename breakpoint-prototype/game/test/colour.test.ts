/**
 * The colour maths behind the look review (scripts/lib/colour.ts), checked
 * against published reference values.
 */
import {describe, expect, it} from 'vitest';
import {contrast, de2000, simulate, toLab, type Lab} from '../scripts/lib/colour.ts';

describe('CIEDE2000', () => {
  // Sharma, Wu and Dalal (2005), Table 1: pairs 1-4, 7, 17-22 (L*a*b* in, ΔE00 to four decimals).
  const pairs: [Lab, Lab, number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
    [[50, 2.5, 0], [50, 3.2972, 0], 1.0],
  ];
  it.each(pairs)('%j vs %j is %f', (a, b, want) => {
    expect(de2000(a, b)).toBeCloseTo(want, 4);
    expect(de2000(b, a)).toBeCloseTo(want, 4);
  });
});

describe('sRGB and WCAG contrast', () => {
  it('white on black is 21:1 and a colour against itself 1:1', () => {
    expect(contrast([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 6);
    expect(contrast([79, 227, 240], [79, 227, 240])).toBe(1);
  });
  it('sRGB white is L* 100 with no colour, black is 0', () => {
    const w = toLab([255, 255, 255]);
    expect(w[0]).toBeCloseTo(100, 3);
    expect(Math.abs(w[1]) + Math.abs(w[2])).toBeLessThan(0.01);
    expect(toLab([0, 0, 0])[0]).toBeCloseTo(0, 6);
  });
});

describe('colour-vision simulation (Machado et al. 2009, severity 1)', () => {
  it('keeps greys grey (every matrix row sums to 1)', () => {
    for (const v of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
      for (const g of [0, 64, 128, 200, 255]) {
        const s = simulate([g, g, g], v);
        for (const x of s) expect(Math.abs(x - g)).toBeLessThan(0.6);
      }
    }
  });
  it('makes red and green much closer for protanopia and deuteranopia, but not for tritanopia', () => {
    const red = [220, 40, 40] as [number, number, number], green = [40, 160, 40] as [number, number, number];
    const d = (v: 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia') => de2000(toLab(simulate(red, v)), toLab(simulate(green, v)));
    expect(d('protanopia')).toBeLessThan(d('normal') / 2);
    expect(d('deuteranopia')).toBeLessThan(d('normal') / 2);
    expect(d('tritanopia')).toBeGreaterThan(d('normal') / 2);
  });
});
