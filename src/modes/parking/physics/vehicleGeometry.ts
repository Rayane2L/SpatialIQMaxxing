import type { OBB, Polygon, Pose, Vec2 } from '@/core/types/geometry';
import type { VehicleSpec, WheelAngles } from '@/core/types/vehicle';
import { chamferedRect } from '@/core/math/obb';
import { toLocal, toWorld } from '@/core/math/vec2';

/** Longitudinal offset of the body centre ahead of the rear axle. */
export const bodyCenterOffset = (s: VehicleSpec): number => (s.wheelbase + s.frontOverhang - s.rearOverhang) / 2;

export function bodyObb(s: VehicleSpec, pose: Pose): OBB {
  const c = toWorld(pose, pose.heading, { x: bodyCenterOffset(s), y: 0 });
  return { center: c, half: { x: s.length / 2, y: s.width / 2 }, rotation: pose.heading };
}

export const bodyPolygon = (s: VehicleSpec, pose: Pose): Polygon => chamferedRect(bodyObb(s, pose), s.cornerChamfer);

export type BodyCorner = 'front-left' | 'front-right' | 'rear-left' | 'rear-right';

/** Corner position in local frame (x forward from rear axle, y right). */
export function cornerLocal(s: VehicleSpec, c: BodyCorner): Vec2 {
  const x = c.startsWith('front') ? s.wheelbase + s.frontOverhang : -s.rearOverhang;
  const y = c.endsWith('left') ? -s.width / 2 : s.width / 2;
  return { x, y };
}

export const cornerWorld = (s: VehicleSpec, pose: Pose, c: BodyCorner): Vec2 => toWorld(pose, pose.heading, cornerLocal(s, c));

/** Ackermann: each front wheel aims at the common instantaneous centre of rotation. */
export function ackermann(s: VehicleSpec, steer: number): WheelAngles {
  if (Math.abs(steer) < 1e-5) return { frontLeft: 0, frontRight: 0 };
  const R = s.wheelbase / Math.tan(steer); // signed, + = centre on the right
  const half = s.track / 2;
  // left wheel sits at y = -half, right at y = +half; ICR at y = R
  const frontLeft = Math.atan(s.wheelbase / (R + half));
  const frontRight = Math.atan(s.wheelbase / (R - half));
  return { frontLeft, frontRight };
}

/** Signed turning radius of the rear-axle centre (Infinity when straight). */
export const turningRadius = (s: VehicleSpec, steer: number): number =>
  Math.abs(steer) < 1e-6 ? Infinity : s.wheelbase / Math.tan(steer);

export type CarZone =
  | 'front-left-corner'
  | 'front-right-corner'
  | 'rear-left-corner'
  | 'rear-right-corner'
  | 'front-bumper'
  | 'rear-bumper'
  | 'left-side'
  | 'right-side';

/** Classify a world contact point into a body zone. */
export function zoneOf(s: VehicleSpec, pose: Pose, p: Vec2): CarZone {
  const l = toLocal(pose, pose.heading, p);
  const front = s.wheelbase + s.frontOverhang;
  const rear = -s.rearOverhang;
  const cornerBand = 0.55;
  const sideBand = s.width / 2 - 0.35;
  const isFront = l.x > front - cornerBand;
  const isRear = l.x < rear + cornerBand;
  const isLeft = l.y < -sideBand;
  const isRight = l.y > sideBand;
  if (isFront && isLeft) return 'front-left-corner';
  if (isFront && isRight) return 'front-right-corner';
  if (isRear && isLeft) return 'rear-left-corner';
  if (isRear && isRight) return 'rear-right-corner';
  if (isFront) return 'front-bumper';
  if (isRear) return 'rear-bumper';
  return l.y < 0 ? 'left-side' : 'right-side';
}

export const ZONE_LABEL: Record<CarZone, string> = {
  'front-left-corner': 'coin avant gauche',
  'front-right-corner': 'coin avant droit',
  'rear-left-corner': 'coin arrière gauche',
  'rear-right-corner': 'coin arrière droit',
  'front-bumper': 'pare-chocs avant',
  'rear-bumper': 'pare-chocs arrière',
  'left-side': 'flanc gauche',
  'right-side': 'flanc droit',
};
