/**
 * Diorama: a stylised toy model on a table. Soft pastel colours, rounded blocks
 * with a plastic sheen, a wooden plinth with felt grass, lollipop trees, and a
 * tilt-shift blur at the top and bottom of the screen. Load is painted on the
 * columns (it is a stylised look), in a softened version of the blueprint ramp.
 */
import {mix} from './blueprint.ts';
import {canvas, local, roundPolyPath, rgba, vgrad} from './paint.ts';
import type {Kit, Look, Pose} from './types.ts';
import type {GameBody} from '../../sim/sim.ts';

/** Calm mint-cyan to apricot to raspberry: the blueprint ramp's hues, softened. */
const heat = (v: number) => (v < 0.55 ? mix('#5CCFD9', '#FF9A55', v / 0.55) : mix('#FF9A55', '#E8466E', (v - 0.55) / 0.45));

const C = {col: '#F2E4CF', slab: '#FBF3E6', rubble: '#EADCC6', reinforced: '#8F86A8', top: '#FFFFFF', side: '#B99BC2', ink: '#4A3A55'};

function sheen(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // a plastic highlight: a soft band along the top and a small specular dot
  ctx.fillStyle = 'rgba(255,255,255,.38)';
  ctx.fillRect(-w / 2 + 1, -h / 2 + 0.8, w - 2, Math.min(2.4, h * 0.3));
  if (w > 6 && h > 6) {
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath();
    ctx.arc(-w / 2 + 2.4, -h / 2 + 2.4, 0.9, 0, 7);
    ctx.fill();
  }
}

export const diorama: Look = {
  name: 'diorama',
  label: 'Diorama',
  blurb: 'Stylised toy model: pastel colours, rounded plastic blocks, a wooden plinth on a table, tilt-shift blur.',
  bg: '#C9DAEE',
  gridDot: null,
  halo: null,
  ground: {top: '#A9DDB6', side: '#C9A27A', lip: '#C6ECCF', soil: '#E1BD93', strata: '#CFA57A'},
  zone: {fill: 'rgba(255,128,110,.28)', edge: '#F2665A', stripe: '#FF7F6E', gap: '#FFF3EA', label: '#5A3A48'},
  tree: {trunk: '#B08463', dark: '#7FCB98', light: '#BDEBC7'},
  facade: {wall: '#9DB9E3', lit: '#FFE3A1', dark: '#6F95C8'},
  body: {col: C.col, rubble: C.rubble, slab: C.slab, reinforced: C.reinforced, top: C.top, side: C.side},
  heat,
  loadView: 'paint',
  neighbour: {front: '#FFD3A0', top: '#FFE9C8', side: '#E8B07E', awning: '#FF8D98', stripe: '#FFFFFF', window: '#BEE3FF', door: '#B9806A'},
  marker: {halo: 'rgba(255,107,87,.3)', charge: '#FF6B57', kick: '#FFC857', outline: C.ink, number: C.ink, selected: '#2AA9B8', arrow: '#FFC857', arrowOutline: C.ink},
  target: {add: '#FFFFFF', edit: '#5CCFD9', nobudget: '#FFC857', outline: C.ink},
  flash: '255,250,245',
  damage: {crack: '#7A4E5A', hole: '#4A3A55', dent: 'rgba(74,58,85,.4)'},
  fx: {
    dust: ['#F4EAE2', '#E8D9CF', '#FFF7F0'],
    concrete: ['#F2E4CF', '#E7D6BE', '#DCC9AE', '#FBF3E6', '#CDB99E'],
    splitDust: '#F0E3D7',
    chip: '#E7D6BE',
    glassLit: '#FFE3A1',
    glass: '#BEE3FF',
    sparks: ['#FF8A6E', '#FFE3A0'],
    ring: '#FFFFFF',
    ringKick: '#FFD27A',
  },
  pops: {map: {'#FF8FA8': '#C2284F', '#FF5B2E': '#FF6B57', '#FF2E63': '#E8466E'}, ink: C.ink},
  css: {'--bg': '#C9DAEE', '--reinf': C.reinforced, '--ttl-shadow': 'none', '--ttl-ink': '#3A2C46', '--ttl-sub': '#B2304A'},
  paint: {
    tiltShift: true,
    backdrop(g, W, H, GY) {
      // a studio wall and the table the model stands on
      const table = GY + 40;
      vgrad(g, 0, 0, W, table, [
        [0, '#B9D3EC'],
        [0.65, '#D9D2EC'],
        [1, '#EED3DC'],
      ]);
      vgrad(g, 0, table, W, H, [
        [0, '#E6CDB6'],
        [1, '#D2B49A'],
      ]);
      // the plinth's soft shadow on the table
      const [c, s] = canvas(64, 16);
      const gr = s.createRadialGradient(32, 8, 0, 32, 8, 32);
      gr.addColorStop(0, rgba('#6E4E5A', 0.35));
      gr.addColorStop(1, rgba('#6E4E5A', 0));
      s.fillStyle = gr;
      s.fillRect(0, 0, 64, 16);
      g.drawImage(c, W * 0.02, table + 4, W * 1.02, 46);
      // soft paper clouds on the wall
      g.fillStyle = 'rgba(255,255,255,.55)';
      for (const [x, y, r] of [[0.2, 0.34, 26], [0.27, 0.32, 20], [0.7, 0.24, 30], [0.79, 0.26, 22]] as const) {
        g.beginPath();
        g.arc(W * x, GY * y + 40, r, 0, 7);
        g.fill();
      }
    },
    tree(k: Kit, x: number, s: number) {
      const ctx = k.ctx;
      ctx.fillStyle = '#B08463';
      ctx.beginPath();
      ctx.roundRect(x - 1.4 * s, -17 * s, 2.8 * s, 17 * s, 1.2 * s);
      ctx.fill();
      ctx.fillStyle = '#7FCB98';
      ctx.beginPath();
      ctx.arc(x, -24 * s, 11 * s, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#A5DDB5';
      ctx.beginPath();
      ctx.arc(x - 2.5 * s, -26.5 * s, 7 * s, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      ctx.arc(x - 5 * s, -29 * s, 2 * s, 0, 7);
      ctx.fill();
    },
    facade(k: Kit, w: number, y0: number, h: number, lit: boolean[]) {
      const ctx = k.ctx;
      ctx.fillStyle = '#9DB9E3';
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 3, y0, w - 6, h, 2);
      ctx.fill();
      const n = Math.max(1, Math.floor((w - 6) / 12)), gap = (w - 6) / n;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = lit[i % 12] ? '#FFE3A1' : '#6F95C8';
        ctx.beginPath();
        ctx.roundRect(-w / 2 + 3 + i * gap + gap / 2 - 3.5, y0 + 6, 7, h - 12, 2.2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.fillRect(-w / 2 + 3 + i * gap + gap / 2 - 2.2, y0 + 7.5, 1.4, h - 16);
      }
    },
    body(k: Kit, b: GameBody, p: Pose, how) {
      const ctx = k.ctx;
      let front = b.kind === 'col' ? C.col : b.kind === 'rubble' ? C.rubble : C.slab;
      if (how.load !== null) front = heat(how.load);
      if (how.reinforced) front = C.reinforced;
      k.prism(p, null, C.top, C.side);
      ctx.fillStyle = front;
      ctx.beginPath();
      roundPolyPath(ctx, p.v, 2.2);
      ctx.fill();
      local(ctx, p, () => {
        sheen(ctx, b.w, b.h);
        if (how.reinforced) {
          // studs, like a toy brick's
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          for (const y of [-b.h * 0.25, 0, b.h * 0.25]) {
            ctx.beginPath();
            ctx.arc(0, y, 1.3, 0, 7);
            ctx.fill();
          }
        }
      });
    },
  },
};
