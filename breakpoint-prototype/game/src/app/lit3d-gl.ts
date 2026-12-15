/**
 * The lit3d look's scene (presentation review, stretch): the same 2D bodies drawn
 * as extruded 3D boxes with real lighting in WebGL, on a canvas under the 2D
 * one. The 2D canvas keeps everything else (trees, markers, effects, labels).
 *
 * The camera is the 2D renderer's own oblique projection (a body's back face is
 * offset by (OX, OY) world units per unit of depth), so every box lands exactly
 * where the 2D renderer would draw it and taps still hit the columns.
 * Lighting: one directional light plus ambient, per face (Lambert).
 * Shadows: planar shadows on the ground's top surface (each box projected along
 * the light onto the ground; a stencil keeps overlaps from darkening twice).
 * There is no shadow map, so boxes do not shadow each other.
 *
 * Hand-written WebGL 1, no library. Loaded only when the look is chosen.
 */
import type {GameBody, Sim} from '../sim/sim.ts';
import {GROUND_DEPTH, OX, OY} from './looks/geom.ts';
import type {Look, Pose} from './looks/types.ts';

const VS = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec4 aCol;
uniform vec3 uXf; uniform vec2 uView; uniform vec3 uLight; uniform float uAmb; uniform float uLit;
varying vec4 vCol;
void main() {
  vec2 w = aPos.xy + aPos.z * vec2(${OX.toFixed(1)}, ${OY.toFixed(1)});
  vec2 s = uXf.x * w + uXf.yz;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, aPos.z * 0.02 - 0.9, 1.0);
  float d = max(dot(aNrm, -uLight), 0.0);
  vCol = vec4(aCol.rgb * mix(1.0, uAmb + (1.0 - uAmb) * d, uLit), aCol.a);
}`;
const FS = `precision mediump float; varying vec4 vCol; void main() { gl_FragColor = vCol; }`;

/** Light travel direction (world: x right, y down, z into the screen): from the upper left, in front. */
const LIGHT = (() => {
  const v = [0.45, 0.6, 0.66], n = Math.hypot(...v);
  return v.map((x) => x / n) as [number, number, number];
})();

type C4 = [number, number, number, number];
const rgb = (hex: string, a = 1): C4 => {
  if (hex.startsWith('rgb')) {
    const m = hex.match(/[\d.]+/g)!.map(Number);
    return [m[0] / 255, m[1] / 255, m[2] / 255, m[3] ?? a];
  }
  return [1, 3, 5].map((k) => parseInt(hex.substr(k, 2), 16) / 255).concat(a) as C4;
};

export interface SceneFrame {
  sim: Sim;
  look: Look;
  /** Each drawable body with its pose this frame. */
  bodies: (each: (b: GameBody, p: Pose) => void) => void;
  /** World to device px: x' = a*x + bx, y' = a*y + by. */
  a: number;
  bx: number;
  by: number;
  wx0: number;
  wx1: number;
  wyBottom: number;
  stressOn: boolean;
  lit: (b: GameBody) => boolean[];
  /** A neighbour's jolt and lean this round (collateral.ts), if it was hit. */
  damage: (b: GameBody) => {bump: number; tilt: number} | undefined;
}

class Batch {
  data = new Float32Array(9 * 4096);
  n = 0;
  push(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: C4): void {
    if ((this.n + 1) * 10 > this.data.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
    }
    const o = this.n * 10, d = this.data;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = nx;
    d[o + 4] = ny;
    d[o + 5] = nz;
    d[o + 6] = c[0];
    d[o + 7] = c[1];
    d[o + 8] = c[2];
    d[o + 9] = c[3];
    this.n++;
  }
  /** A convex prism: polygon v (x, y pairs) from depth z0 to z1, front and sides (the back is never seen). */
  prism(v: number[], z0: number, z1: number, front: C4, side: C4 = front): void {
    const n = v.length / 2;
    for (let i = 1; i < n - 1; i++) {
      this.push(v[0], v[1], z0, 0, 0, -1, front);
      this.push(v[2 * i], v[2 * i + 1], z0, 0, 0, -1, front);
      this.push(v[2 * i + 2], v[2 * i + 3], z0, 0, 0, -1, front);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = v[2 * i], ay = v[2 * i + 1], cx = v[2 * j], cy = v[2 * j + 1];
      let nx = cy - ay, ny = -(cx - ax);
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      this.push(ax, ay, z0, nx, ny, 0, side);
      this.push(cx, cy, z0, nx, ny, 0, side);
      this.push(cx, cy, z1, nx, ny, 0, side);
      this.push(ax, ay, z0, nx, ny, 0, side);
      this.push(cx, cy, z1, nx, ny, 0, side);
      this.push(ax, ay, z1, nx, ny, 0, side);
    }
  }
  /** A flat quad (4 corners x, y, z), with its normal. */
  quad(p: number[], nrm: [number, number, number], c: C4): void {
    for (const k of [0, 1, 2, 0, 2, 3]) this.push(p[3 * k], p[3 * k + 1], p[3 * k + 2], nrm[0], nrm[1], nrm[2], c);
  }
}

export class Scene3D {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext | null;
  private prog: WebGLProgram | null = null;
  private buf: WebGLBuffer | null = null;
  private loc: Record<string, number | WebGLUniformLocation | null> = {};
  private readonly solid = new Batch();
  private readonly ground = new Batch();
  private readonly shadow = new Batch();

  constructor(over: HTMLCanvasElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    over.before(this.canvas);
    this.gl = this.canvas.getContext('webgl', {stencil: true, antialias: true, premultipliedAlpha: false});
    if (!this.gl) return;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    this.prog = p;
    this.buf = gl.createBuffer();
    for (const a of ['aPos', 'aNrm', 'aCol']) this.loc[a] = gl.getAttribLocation(p, a);
    for (const u of ['uXf', 'uView', 'uLight', 'uAmb', 'uLit']) this.loc[u] = gl.getUniformLocation(p, u);
  }

  get ok(): boolean {
    return !!this.gl;
  }

  dispose(): void {
    this.canvas.remove();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }

  resize(w: number, h: number, sky: string): void {
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.background = sky;
  }

  private draw(b: Batch, lit: boolean): void {
    if (!b.n) return;
    const gl = this.gl!, L = this.loc;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.n * 10), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(L.aPos as number, 3, gl.FLOAT, false, 40, 0);
    gl.vertexAttribPointer(L.aNrm as number, 3, gl.FLOAT, false, 40, 12);
    gl.vertexAttribPointer(L.aCol as number, 4, gl.FLOAT, false, 40, 24);
    gl.uniform1f(L.uLit as WebGLUniformLocation, lit ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, b.n);
  }

  render(f: SceneFrame): void {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    const look = f.look, B = look.body, G = look.ground, N = look.neighbour, F = look.facade, Z = look.zone;
    const solid = this.solid, ground = this.ground, shadow = this.shadow;
    solid.n = ground.n = shadow.n = 0;
    const [zl0, zl1] = f.sim.level.zone, x0 = f.wx0, x1 = f.wx1, D = GROUND_DEPTH;
    // ground: top surface (marks the stencil for shadows) and its front face down to the screen's bottom
    ground.quad([x0, 0, 0, x1, 0, 0, x1, 0, D, x0, 0, D], [0, -1, 0], rgb(G.top));
    solid.quad([x0, 0, 0, x1, 0, 0, x1, f.wyBottom, 0, x0, f.wyBottom, 0], [0, 0, -1], rgb(G.soil));
    solid.quad([x0, 0, -0.001, x1, 0, -0.001, x1, 6, -0.001, x0, 6, -0.001], [0, 0, -1], rgb(G.lip));
    // the drop zone: a tint on the ground and hazard stripes on its front edge
    const zone: number[] = [];
    solid.quad([zl0, -0.05, 0, zl1, -0.05, 0, zl1, -0.05, D, zl0, -0.05, D], [0, -1, 0], rgb(Z.fill));
    for (let x = zl0; x < zl1; x += 20) zone.push(x);
    for (const x of zone) solid.quad([x, 0, -0.002, Math.min(x + 10, zl1), 0, -0.002, Math.min(x + 6, zl1), 6, -0.002, x - 4 < zl0 ? zl0 : x - 4, 6, -0.002], [0, 0, -1], rgb(Z.stripe));
    const tmp: number[] = [];
    const world = (p: Pose, lx: number, ly: number): [number, number] => {
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      return [p.x + lx * c - ly * s, p.y + lx * s + ly * c];
    };
    const leaned: Pose = {x: 0, y: 0, angle: 0, v: []};
    f.bodies((b, p) => {
      // A hit neighbour jolts sideways and leans about the middle of its base, as in the 2D looks (damage-draw.ts applyNeighbourPose).
      const d = b.kind === 'neighbor' ? f.damage(b) : undefined;
      if (d && (d.bump || d.tilt)) {
        const bx = p.x - Math.sin(p.angle) * (b.h / 2), by = p.y + Math.cos(p.angle) * (b.h / 2), c = Math.cos(d.tilt), s = Math.sin(d.tilt);
        const move = (x: number, y: number): [number, number] => [bx + (x - bx) * c - (y - by) * s + d.bump, by + (x - bx) * s + (y - by) * c];
        leaned.v.length = 0;
        for (let i = 0; i < p.v.length; i += 2) leaned.v.push(...move(p.v[i], p.v[i + 1]));
        [leaned.x, leaned.y] = move(p.x, p.y);
        leaned.angle = p.angle + d.tilt;
        p = leaned;
      }
      if (b.kind === 'slab' && b.facade) {
        // the glazed wall under a slab: a recessed box, with its windows on the front
        tmp.length = 0;
        const y0 = b.h / 2, w = b.w;
        for (const [lx, ly] of [[-w / 2 + 3, y0], [w / 2 - 3, y0], [w / 2 - 3, y0 + b.facade], [-w / 2 + 3, y0 + b.facade]]) tmp.push(...world(p, lx, ly));
        solid.prism(tmp, 0.3, 0.8, rgb(F.wall));
        const lit = f.lit(b), n = Math.max(1, Math.floor((w - 6) / 12)), gap = (w - 6) / n;
        for (let i = 0; i < n; i++) {
          const wx = -w / 2 + 3 + i * gap + gap / 2 - 3.5, q: number[] = [];
          for (const [lx, ly] of [[wx, y0 + 6], [wx + 7, y0 + 6], [wx + 7, y0 + b.facade - 6], [wx, y0 + b.facade - 6]]) q.push(...world(p, lx, ly), 0.29);
          solid.quad(q, [0, 0, -1], rgb(lit[i % 12] ? F.lit : F.dark));
        }
      }
      let c: C4;
      if (b.kind === 'neighbor') c = rgb(N.front);
      else {
        const reinforced = b.kind === 'col' && b.floor !== undefined && f.sim.isReinforced(b.floor, b.ci!);
        let hex = b.kind === 'col' ? B.col : b.kind === 'rubble' ? B.rubble : B.slab;
        if (b.kind === 'col' && f.stressOn && f.sim.state === 'plan' && !reinforced) hex = look.heat(f.sim.stress(b.floor!, b.ci!));
        if (reinforced) hex = B.reinforced;
        c = rgb(hex);
      }
      solid.prism(p.v, 0, 1, c);
      if (b.kind === 'neighbor') {
        tmp.length = 0;
        for (const [lx, ly] of [[-b.w / 2 - 3, -b.h / 2 - 6], [b.w / 2 + 3, -b.h / 2 - 6], [b.w / 2 + 3, -b.h / 2 + 1], [-b.w / 2 - 3, -b.h / 2 + 1]]) tmp.push(...world(p, lx, ly));
        solid.prism(tmp, -0.3, 1, rgb(N.awning));
      }
      // its planar shadow: every vertex of the box projected along the light onto the ground (y = 0)
      const v = p.v, k = v.length / 2;
      for (let i = 1; i < k - 1; i++)
        for (const z of [0, 1])
          for (const j of [0, i, i + 1]) {
            const x = v[2 * j], y = v[2 * j + 1], t = Math.max(0, -y) / LIGHT[1];
            shadow.push(x + LIGHT[0] * t, 0, z + LIGHT[2] * t, 0, -1, 0, [0, 0, 0, 0]);
          }
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k;
        const pts = [[v[2 * i], v[2 * i + 1], 0], [v[2 * j], v[2 * j + 1], 0], [v[2 * j], v[2 * j + 1], 1], [v[2 * i], v[2 * i + 1], 1]].map(([x, y, z]) => {
          const t = Math.max(0, -y) / LIGHT[1];
          return [x + LIGHT[0] * t, 0, z + LIGHT[2] * t];
        });
        for (const q of [0, 1, 2, 0, 2, 3]) shadow.push(pts[q][0], 0, pts[q][2], 0, -1, 0, [0, 0, 0, 0]);
      }
    });
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.useProgram(this.prog);
    for (const a of ['aPos', 'aNrm', 'aCol']) gl.enableVertexAttribArray(this.loc[a] as number);
    gl.uniform3f(this.loc.uXf as WebGLUniformLocation, f.a, f.bx, f.by);
    gl.uniform2f(this.loc.uView as WebGLUniformLocation, W, H);
    gl.uniform3f(this.loc.uLight as WebGLUniformLocation, LIGHT[0], LIGHT[1], LIGHT[2]);
    gl.uniform1f(this.loc.uAmb as WebGLUniformLocation, 0.5);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    // 1. the ground's top, writing 1 into the stencil
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    this.draw(ground, true);
    // 2. shadows, only on the ground's top and once per pixel (the stencil goes to 2)
    gl.disable(gl.DEPTH_TEST);
    gl.stencilFunc(gl.EQUAL, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    for (let i = 0; i < shadow.n; i++) {
      const o = i * 10 + 6;
      shadow.data[o] = 0.08;
      shadow.data[o + 1] = 0.07;
      shadow.data[o + 2] = 0.16;
      shadow.data[o + 3] = 0.42;
    }
    this.draw(shadow, false);
    gl.disable(gl.STENCIL_TEST);
    // 3. everything solid, lit
    gl.enable(gl.DEPTH_TEST);
    this.draw(solid, true);
  }
}
