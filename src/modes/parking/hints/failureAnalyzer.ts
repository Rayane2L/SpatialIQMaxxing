import type { Pose } from '@/core/types/geometry';
import type { ParkingLevel } from '@/core/types/level';
import type { Gear, VehicleSpec } from '@/core/types/vehicle';
import { deg } from '@/core/math/vec2';
import type { Placement } from '../physics/scoring';
import type { Contact } from '../physics/world';

export type FailureCause = 'collision' | 'timeout' | 'maneuvers';

export interface FailureReport {
  readonly cause: FailureCause;
  readonly contact: Contact | null;
  /** Direction of travel at the moment of failure. */
  readonly direction: 1 | -1 | 0;
  readonly gear: Gear;
  /** Road-wheel angle in degrees, + = right. */
  readonly steerDeg: number;
  readonly wheelDeg: number;
  readonly pose: Pose;
  readonly timeSec: number;
  readonly maneuvers: number;
  readonly placement: Placement;
}

export function buildFailure(args: {
  cause: FailureCause;
  contact: Contact | null;
  speed: number;
  gear: Gear;
  steer: number;
  wheelDeg: number;
  pose: Pose;
  timeSec: number;
  maneuvers: number;
  placement: Placement;
}): FailureReport {
  const direction = args.speed > 0.01 ? 1 : args.speed < -0.01 ? -1 : args.gear === 'D' ? 1 : args.gear === 'R' ? -1 : 0;
  return {
    cause: args.cause,
    contact: args.contact,
    direction,
    gear: args.gear,
    steerDeg: deg(args.steer),
    wheelDeg: args.wheelDeg,
    pose: args.pose,
    timeSec: args.timeSec,
    maneuvers: args.maneuvers,
    placement: args.placement,
  };
}

export type AdvisoryKind = 'misaligned' | 'not-contained' | 'off-center';

export interface Advisory {
  readonly kind: AdvisoryKind;
  readonly text: string;
}

/** Live feedback while the car is stopped near/inside the spot but not validated. */
export function advise(level: ParkingLevel, spec: VehicleSpec, p: Placement): Advisory | null {
  if (p.overlap < 0.5) return null;
  if (!p.contained) {
    const along = p.longitudinal;
    const room = level.spot.obb.half.x - spec.length / 2;
    const msg =
      Math.abs(along) > room
        ? `Pas entièrement dans la place : décale-toi de ${Math.round((Math.abs(along) - room) * 100 + 5)} cm ${along > 0 ? 'vers l’arrière de la place' : 'vers le fond de la place'}.`
        : 'Une partie de la carrosserie dépasse la ligne latérale : redresse et recentre.';
    return { kind: 'not-contained', text: msg };
  }
  if (!p.aligned) {
    return {
      kind: 'misaligned',
      text: `Angle ${deg(p.headingError).toFixed(1)}° > tolérance ${deg(level.spot.headingTolerance).toFixed(0)}°. Avance/recule un peu en contre-braquant pour redresser.`,
    };
  }
  return null;
}
