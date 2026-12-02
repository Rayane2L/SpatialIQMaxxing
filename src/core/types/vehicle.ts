import type { Pose } from './geometry';

export type Gear = 'D' | 'N' | 'R';

/** Static vehicle description. All lengths in metres, angles in radians. */
export interface VehicleSpec {
  readonly id: string;
  readonly label: string;
  readonly length: number;
  readonly width: number;
  readonly wheelbase: number;
  readonly frontOverhang: number;
  readonly rearOverhang: number;
  /** Lateral distance between left and right wheel centres. */
  readonly track: number;
  readonly wheelRadius: number;
  readonly wheelWidth: number;
  /** Max road-wheel angle (bicycle-model equivalent). */
  readonly maxSteer: number;
  /** Steering-wheel degrees per road-wheel degree. */
  readonly steeringRatio: number;
  /** Max road-wheel angular rate (rad/s) — smooths raw input. */
  readonly maxSteerRate: number;
  readonly maxSpeedForward: number;
  readonly maxSpeedReverse: number;
  readonly accel: number;
  readonly brakeDecel: number;
  readonly rollingDecel: number;
  /** Automatic-gearbox idle creep speed (m/s). */
  readonly creepSpeed: number;
  /** Body corner chamfer (m) — rounded bumpers. */
  readonly cornerChamfer: number;
}

export interface VehicleInput {
  /** Steering wheel angle in degrees. + = right (clockwise). */
  readonly wheelDeg: number;
  /** 0..1 */
  readonly throttle: number;
  /** 0..1 */
  readonly brake: number;
  readonly gear: Gear;
}

export interface VehicleState {
  /** Pose of the rear-axle centre. */
  readonly pose: Pose;
  /** Signed longitudinal speed (m/s), + = forward. */
  readonly speed: number;
  /** Current road-wheel angle (bicycle model), + = right. */
  readonly steer: number;
  readonly gear: Gear;
  /** Distance travelled (m), absolute. */
  readonly odometer: number;
}

/** Ackermann road-wheel angles for rendering, + = right. */
export interface WheelAngles {
  readonly frontLeft: number;
  readonly frontRight: number;
}
