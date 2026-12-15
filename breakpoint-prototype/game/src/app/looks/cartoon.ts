/**
 * Cartoon: stylised slapstick. Bold dark outlines on everything solid, saturated
 * flat colours, a flat two-tone sky with an outlined sun and clouds, grass on
 * a cut-away of earth, and comic lettering for the blasts (a starburst behind
 * the word). Load is painted on the columns in the blueprint ramp.
 */
import {heat} from './blueprint.ts';
import {GROUND_DEPTH as D, OY, bandPath, local, vgrad} from './paint.ts';
import type {Kit, Look} from './types.ts';

const INK = '#1B1530';
const LINE = 1.5;

function outlined(ctx: CanvasRenderingContext2D, fill: string, width = LINE): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** Puffy cloud: circles outlined as one shape (all outlines first, then all fills). */
function puff(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const c: [number, number, number][] = [[-22, 4, 14], [-6, -6, 18], [14, -2, 15], [28, 6, 11], [4, 8, 14]];
  g.fillStyle = INK;
  for (const [dx, dy, r] of c) {
    g.beginPath();
    g.arc(x + dx * s, y + dy * s, r * s + 2.5, 0, 7);
    g.fill();
  }
  g.fillStyle = '#FFFFFF';
  for (const [dx, dy, r] of c) {
    g.beginPath();
    g.arc(x + dx * s, y + dy * s, r * s, 0, 7);
    g.fill();
  }
}

export const cartoon: Look = {
  name: 'cartoon',
  label: 'Cartoon',
  blurb: 'Stylised slapstick: bold outlines, saturated colours, comic lettering for blasts.',
  bg: '#3DB8FF',
  gridDot: null,
  halo: null,
  ground: {top: '#5BD35B', side: '#8A4A22', lip: '#3FB043', soil: '#B86B3A', strata: '#9A5530'},
  zone: {fill: 'rgba(255,77,46,.30)', edge: INK, stripe: '#FF4D2E', gap: '#FFE45C', label: '#FFFFFF'},
  tree: {trunk: '#7A3E1E', dark: '#2FB36A', light: '#7CE08A'},
  facade: {wall: '#2F64D8', lit: '#FFE45C', dark: '#9FE8FF'},
  body: {col: '#F7D49A', rubble: '#EFC58A', slab: '#FFF4DA', reinforced: '#6E6488', top: '#FFFFFF', side: '#E0A060'},
  heat,
  loadView: 'paint',
  neighbour: {front: '#FFB23E', top: '#FFD36B', side: '#E0841A', awning: '#FF3B5C', stripe: '#FFFFFF', window: '#9FE8FF', door: '#7A2E1E'},
  marker: {halo: 'rgba(255,77,46,.32)', charge: '#FF4D2E', kick: '#FFD23F', outline: INK, number: INK, selected: '#FFFFFF', arrow: '#FFD23F', arrowOutline: INK},
  target: {add: '#FFFFFF', edit: '#4FE3F0', nobudget: '#FFD23F', outline: INK},
  flash: '255,255,225',
  damage: {crack: INK, hole: INK, dent: 'rgba(27,21,48,.45)'},
  fx: {
    dust: ['#FFFFFF', '#F1ECE2', '#FFF6DC'],
    concrete: ['#F7D49A', '#EFC58A', '#E0A060', '#FFF4DA', '#C98A50'],
    splitDust: '#FFF4E6',
    chip: '#EFC58A',
    glassLit: '#FFE45C',
    glass: '#9FE8FF',
    sparks: ['#FF3B5C', '#FFE45C'],
    ring: '#FFFFFF',
    ringKick: '#FFE45C',
  },
  pops: {map: {'#FF8FA8': '#FF3B5C', '#FF5B2E': '#FFE45C', '#FF2E63': '#FF3B5C'}, ink: INK},
  css: {'--bg': '#3DB8FF', '--reinf': '#6E6488', '--ttl-shadow': '0 2px 0 #1B1530,0 -1px 0 #1B1530,2px 0 0 #1B1530,-2px 0 0 #1B1530', '--ttl-ink': '#FFFFFF', '--ttl-sub': '#FFE45C'},
  paint: {
    outline: LINE,
    outlineColour: INK,
    backdrop(g, W, H, GY, sc) {
      const base = GY + OY * D * sc;
      vgrad(g, 0, 0, W, H, [
        [0, '#3DB8FF'],
        [0.5, '#3DB8FF'],
        [0.5, '#7FD4FF'],
        [1, '#7FD4FF'],
      ]);
      // sun with rays
      const sx = W * 0.15, sy = GY * 0.42;
      g.fillStyle = '#FFE45C';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, b = a + Math.PI / 12;
        g.moveTo(sx + Math.cos(a - 0.12) * 26, sy + Math.sin(a - 0.12) * 26);
        g.lineTo(sx + Math.cos(b - Math.PI / 24) * 42, sy + Math.sin(b - Math.PI / 24) * 42);
        g.lineTo(sx + Math.cos(a + 0.4) * 26, sy + Math.sin(a + 0.4) * 26);
      }
      g.fill();
      g.stroke();
      g.beginPath();
      g.arc(sx, sy, 22, 0, 7);
      g.fill();
      g.stroke();
      puff(g, W * 0.5, GY * 0.5, 1);
      puff(g, W * 0.85, GY * 0.33, 0.8);
      // rolling hills behind the street
      g.fillStyle = '#3FB043';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-10, base + 4);
      for (let x = -10; x <= W + 40; x += 40) g.quadraticCurveTo(x + 20, base - 34 - ((x / 40) % 2) * 18, x + 40, base + 4);
      g.lineTo(W + 40, H);
      g.lineTo(-10, H);
      g.closePath();
      g.fill();
      g.stroke();
    },
    ground(k: Kit) {
      const ctx = k.ctx, x0 = k.wx0, x1 = k.wx1;
      ctx.beginPath();
      bandPath(ctx, x0, x1, 0, D);
      outlined(ctx, '#5BD35B');
      ctx.beginPath();
      ctx.rect(x0, 0, x1 - x0, k.wyBottom);
      outlined(ctx, '#B86B3A');
      ctx.fillStyle = '#3FB043';
      ctx.fillRect(x0, 0.75, x1 - x0, 5);
      // pebbles in the earth
      ctx.fillStyle = '#8A4A22';
      for (let x = Math.floor(x0 / 37) * 37; x < x1; x += 37) {
        ctx.beginPath();
        ctx.ellipse(x + 9, 24 + (Math.abs(x) % 3) * 8, 3.5, 2.2, 0, 0, 7);
        ctx.fill();
      }
    },
    zone(k: Kit, z0: number, z1: number) {
      const ctx = k.ctx;
      ctx.beginPath();
      bandPath(ctx, z0, z1, 0, D);
      outlined(ctx, 'rgba(255,77,46,.45)');
      ctx.save();
      ctx.beginPath();
      ctx.rect(z0, 0, z1 - z0, 8);
      ctx.clip();
      ctx.fillStyle = '#FFE45C';
      ctx.fillRect(z0, 0, z1 - z0, 8);
      ctx.fillStyle = '#FF4D2E';
      ctx.beginPath();
      for (let x = z0 - 10; x < z1; x += 10) {
        ctx.moveTo(x, 8);
        ctx.lineTo(x + 5, 8);
        ctx.lineTo(x + 13, 0);
        ctx.lineTo(x + 8, 0);
      }
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.rect(z0, 0, z1 - z0, 8);
      ctx.lineWidth = LINE;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.font = '900 ' + Math.max(9, 13 / k.sc) + 'px "Big Shoulders Display", Impact, sans-serif';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.strokeText('DROP ZONE', z0 + 3, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('DROP ZONE', z0 + 3, 24);
    },
    tree(k: Kit, x: number, s: number) {
      const ctx = k.ctx;
      ctx.beginPath();
      ctx.rect(x - 1.8 * s, -18 * s, 3.6 * s, 18 * s);
      outlined(ctx, '#7A3E1E');
      ctx.beginPath();
      ctx.arc(x, -24 * s, 11 * s, 0, 7);
      outlined(ctx, '#2FB36A');
      ctx.fillStyle = '#7CE08A';
      ctx.beginPath();
      ctx.arc(x - 3.5 * s, -27.5 * s, 4.5 * s, 0, 7);
      ctx.fill();
    },
    facade(k: Kit, w: number, y0: number, h: number, lit: boolean[]) {
      const ctx = k.ctx;
      ctx.beginPath();
      ctx.rect(-w / 2 + 3, y0, w - 6, h);
      outlined(ctx, '#2F64D8', 1);
      const n = Math.max(1, Math.floor((w - 6) / 12)), gap = (w - 6) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 3 + i * gap + gap / 2 - 3.5;
        ctx.beginPath();
        ctx.rect(x, y0 + 6, 7, h - 12);
        outlined(ctx, lit[i % 12] ? '#FFE45C' : '#9FE8FF', 0.9);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x + 1.2, y0 + 7.5, 1.4, 5);
      }
    },
    body(k: Kit, b, p, how) {
      const L = cartoon.body;
      let front = b.kind === 'col' ? L.col : b.kind === 'rubble' ? L.rubble : L.slab;
      if (how.load !== null) front = heat(how.load);
      if (how.reinforced) front = L.reinforced;
      k.prism(p, front, L.top, L.side);
      if (how.reinforced)
        local(k.ctx, p, () => {
          // rivets
          k.ctx.fillStyle = '#C9C2DC';
          for (const y of [-b.h * 0.32, -b.h * 0.1, b.h * 0.12, b.h * 0.34]) {
            k.ctx.beginPath();
            k.ctx.arc(0, y, 1.1, 0, 7);
            k.ctx.fill();
          }
        });
    },
    popBox(k: Kit, x: number, y: number, w: number, size: number, colour: string) {
      // a comic starburst behind the word
      const ctx = k.ctx, cy = y - size * 0.32, rx = w * 0.62 + 6, ry = size * 0.95 + 4;
      ctx.beginPath();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2, r = i % 2 ? 0.72 : 1;
        (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
      }
      ctx.closePath();
      outlined(ctx, colour, 2);
    },
    popText(k: Kit, text: string, x: number, y: number, size: number, colour: string, big: boolean) {
      const ctx = k.ctx;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.08);
      ctx.lineJoin = 'round';
      ctx.lineWidth = big ? 3 : 2.5;
      ctx.strokeStyle = big ? '#FFFFFF' : INK;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = big ? INK : colour;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
  },
};


