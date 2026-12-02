import type { Pose } from '@/core/types/geometry';
import type { ParkingLevel, ParkingSpot } from '@/core/types/level';
import type { VehicleSpec } from '@/core/types/vehicle';
import { obbCorners } from '@/core/math/obb';
import { polygonContains } from '@/core/math/sat';
import { angleDiff, deg, toLocal } from '@/core/math/vec2';
import { bodyObb, bodyPolygon } from './vehicleGeometry';

export interface Placement {
  /** Whole body inside the spot rectangle. */
  readonly contained: boolean;
  /** Fraction of body corners inside (0..1) — "almost there" feedback. */
  readonly overlap: number;
  /** Absolute heading error (rad), accounting for bidirectional spots. */
  readonly headingError: number;
  /** Signed lateral offset of body centre from spot axis (m). */
  readonly lateral: number;
  /** Signed longitudinal offset along spot axis (m). */
  readonly longitudinal: number;
  readonly aligned: boolean;
  readonly ok: boolean;
}

export function headingError(spot: ParkingSpot, heading: number): number {
  const e = Math.abs(angleDiff(heading, spot.heading));
  return spot.bidirectional ? Math.min(e, Math.PI - e) : e;
}

export function evaluatePlacement(spec: VehicleSpec, spot: ParkingSpot, pose: Pose): Placement {
  const spotPoly = obbCorners(spot.obb);
  const car = bodyPolygon(spec, pose);
  const inside = car.filter((p) => polygonContains(spotPoly, [p])).length;
  const body = bodyObb(spec, pose);
  const local = toLocal(spot.obb.center, spot.obb.rotation, body.center);
  // spot.obb local X is its length axis by construction
  const he = headingError(spot, pose.heading);
  const contained = inside === car.length;
  const aligned = he <= spot.headingTolerance;
  return {
    contained,
    overlap: inside / car.length,
    headingError: he,
    lateral: local.y,
    longitudinal: local.x,
    aligned,
    ok: contained && aligned,
  };
}

export interface Score {
  readonly stars: 0 | 1 | 2 | 3;
  /** 0..100 composite precision. */
  readonly precision: number;
  readonly headingDeg: number;
  readonly lateralCm: number;
}

export function scoreRun(level: ParkingLevel, placement: Placement, timeSec: number, maneuvers: number): Score {
  const tol = level.spot.headingTolerance;
  const latSlack = Math.max(0.05, level.spot.obb.half.y - 0.9);
  const hScore = Math.max(0, 1 - placement.headingError / tol);
  const lScore = Math.max(0, 1 - Math.abs(placement.lateral) / latSlack);
  const precision = Math.round(100 * (0.55 * hScore + 0.45 * lScore));
  let stars: Score['stars'] = placement.ok ? 1 : 0;
  if (stars === 1 && maneuvers <= level.stars.two.maneuvers && timeSec <= level.stars.two.time) stars = 2;
  if (stars === 2 && maneuvers <= level.stars.three.maneuvers && timeSec <= level.stars.three.time && precision >= 70) stars = 3;
  return {
    stars,
    precision,
    headingDeg: deg(placement.headingError),
    lateralCm: placement.lateral * 100,
  };
}
