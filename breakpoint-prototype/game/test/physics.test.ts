import {describe, expect, it} from 'vitest';
import {Matter, originals, setPhysicsMath, getPhysicsMath} from '../src/sim/physics.ts';
import {detMath, nativeMath} from '../src/sim/detmath.ts';

const {Vector, Vertices, Axes, Body, Bodies, Composite} = Matter;

describe('matter.js trigonometry patch', () => {
  it('copies are exact: with the engine maths they match the originals bit for bit', () => {
    const before = getPhysicsMath();
    setPhysicsMath(nativeMath);
    try {
      for (let i = 0; i < 2000; i++) {
        const a = Math.sin(i) * 3.1, p = {x: Math.cos(i * 1.3) * 50, y: Math.sin(i * 0.7) * 80};
        const v = {x: Math.sin(i * 0.31) * 40, y: Math.cos(i * 0.17) * 40};
        expect(Vector.rotate(v, a)).toEqual(originals.vectorRotate(v, a));
        expect(Vector.rotateAbout(v, a, p)).toEqual(originals.vectorRotateAbout(v, a, p));
        expect(Vector.angle(v, p)).toBe(originals.vectorAngle(v, p));
        const verts = () => [{x: 1.5, y: -2}, {x: 10.25, y: -2}, {x: 10.25, y: 6}, {x: 1.5, y: 6}];
        const va = verts(), vb = verts();
        Vertices.rotate(va as Matter.Vector[], a, p);
        originals.verticesRotate(vb as Matter.Vector[], a, p);
        expect(va).toEqual(vb);
        const xa = [{x: 0, y: 1}, {x: 1, y: 0}], xb = [{x: 0, y: 1}, {x: 1, y: 0}];
        Axes.rotate(xa, a);
        originals.axesRotate(xb, a);
        expect(xa).toEqual(xb);
      }
    } finally {
      setPhysicsMath(before);
    }
  });

  it('uses the deterministic maths by default', () => {
    expect(getPhysicsMath()).toBe(detMath);
  });

  it('refuses matter.js functions that would bring engine maths back', () => {
    expect(() => Bodies.circle(0, 0, 5)).toThrow(/disabled/);
    expect(() => Bodies.polygon(0, 0, 5, 5)).toThrow(/disabled/);
    expect(() => Body.rotate(Bodies.rectangle(0, 0, 2, 2), 1)).toThrow(/disabled/);
    expect(() => Composite.rotate(Composite.create(), 1, {x: 0, y: 0})).toThrow(/disabled/);
  });
});
