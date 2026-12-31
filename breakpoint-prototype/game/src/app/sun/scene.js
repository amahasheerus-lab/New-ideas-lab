/**
 * BREAKPOINT "Let the sun in": the scene, a simulation plus a camera turned into a picture.
 * Ported from the owner's design (Claude Design project "BREAKPOINT: Let the sun in",
 * version 1797371882-65e8, 2026-12-15). The drawing logic is the design's, unchanged;
 * only the module wrapper differs (imports and exports instead of globals).
 * Kept as JavaScript, as the design wrote it, so a new version of the design can be
 * ported by comparing the two; scene.d.ts gives the game a typed boundary.
 */
import {A} from './art.js';
import {G} from './glyphs.js';

const { mix, lerp, clamp, WORLDS, INK, CREAM, RED, GOLD, HOT, DEPTH, RECESS, EX, EY, box, wall, rectL } = A;

const SITES = [
  { world: 'signal', roof: 'signal', style: 'pair' },
  { world: 'plinth', roof: 'plinth', style: 'ribbon' },
  { world: 'core', roof: 'core', style: 'grid' },
  { world: 'park', roof: 'park', style: 'arch', green: true },
];
const SHADE = { title: ['#B03A08', .1], signal: ['#0C9AA0', .40], plinth: ['#C42A86', .36], core: ['#4A58F2', .42], park: ['#D4500E', .34] };
const QUIET = { wall: .34, wall2: .55, glass: .25, glass2: .3, steel: .2, steelS: .1, col: .62 };

/* building colours at a given light level: fronts sit in shadow until the sun is out, edges catch it early */
const litMemo = {};
function lit(name, t) {
  t = Math.round(clamp(t) * 24) / 24; const k = name + t; if (litMemo[k]) return litMemo[k];
  const w = WORLDS[name], [tint, a] = SHADE[name], f = (c, q) => mix(c, tint, a * q * (1 - t)), o = {};
  for (const key of Object.keys(w)) if (typeof w[key] === 'string') o[key] = f(w[key], QUIET[key] !== undefined ? QUIET[key] : /S$|side|top|T$/.test(key) ? .3 : 1);
  o.dust = (w.dust || ['#F7C25A', '#FFE9B0']).map(c => f(c, .75)); return (litMemo[k] = o);
}

/* pose of a body between two ticks */
/* game: a damped jolt sideways and a lean about the middle of the base (the game's collateral state) */
function jolt(p, b, d) { if (!d.bump && !d.tilt) return p; const h2 = b.h / 2, bx = p.x - Math.sin(p.a) * h2, by = p.y + Math.cos(p.a) * h2, vx = p.x - bx, vy = p.y - by, c = Math.cos(d.tilt), s = Math.sin(d.tilt); return { x: bx + vx * c - vy * s + d.bump, y: by + vx * s + vy * c, a: p.a + d.tilt }; }
function pose(b, al) { const p = b.prev; return p && al < 1 ? { x: lerp(p.x, b.position.x, al), y: lerp(p.y, b.position.y, al), a: lerp(p.a, b.angle, al) } : { x: b.position.x, y: b.position.y, a: b.angle }; }

function heat(s, C, t) { /* calm cream to overloaded red, one family of colour */
  return s < .45 ? mix(C.col, '#FFC26B', (s / .45) * t) : mix(mix(C.col, '#FFC26B', t), mix(C.col, HOT, t), (s - .45) / .55);
}

function tower(P, st) {
  const { T, sim, al, C, site } = st, lv = sim.level, seed = (st.seed || 0) * 13, last = lv.bays - 1, items = [], walls = {};
  for (const b of sim.bodies) {
    if (b.kind === 'ground' || b.kind === 'neighbor') continue;
    const q = pose(b, al); q.b = b; q.k = q.x * EX + q.y * EY; items.push(q);
    if (b.kind === 'slab' && b.facade > 0) walls[b.floor + ':' + Math.round((b.home.x - lv.x0) / lv.bay - .5)] = q;
  }
  items.sort((a, b) => a.k - b.k);
  /* far pillars: seen once the walls are gone */
  for (const q of items) if (q.b.kind === 'col') box(P, T, q, [-q.b.w / 2, -q.b.h / 2, q.b.w / 2, q.b.h / 2], DEPTH - 9, DEPTH, C.colS, C.colS, C.slabT);
  for (let e = 0; e < lv.floors; e++) for (let r = 0; r <= last; r++) { const q = walls[e + ':' + r]; if (q) wall(P, T, q, q.b.w, C, { last: r === last, floor: e, bay: r, seed, style: site.style, green: site.green }); }
  for (const q of items) {
    const b = q.b, w = b.w / 2, h = b.h / 2;
    if (b.kind === 'slab') {
      const bay = Math.round((b.home.x - lv.x0) / lv.bay - .5), above = b.facade > 0 && walls[(b.floor + 1) + ':' + bay], z1 = above ? RECESS : DEPTH;
      if (above && bay === last) { /* ledge runs the full depth on the outside wall */ const W = box(P, T, q, [-w, -h, w, h], 0, RECESS, null, C.slabS, C.slabT); P.poly([...W(w, -h, 0), ...W(w, -h, DEPTH), ...W(w, h, DEPTH), ...W(w, h, 0)], C.slabS); }
      const W = box(P, T, q, [-w, -h, w, h], 0, z1, C.slab, C.slabS, C.slabT);
      P.poly(rectL(W, -w, h - 2.2, w, h, 0), mix(C.slab, C.slabS, .45));
      if (b.floor === lv.floors - 1 && b.facade > 0 && site.roof) A.roof(P, T, q, b.w, site.roof, C, bay, st.blink);
    } else if (b.kind === 'col') {
      const hard = sim.isReinforced(b.floor, b.ci), s = st.stress ? st.stress(b) : b.hot || 0, fl = st.flashCol && st.flashCol.floor === b.floor && st.flashCol.ci === b.ci ? st.flashCol.k : 0, f = hard ? C.steel : fl ? mix(heat(s, C, 1), '#FFFFFF', fl) : heat(s, C, 1);
      const W = box(P, T, q, [-w, -h, w, h], 0, 9, f, hard ? C.steelS : C.colS, hard ? C.slabS : C.slabT);
      if (hard) { /* riveted steel: looks like something you cannot cut */
        P.poly([...W(-w, -h, 0), ...W(-w + 2.2, -h, 0), ...W(w, h, 0), ...W(w - 2.2, h, 0)], mix(C.steel, '#FFFFFF', .22)); P.poly([...W(w - 2.2, -h, 0), ...W(w, -h, 0), ...W(-w + 2.2, h, 0), ...W(-w, h, 0)], mix(C.steel, '#FFFFFF', .22));
        for (const [a, c] of [[-w + 1.7, -h + 2], [w - 1.7, -h + 2], [-w + 1.7, h - 2], [w - 1.7, h - 2]]) { const m = W(a, c, 0); P.circ(m[0], m[1], 1 * T.s, mix(C.steel, '#FFFFFF', .55)); }
      }
    } else box(P, T, q, [-w, -h, w, h], 0, 5, C.slab, C.slabS, C.slabT);
  }
}

/* tower shadow across the street, thrown toward the player while the sun is hidden */
function shadow(P, st, pal, a) {
  const { T, sim, al } = st, l = []; if (!sim) return;
  for (const b of sim.bodies) { if (b.kind === 'ground') continue; const q = pose(b, al), up = -q.y; if (up > 150) continue; const w = Math.abs(Math.cos(q.a)) * b.w / 2 + Math.abs(Math.sin(q.a)) * b.h / 2 + 3; l.push([...T(q.x - w, 0, 0), ...T(q.x + w, 0, 0), ...T(q.x + w + 7, 0, DEPTH + 12), ...T(q.x - w + 7, 0, DEPTH + 12)]); }
  if (l.length) P.polys(l, mix(pal.streetD, pal.earth, .42), a);
}

/* the cable: from the button, up through the ground, along the column to the pack */
function wirePath(st, c, i) {
  const { T, btn } = st, q = T(c.x, c.y, 0), g = T(c.x, 0, 0), s = st.cam.s, yb = g[1] + 34 + (c.lane || 0) * 9, side = 9 * s * .5 + 4;
  const X = g[0] + (c.x > btn.wx ? side : -side) * 0 + (c.floor ? side * (c.ci === 0 ? -1 : 1) : 0);
  const p = [[btn.x + (c.tap || 0), btn.y], [btn.x + (c.tap || 0), yb], [X, yb], [X, q[1]], [q[0], q[1]]], r = 12, out = [];
  for (let k = 0; k < p.length; k++) {
    const a = p[k - 1], b = p[k], d = p[k + 1]; if (!a || !d) { out.push(b); continue; }
    const l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1]), R = Math.min(r, l1 / 2, l2 / 2); if (R < .5) { if (l1 > .1) out.push(b); continue; }
    const u = [b[0] + (a[0] - b[0]) / l1 * R, b[1] + (a[1] - b[1]) / l1 * R], v = [b[0] + (d[0] - b[0]) / l2 * R, b[1] + (d[1] - b[1]) / l2 * R];
    for (let n = 0; n <= 6; n++) { const t = n / 6, m = 1 - t; out.push([m * m * u[0] + 2 * m * t * b[0] + t * t * v[0], m * m * u[1] + 2 * m * t * b[1] + t * t * v[1]]); }
  }
  return out;
}
function cut(p, f0, f1) { /* the part of a polyline between two fractions of its length */
  let L = 0; const seg = []; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(d); L += d; }
  const a = f0 * L, b = f1 * L, o = []; let s = 0;
  for (let i = 0; i < seg.length; i++) { const e = s + seg[i], at = t => { const k = seg[i] ? (t - s) / seg[i] : 0; return [p[i][0] + (p[i + 1][0] - p[i][0]) * k, p[i][1] + (p[i + 1][1] - p[i][1]) * k]; }; if (e >= a && s <= b) { if (!o.length) o.push(at(Math.max(a, s))); o.push(at(Math.min(b, e))); } s = e; }
  return o.length ? o : [p[0]];
}
function wires(P, st) {
  for (const c of st.packs) {
    if (c.wire <= 0) continue; const p = cut(wirePath(st, c), 1 - c.wire, 1), f = p.flat(); if (f.length < 4) continue;
    P.line(f, 6.5, INK); P.line(f, 3.4, c.kick ? GOLD : '#FF8A5C');
    if (st.spark > 0) { const q = cut(wirePath(st, c), 0, st.spark), g = q.flat(), e = q[q.length - 1]; if (g.length > 3) P.line(g, 3.8, '#FFF7D6'); c.sp = [e[0], e[1]]; } else c.sp = null;
  }
}
function flare(P, x, y, r, rot) { for (const [k, f, d] of [[1.5, GOLD, 0], [1.12, '#FFFFFF', .2]]) { const p = []; for (let i = 0; i < 24; i++) { const a = rot + d + i * Math.PI / 12, q = r * k * (i % 2 ? .62 : 1); p.push(x + q * Math.cos(a), y + q * Math.sin(a)); } P.poly(p, f); } }
function spark(P, x, y, r, rot) { const p = []; for (let i = 0; i < 16; i++) { const a = rot + i * Math.PI / 8, q = i % 2 ? r * .34 : r * (i % 4 ? .8 : 1.2); p.push(x + q * Math.cos(a), y + q * Math.sin(a)); } P.poly(p, GOLD); P.circ(x, y, r * .42, '#FFFFFF'); }

/* flat poster dust: a shaded lump with a lit lump on its sunny side */
function dust(P, list, T, cols) {
  if (!list.length) return; const a = [], b = [];
  for (const d of list) { const q = T(d.x, d.y, d.z || 0), r = d.r * d.k * T.s; if (r < .4) continue; a.push([q[0], q[1], r]); b.push([q[0] + r * .16, q[1] - r * .2, r * .8]); }
  P.circs(a, cols[0]); P.circs(b, cols[1]);
}
function bits(P, list, T, C) { for (const d of list) { const c = Math.cos(d.a), s = Math.sin(d.a), q = T(d.x, d.y, d.z || 0), k = T.s, w = d.w / 2 * k, h = d.h / 2 * k; P.poly([q[0] - w * c + h * s, q[1] - w * s - h * c, q[0] + w * c + h * s, q[1] + w * s - h * c, q[0] + w * c - h * s, q[1] + w * s + h * c, q[0] - w * c - h * s, q[1] - w * s + h * c], C[d.c] || d.c); } }

/* fireball as flat shapes: no glow, no blur */
function blast(P, T, b) {
  const q = T(b.x, b.y, 0), t = b.t, s = T.s, R = b.R * s; if (t > 1) return;
  const e = 1 - Math.pow(1 - t, 3), burst = (r, inner, n, rot, f) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, k = i % 2 ? r * inner : r * (.82 + .3 * A.hash(i, b.i || 1, 5)); p.push(q[0] + k * Math.cos(a), q[1] + k * Math.sin(a)); } P.poly(p, f); };
  const k = t < .25 ? t / .25 : 1 - (t - .25) / .75; burst(R * (.5 + e * .9) * Math.sqrt(Math.max(0, k)), .58, 9, .3 + (b.i || 0), RED); burst(R * (.4 + e * .62) * Math.sqrt(Math.max(0, k)), .6, 9, .6 + (b.i || 0), GOLD); if (t < .55) P.circ(q[0], q[1], R * .42 * (1 - t / .55), '#FFFFFF');
  P.arc(q[0], q[1], R * (.5 + e * 2.2), 0, 6.2832, Math.max(.01, 7 * (1 - t) * s * .6), '#FFF6D0');
}

/* after-images ahead of time: pale copies of the tower leaning the way it will go, tucked behind it */
function ghost(P, st, g) {
  const { T } = st; for (let i = 2; i >= 0; i--) { const a = g.dir * [.13, .31, .56][i] * g.k, c = Math.cos(a), s = Math.sin(a), px = g.dir > 0 ? g.x1 : g.x0, X = (x, y) => { const dx = x - px; return T(px + dx * c - y * s, dx * s + y * c, 0); };
    P.poly([...X(g.x0, -g.h), ...X(g.x1, -g.h), ...X(g.x1, 0), ...X(g.x0, 0)], CREAM, g.a * [.34, .22, .13][i]); }
}

/* three of the crew, watching from the kerb */
function crew(P, st) {
  const { T, crewAt } = st; if (!crewAt) return; const s = T.s, list = [[0, '#FF3A1E', 1, 0], [13, '#FFC928', .84, .4], [25, '#FFFFFF', 1.06, .8]];
  for (const [dx, col, k, ph] of list) {
    const hop = (st.cheer || 0) * Math.abs(Math.sin((st.t || 0) * 9 + ph * 4)) * 11, duck = (st.duck || 0) * 5, q = T(crewAt + dx, -hop, -4), X = q[0], Y = q[1], h = (19 * k - duck) * s, w = 6.2 * s * k;
    P.poly([X - w * .6, Y, X - w * .6, Y - h * .42, X + w * .6, Y - h * .42, X + w * .6, Y], '#2B1A4A');
    P.poly([X - w * .78, Y - h * .34, X - w * .7, Y - h * .78, X + w * .7, Y - h * .78, X + w * .78, Y - h * .34], '#FF7A1A'); P.poly([X - w * .76, Y - h * .52, X - w * .74, Y - h * .6, X + w * .74, Y - h * .6, X + w * .76, Y - h * .52], '#FFF3B0');
    if (st.cheer > .05) P.line([X - w * .7, Y - h * .7, X - w * 1.2, Y - h * 1.12, X - w * .7, Y - h * .7, X + w * .7, Y - h * .7, X + w * 1.2, Y - h * 1.12], 2 * s * k, '#FF7A1A');
    const hy = Y - h * .95; P.circ(X, hy, 3.9 * s * k, ['#8A4B2A', '#E2A273', '#B8744A'][(dx / 12) | 0] || '#B8744A');
    const r = 4.5 * s * k, p = []; for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8; p.push(X + r * Math.cos(a), hy - 1 * s + r * Math.sin(a)); } P.poly(p, col); P.poly([X - r * 1.28, hy - 1.5 * s, X + r * 1.28, hy - 1.5 * s, X + r * 1.28, hy + .2 * s, X - r * 1.28, hy + .2 * s], col);
  }
}

/* ---------- the title: ten letters that are ten storeys of a building ---------- */
function letters(P, st, C) {
  const { T, title, al } = st, items = [];
  for (const b of title.bodies) { if (b.kind === 'ground') continue; if (b.off < -1200) continue; const q = pose(b, al); q.b = b; q.k = q.x * EX + q.y * EY; if (b.off) q.y += b.off; items.push(q); }
  items.sort((a, b) => a.k - b.k);
  const sz = st.letterDepth || 24;
  for (const q of items) {
    const b = q.b, w = b.w / 2, h = b.h / 2;
    if (b.kind === 'letter') {
      const g = G.letters[b.g], c = Math.cos(q.a), s = Math.sin(q.a), W = (x, y, z) => T(q.x + x * c - y * s, q.y + x * s + y * c, z), ed = [];
      for (const r of g.c) for (let i = 0; i < r.length; i += 2) { const x0 = r[i], y0 = r[i + 1], j = (i + 2) % r.length, x1 = r[j], y1 = r[j + 1]; let nx = -(y1 - y0), ny = x1 - x0; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; const n2x = nx * c - ny * s, n2y = nx * s + ny * c; if (n2x * EX + n2y * EY > .01) ed.push([((x0 + x1) / 2 * c - (y0 + y1) / 2 * s) * EX + ((x0 + x1) / 2 * s + (y0 + y1) / 2 * c) * EY, x0, y0, x1, y1, n2x, n2y]); }
      ed.sort((a, b) => a[0] - b[0]);
      for (const [, x0, y0, x1, y1, nx, ny] of ed) P.quad([...W(x0, y0, 0), ...W(x1, y1, 0), ...W(x1, y1, sz), ...W(x0, y0, sz)], A.tone(nx, ny, C.side, C.top));
      const face = A.glyphPolys(g, (x, y) => W(x, y, 0)); P.polys(face, C.face);
    } else box(P, T, q, [-w, -h, w, h], 0, b.kind === 'col' ? 9 : sz, b.kind === 'col' ? C.deck : C.deck, b.kind === 'col' ? C.deckS : C.deckS, C.deckT);
  }
}

/* ---------- one whole frame ---------- */
function drawScene(P, st) {
  const w = WORLDS[st.world], T = (st.T = A.project(st.cam)), v = { w: st.W, h: st.H, sun: st.sun, T, cam: st.cam, gauge: st.gauge, rays: st.rays, spin: st.spin, breathe: st.breathe, march: st.march, pull: st.pull, zoneA: st.zoneA, zoneCol: st.zoneCol };
  const site = st.site === undefined ? null : SITES[st.site % SITES.length], level = st.level || { zone: null }, S = { zone: level.zone };
  const L = st.lit || 0, fl = st.flood, C = (st.C = lit(st.world, L));
  const back = (pal, sh) => { A.backdrop(P, S, pal, v); A.street(P, S, pal, v); if (st.sim) shadow(P, st, pal, sh); };
  if (fl === undefined || fl <= 0) back(w.shade, .8); else if (fl >= 1500) back(w.sun, .4); else { back(w.shade, .8); P.clipCirc(st.sun.x, st.sun.y, fl, () => back(w.sun, .4)); }
  dust(P, st.dustBack || [], T, C.dust);
  for (const t of st.trees || []) A.tree(P, T, t[0], t[1], t[2], L);
  /* game: the bakery jolts and leans when struck, and shows its damage (collateral.ts) */
  if (st.sim) for (const b of st.sim.bodies) if (b.kind === 'neighbor') { const d = st.damage ? st.damage(b) : null, p = pose(b, st.al); A.bakery(P, T, d ? jolt(p, b, d) : p, b, L, d); }
  st.site_ = site;
  if (st.ghost && st.ghost.k > 0) ghost(P, st, st.ghost);
  if (st.sim) tower(P, { ...st, site, C });
  if (st.title) letters(P, st, C);
  bits(P, st.bits || [], T, C);
  A.earth(P, S, fl > 900 ? w.sun : w.shade, v);
  if (st.packs && st.packs.length) { wires(P, st); for (const c of st.packs) if (!c.gone) A.charge(P, T, c.x, c.y, (c.size || 1) * (c.pop || 1), { kick: c.kick, aim: c.aim, n: c.n, blink: st.blink });
    if (st.spark > 0) for (const c of st.packs) if (c.sp && !c.gone) { const k = st.spark >= 1 ? 1 : 0, r = (c.size || 1) * (k ? 25 : 0) + (k ? 5 : 11) + 3 * Math.sin((st.t || 0) * 40 + c.x); if (k) { const q = T(c.x, c.y, 0); flare(P, q[0], q[1], r, (st.t || 0) * 3 + c.x); A.charge(P, T, c.x, c.y, c.size || 1, { kick: c.kick, aim: c.aim, n: c.n, blink: st.blink }); } else spark(P, c.sp[0], c.sp[1], r, (st.t || 0) * 9); } }
  for (const b of st.blasts || []) blast(P, T, b);
  dust(P, st.dustFront || [], T, C.dust);
  crew(P, st);
  if (st.number) { const n = st.number; A.num(P, n.text, st.sun.x, st.sun.y + (n.dy || 0), n.h, n.fill || INK, { sx: n.sx, sy: n.sy }); }
}

export const S = { SITES, lit, drawScene, pose, wirePath, cut, spark, heat };
