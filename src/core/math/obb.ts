import type { OBB, Polygon, Pose, Vec2 } from '../types/geometry';
import { toWorld } from './vec2';

export const obb = (cx: number, cy: number, hx: number, hy: number, rotation = 0): OBB => ({
  center: { x: cx, y: cy },
  half: { x: hx, y: hy },
  rotation,
});

/** Axis-aligned box from min/max corners. */
export const rectObb = (x0: number, y0: number, x1: number, y1: number): OBB =>
  obb((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0);

/** Clockwise (screen) corners: front-left, front-right, rear-right, rear-left in local terms. */
export function obbCorners(b: OBB): Polygon {
  const { center, half, rotation } = b;
  return [
    toWorld(center, rotation, { x: half.x, y: -half.y }),
    toWorld(center, rotation, { x: half.x, y: half.y }),
    toWorld(center, rotation, { x: -half.x, y: half.y }),
    toWorld(center, rotation, { x: -half.x, y: -half.y }),
  ];
}

/** Rectangle with chamfered corners (8-gon), still convex. */
export function chamferedRect(b: OBB, chamfer: number): Polygon {
  const { center, half, rotation } = b;
  const c = Math.min(chamfer, half.x * 0.5, half.y * 0.5);
  const pts: Vec2[] = [
    { x: half.x - c, y: -half.y },
    { x: half.x, y: -half.y + c },
    { x: half.x, y: half.y - c },
    { x: half.x - c, y: half.y },
    { x: -half.x + c, y: half.y },
    { x: -half.x, y: half.y - c },
    { x: -half.x, y: -half.y + c },
    { x: -half.x + c, y: -half.y },
  ];
  return pts.map((p) => toWorld(center, rotation, p));
}

export interface AABB {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function polygonAabb(p: Polygon): AABB {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const q of p) {
    if (q.x < minX) minX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.x > maxX) maxX = q.x;
    if (q.y > maxY) maxY = q.y;
  }
  return { minX, minY, maxX, maxY };
}

export const aabbGap = (a: AABB, b: AABB): number => {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY);
  return Math.hypot(dx, dy);
};

export const poseOf = (b: OBB): Pose => ({ x: b.center.x, y: b.center.y, heading: b.rotation });
