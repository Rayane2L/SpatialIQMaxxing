import type { Polygon, Vec2 } from '../types/geometry';
import { dot, lerp, sub } from './vec2';

export interface SatResult {
  readonly hit: boolean;
  /** Minimum translation depth (m) when hit. */
  readonly depth: number;
  /** Unit axis of minimum overlap, pointing from A to B. */
  readonly normal: Vec2;
}

function project(poly: Polygon, axis: Vec2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function centroid(poly: Polygon): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of poly) {
    x += p.x;
    y += p.y;
  }
  return { x: x / poly.length, y: y / poly.length };
}

/** Separating Axis Theorem for two convex polygons. */
export function sat(a: Polygon, b: Polygon): SatResult {
  let minDepth = Infinity;
  let best: Vec2 = { x: 1, y: 0 };
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i]!;
      const p1 = poly[(i + 1) % poly.length]!;
      const ex = p1.x - p0.x;
      const ey = p1.y - p0.y;
      const l = Math.hypot(ex, ey);
      if (l < 1e-12) continue;
      const axis = { x: -ey / l, y: ex / l };
      const [amin, amax] = project(a, axis);
      const [bmin, bmax] = project(b, axis);
      const overlap = Math.min(amax, bmax) - Math.max(amin, bmin);
      if (overlap <= 0) return { hit: false, depth: 0, normal: axis };
      if (overlap < minDepth) {
        minDepth = overlap;
        best = axis;
      }
    }
  }
  const ab = sub(centroid(b), centroid(a));
  if (dot(ab, best) < 0) best = { x: -best.x, y: -best.y };
  return { hit: true, depth: minDepth, normal: best };
}

/** Closest point on segment [a,b] to p. */
export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return lerp(a, b, t);
}

export interface ClosestPair {
  readonly distance: number;
  readonly onA: Vec2;
  readonly onB: Vec2;
}

/** Minimum distance between two (non-intersecting) convex polygons. O(n·m). */
export function polygonDistance(a: Polygon, b: Polygon): ClosestPair {
  let best: ClosestPair = { distance: Infinity, onA: a[0]!, onB: b[0]! };
  const scan = (src: Polygon, dst: Polygon, swap: boolean) => {
    for (const p of src) {
      for (let i = 0; i < dst.length; i++) {
        const q = closestOnSegment(p, dst[i]!, dst[(i + 1) % dst.length]!);
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < best.distance) best = swap ? { distance: d, onA: q, onB: p } : { distance: d, onA: p, onB: q };
      }
    }
  };
  scan(a, b, false);
  scan(b, a, true);
  return best;
}

/** Point inside convex polygon (either winding). */
export function pointInConvex(p: Vec2, poly: Polygon): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(c) < 1e-12) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export const polygonContains = (outer: Polygon, inner: Polygon): boolean =>
  inner.every((p) => pointInConvex(p, outer));

/** Average of `a`'s vertices inside `b` and `b`'s inside `a` — approximate contact point. */
export function contactPoint(a: Polygon, b: Polygon): Vec2 {
  const pts: Vec2[] = [];
  for (const p of a) if (pointInConvex(p, b)) pts.push(p);
  for (const p of b) if (pointInConvex(p, a)) pts.push(p);
  if (pts.length === 0) {
    const c = polygonDistance(a, b);
    return lerp(c.onA, c.onB, 0.5);
  }
  return centroid(pts);
}
