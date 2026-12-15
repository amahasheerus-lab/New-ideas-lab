/**
 * Cosmetic effects: dust, sparks, chips, rotating chunks, the ground dust cloud,
 * blast rings, pop-up labels, screen flash, shake and a brief camera punch.
 * Ported from index.html (L294-300, L337-348, L350, L542-545) and extended in the
 * presentation pass. Everything here draws from the effects' own generator,
 * never from the simulation's, and nothing here feeds back into the simulation.
 */
import type {Rng} from '../sim/rng.ts';
import type {FxPalette} from './looks/types.ts';
import {blueprint} from './looks/blueprint.ts';

export interface Part {
  /** dust: a puff that grows; spark: a streak; chip: a small square; chunk: a rotating piece that bounces; cloud: ground dust that rolls out and settles; ring: a blast's shock ring. */
  t: 'dust' | 'spark' | 'chip' | 'chunk' | 'cloud' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  c: string;
  r?: number;
  s?: number;
  /** chunk: angle and spin (radians, radians per second), bounces left, aspect. */
  a?: number;
  w?: number;
  b?: number;
  k?: number;
}

export interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  age: number;
  big?: boolean;
}

/** World y of the ground's top (bodies stand above it, at negative y). */
const GROUND = 0;
/** Most particles alive at once; new chunks and cloud puffs are skipped beyond it (dust, sparks and glass still come). */
const MAX_PARTS = 500;
/** Most ground-cloud puffs alive at once. */
const MAX_CLOUD = 48;
/** Largest shake offset, screen px, at full trauma. */
const MAX_SHAKE = 14;

export class Effects {
  parts: Part[] = [];
  pops: Pop[] = [];
  flash = 0;
  /** Current shake amplitude in screen px (0 when still). */
  shake = 0;
  /** This frame's shake offset, screen px. */
  shakeX = 0;
  shakeY = 0;
  /** Camera punch: extra zoom (0 = none) about a world point. */
  punch = 0;
  punchX = 0;
  punchY = 0;
  /** Reduced motion: no shake and no camera motion (particles still show). */
  reducedMotion = false;
  /**
   * Least gap, in seconds of effect time, between two full-screen flashes. 0.34 s
   * allows three flashes in any one second (WCAG 2.3.1); the prototype flashed on
   * every charge, 0.25 s apart. A blast inside the gap still has its shake, sparks and dust.
   */
  flashGap = 0.34;
  private sinceFlash = Infinity;
  /** Trauma 0..1: kicked by blasts and impacts, decays; the shake grows with its square. */
  private trauma = 0;
  /** Trauma held up by what is still moving (set each frame from the collapse). */
  private floor = 0;
  /** Shake clock and phases, for smooth (not jittery) motion. */
  private st = 0;
  private ph = [0, 0, 0, 0];
  private clouds = 0;
  /** The look's colours. Every look picks from them with the same draws, so changing the look never changes the cosmetic stream. */
  pal: FxPalette = blueprint.fx;

  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  private r(): number {
    return this.rng.next();
  }

  /** Fresh round: clears particles, labels, the flash and the camera. The shake dies down by itself, as in the prototype. */
  reset(): void {
    this.parts = [];
    this.pops = [];
    this.flash = 0;
    this.floor = 0;
    this.punch = 0;
    this.clouds = 0;
    for (let i = 0; i < 4; i++) this.ph[i] = this.r() * 6.283;
  }

  pop(x: number, y: number, text: string, color: string, size: number, big?: boolean): void {
    this.pops.push({x, y, text, color, size, age: 0, big});
  }

  /** Adds to the shake (0..1, saturating). */
  kick(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** How much of the collapse is moving now, 0..1: holds the shake up while the building comes down. */
  motion(level: number): void {
    this.floor = Math.min(0.75, Math.max(0, level) * 0.8);
  }

  private chunks(x: number, y: number, n: number, speed: number, up: number, size: number): void {
    for (let k = 0; k < n && this.parts.length < MAX_PARTS; k++) {
      const s = size * (0.6 + this.r() * 0.8);
      this.parts.push({
        t: 'chunk',
        x: x + (this.r() - 0.5) * 6,
        y: y + (this.r() - 0.5) * 6,
        vx: (this.r() - 0.5) * 2 * speed,
        vy: -up * (0.3 + this.r() * 0.9),
        life: 2.2 + this.r() * 1.2,
        age: 0,
        c: this.pal.concrete[Math.floor(this.r() * this.pal.concrete.length)],
        s,
        k: 0.5 + this.r() * 0.6,
        a: this.r() * 6.283,
        w: (this.r() - 0.5) * 18,
        b: 2,
      });
    }
  }

  /**
   * A charge fires at (x, y) (L294-296). `first` is the opening blast: a camera
   * punch and a harder shake. `kick` is a Kicker.
   */
  blast(x: number, y: number, first = false, kick = false): void {
    for (let k = 0; k < 26; k++) {
      this.parts.push({t: 'dust', x, y, vx: (this.r() - 0.5) * 60, vy: -this.r() * 40, r: 6 + this.r() * 10, life: 1.4 + this.r(), age: 0, c: this.pal.dust[k % 3]});
    }
    for (let k = 0; k < 14; k++) {
      const a = this.r() * 6.28, v = 80 + this.r() * 160;
      this.parts.push({t: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.4 + this.r() * 0.3, age: 0, c: this.pal.sparks[k % 2 ? 0 : 1]});
    }
    this.parts.push({t: 'ring', x, y, vx: 0, vy: 0, life: 0.32, age: 0, c: kick ? this.pal.ringKick : this.pal.ring, r: first ? 70 : 50});
    this.chunks(x, y, first ? 9 : 6, 150, 170, 5);
    if (this.sinceFlash >= this.flashGap) {
      this.flash = 0.6;
      this.sinceFlash = 0;
    }
    this.kick(first ? 0.55 : 0.32);
    if (first && !this.reducedMotion) {
      this.punch = 0.045;
      this.punchX = x;
      this.punchY = y;
    }
  }

  /** A piece splits in two (L337-338). `big` is a column or slab rather than rubble. */
  split(x: number, y: number, big = true): void {
    for (let k = 0; k < 8; k++) {
      this.parts.push({t: 'dust', x, y, vx: (this.r() - 0.5) * 40, vy: -this.r() * 30, r: 4 + this.r() * 7, life: 1 + this.r(), age: 0, c: this.pal.splitDust});
    }
    for (let k = 0; k < 5; k++) {
      this.parts.push({t: 'chip', x, y, vx: (this.r() - 0.5) * 120, vy: -40 - this.r() * 90, life: 1.2, age: 0, c: this.pal.chip, s: 2 + this.r() * 2});
    }
    this.chunks(x, y, big ? 5 : 3, 110, 120, big ? 5.5 : 3.5);
    this.kick(big ? 0.12 : 0.06);
  }

  /** A glass facade breaks (L341-346). */
  shatter(x: number, y: number, angle: number, w: number, h: number, facade: number): void {
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let k = 0; k < 14; k++) {
      const lx = (this.r() - 0.5) * w, ly = h / 2 + this.r() * facade;
      this.parts.push({
        t: 'chip',
        x: x + lx * c - ly * s,
        y: y + lx * s + ly * c,
        vx: (this.r() - 0.5) * 90,
        vy: -this.r() * 60,
        life: 1.3,
        age: 0,
        c: this.r() < 0.3 ? this.pal.glassLit : this.pal.glass,
        s: 2 + this.r() * 2.5,
      });
    }
  }

  /**
   * A piece of the building strikes something. `strength` and `size` are 0..1;
   * `ground` is true when it hit the ground, which throws up the rolling dust cloud.
   */
  impact(x: number, y: number, strength: number, size: number, ground: boolean): void {
    const e = strength * (0.3 + 0.7 * size);
    this.kick(0.28 * e);
    if (!ground || e < 0.12) return;
    this.chunks(x, Math.min(y, GROUND - 3), Math.round(1 + 3 * e), 120, 140 * e + 40, 3.5 + 3 * size);
    // The cloud: puffs at ground level that roll outwards both ways, grow, rise a little and settle slowly.
    const n = Math.round(3 + 7 * e);
    for (let k = 0; k < n && this.clouds < MAX_CLOUD && this.parts.length < MAX_PARTS; k++) {
      const dir = k % 2 ? 1 : -1, sp = (25 + this.r() * 70) * (0.6 + e);
      this.clouds++;
      this.parts.push({
        t: 'cloud',
        x: x + dir * this.r() * 14,
        y: GROUND - 4 - this.r() * 8,
        vx: dir * sp,
        vy: -(3 + this.r() * 9),
        r: 9 + this.r() * 9 + 9 * size,
        life: 3 + this.r() * 1.8,
        age: 0,
        c: this.pal.dust[Math.floor(this.r() * 3)],
      });
    }
  }

  /** Advances by `dt` real seconds (L542-545). */
  update(dt: number): void {
    let clouds = 0;
    for (const p of this.parts) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t === 'dust') {
        p.vx *= 0.96;
        p.vy *= 0.96;
      } else if (p.t === 'cloud') {
        clouds++;
        // Rolls out fast, then drags to a slow drift and settles.
        const d = Math.exp(-dt * 1.6);
        p.vx *= d;
        p.vy *= Math.exp(-dt * 0.9);
      } else if (p.t === 'chunk') {
        p.vy += 420 * dt;
        p.a! += p.w! * dt;
        const bottom = GROUND - p.s! * 0.4;
        if (p.y > bottom) {
          p.y = bottom;
          if (p.b! > 0 && p.vy > 40) {
            p.b!--;
            p.vy *= -0.38;
            p.vx *= 0.6;
            p.w! *= -0.6;
          } else {
            p.vy = 0;
            p.vx *= Math.exp(-dt * 8);
            p.w! *= Math.exp(-dt * 10);
          }
        }
      } else if (p.t !== 'ring') p.vy += 260 * dt;
    }
    this.clouds = clouds;
    this.parts = this.parts.filter((p) => p.age < p.life);
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter((p) => p.age < 1.4);
    this.sinceFlash += dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    // Shake: trauma decays towards what is still moving; the offset is smooth noise (a few sines), not a random jump each frame.
    this.trauma = Math.max(this.floor, this.trauma - dt * 1.3);
    this.floor = Math.max(0, this.floor - dt * 0.8);
    this.st += dt;
    this.punch = Math.max(0, this.punch - dt * 0.16);
    if (this.reducedMotion) {
      this.shake = this.shakeX = this.shakeY = this.punch = 0;
      return;
    }
    const tr = this.trauma;
    this.shake = tr < 0.02 ? 0 : MAX_SHAKE * tr * tr;
    const t = this.st * 6.283, p = this.ph;
    this.shakeX = this.shake * (0.6 * Math.sin(t * 7.3 + p[0]) + 0.4 * Math.sin(t * 13.1 + p[1]));
    this.shakeY = this.shake * (0.6 * Math.sin(t * 8.9 + p[2]) + 0.4 * Math.sin(t * 15.7 + p[3]));
  }
}
