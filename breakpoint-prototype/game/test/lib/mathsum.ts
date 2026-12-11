/** Checksums of the deterministic maths over fixed inputs; equal on every engine if the maths is portable. */
import {detSin, detCos, detAtan2, detHypot} from '../../src/sim/detmath.ts';

export function mathChecksums(n = 100_000): Record<string, string> {
  let s = 2026 >>> 0;
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const scales = [1e-9, 1e-4, 0.05, 0.5, 0.8, 1.6, 2.4, 3.2, 10, 100, 1e4, 4e5];
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  const sums: Record<string, number> = {sin: 0x811c9dc5, cos: 0x811c9dc5, atan2: 0x811c9dc5, hypot: 0x811c9dc5};
  const mix = (k: string, x: number) => {
    f[0] = x;
    sums[k] = Math.imul(sums[k] ^ u[0], 0x01000193) >>> 0;
    sums[k] = Math.imul(sums[k] ^ u[1], 0x01000193) >>> 0;
  };
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 2 * scales[i % scales.length];
    const y = (r() - 0.5) * 2 * scales[(i * 7) % scales.length];
    mix('sin', detSin(x));
    mix('cos', detCos(x));
    mix('atan2', detAtan2(y, x));
    mix('hypot', detHypot(x, y));
  }
  return Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, v.toString(16).padStart(8, '0')]));
}
