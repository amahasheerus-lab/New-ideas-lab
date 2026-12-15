/**
 * Lit 3D (stretch): the same 2D bodies drawn as extruded 3D boxes with real
 * lighting and planar ground shadows in WebGL (../lit3d-gl.ts), under a daylight
 * sky. Trees, markers, effects and labels stay on the 2D canvas. Load is painted
 * on the columns in the blueprint ramp. Without WebGL it falls back to flat
 * drawing in the same colours.
 */
import {heat} from './blueprint.ts';
import {daylight} from './natural.ts';
import type {Look} from './types.ts';

/** Built by a function marked pure, so a build that never shows the looks (the playtest build) leaves them out. */
const make = (): Look => ({
  ...daylight,
  name: 'lit3d',
  label: '3D lit',
  blurb: 'The same bodies as extruded 3D boxes with directional light and ground shadows (WebGL).',
  heat,
  loadView: 'paint',
  ground: {top: '#BDB8AE', side: '#8F8B84', lip: '#D4D0C8', soil: '#6B6E74', strata: '#55585E'},
  zone: {fill: 'rgba(255,110,40,.35)', edge: '#E2551F', stripe: '#F28C28', gap: '#24262B', label: '#FFFFFF'},
  facade: {wall: '#8C5A48', lit: '#F2E0B8', dark: '#7FA6C4'},
  body: {col: '#C9C5BD', rubble: '#B8B3AA', slab: '#D9D5CD', reinforced: '#6F6E6B', top: '#E2DFD8', side: '#8F8B84'},
  css: {...daylight.css, '--bg': '#9CC6EA'},
  paint: {
    tree: daylight.paint!.tree,
    scene3d: 'linear-gradient(#4F93D2 0%, #9CC8EC 45%, #D6E8F3 62%)',
  },
});

export const lit3d: Look = /* @__PURE__ */ make();
