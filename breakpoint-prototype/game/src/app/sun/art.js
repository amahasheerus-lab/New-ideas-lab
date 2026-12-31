/**
 * BREAKPOINT "Let the sun in": colour worlds, projection, towers, charges, numerals, sun, street and scenery.
 * Ported from the owner's design (Claude Design project "BREAKPOINT: Let the sun in",
 * version 1797371882-65e8, 2026-12-15). The drawing logic is the design's, unchanged;
 * only the module wrapper differs (imports and exports instead of globals); the SVG painter, which only made the design's flat artboards, is left out.
 * Kept as JavaScript, as the design wrote it, so a new version of the design can be
 * ported by comparing the two; art.d.ts gives the game a typed boundary.
 */
import {G} from './glyphs.js';


/* ---------- colour ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
const gam = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055);
function lab(h) {
  const [r, g, b] = hex(h).map(lin);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function unlab(L) {
  const l = (L[0] + .3963377774 * L[1] + .2158037573 * L[2]) ** 3, m = (L[0] - .1055613458 * L[1] - .0638541728 * L[2]) ** 3, s = (L[0] - .0894841775 * L[1] - 1.291485548 * L[2]) ** 3;
  return toHex([4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(gam));
}
const memo = new Map();
function mix(a, b, t) {
  t = Math.round(Math.max(0, Math.min(1, t)) * 48) / 48;
  if (t === 0) return a; if (t === 1) return b;
  const k = a + b + t; let v = memo.get(k);
  if (!v) { const A = lab(a), B = lab(b); v = unlab(A.map((x, i) => x + (B[i] - x) * t)); if (memo.size > 20000) memo.clear(); memo.set(k, v); }
  return v;
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

/* ---------- colour worlds: one sky per site; `shade` while the tower blocks the sun, `sun` once it is down ---------- */
const INK = '#1C1033', CREAM = '#FFF4DE', RED = '#FF3A1E', RED_D = '#B5170F', GOLD = '#FFC928', HOT = '#FF2D3F';
const WORLDS = {
  title: {
    shade: { sky: ['#F08A00', '#F89A02', '#FFAB0A', '#FFBD26', '#FFCE4A'], sun: '#FFF0B4', far: '#E07C00', near: '#C96400', street: '#F7C25A', streetD: '#E39A1E', curb: '#FFE7A8', earth: '#2A1042', earth2: '#371757', text: INK },
    sun: { sky: ['#FFC21A', '#FFCB2E', '#FFD548', '#FFDF68', '#FFE98C'], sun: '#FFFBE6', far: '#FBB21A', near: '#F49A12', street: '#FFE08A', streetD: '#FFC94A', curb: '#FFF6D0', earth: '#2A1042', earth2: '#371757', text: INK },
    face: '#2A1042', side: '#FF4A1C', top: '#FF8A3A', deck: '#FFF4DE', deckS: '#FF8A3A', deckT: '#FFFFFF', win: '#4A2A78',
  },
  signal: {
    shade: { sky: ['#07545F', '#0A626B', '#0E7177', '#138283', '#1B938F'], sun: '#FFE3A6', far: '#0A5C66', near: '#074A55', street: '#2C8C88', streetD: '#1A7374', curb: '#8ED9C4', earth: '#08222F', earth2: '#0D2F3E', text: CREAM },
    sun: { sky: ['#1FBFB0', '#35CDBA', '#55D9C3', '#7CE5CE', '#A9F0DB'], sun: '#FFFAE8', far: '#27B3A8', near: '#16998F', street: '#B8F0DC', streetD: '#86DFC8', curb: '#F2FFF4', earth: '#08222F', earth2: '#0D2F3E', text: '#08222F' },
    wall: '#FFB61F', wall2: '#F59A0C', slab: '#FFF1D6', slabS: '#E9A64A', slabT: '#FFFFFF', side: '#C9700C', glass: '#0C3A4A', glass2: '#1D5C6C', col: '#FFF8EA', colS: '#E3A04A', steel: '#173648', steelS: '#0B2231', dust: ['#E8D2A6', '#FFF0CC'],
  },
  plinth: {
    shade: { sky: ['#7E1745', '#8F1D50', '#A1255B', '#B42E68', '#C73A76'], sun: '#FFE08F', far: '#86194A', near: '#6C1240', street: '#B94A7E', streetD: '#9C3469', curb: '#F3A5C4', earth: '#2B0A2B', earth2: '#3B1139', text: CREAM },
    sun: { sky: ['#FF6E9C', '#FF80A8', '#FF95B6', '#FFACC5', '#FFC6D6'], sun: '#FFFBEA', far: '#F9638F', near: '#E54B7C', street: '#FFD6E1', streetD: '#FFB3C8', curb: '#FFF4F6', earth: '#2B0A2B', earth2: '#3B1139', text: '#2B0A2B' },
    wall: '#3557F0', wall2: '#2340CE', slab: '#FFF0E4', slabS: '#F0A78C', slabT: '#FFFFFF', side: '#1A2C96', glass: '#101A5C', glass2: '#2C45BE', col: '#FFF6EE', colS: '#EDA489', steel: '#33133F', steelS: '#1F0A29', dust: ['#F0BFCB', '#FFE7E6'],
  },
  core: {
    shade: { sky: ['#151C73', '#1A2385', '#202C99', '#2837AE', '#3244C4'], sun: '#FFB43A', far: '#19217E', near: '#121863', street: '#3C4FC0', streetD: '#2B3BA2', curb: '#9FB2FF', earth: '#0C0B33', earth2: '#141345', text: CREAM },
    sun: { sky: ['#3F73FF', '#5384FF', '#6C98FF', '#8BB0FF', '#B1CBFF'], sun: '#FFF3CE', far: '#3A68EE', near: '#2B52D2', street: '#C9DBFF', streetD: '#9DBBFF', curb: '#F4F8FF', earth: '#0C0B33', earth2: '#141345', text: '#0C0B33' },
    wall: '#8FF0CF', wall2: '#5CDDB4', slab: '#FFFAEE', slabS: '#8E9BF2', slabT: '#FFFFFF', side: '#2BA888', glass: '#12305E', glass2: '#2E5C93', col: '#FFFDF6', colS: '#98A4F5', steel: '#23265E', steelS: '#14163F', dust: ['#BFCBF5', '#EFF3FF'],
  },
  park: {
    shade: { sky: ['#8A2F0E', '#9E3A10', '#B34714', '#C8561A', '#DB6722'], sun: '#FFE59E', far: '#8F320F', near: '#72250C', street: '#B86A32', streetD: '#9A5122', curb: '#FFC58A', earth: '#2C0F22', earth2: '#3D172E', text: CREAM },
    sun: { sky: ['#FF8B2C', '#FF9A40', '#FFAB5A', '#FFBE7B', '#FFD3A0'], sun: '#FFFCEC', far: '#FB7E22', near: '#E9661A', street: '#FFE0B4', streetD: '#FFC886', curb: '#FFF6E6', earth: '#2C0F22', earth2: '#3D172E', text: '#2C0F22' },
    wall: '#11856A', wall2: '#0B6B57', slab: '#FFF3DA', slabS: '#F2A65A', slabT: '#FFFFFF', side: '#074A40', glass: '#063A38', glass2: '#1A6E62', col: '#FFF8E8', colS: '#EFA257', steel: '#3B1A3A', steelS: '#250E26', dust: ['#EFC79A', '#FFEBCB'],
  },
};
const SITE_WORLD = ['signal', 'plinth', 'core', 'park'];

/* ---------- painters ---------- */
class CanvasPainter {
  constructor(ctx) { this.c = ctx; this.paths = new Map(); }
  poly(p, fill, a) { const c = this.c; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); if (a !== undefined) c.globalAlpha = a; c.fillStyle = fill; c.fill(); if (a !== undefined) c.globalAlpha = 1; }
  quad(p, fill) { const c = this.c; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fillStyle = c.strokeStyle = fill; c.lineWidth = .9; c.lineJoin = 'round'; c.fill(); c.stroke(); }
  polys(list, fill, a) { const c = this.c; c.beginPath(); for (const p of list) { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); } if (a !== undefined) c.globalAlpha = a; c.fillStyle = fill; c.fill(); if (a !== undefined) c.globalAlpha = 1; }
  circ(x, y, r, fill, a) { if (r <= 0) return; const c = this.c; c.beginPath(); c.arc(x, y, r, 0, 6.2832); if (a !== undefined) c.globalAlpha = a; c.fillStyle = fill; c.fill(); if (a !== undefined) c.globalAlpha = 1; }
  circs(list, fill) { const c = this.c; c.beginPath(); for (const [x, y, r] of list) { if (r <= 0) continue; c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); } c.fillStyle = fill; c.fill(); }
  arc(x, y, r, a0, a1, w, col, cap, a) { const c = this.c; if (a1 - a0 < 1e-4) return; c.beginPath(); c.arc(x, y, r, a0, a1); c.lineWidth = w; c.lineCap = cap || 'butt'; c.strokeStyle = col; if (a !== undefined) c.globalAlpha = a; c.stroke(); if (a !== undefined) c.globalAlpha = 1; }
  line(p, w, col, a, dash) { const c = this.c; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = col; if (dash) c.setLineDash(dash); if (a !== undefined) c.globalAlpha = a; c.stroke(); if (a !== undefined) c.globalAlpha = 1; if (dash) c.setLineDash([]); }
  clipCirc(x, y, r, fn) { const c = this.c; c.save(); c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 6.2832); c.clip(); fn(); c.restore(); }
  clipPolys(list, fn) { const c = this.c; c.save(); c.beginPath(); for (const p of list) { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); } c.clip(); fn(); c.restore(); }
}
/* ---------- projection: an oblique view, depth runs up and to the right ---------- */
const EX = .54, EY = -.40, DEPTH = 30, RECESS = 7;
function project(cam) {
  const c = Math.cos(cam.r || 0) * cam.s, s = Math.sin(cam.r || 0) * cam.s;
  const f = (X, Y, Z) => { if (Z) { X += Z * EX; Y += Z * EY; } X -= cam.x; Y -= cam.y; return [cam.cx + X * c - Y * s, cam.cy + X * s + Y * c]; };
  f.s = cam.s; return f;
}
/* a box in a body's own frame: rect [x0,y0,x1,y1], depths z0..z1 */
const SUNDIR = [.42, -.9075];
function tone(nx, ny, side, top) { const t = clamp(-ny * 1.15 + .02); return mix(side, top, t); }
function box(P, T, b, rc, z0, z1, front, side, top) {
  const c = Math.cos(b.a), s = Math.sin(b.a), W = (x, y, z) => T(b.x + x * c - y * s, b.y + x * s + y * c, z);
  const q = [[rc[0], rc[1]], [rc[2], rc[1]], [rc[2], rc[3]], [rc[0], rc[3]]], n = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  if (z1 > z0) {
    const vis = [];
    for (let i = 0; i < 4; i++) { const nx = n[i][0] * c - n[i][1] * s, ny = n[i][0] * s + n[i][1] * c; if (nx * EX + ny * EY > .004) vis.push([i, nx, ny]); }
    for (const [i, nx, ny] of vis) { const A = q[i], B = q[(i + 1) % 4]; P.poly([...W(A[0], A[1], z0), ...W(B[0], B[1], z0), ...W(B[0], B[1], z1), ...W(A[0], A[1], z1)], tone(nx, ny, side, top)); }
  }
  if (front) P.poly([...W(...q[0], z0), ...W(...q[1], z0), ...W(...q[2], z0), ...W(...q[3], z0)], front);
  return W;
}
const rectL = (W, x0, y0, x1, y1, z) => [...W(x0, y0, z), ...W(x1, y0, z), ...W(x1, y1, z), ...W(x0, y1, z)];

/* ---------- a storey's wall with windows; hangs under its slab ---------- */
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function wall(P, T, b, w, C, o) {
  const c = Math.cos(b.a), s = Math.sin(b.a), W = (x, y, z) => T(b.x + x * c - y * s, b.y + x * s + y * c, z);
  const y0 = 4, y1 = 32, z = RECESS, hw = w / 2;
  if (o.last) { /* the outside wall, facing the light */
    P.poly([...W(hw, y0, 0), ...W(hw, y0, DEPTH), ...W(hw, y1, DEPTH), ...W(hw, y1, 0)], C.side);
    P.poly([...W(hw, y0 + 7, 13), ...W(hw, y0 + 7, 24), ...W(hw, y1 - 7, 24), ...W(hw, y1 - 7, 13)], C.glass);
  }
  P.poly(rectL(W, -hw, y0, hw - (o.last ? 4 : 0), y1, z), C.wall);
  P.poly(rectL(W, -hw, y1 - 5.5, hw - (o.last ? 4 : 0), y1, z), C.wall2);
  const h = hash(o.floor, o.bay, o.seed), L = -hw + 8, R = hw - 9.5;
  if (o.style === 'ribbon') {
    P.poly(rectL(W, L - 1, y0 + 5, R + 1, y1 - 9, z), C.glass);
    P.poly([...W(L + 5, y0 + 5, z), ...W(L + 12, y0 + 5, z), ...W(L + 6, y1 - 9, z), ...W(L - 1, y1 - 9, z)], C.glass2);
    P.poly(rectL(W, (L + R) / 2 - .9, y0 + 5, (L + R) / 2 + .9, y1 - 9, z), C.slab);
  } else if (o.style === 'arch') {
    for (const k of [0, 1]) { const cx = lerp(L, R, k ? .78 : .22), r = 5.6; const p = []; for (let i = 0; i <= 8; i++) { const t = Math.PI * (1 + i / 8); p.push(...W(cx + r * Math.cos(t), y0 + 10 + r * Math.sin(t), z)); } p.push(...W(cx + r, y1 - 7, z), ...W(cx - r, y1 - 7, z)); P.poly(p, C.glass); P.poly([...W(cx - r, y0 + 12, z), ...W(cx - r + 4, y0 + 9, z), ...W(cx - r + 4, y1 - 7, z), ...W(cx - r, y1 - 7, z)], C.glass2); }
  } else if (o.style === 'grid') {
    for (let i = 0; i < 3; i++) { const x = L + (R - L) * i / 3 + .5, x2 = L + (R - L) * (i + 1) / 3 - 1.2; P.poly(rectL(W, x, y0 + 4.5, x2, y1 - 8, z), (h * 7 + i) % 3 < 1 ? C.glass2 : C.glass); }
  } else {
    for (const k of [0, 1]) { const x = k ? (L + R) / 2 + 1.6 : L, x2 = k ? R : (L + R) / 2 - 1.6; P.poly(rectL(W, x, y0 + 5, x2, y1 - 8.5, z), C.glass); if ((h * 10 + k * 3 | 0) % 3) P.poly([...W(x + 2, y0 + 5, z), ...W(x + 6.5, y0 + 5, z), ...W(x + 3, y1 - 8.5, z), ...W(x, y1 - 8.5, z), ...W(x, y0 + 10, z)], C.glass2); else P.poly(rectL(W, x, y0 + 5, x2, y0 + 11 + h * 4, z), C.slabS); }
  }
  if (o.green && h > .34) { /* balcony planting */
    const gx = lerp(L + 5, R - 5, h), l = [[-5, 0, 4.4], [0, -2.4, 5.4], [5.4, -.2, 4.2]].map(([a, d, r]) => { const q = W(gx + a, y1 - 5 + d, 2); return [q[0], q[1], r * T.s]; });
    P.circs(l, '#0A5B3F'); P.circs(l.map(([x, y, r]) => [x + r * .22, y - r * .26, r * .66]), '#3FBE74');
  }
}

/* ---------- charges ---------- */
function charge(P, T, x, y, k, o) { /* k = pixels per unit of the pack itself; keeps the pack readable at any zoom */
  const q = T(x, y, 0), X = (a, b) => [q[0] + a * k, q[1] + b * k], R = (a, b, c, d, f, al) => P.poly([...X(a, b), ...X(c, b), ...X(c, d), ...X(a, d)], f, al);
  if (o.kick) {
    const A = o.aim * Math.PI / 4, c = Math.cos(A), s = Math.sin(A), G = (a, b) => X(a * c - b * s, a * s + b * c);
    const arrow = (d, f) => P.poly([[-11, -7.5], [3, -7.5], [3, -13.5], [18, 0], [3, 13.5], [3, 7.5], [-11, 7.5]].flatMap(([a, b]) => { const v = G(a, b); return [v[0] + d[0] * k, v[1] + d[1] * k]; }), f);
    for (const d of [[-2.6, 0], [2.6, 0], [0, -2.6], [0, 2.6], [4.4, 5], [1.8, 5.6]]) arrow(d, INK); arrow([2.2, 2.8], '#B05A00'); arrow([0, 0], GOLD);
    P.poly([[-11, -7.5], [-5, -7.5], [-5, 7.5], [-11, 7.5]].flatMap(([a, b]) => G(a, b)), INK);
  } else {
    const st = (a, g, f) => P.poly([...X(a - g, -15 - g), ...X(a + 8 + g, -15 - g), ...X(a + 8 + g, 15 + g), ...X(a - g, 15 + g)], f);
    for (const a of [-12.6, -4, 4.6]) st(a, 2.5, INK); P.poly([...X(-8, 17), ...X(17.6, 17), ...X(17.6, -11), ...X(12, -15)], INK);
    [[-12.6, '#FF6143'], [-4, RED], [4.6, '#E4240C']].forEach(([a, f]) => { st(a, 0, f); P.poly([...X(a, -15), ...X(a + 8, -15), ...X(a + 8, -10.4), ...X(a, -10.4)], '#FFE3C2'); });
    P.poly([...X(-15.1, -4.6), ...X(15.1, -4.6), ...X(15.1, 5.4), ...X(-15.1, 5.4)], INK); { const c0 = X(0, .4); P.circ(c0[0], c0[1], 7.4 * k, INK); P.circ(c0[0], c0[1], 5.6 * k, CREAM); }
  }
  if (o.kick) { if (o.blink) { const b = X(-7.6, 0); P.circ(b[0], b[1], 2.7 * k, '#FFF6D0'); } } else { const b = X(0, .4); P.circ(b[0], b[1], 3.2 * k, o.blink ? RED : INK); }
  if (o.n) { const b = X(14, -15); P.circ(b[0], b[1], 8.4 * k, INK); P.circ(b[0], b[1], 7 * k, CREAM); num(P, String(o.n), b[0], b[1], 8.6 * k, INK); }
}

/* ---------- numerals cut from the display face ---------- */
function glyphPolys(g, f) { return g.c.map(c => { const o = new Array(c.length); for (let i = 0; i < c.length; i += 2) { const p = f(c[i], c[i + 1]); o[i] = p[0]; o[i + 1] = p[1]; } return o; }); }
function numWidth(t, h) { const N = G.num; let w = 0; for (const ch of t) w += (N[ch] ? N[ch].a : 30) * h / 100; return w; }
function num(P, t, x, y, h, fill, o) { /* centred on x, y; o.sx squashes */
  const N = G.num, sx = (o && o.sx) || 1, sy = (o && o.sy) || 1, k = h / 100; let cx = x - numWidth(t, h) * sx / 2;
  for (const ch of t) { const g = N[ch]; if (!g) { cx += 30 * k * sx; continue; } P.polys(glyphPolys(g, (a, b) => [cx + a * k * sx, y + h * sy / 2 + b * k * sy]), fill); cx += g.a * k * sx; }
}

/* ---------- stars ---------- */
function starPts(x, y, r, rot, inner) { const p = []; for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * (inner || .5) : r; p.push(x + q * Math.cos(a), y + q * Math.sin(a)); } return p; }
const NOTCH = [.6, .8, .9], angleOf = p => Math.PI / 2 + p * 2 * Math.PI;

/* ---------- backdrop ---------- */
const FAR = [[-560, 60, 30], [-520, 44, 44], [-468, 82, 24], [-436, 50, 40], [-388, 66, 28], [-350, 40, 46], [-298, 88, 22], [-268, 54, 36], [-224, 70, 26], [-190, 42, 42], [-140, 58, 30], [-102, 78, 24], [-60, 46, 34], [-22, 64, 26], [8, 40, 40], [52, 78, 24], [80, 52, 34], [118, 92, 22], [144, 60, 38], [186, 44, 30], [220, 86, 26], [250, 58, 42], [296, 72, 24], [324, 48, 38], [366, 96, 26], [396, 56, 40], [440, 70, 30], [474, 44, 60], [540, 72, 28], [574, 50, 44], [624, 84, 24], [654, 46, 50], [710, 62, 60]];
const NEAR = [[-600, 30, 60], [-532, 20, 46], [-480, 38, 34], [-438, 24, 58], [-372, 32, 36], [-328, 20, 50], [-270, 36, 40], [-222, 22, 60], [-154, 30, 38], [-108, 20, 34], [-70, 26, 52], [-14, 38, 30], [20, 22, 44], [70, 32, 34], [110, 18, 60], [176, 30, 40], [222, 20, 52], [280, 40, 34], [318, 24, 46], [370, 34, 38], [412, 20, 60], [476, 36, 60], [544, 22, 50], [600, 34, 44], [650, 24, 80]];
function backdrop(P, S, pal, v) {
  const W = v.w, H = v.h, sun = v.sun, T = v.T;
  P.poly([0, 0, W, 0, W, H, 0, H], pal.sky[0]);
  const R = sun.r, rr = [3.9, 2.95, 2.15, 1.52];
  for (let i = 0; i < 4; i++) P.circ(sun.x, sun.y, R * lerp(rr[i], 1.06 + (rr[i] - 1.06) * .34, v.pull || 0) * (1 + (v.breathe || 0) * .012 * (i % 2 ? 1 : -1)), pal.sky[i + 1]);
  if (v.rays > 0) { const n = 14, l = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + (v.spin || 0), q = .105 * v.rays, R2 = 1100; l.push([sun.x, sun.y, sun.x + R2 * Math.cos(a - q), sun.y + R2 * Math.sin(a - q), sun.x + R2 * Math.cos(a + q), sun.y + R2 * Math.sin(a + q)]); } P.polys(l, pal.sky[4], .55); }
  P.circ(sun.x, sun.y, R, pal.sun);
  /* skyline, two layers, slower than the street */
  const back = DEPTH + 26, base = T(0, 0, back)[1] + 1;
  const layer = (list, col, par, k) => { const l = []; for (const [x, h, w] of list) { const X = W / 2 + (x - v.cam.x) * v.cam.s * par + (200 - 200 * par) * 0 + (v.cam.cx - W / 2); l.push([X, base - h * v.cam.s * k, X + w * v.cam.s * k, base - h * v.cam.s * k, X + w * v.cam.s * k, base + 2, X, base + 2]); } P.polys(l, col); };
  layer(FAR, pal.far, .62, .80);
  { const x = W / 2 + (306 - v.cam.x) * v.cam.s * .62 + (v.cam.cx - W / 2), s = v.cam.s * .8, y = base; /* a crane, for scale */
    P.polys([[x, y - 118 * s, x + 4 * s, y - 118 * s, x + 4 * s, y, x, y], [x - 24 * s, y - 112 * s, x + 66 * s, y - 112 * s, x + 66 * s, y - 108.5 * s, x - 24 * s, y - 108.5 * s], [x + 2 * s, y - 128 * s, x + 4 * s, y - 112 * s, x, y - 112 * s], [x - 24 * s, y - 109 * s, x - 14 * s, y - 109 * s, x - 14 * s, y - 100 * s, x - 24 * s, y - 100 * s]], pal.far);
    P.line([x + 52 * s, y - 110 * s, x + 52 * s, y - 88 * s], 1.1 * s, pal.far); }
  layer(NEAR, pal.near, .8, .86);
  if (v.gauge) gauge(P, sun, pal, v);
}
function gauge(P, sun, pal, v) {
  const r = sun.r * 1.2, w = Math.max(7, sun.r * .1), g = v.gauge, dark = g.track || pal.sky[1];
  P.arc(sun.x, sun.y, r, 0, 6.2832, w, dark, 'butt', g.alpha);
  if (g.fill > .001) P.arc(sun.x, sun.y, r, angleOf(0), angleOf(Math.min(1, g.fill)), w, g.color || RED, 'round', g.alpha);
  NOTCH.forEach((n, i) => {
    const a = angleOf(n), x = sun.x + r * Math.cos(a), y = sun.y + r * Math.sin(a), st = g.stars[i] || 0, k = 1 + (g.pop ? g.pop[i] || 0 : 0), R = sun.r * .17;
    P.circ(x, y, R * k, st > 0 ? INK : dark, g.alpha); P.circ(x, y, (R - 2.2) * k, st > 0 ? GOLD : pal.sky[3], g.alpha);
    P.poly(starPts(x, y, R * .66 * k, 0), st > 0 ? INK : (st < 0 ? pal.sky[1] : pal.sun), g.alpha);
  });
}

/* ---------- street, drop zone and the ground you stand on ---------- */
function street(P, S, pal, v) {
  const T = v.T, W = v.w, H = v.h, back = DEPTH + 26, g0 = T(0, 0, 0)[1], gb = T(0, 0, back)[1];
  P.poly([-40, gb, W + 40, gb, W + 40, g0 + 2, -40, g0 + 2], pal.street);
  P.poly([-40, gb, W + 40, gb, W + 40, gb + (g0 - gb) * .26, -40, gb + (g0 - gb) * .26], pal.streetD);
  if (S.zone) {
    const [a, b] = S.zone, z0 = 3, z1 = DEPTH + 10;
    P.poly([...T(a, 0, z0), ...T(b, 0, z0), ...T(b, 0, z1), ...T(a, 0, z1)], v.zoneCol || CREAM, v.zoneA === undefined ? .34 : v.zoneA);
    const l = []; const step = 30, off = (v.march || 0) * step; /* painted chevrons that point at the landing area */
    for (let x = a + 6 + off % step; x < b - 14; x += step) { const m = (z0 + z1) / 2; l.push([...T(x, 0, z0 + 4), ...T(x + 9, 0, z0 + 4), ...T(x + 19, 0, m), ...T(x + 9, 0, z1 - 4), ...T(x, 0, z1 - 4), ...T(x + 10, 0, m)]); }
    P.polys(l, v.zoneCol || CREAM, v.zoneA === undefined ? .8 : Math.min(1, v.zoneA * 2.2));
  }
}
function earth(P, S, pal, v) {
  const T = v.T, W = v.w, H = v.h, g0 = T(0, 0, 0)[1], s = v.cam.s;
  P.poly([-40, g0, W + 40, g0, W + 40, H + 40, -40, H + 40], pal.earth);
  P.poly([-40, g0 - .5, W + 40, g0 - .5, W + 40, g0 + 5.4 * Math.max(1, s * .7), -40, g0 + 5.4 * Math.max(1, s * .7)], pal.curb);
  const y = g0 + 64; /* strata */
  P.poly([-40, y + 10, W * .34, y - 4, W * .7, y + 12, W + 40, y + 2, W + 40, H + 40, -40, H + 40], pal.earth2);
  P.poly([-40, y + 72, W * .28, y + 88, W * .66, y + 70, W + 40, y + 86, W + 40, H + 40, -40, H + 40], pal.earth);
  if (S.zone) { /* hazard bar marks exactly where rubble counts */
    const [a, b] = S.zone, x0 = T(a, 0, 0)[0], x1 = T(b, 0, 0)[0], h = 7.5 * Math.max(1, s * .72), y0 = g0 - 1;
    P.poly([x0, y0, x1, y0, x1, y0 + h, x0, y0 + h], GOLD);
    const l = []; for (let x = x0 - h; x < x1; x += h * 2) { const c = (u, w) => [clamp(u, x0, x1), w]; l.push([...c(x, y0 + h), ...c(x + h, y0 + h), ...c(x + 2 * h, y0), ...c(x + h, y0)]); }
    P.polys(l, INK);
  }
}

/* ---------- trees, bakery ---------- */
function tree(P, T, x, z, h, lit) {
  const b = T(x, 0, z), s = T.s; P.poly([b[0] - 1.5 * s, b[1] - h * s * .6, b[0] + 1.5 * s, b[1] - h * s * .6, b[0] + 1.5 * s, b[1], b[0] - 1.5 * s, b[1]], '#4A1E2E');
  const l = [[0, -h, h * .42], [-h * .3, -h * .74, h * .33], [h * .32, -h * .7, h * .35]].map(([a, c, r]) => [b[0] + a * s, b[1] + c * s, r * s]);
  P.circs(l, mix('#0C5A40', '#1E9A5C', lit)); P.circs(l.map(([a, c, r]) => [a + r * .2, c - r * .24, r * .7]), mix('#1E8A58', '#63D98A', lit));
}
function bakery(P, T, b, n, lit, hit) {
  const w = n.w, h = n.h, hw = w / 2, hh = h / 2, B = { x: b.x, y: b.y, a: b.a };
  const W = box(P, T, B, [-hw, -hh, hw, hh], 0, DEPTH, mix('#E8B7C6', '#FFD9E2', lit), '#B4456C', '#FFF2F4');
  P.poly(rectL(W, -hw, -hh, hw, -hh + 8, 0), mix('#B23A63', '#E84C7C', lit));
  P.poly(rectL(W, -hw + 5, 1, -hw + 31, hh - 4, 0), '#4A1230'); P.poly([...W(-hw + 9, 1, 0), ...W(-hw + 16, 1, 0), ...W(-hw + 10, hh - 4, 0), ...W(-hw + 5, hh - 4, 0), ...W(-hw + 5, 8, 0)], '#7A2A50');
  P.poly(rectL(W, hw - 19, 0, hw - 6, hh, 0), '#6B1D42');
  const n2 = 8; for (let i = 0; i < n2; i++) { const a = -hw - 2 + (w + 4) * i / n2, c = -hw - 2 + (w + 4) * (i + 1) / n2; P.poly([...W(a, -hh + 10, -1), ...W(c, -hh + 10, -1), ...W(c, -1, -9), ...W(a, -1, -9)], i % 2 ? '#FFF6EE' : '#FF5A86'); const m = W((a + c) / 2, -1, -9); P.circ(m[0], m[1], (c - a) / 2 * T.s, i % 2 ? '#FFF6EE' : '#FF5A86'); }
  /* game: a hit the rule counts leaves its mark (the owner's playtest notes, P05); the loaf falls off */
  if (hit && hit.hit) bakeryDamage(P, W, n, hit, T.s);
  /* a loaf on the roof, so you know what it is (a bakery only: a kiosk has none) */
  if (n.name !== 'bakery') return;
  const q = hit && hit.hit ? W(-hit.side * (hw + 10), hh - 5, 8) : W(0, -hh - 5, 10), s = T.s; P.circs([[q[0] - 8 * s, q[1], 6.4 * s], [q[0], q[1] - 1.4 * s, 7.2 * s], [q[0] + 8 * s, q[1], 6.4 * s]], '#C9741F'); P.circs([[q[0] - 7 * s, q[1] - 1.4 * s, 4.6 * s], [q[0] + 1 * s, q[1] - 3 * s, 5.2 * s], [q[0] + 9 * s, q[1] - 1.4 * s, 4.6 * s]], '#F6B24C');
}

/* game: the bakery's damage in this style, from the game's collateral state (collateral.ts): a broken shop
   window, the awning torn from the struck side, a dent and cracks. Lengths are units in the bakery's own frame. */
function bakeryDamage(P, W, n, d, s) {
  const hw = n.w / 2, hh = n.h / 2, sd = d.seed.length ? d.seed : [.5];
  /* the shop window, x -hw+5..-hw+31, y 1..hh-4: a jagged hole with shards left in the frame */
  const x0 = -hw + 5, x1 = -hw + 31, y0 = 1, y1 = hh - 4, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, hole = [];
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.2832, r = .55 + .4 * sd[k % sd.length]; hole.push(...W(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, 0)); }
  P.poly(hole, INK);
  for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) P.poly([...W(px, py, 0), ...W(px + sx * rx * .6, py, 0), ...W(px, py + sy * ry * .8, 0)], '#FFF6EE');
  /* the awning, y -hh+10..-1 and z -1..-9: torn from the struck side, a flap hanging from the tear */
  const tw = (n.w + 4) * .5 * d.tear, ax = d.side > 0 ? hw + 2 - tw : -hw - 2, bx = ax + tw;
  P.poly([...W(ax, -hh + 10, -1), ...W(bx, -hh + 10, -1), ...W(bx, -1, -9), ...W(ax, -1, -9)], '#4A1230');
  const fx = d.side > 0 ? ax : bx;
  P.poly([...W(fx, -hh + 10, -1), ...W(fx + d.side * 3, -hh + 10, -1), ...W(fx + d.side * 1.5, 5 + 4 * d.tear, -9), ...W(fx - d.side, 3, -9)], '#FF5A86');
  /* the dent where it was struck, and cracks wandering in from it */
  const q = W(d.dent.x, d.dent.y, 0); P.circ(q[0], q[1], d.dent.r * s, INK, .45);
  for (const c of d.cracks) { const l = []; for (const p of c) l.push(...W(p.x, p.y, 0)); P.line(l, 1.6 * s, '#3A0E24'); }
}

/* ---------- rooftops ---------- */
function roof(P, T, b, w, kind, C, bay, blink) {
  const L = { x: b.x, y: b.y, a: b.a };
  if (kind === 'signal') {
    if (bay === 1) { const W = box(P, T, L, [-5, -10, 15, -4], 8, 22, C.slabS, C.side, C.slabT); P.line([...W(5, -9, 14), ...W(5, -52, 14)], 2.4 * T.s, RED); for (let i = 0; i < 3; i++) P.line([...W(5 - 8 + i * 1.6, -20 - i * 9, 14), ...W(5 + 8 - i * 1.6, -20 - i * 9, 14)], 2 * T.s, CREAM); const q = W(5, -54, 14); P.circ(q[0], q[1], 3.4 * T.s, blink ? '#FFF6D0' : RED); }
    else { const W = box(P, T, L, [-14, -13, 4, -4], 8, 24, C.wall2, C.side, C.slabT); const q = W(12, -10, 12); P.circ(q[0], q[1], 7 * T.s, C.slab); P.circ(q[0] + 1.4 * T.s, q[1] - 1 * T.s, 4.4 * T.s, C.slabS); }
  } else if (kind === 'plinth') {
    if (bay === 0) { box(P, T, L, [-12, -8, 18, -4], 6, 24, C.wall2, C.side, C.slabT); const W = box(P, T, L, [-6, -25, 12, -8], 8, 22, C.slabS, C.side, C.slabT); P.poly([...W(-6, -25, 8), ...W(12, -25, 8), ...W(3, -33, 12)], C.wall); }
    else box(P, T, L, [-8, -12, 10, -4], 8, 22, C.slab, C.slabS, C.slabT);
  } else if (kind === 'core') {
    if (bay === 1) { box(P, T, L, [2, -22, 24, -4], 4, DEPTH - 2, C.steel, C.steelS, C.slabS); } else { box(P, T, L, [-16, -10, -2, -4], 8, 22, C.wall2, C.side, C.slabT); box(P, T, L, [4, -10, 16, -4], 8, 22, C.wall2, C.side, C.slabT); }
  } else if (kind === 'park') {
    const W = (x, y, z) => T(b.x + x * Math.cos(b.a) - y * Math.sin(b.a), b.y + x * Math.sin(b.a) + y * Math.cos(b.a), z);
    box(P, T, L, [-18, -8, 18, -4], 6, 24, '#C7622A', '#8A3B14', '#FFD59A');
    const l = [[-11, -14, 7], [0, -18, 9], [11, -14, 7.4]].map(([a, c, r]) => { const q = W(a, c, 14); return [q[0], q[1], r * T.s]; }); P.circs(l, '#0A5B3F'); P.circs(l.map(([x, y, r]) => [x + r * .2, y - r * .24, r * .7]), '#3FBE74');
  }
}


export const A = {mix, lerp, clamp, WORLDS, SITE_WORLD, INK, CREAM, RED, RED_D, GOLD, HOT, CanvasPainter, project, box, wall, charge, num, numWidth, starPts, gauge, backdrop, street, earth, tree, bakery, roof, glyphPolys, hash, tone, rectL, EX, EY, DEPTH, RECESS, NOTCH, angleOf};
