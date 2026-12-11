/**
 * matter.js 0.19.0 with its trigonometry routed through a chosen maths object.
 *
 * matter.js calls Math.sin, Math.cos and Math.atan2 directly. Those differ
 * between JavaScript engines (see detmath.ts), so the five functions that call
 * them on the simulation's path are replaced here by exact copies whose only
 * change is where sin, cos and atan2 come from. Internally matter.js reaches
 * these functions through the same module objects we patch (for example
 * Body.update calls Vertices.rotate), so the replacement covers its own calls.
 *
 * Functions that use trigonometry but are never used by the game (Body.rotate,
 * Composite.rotate, Bodies.polygon, Bodies.circle, Vertices.chamfer) are made to
 * throw, so that a later change cannot bring engine-dependent maths back silently.
 */
import MatterModule from 'matter-js';
import {detMath, type MathLike} from './detmath.ts';

export const Matter = MatterModule;
type Vec = {x: number; y: number};

let M: MathLike = detMath;

/** Selects the maths matter.js uses. The simulation calls this before it steps. */
export function setPhysicsMath(math: MathLike): void {
  M = math;
}

export function getPhysicsMath(): MathLike {
  return M;
}

const {Vector, Vertices, Axes, Body, Composite, Bodies} = Matter;

/** The unpatched functions, kept so tests can prove the copies are exact. */
export const originals = {
  vectorRotate: Vector.rotate,
  vectorRotateAbout: Vector.rotateAbout,
  vectorAngle: Vector.angle,
  verticesRotate: Vertices.rotate,
  axesRotate: Axes.rotate,
};

Vector.rotate = function (vector: Vec, angle: number, output?: Vec): Vec {
  const cos = M.cos(angle), sin = M.sin(angle);
  if (!output) output = {} as Vec;
  const x = vector.x * cos - vector.y * sin;
  output.y = vector.x * sin + vector.y * cos;
  output.x = x;
  return output;
} as typeof Vector.rotate;

Vector.rotateAbout = function (vector: Vec, angle: number, point: Vec, output?: Vec): Vec {
  const cos = M.cos(angle), sin = M.sin(angle);
  if (!output) output = {} as Vec;
  const x = point.x + ((vector.x - point.x) * cos - (vector.y - point.y) * sin);
  output.y = point.y + ((vector.x - point.x) * sin + (vector.y - point.y) * cos);
  output.x = x;
  return output;
} as typeof Vector.rotateAbout;

Vector.angle = function (vectorA: Vec, vectorB: Vec): number {
  return M.atan2(vectorB.y - vectorA.y, vectorB.x - vectorA.x);
};

Vertices.rotate = function (vertices: Vec[], angle: number, point: Vec) {
  if (angle === 0) return;
  const cos = M.cos(angle), sin = M.sin(angle), pointX = point.x, pointY = point.y, verticesLength = vertices.length;
  for (let i = 0; i < verticesLength; i++) {
    const vertex = vertices[i];
    const dx = vertex.x - pointX;
    const dy = vertex.y - pointY;
    vertex.x = pointX + (dx * cos - dy * sin);
    vertex.y = pointY + (dx * sin + dy * cos);
  }
  return vertices;
} as typeof Vertices.rotate;

Axes.rotate = function (axes: Vec[], angle: number) {
  if (angle === 0) return;
  const cos = M.cos(angle), sin = M.sin(angle);
  for (let i = 0; i < axes.length; i++) {
    const axis = axes[i];
    const xx = axis.x * cos - axis.y * sin;
    axis.y = axis.x * sin + axis.y * cos;
    axis.x = xx;
  }
} as typeof Axes.rotate;

const unavailable = (name: string) =>
  function () {
    throw new Error(`matter.js ${name} uses engine-dependent maths and is disabled in the BREAKPOINT simulation`);
  };
Body.rotate = unavailable('Body.rotate') as typeof Body.rotate;
Composite.rotate = unavailable('Composite.rotate') as typeof Composite.rotate;
Bodies.polygon = unavailable('Bodies.polygon') as typeof Bodies.polygon;
Bodies.circle = unavailable('Bodies.circle') as typeof Bodies.circle;
Vertices.chamfer = unavailable('Vertices.chamfer') as typeof Vertices.chamfer;
