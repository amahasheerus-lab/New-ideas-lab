/**
 * BREAKPOINT "Let the sun in": the title screen, the first demolition (ten letters, three decks, six rigged stilts).
 * Ported from the owner's design (Claude Design project "BREAKPOINT: Let the sun in",
 * version 1797371882-65e8, 2026-12-15). The drawing logic is the design's, unchanged;
 * only the module wrapper differs (imports and exports instead of globals).
 * Kept as JavaScript, as the design wrote it, so a new version of the design can be
 * ported by comparing the two; title.d.ts gives the game a typed boundary.
 */
import {Matter} from '../../sim/physics.ts';
import {G} from './glyphs.js';

const { Engine, Bodies, Body, Composite, Events } = Matter;

export class TitleSim {
  constructor() {
    const e = Engine.create({ positionIterations: 20, velocityIterations: 14 }); e.gravity.scale = 5e-4; this.engine = e; this.simT = 0; this.state = 'plan'; this.impactMax = 0; this.events = [];
    const add = (x, y, w, h, kind, o) => { const b = Bodies.rectangle(x, y, w, h, Object.assign({ friction: .55, frictionStatic: .9, restitution: .12, slop: .02, density: .003 }, o)); b.w = w; b.h = h; b.kind = kind; b.home = { x, y }; Composite.add(e.world, b); return b; };
    add(0, 30, 2400, 60, 'ground', { isStatic: true, friction: 1 });
    const W = 326, L = -W / 2, n = 5; this.W = W; this.cols = [];
    const deck = y => { for (let i = 0; i < n; i++) { const ex = 6, a = L + W * i / n - (i === 0 ? ex : 0), b = L + W * (i + 1) / n + (i === n - 1 ? ex : 0); add((a + b) / 2, y, b - a, 10, 'deck', { density: .003 }); } };
    for (let i = 0; i <= n; i++) { const b = add(L + 5 + (W - 10) * i / n, -32, 12, 64, 'col', { density: .003 }); b.i = i; this.cols.push(b); }
    deck(-69); let x = L; for (const ch of 'POINT') { const g = G.letters['1' + ch]; const b = add(x + g.w / 2, -124, g.w, 100, 'letter', { density: .0016 }); b.g = '1' + ch; x += g.w + 4; }
    deck(-179); x = L; for (const ch of 'BREAK') { const g = G.letters['0' + ch]; const b = add(x + g.w / 2, -234, g.w, 100, 'letter', { density: .0016 }); b.g = '0' + ch; x += g.w + 4; }
    deck(-289); this.top = -294; this.order = [0, 1, 2, 3, 4, 5]; this.gap = .07; this.fired = 0; this.burst = false;
    Events.on(e, 'collisionStart', ev => { for (const p of ev.pairs) { const a = p.bodyA, b = p.bodyB, v = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y) / (8.3333 * e.timing.timeScale); if (v > .16 && v > this.impactMax) { this.impactMax = v; this.hit = { x: (a.isStatic ? b : a).position.x, y: Math.min(0, (a.isStatic ? b : a).position.y + 30) }; } } });
    this.seed = 11;
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  get bodies() { return this.engine.world.bodies; }
  packs() { return this.cols.map((b, i) => ({ x: b.position.x, y: b.position.y - 2, i })); }
  detonate() { if (this.state === 'plan') { this.state = 'blast'; this.simT = 0; } }
  kick(x, y, R, f, up) { for (const b of this.bodies) { if (b.isStatic) continue; const dx = b.position.x - x, dy = b.position.y - y, d = Math.hypot(dx, dy); if (d < R) { const k = (1 - d / R) * f; Body.setVelocity(b, { x: b.velocity.x + dx / (d + 1) * k, y: b.velocity.y + dy / (d + 1) * k - up * (1 - d / R) }); Body.setAngularVelocity(b, b.angularVelocity + (dx > 0 ? 1 : -1) * k * .011 + (this.r() - .5) * .02); } } }
  tick() {
    if (this.state === 'plan' || this.state === 'done') return; this.impactMax = 0;
    for (let i = 0; i < 2; i++) Engine.update(this.engine, 1000 / 120); this.simT += 1 / 60;
    while (this.fired < 6 && this.simT >= this.fired * this.gap) { const c = this.cols[this.order[this.fired]]; Composite.remove(this.engine.world, c); this.events.push({ type: 'blast', x: c.position.x, y: c.position.y, i: this.fired }); this.kick(c.position.x, c.position.y + 10, 70, .5, .1); this.fired++; }
    if (!this.burst && this.simT > .66) { this.burst = true; this.kick(6, -60, 300, 5.4, 3.1); this.events.push({ type: 'burst', x: 0, y: -96 }); }
    if (this.impactMax > 0) this.events.push({ type: 'impact', speed: Math.min(1, this.impactMax), x: this.hit.x, y: this.hit.y });
    if (this.simT > 4) this.state = 'done';
  }
}
