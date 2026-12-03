import type { Polygon, Pose, Vec2 } from '@/core/types/geometry';
import type { Obstacle, ParkingLevel } from '@/core/types/level';
import type { VehicleSpec } from '@/core/types/vehicle';
import { aabbGap, obbCorners, polygonAabb, rectObb } from '@/core/math/obb';
import { contactPoint, polygonDistance, sat } from '@/core/math/sat';
import { bodyPolygon, zoneOf, type CarZone } from './vehicleGeometry';

export interface Contact {
  readonly obstacleId: string;
  readonly obstacleKind: Obstacle['kind'];
  readonly obstacleLabel: string;
  readonly point: Vec2;
  readonly normal: Vec2;
  readonly depth: number;
  readonly zone: CarZone;
}

export interface Clearance {
  readonly distance: number;
  readonly onCar: Vec2;
  readonly onObstacle: Vec2;
  readonly obstacleId: string;
}

/** Pre-baked collision scene (polygons cached once per level). */
export interface CollisionScene {
  readonly items: readonly { readonly obstacle: Obstacle; readonly poly: Polygon; readonly aabb: ReturnType<typeof polygonAabb> }[];
}

const BOUNDARY_THICKNESS = 2;

export function buildScene(level: ParkingLevel): CollisionScene {
  const { width: W, height: H } = level.world;
  const t = BOUNDARY_THICKNESS;
  const bounds: Obstacle[] = [
    { id: 'bound-n', kind: 'wall', obb: rectObb(-t, -t, W + t, 0), height: 0, label: 'la limite de la zone' },
    { id: 'bound-s', kind: 'wall', obb: rectObb(-t, H, W + t, H + t), height: 0, label: 'la limite de la zone' },
    { id: 'bound-w', kind: 'wall', obb: rectObb(-t, 0, 0, H), height: 0, label: 'la limite de la zone' },
    { id: 'bound-e', kind: 'wall', obb: rectObb(W, 0, W + t, H), height: 0, label: 'la limite de la zone' },
  ];
  const items = [...level.obstacles, ...bounds].map((o) => {
    const poly = obbCorners(o.obb);
    return { obstacle: o, poly, aabb: polygonAabb(poly) };
  });
  return { items };
}

/** First (deepest) contact between the car at `pose` and the scene, or null. */
export function findContact(spec: VehicleSpec, pose: Pose, scene: CollisionScene): Contact | null {
  const car = bodyPolygon(spec, pose);
  const box = polygonAabb(car);
  let best: Contact | null = null;
  for (const it of scene.items) {
    if (aabbGap(box, it.aabb) > 0) continue;
    const r = sat(car, it.poly);
    if (!r.hit) continue;
    if (best && r.depth <= best.depth) continue;
    const point = contactPoint(car, it.poly);
    best = {
      obstacleId: it.obstacle.id,
      obstacleKind: it.obstacle.kind,
      obstacleLabel: it.obstacle.label,
      point,
      normal: r.normal,
      depth: r.depth,
      zone: zoneOf(spec, pose, point),
    };
  }
  return best;
}

/** Minimum clearance to any obstacle within `range` metres. */
export function clearance(spec: VehicleSpec, pose: Pose, scene: CollisionScene, range = 2.5): Clearance | null {
  const car = bodyPolygon(spec, pose);
  const box = polygonAabb(car);
  let best: Clearance | null = null;
  for (const it of scene.items) {
    if (it.obstacle.height === 0 && it.obstacle.id.startsWith('bound')) continue;
    if (aabbGap(box, it.aabb) > range) continue;
    const d = polygonDistance(car, it.poly);
    if (!best || d.distance < best.distance) {
      best = { distance: d.distance, onCar: d.onA, onObstacle: d.onB, obstacleId: it.obstacle.id };
    }
  }
  return best && best.distance <= range ? best : null;
}
