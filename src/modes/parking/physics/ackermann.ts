import type { Pose } from '@/core/types/geometry';
import type { VehicleInput, VehicleSpec, VehicleState } from '@/core/types/vehicle';
import { clamp, rad, wrapAngle } from '@/core/math/vec2';

/** Exact arc integration of the kinematic bicycle model over a signed distance `ds`. */
export function advance(pose: Pose, steer: number, wheelbase: number, ds: number): Pose {
  const k = Math.tan(steer) / wheelbase; // curvature (1/m), + = right
  if (Math.abs(k) < 1e-9) {
    return {
      x: pose.x + Math.cos(pose.heading) * ds,
      y: pose.y + Math.sin(pose.heading) * ds,
      heading: pose.heading,
    };
  }
  const R = 1 / k;
  const h1 = pose.heading + ds * k;
  return {
    x: pose.x + R * (Math.sin(h1) - Math.sin(pose.heading)),
    y: pose.y - R * (Math.cos(h1) - Math.cos(pose.heading)),
    heading: wrapAngle(h1),
  };
}

export const targetSteer = (s: VehicleSpec, wheelDeg: number): number =>
  clamp(rad(wheelDeg) / s.steeringRatio, -s.maxSteer, s.maxSteer);

/** Longitudinal dynamics: automatic gearbox with idle creep, analog throttle & brake. */
export function stepSpeed(s: VehicleSpec, speed: number, input: VehicleInput, dt: number): number {
  const dir = input.gear === 'D' ? 1 : input.gear === 'R' ? -1 : 0;
  const vmax = input.gear === 'R' ? s.maxSpeedReverse : s.maxSpeedForward;
  let v = speed;

  if (dir !== 0) {
    // throttle maps to a target speed; creep holds a minimum target when the brake is released
    const creep = s.creepSpeed * (1 - clamp(input.brake * 3, 0, 1));
    const target = Math.max(creep, input.throttle * vmax);
    const signed = v * dir; // speed along the selected direction
    if (signed < target) {
      const a = s.accel * (0.35 + 0.65 * Math.max(input.throttle, creep > 0 ? 0.4 : 0));
      v += dir * Math.min(a * dt, target - signed);
    }
  }

  // resistive deceleration (brake + rolling + engine drag above target)
  const decel = input.brake * s.brakeDecel + s.rollingDecel * (dir === 0 || input.throttle === 0 ? 1 : 0.2);
  const dv = decel * dt;
  if (Math.abs(v) <= dv) {
    // hold at rest only if nothing pushes forward this step
    const pushing = dir !== 0 && input.brake < 0.34;
    v = pushing ? v : 0;
  } else {
    v -= Math.sign(v) * dv;
  }
  return clamp(v, -s.maxSpeedReverse, s.maxSpeedForward);
}

export function stepVehicle(s: VehicleSpec, st: VehicleState, input: VehicleInput, dt: number): VehicleState {
  const goal = targetSteer(s, input.wheelDeg);
  const maxD = s.maxSteerRate * dt;
  const steer = st.steer + clamp(goal - st.steer, -maxD, maxD);
  const speed = stepSpeed(s, st.speed, input, dt);
  // trapezoidal on speed for smoother integration
  const ds = ((st.speed + speed) / 2) * dt;
  const pose = advance(st.pose, steer, s.wheelbase, ds);
  return { pose, speed, steer, gear: input.gear, odometer: st.odometer + Math.abs(ds) };
}

export const initialState = (pose: Pose): VehicleState => ({ pose, speed: 0, steer: 0, gear: 'N', odometer: 0 });
