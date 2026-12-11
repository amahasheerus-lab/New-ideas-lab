/**
 * Cosmetic effects: dust, sparks, chips, pop-up labels, screen flash and shake.
 * Ported from index.html (L294-300, L337-348, L350, L542-545). Everything here
 * draws from the renderer's own generator, never from the simulation's.
 */
import type {Rng} from '../sim/rng.ts';

export interface Part {
  t: 'dust' | 'spark' | 'chip';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  c: string;
  r?: number;
  s?: number;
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

const DUST = ['#E8DCC8', '#D6C8B0', '#F3ECDF'];

export class Effects {
  parts: Part[] = [];
  pops: Pop[] = [];
  flash = 0;
  shake = 0;
  /**
   * Least gap, in seconds of effect time, between two full-screen flashes. 0.34 s
   * allows three flashes in any one second (WCAG 2.3.1); the prototype flashed on
   * every charge, 0.25 s apart. A blast inside the gap still has its shake, sparks and dust.
   */
  flashGap = 0.34;
  private sinceFlash = Infinity;

  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  private r(): number {
    return this.rng.next();
  }

  /** Fresh round: clears particles, labels and the flash. The shake dies down by itself, as in the prototype. */
  reset(): void {
    this.parts = [];
    this.pops = [];
    this.flash = 0;
  }

  pop(x: number, y: number, text: string, color: string, size: number, big?: boolean): void {
    this.pops.push({x, y, text, color, size, age: 0, big});
  }

  /** A charge fires at (x, y) (L294-296). */
  blast(x: number, y: number): void {
    for (let k = 0; k < 26; k++) {
      this.parts.push({t: 'dust', x, y, vx: (this.r() - 0.5) * 60, vy: -this.r() * 40, r: 6 + this.r() * 10, life: 1.4 + this.r(), age: 0, c: DUST[k % 3]});
    }
    for (let k = 0; k < 14; k++) {
      const a = this.r() * 6.28, v = 80 + this.r() * 160;
      this.parts.push({t: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.4 + this.r() * 0.3, age: 0, c: k % 2 ? '#FF5B2E' : '#FFD47A'});
    }
    if (this.sinceFlash >= this.flashGap) {
      this.flash = 0.6;
      this.sinceFlash = 0;
    }
    this.shake = 10;
  }

  /** A piece splits in two (L337-338). */
  split(x: number, y: number): void {
    for (let k = 0; k < 8; k++) {
      this.parts.push({t: 'dust', x, y, vx: (this.r() - 0.5) * 40, vy: -this.r() * 30, r: 4 + this.r() * 7, life: 1 + this.r(), age: 0, c: '#E2D6C2'});
    }
    for (let k = 0; k < 5; k++) {
      this.parts.push({t: 'chip', x, y, vx: (this.r() - 0.5) * 120, vy: -40 - this.r() * 90, life: 1.2, age: 0, c: '#CFC6B6', s: 2 + this.r() * 2});
    }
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
        c: this.r() < 0.3 ? '#FFD47A' : '#6FB6D6',
        s: 2 + this.r() * 2.5,
      });
    }
  }

  /** Advances by `dt` real seconds (L542-545). */
  update(dt: number): void {
    for (const p of this.parts) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t !== 'dust') p.vy += 260 * dt;
      else {
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
    }
    this.parts = this.parts.filter((p) => p.age < p.life);
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter((p) => p.age < 1.4);
    this.sinceFlash += dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.shake = Math.max(0, this.shake - dt * 22);
  }
}
