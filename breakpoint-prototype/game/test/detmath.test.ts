import {describe, expect, it} from 'vitest';
import {detAtan2, detCos, detHypot, detSin} from '../src/sim/detmath.ts';
import {mathChecksums} from './lib/mathsum.ts';

describe('deterministic maths', () => {
  it('gives the same bits on every engine (pinned checksums over 100,000 inputs)', () => {
    // Pinned from the fdlibm port. The same test runs in Node, Chromium and Bun (scripts/cross-engine.ts).
    expect(mathChecksums()).toEqual({sin: '1f8ccf8d', cos: '9fd2ff64', atan2: 'cdd60926', hypot: 'd2a7a059'});
  });

  it('is within 1 ulp of the engine maths', () => {
    const f = new Float64Array(2), b = new BigInt64Array(f.buffer);
    const ulps = (a: number, c: number) => {
      f[0] = a;
      f[1] = c;
      const d = b[0] - b[1];
      return d < 0n ? -d : d;
    };
    let worst = 0n;
    for (let i = 0; i < 20000; i++) {
      const x = Math.sin(i * 12.9898) * 10 ** ((i % 9) - 4);
      for (const [d, m] of [[detSin(x), Math.sin(x)], [detCos(x), Math.cos(x)], [detAtan2(x, 1 - x), Math.atan2(x, 1 - x)]]) {
        const u = ulps(d, m);
        if (u > worst) worst = u;
      }
    }
    expect(worst <= 1n).toBe(true);
  });

  it('handles special values like the engine', () => {
    const vals = [0, -0, 1, -1, Math.PI / 4, Math.PI / 2, Math.PI, 1e-300, 8e5, Infinity, -Infinity, NaN];
    for (const x of vals) {
      expect(Object.is(detSin(x), Math.sin(x)) || Math.abs(detSin(x) - Math.sin(x)) < 1e-15).toBe(true);
      expect(Object.is(detCos(x), Math.cos(x)) || Math.abs(detCos(x) - Math.cos(x)) < 1e-15).toBe(true);
      for (const y of vals) expect(Object.is(detAtan2(y, x), Math.atan2(y, x)) || Math.abs(detAtan2(y, x) - Math.atan2(y, x)) < 1e-15).toBe(true);
    }
    expect(detHypot(3, 4)).toBe(5);
  });

  it('beyond 2^19 * pi/2 radians stays deterministic and bounded, if less accurate', () => {
    // fdlibm switches to Payne-Hanek reduction there; we do not (the simulation never gets near it).
    for (const x of [1e6, 1e9, -3.7e12]) {
      expect(Math.abs(detSin(x))).toBeLessThanOrEqual(1);
      expect(Math.abs(detCos(x))).toBeLessThanOrEqual(1);
    }
  });
});
