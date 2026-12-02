import { describe, expect, it } from 'vitest';
import { obb, obbCorners, chamferedRect } from './obb';
import { pointInConvex, polygonContains, polygonDistance, sat } from './sat';

describe('SAT', () => {
  it('detects overlap and separation of rotated boxes', () => {
    const a = obbCorners(obb(0, 0, 1, 0.5, 0));
    const b = obbCorners(obb(1.8, 0, 1, 0.5, Math.PI / 4));
    expect(sat(a, b).hit).toBe(true);
    const c = obbCorners(obb(3.2, 0, 1, 0.5, Math.PI / 4));
    expect(sat(a, c).hit).toBe(false);
  });

  it('normal points from A to B', () => {
    const a = obbCorners(obb(0, 0, 1, 1));
    const b = obbCorners(obb(1.9, 0, 1, 1));
    const r = sat(a, b);
    expect(r.normal.x).toBeGreaterThan(0.99);
    expect(r.depth).toBeCloseTo(0.1, 6);
  });

  it('measures exact clearance between parallel boxes (mm precision)', () => {
    const a = obbCorners(obb(0, 0, 2, 1));
    const b = obbCorners(obb(0, 2.0035, 2, 1));
    expect(polygonDistance(a, b).distance).toBeCloseTo(0.0035, 9);
  });

  it('containment works for chamfered polygons', () => {
    const outer = obbCorners(obb(0, 0, 3, 1.25));
    const car = chamferedRect(obb(0.2, 0, 2.15, 0.9), 0.18);
    expect(polygonContains(outer, car)).toBe(true);
    expect(pointInConvex({ x: 3.01, y: 0 }, outer)).toBe(false);
  });
});
