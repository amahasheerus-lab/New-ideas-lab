/**
 * The two natural looks, daylight and golden, from one set of painters with
 * different light: a sky with a sun, clouds and a distant skyline, a street
 * (pavement, a grass verge, kerb and road) filling the screen's width, concrete
 * with a subtle texture, brick infill, windows that reflect the sky, sun
 * shadows on the ground, trees with foliage. Golden adds a low warm sun, long
 * shadows, a rim of light on the building's sun side and haze.
 *
 * Load is an engineer's overlay here, not paint: with the load view on (the eye
 * button) each column shows a bar in the load colour over its concrete; with it
 * off the building is plain material. Believable, not photoreal.
 */
import {heat} from './blueprint.ts';
import {GROUND_DEPTH as D, OX, OY, Patterns, bandPath, brickTile, castShadows, cloud, local, loadBar, rgba, skyline, speckleTile, stick, sun, vgrad} from './paint.ts';
import type {FxPalette, Kit, Look, LookName, Pose} from './types.ts';
import type {GameBody} from '../../sim/sim.ts';

export interface Light {
  name: LookName;
  label: string;
  blurb: string;
  sky: [number, string][];
  /** Sun position as a share of the screen width and of the ground line's height, radius, colours. */
  sun: {x: number; y: number; r: number; core: string; glow: string; glowR: number};
  clouds: {colour: string; alpha: number; n: number};
  /** Distant skyline layers, far to near: colour and height range (screen px). */
  skyline: {colour: string; min: number; max: number; windows?: string}[];
  /** Haze over the skyline, or null. */
  haze: string | null;
  ground: {pavement: string; joint: string; grass: string; grassDark: string; kerbTop: string; kerbFace: string; road: string; roadDark: string; line: string};
  shadow: {kx: number; kd: number; colour: string};
  concrete: {col: string; slab: string; rubble: string; reinforced: string; top: string; side: string; dark: string; light: string; steel: string};
  /** Light on the sun-facing edges, or null. Sun direction (unit vector from the body towards the sun). */
  rim: {colour: string; dx: number; dy: number} | null;
  brick: {base: string[]; mortar: string};
  window: {top: string; bottom: string; frame: string; interior: string; glint: string};
  tree: {trunk: string; dark: string; mid: string; light: string};
  neighbour: Look['neighbour'];
  zone: {fill: string; edge: string; stripe: string; gap: string; label: string; labelEdge: string};
  fx: FxPalette;
  flash: string;
  /** Colour grade over the backdrop (a gradient across the screen), or null. */
  grade: [number, string][] | null;
  outline: string;
  bg: string;
}

const TEX = 24 / 64;

export function naturalLook(L: Light): Look {
  const pats = new Patterns();
  let winGrad: CanvasGradient | null = null;
  const C = L.concrete;
  const tex = (ctx: CanvasRenderingContext2D, which: 'col' | 'slab' | 'rubble' | 'reinforced') =>
    pats.get(ctx, which, () => speckleTile(64, C[which], C.dark, C.light, which.length * 7 + 3), TEX);

  function rimEdges(ctx: CanvasRenderingContext2D, p: Pose): void {
    if (!L.rim) return;
    const v = p.v, n = v.length / 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = v[2 * i], ay = v[2 * i + 1], cx = v[2 * j], cy = v[2 * j + 1];
      const nx = cy - ay, ny = -(cx - ax), len = Math.hypot(nx, ny) || 1;
      if ((nx * L.rim.dx + ny * L.rim.dy) / len < 0.35) continue;
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = L.rim.colour;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  return {
    name: L.name,
    label: L.label,
    blurb: L.blurb,
    bg: L.bg,
    gridDot: null,
    halo: null,
    ground: {top: L.ground.pavement, side: L.ground.kerbFace, lip: L.ground.kerbTop, soil: L.ground.road, strata: L.ground.roadDark},
    zone: {fill: L.zone.fill, edge: L.zone.edge, stripe: L.zone.stripe, gap: L.zone.gap, label: L.zone.label},
    tree: {trunk: L.tree.trunk, dark: L.tree.dark, light: L.tree.light},
    facade: {wall: L.brick.base[0], lit: L.window.interior, dark: L.window.bottom},
    body: {col: C.col, rubble: C.rubble, slab: C.slab, reinforced: C.reinforced, top: C.top, side: C.side},
    heat,
    loadView: 'overlay',
    neighbour: L.neighbour,
    marker: {halo: 'rgba(255,91,46,.3)', charge: '#FF5B2E', kick: '#FFC857', outline: '#1A1C2A', number: '#1A1C2A', selected: '#1A8FA0', arrow: '#FFC857', arrowOutline: '#1A1C2A'},
    target: {add: '#FFFFFF', edit: '#4FE3F0', nobudget: '#FFC857', outline: '#1A1C2A'},
    flash: L.flash,
    fx: L.fx,
    pops: {map: {'#FF8FA8': '#B0123F'}, ink: '#141729'},
    css: {'--bg': L.bg, '--reinf': C.reinforced, '--ttl-shadow': '0 1px 2px rgba(0,0,0,.6),0 0 12px rgba(0,0,0,.35)', '--ttl-ink': '#F3EEE4', '--ttl-sub': '#FFD0B8'},
    paint: {
      backdrop(g, W, H, GY, sc) {
        vgrad(g, 0, 0, W, H, L.sky);
        sun(g, W * L.sun.x, GY * L.sun.y, L.sun.r, L.sun.core, L.sun.glow, L.sun.glowR);
        for (let i = 0; i < L.clouds.n; i++) cloud(g, W * (0.15 + (0.75 * i) / Math.max(1, L.clouds.n - 1)), GY * (0.32 + 0.14 * (i % 2)), 0.8 + 0.3 * (i % 3), L.clouds.colour, L.clouds.alpha, 40 + i);
        // the far edge of the ground's top surface, where the skyline stands
        const base = GY + OY * D * sc + 2;
        L.skyline.forEach((s, i) => skyline(g, W, base, s.colour, s.min, s.max, 11 + i * 17, s.windows));
        if (L.haze) vgrad(g, 0, base - 160, W, base + 2, [[0, rgba(L.haze, 0)], [1, rgba(L.haze, 0.55)]]);
        vgrad(g, 0, base, W, H, [[0, L.ground.road], [1, L.ground.road]]);
        // The colour grade is baked into the backdrop: as a full-screen fill every frame it cost about 3 ms a frame (scripts/looks-profile.ts).
        if (L.grade) {
          const gr = g.createLinearGradient(0, 0, W, H * 0.6);
          for (const [t, c] of L.grade) gr.addColorStop(t, c);
          g.fillStyle = gr;
          g.fillRect(0, 0, W, H);
        }
      },
      ground(k: Kit) {
        const ctx = k.ctx, G = L.ground, x0 = k.wx0, x1 = k.wx1;
        // top surface: pavement at the front, a grass verge behind
        ctx.fillStyle = G.pavement;
        ctx.beginPath();
        bandPath(ctx, x0, x1, 0, 2.3);
        ctx.fill();
        ctx.fillStyle = G.grass;
        ctx.beginPath();
        bandPath(ctx, x0, x1, 2.3, D);
        ctx.fill();
        ctx.fillStyle = G.grassDark;
        ctx.beginPath();
        bandPath(ctx, x0, x1, 2.3, 2.6);
        ctx.fill();
        // paving joints
        ctx.strokeStyle = G.joint;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let x = Math.floor(x0 / 22) * 22; x < x1; x += 22) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x + OX * 2.3, OY * 2.3);
        }
        ctx.moveTo(x0 + OX * 1.15, OY * 1.15);
        ctx.lineTo(x1 + OX * 1.15, OY * 1.15);
        ctx.stroke();
        // kerb and road, down to the bottom of the screen
        ctx.fillStyle = G.kerbTop;
        ctx.fillRect(x0, 0, x1 - x0, 4);
        ctx.fillStyle = G.kerbFace;
        ctx.fillRect(x0, 4, x1 - x0, 7);
        ctx.fillStyle = G.road;
        ctx.fillRect(x0, 11, x1 - x0, k.wyBottom - 11);
        ctx.fillStyle = G.roadDark;
        ctx.fillRect(x0, 11, x1 - x0, 3);
        ctx.fillStyle = G.line;
        for (let x = Math.floor(x0 / 34) * 34; x < x1; x += 34) ctx.fillRect(x, 40, 16, 2);
      },
      zone(k: Kit, z0: number, z1: number) {
        const ctx = k.ctx, Z = L.zone;
        ctx.fillStyle = Z.fill;
        ctx.beginPath();
        bandPath(ctx, z0, z1, 0, D);
        ctx.fill();
        ctx.strokeStyle = Z.edge;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        // hazard tape along the kerb
        ctx.save();
        ctx.beginPath();
        ctx.rect(z0, 0, z1 - z0, 11);
        ctx.clip();
        ctx.fillStyle = Z.gap;
        ctx.fillRect(z0, 0, z1 - z0, 11);
        ctx.fillStyle = Z.stripe;
        ctx.beginPath();
        for (let x = z0 - 12; x < z1; x += 12) {
          ctx.moveTo(x, 11);
          ctx.lineTo(x + 6, 11);
          ctx.lineTo(x + 17, 0);
          ctx.lineTo(x + 11, 0);
        }
        ctx.fill();
        ctx.restore();
        ctx.font = '700 ' + Math.max(7, 11 / k.sc) + 'px "IBM Plex Mono", monospace';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = Z.labelEdge;
        ctx.strokeText('DROP ZONE', z0 + 3, 26);
        ctx.fillStyle = Z.label;
        ctx.fillText('DROP ZONE', z0 + 3, 26);
      },
      shadows(k, bodies) {
        castShadows(k, bodies, L.shadow.kx, L.shadow.kd, L.shadow.colour);
      },
      tree(k: Kit, x: number, s: number) {
        const ctx = k.ctx, T = L.tree;
        // its shadow on the pavement
        ctx.fillStyle = L.shadow.colour;
        ctx.beginPath();
        ctx.ellipse(x + 30 * s * L.shadow.kx + 6, -6, 12 * s + 8 * s * L.shadow.kx, 4 * s, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = T.trunk;
        ctx.beginPath();
        ctx.moveTo(x - 1.8 * s, 0);
        ctx.lineTo(x + 1.8 * s, 0);
        ctx.lineTo(x + 0.9 * s, -20 * s);
        ctx.lineTo(x - 0.9 * s, -20 * s);
        ctx.fill();
        const blobs: [number, number, number, string][] = [
          [0, -24, 11, T.dark],
          [-7, -20, 7, T.dark],
          [7, -21, 8, T.dark],
          [-3, -30, 8, T.mid],
          [5, -28, 7, T.mid],
          [-5, -27, 4.5, T.light],
          [1, -33, 4, T.light],
        ];
        for (const [dx, dy, r, c] of blobs) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(x + dx * s, dy * s, r * s, 0, 7);
          ctx.fill();
        }
      },
      facade(k: Kit, w: number, y0: number, h: number, lit: boolean[]) {
        const ctx = k.ctx, Wn = L.window;
        ctx.fillStyle = pats.get(ctx, 'brick', () => brickTile(L.brick.base, L.brick.mortar, 5), 0.38);
        ctx.fillRect(-w / 2 + 3, y0, w - 6, h);
        const n = Math.max(1, Math.floor((w - 6) / 12)), gap = (w - 6) / n, top = y0 + 5, wh = h - 10;
        if (!winGrad) {
          winGrad = ctx.createLinearGradient(0, top, 0, top + wh);
          winGrad.addColorStop(0, Wn.top);
          winGrad.addColorStop(1, Wn.bottom);
        }
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + 3 + i * gap + gap / 2 - 4;
          ctx.fillStyle = Wn.frame;
          ctx.fillRect(x - 0.8, top - 0.8, 9.6, wh + 1.6);
          ctx.fillStyle = lit[i % 12] ? Wn.interior : winGrad;
          ctx.fillRect(x, top, 8, wh);
          // the sky's glint across the pane
          ctx.fillStyle = Wn.glint;
          ctx.beginPath();
          ctx.moveTo(x, top + wh * 0.55);
          ctx.lineTo(x + 8, top + wh * 0.15);
          ctx.lineTo(x + 8, top + wh * 0.35);
          ctx.lineTo(x, top + wh * 0.75);
          ctx.fill();
        }
      },
      body(k: Kit, b: GameBody, p: Pose, how) {
        const ctx = k.ctx;
        const which = how.reinforced ? 'reinforced' : b.kind === 'col' ? 'col' : b.kind === 'rubble' ? 'rubble' : 'slab';
        k.prism(p, stick(tex(ctx, which), p, TEX), C.top, C.side);
        rimEdges(ctx, p);
        if (how.reinforced || how.load !== null)
          local(ctx, p, () => {
            if (how.reinforced) {
              // steel jackets: two bands round the column
              for (const y of [-b.h * 0.28, b.h * 0.22]) {
                ctx.fillStyle = C.steel;
                ctx.fillRect(-b.w / 2 - 0.4, y, b.w + 0.8, 3.2);
                ctx.fillStyle = 'rgba(255,255,255,.35)';
                ctx.fillRect(-b.w / 2 - 0.4, y, b.w + 0.8, 0.8);
              }
            }
            if (how.load !== null) loadBar(ctx, b.w, b.h, heat(how.load), L.outline);
          });
      },
    },
  };
}

/** Plain daylight: a clear sky, a high sun to the left, grey concrete and red brick. */
export const daylight = /* @__PURE__ */ naturalLook({
  name: 'daylight',
  label: 'Daylight',
  blurb: 'Natural daylight: sky, sun, clouds and a skyline; concrete, brick and glass; load shown as an engineer overlay.',
  bg: '#8DBFE6',
  sky: [
    [0, '#4F93D2'],
    [0.55, '#9CC8EC'],
    [0.75, '#D6E8F3'],
    [1, '#D6E8F3'],
  ],
  sun: {x: 0.14, y: 0.36, r: 13, core: '#FFF8E1', glow: '#FFF1C4', glowR: 90},
  clouds: {colour: '#FFFFFF', alpha: 0.75, n: 3},
  skyline: [
    {colour: '#B4C7D8', min: 30, max: 100},
    {colour: '#97AEC3', min: 14, max: 60},
  ],
  haze: '#E4EEF4',
  ground: {pavement: '#BDB8AE', joint: '#9E998F', grass: '#6FA34B', grassDark: '#55863A', kerbTop: '#D4D0C8', kerbFace: '#9A968E', road: '#55585E', roadDark: '#44464B', line: '#E9E6DE'},
  shadow: {kx: 0.35, kd: 0.02, colour: 'rgba(38,46,66,.30)'},
  concrete: {col: '#BDB9B1', slab: '#CBC7BF', rubble: '#B3AEA5', reinforced: '#6F6E6B', top: '#E2DFD8', side: '#8F8B84', dark: '#5E5A54', light: '#FFFFFF', steel: '#3E4046'},
  rim: null,
  brick: {base: ['#A0533B', '#9A4C36', '#A85C42', '#8F4733', '#B0644A'], mortar: '#C9BFB2'},
  window: {top: '#CFE5F5', bottom: '#5C86A8', frame: '#E8E4DC', interior: '#E9D9B8', glint: 'rgba(255,255,255,.35)'},
  tree: {trunk: '#6B4A33', dark: '#3E7A34', mid: '#559343', light: '#7DB35A'},
  neighbour: {front: '#E4D3AE', top: '#F1E5C8', side: '#BFAE8B', awning: '#C8402E', stripe: '#F7F1E6', window: '#BFD9EA', door: '#5A3A28'},
  zone: {fill: 'rgba(255,110,40,.22)', edge: '#E2551F', stripe: '#F28C28', gap: '#24262B', label: '#FFFFFF', labelEdge: '#24262B'},
  fx: {
    dust: ['#D8D3C9', '#C3BCAF', '#EAE6DF'],
    concrete: ['#C6C2BA', '#B1ACA3', '#9C978E', '#D2CEC6', '#87827A'],
    splitDust: '#CFC9BE',
    chip: '#B9B4AB',
    glassLit: '#F2E6C9',
    glass: '#BFDCEE',
    sparks: ['#FF8A2A', '#FFE3A0'],
    ring: '#FFF4DC',
    ringKick: '#FFD27A',
  },
  flash: '255,250,240',
  grade: null,
  outline: '#1A1C2A',
});

/** Golden hour: a low warm sun on the left, long shadows, rim light, haze and a silhouetted city. */
export const golden = /* @__PURE__ */ naturalLook({
  name: 'golden',
  label: 'Golden',
  blurb: 'Natural but cinematic: low warm sun, long shadows, rim light, haze and a silhouetted city.',
  bg: '#E58A5E',
  sky: [
    [0, '#2F2753'],
    [0.3, '#7A3E6E'],
    [0.55, '#D4646A'],
    [0.75, '#F49A5A'],
    [0.9, '#FFD08C'],
    [1, '#FFD08C'],
  ],
  sun: {x: 0.13, y: 0.7, r: 20, core: '#FFF1C9', glow: '#FFC46B', glowR: 170},
  clouds: {colour: '#FFB48A', alpha: 0.45, n: 2},
  skyline: [
    {colour: '#A0587A', min: 40, max: 130, windows: '#FFD08C'},
    {colour: '#5A3150', min: 16, max: 70, windows: '#FFC46B'},
  ],
  haze: '#FFB27A',
  ground: {pavement: '#B08A78', joint: '#8D6C60', grass: '#7C7A3C', grassDark: '#5F5E2E', kerbTop: '#D2A98C', kerbFace: '#7B5D5A', road: '#3E3040', roadDark: '#2F2433', line: '#D9B596'},
  shadow: {kx: 1.9, kd: 0.017, colour: 'rgba(52,22,58,.42)'},
  concrete: {col: '#CFA98C', slab: '#DDB898', rubble: '#C49F85', reinforced: '#6E5A58', top: '#F6D3A8', side: '#7D5C66', dark: '#5A3E44', light: '#FFE6C4', steel: '#3A2C36'},
  rim: {colour: 'rgba(255,214,150,.95)', dx: -0.95, dy: -0.31},
  brick: {base: ['#9A4A3E', '#8E4338', '#A65446', '#844036'], mortar: '#C79E86'},
  window: {top: '#FFC98A', bottom: '#8A4E6A', frame: '#E7BE9A', interior: '#FFD9A0', glint: 'rgba(255,235,200,.35)'},
  tree: {trunk: '#4E3030', dark: '#4C5A2A', mid: '#6E7434', light: '#B59A4A'},
  neighbour: {front: '#DDB590', top: '#F7D2A6', side: '#8E6A64', awning: '#B83A34', stripe: '#F6DDC2', window: '#FFC98A', door: '#4A2C2A'},
  zone: {fill: 'rgba(255,110,40,.24)', edge: '#FF6A2A', stripe: '#FF8A2A', gap: '#2A1E26', label: '#FFF1DE', labelEdge: '#2A1E26'},
  fx: {
    dust: ['#E8C4A0', '#D4A986', '#F6DDBE'],
    concrete: ['#D2AC90', '#BE9A80', '#A88672', '#DDB898', '#8E7064'],
    splitDust: '#E0BC98',
    chip: '#C9A386',
    glassLit: '#FFE0AA',
    glass: '#FFC28A',
    sparks: ['#FF7A2A', '#FFE0A0'],
    ring: '#FFE6B8',
    ringKick: '#FFD27A',
  },
  flash: '255,228,190',
  grade: [
    [0, 'rgba(255,170,90,.16)'],
    [0.5, 'rgba(255,170,90,.04)'],
    [1, 'rgba(60,30,90,.10)'],
  ],
  outline: '#1F1420',
});
