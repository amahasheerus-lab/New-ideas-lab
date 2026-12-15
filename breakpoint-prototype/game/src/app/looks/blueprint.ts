/**
 * Blueprint: the game's own look, and the default. Dark navy sky with a dot grid,
 * flat cream blocks, neon cyan-to-orange load colours, an orange striped drop zone.
 * Every value here is the one render.ts and effects.ts used before looks existed;
 * there are no painters, so the renderer draws it exactly as before.
 */
import type {Look} from './types.ts';

export function mix(a: string, b: string, t: number): string {
  const p = (s: string) => [1, 3, 5].map((k) => parseInt(s.substr(k, 2), 16));
  const A = p(a), B = p(b);
  return 'rgb(' + A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',') + ')';
}

/** The blueprint load ramp: cyan (calm) to orange to red (critical). */
export const heat = (v: number) => (v < 0.55 ? mix('#4FE3F0', '#FF8A3D', v / 0.55) : mix('#FF8A3D', '#FF2E63', (v - 0.55) / 0.45));

export const blueprint: Look = {
  name: 'blueprint',
  label: 'Blueprint',
  blurb: 'The current look: dark navy sky, flat cream blocks, neon load colours.',
  bg: '#141729',
  gridDot: '#2B3156',
  halo: 'rgba(35,41,71,.75)',
  ground: {top: '#343A5C', side: '#2D3352', lip: '#3C4366', soil: '#7A5A42', strata: '#5C4332'},
  zone: {fill: 'rgba(255,91,46,.16)', edge: '#FF5B2E', stripe: '#FF5B2E', gap: '#141729', label: '#F3EEE4'},
  tree: {trunk: '#5C4332', dark: '#3FA587', light: '#5FC9A8'},
  facade: {wall: '#1E3446', lit: '#FFD47A', dark: '#2D5A75'},
  body: {col: '#C2B8A6', rubble: '#B9AF9E', slab: '#D8D0C2', reinforced: '#7E776C', top: '#EFE9DD', side: '#9F9584'},
  heat,
  loadView: 'paint',
  neighbour: {front: '#E9A93A', top: '#FFC857', side: '#C98A26', awning: '#E25C3C', stripe: '#FFFFFF', window: '#FFD47A', door: '#7A3B22'},
  marker: {halo: 'rgba(255,91,46,.25)', charge: '#FF5B2E', kick: '#FFC857', outline: '#141729', number: '#141729', selected: '#4FE3F0', arrow: '#FFC857', arrowOutline: '#141729'},
  target: {add: '#F3EEE4', edit: '#4FE3F0', nobudget: '#FFC857', outline: '#141729'},
  flash: '255,236,210',
  fx: {
    dust: ['#E8DCC8', '#D6C8B0', '#F3ECDF'],
    concrete: ['#CFC6B6', '#B9AF9E', '#A49A8A', '#D8D0C2', '#8F8676'],
    splitDust: '#E2D6C2',
    chip: '#CFC6B6',
    glassLit: '#FFD47A',
    glass: '#6FB6D6',
    sparks: ['#FF5B2E', '#FFD47A'],
    ring: '#FFD47A',
    ringKick: '#FFC857',
  },
  pops: {map: {}, ink: '#141729'},
  css: {'--bg': '#141729', '--reinf': '#7E776C', '--ttl-shadow': 'none', '--ttl-ink': '#F3EEE4', '--ttl-sub': '#FF7A55'},
};
