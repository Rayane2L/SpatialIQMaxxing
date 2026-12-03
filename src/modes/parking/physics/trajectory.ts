import type { Pose, Vec2 } from '@/core/types/geometry';
import type { SolutionStep } from '@/core/types/level';
import type { VehicleSpec } from '@/core/types/vehicle';
import { advance, targetSteer } from './ackermann';
import { cornerWorld, type BodyCorner } from './vehicleGeometry';
import { findContact, type CollisionScene, type Contact } from './world';

export interface PredictedPath {
  readonly axle: Vec2[];
  /** Outer front corner — visualises front-bumper swing. */
  readonly outerFront: Vec2[];
  /** Inner rear corner — visualises corner cutting. */
  readonly innerRear: Vec2[];
  /** First predicted contact along the path, if any. */
  readonly contactAt: number | null;
}

/** Project the current steering arc `distance` metres in the gear's direction. */
export function predictPath(
  spec: VehicleSpec,
  pose: Pose,
  steer: number,
  direction: 1 | -1,
  scene: CollisionScene,
  distance = 6,
  step = 0.12,
): PredictedPath {
  const turningRight = steer > 1e-4;
  const turningLeft = steer < -1e-4;
  // reversing flips which front corner swings out
  const outer: BodyCorner = turningRight ? 'front-left' : turningLeft ? 'front-right' : 'front-left';
  const inner: BodyCorner = turningRight ? 'rear-right' : turningLeft ? 'rear-left' : 'rear-right';
  const axle: Vec2[] = [{ x: pose.x, y: pose.y }];
  const outerFront: Vec2[] = [cornerWorld(spec, pose, outer)];
  const innerRear: Vec2[] = [cornerWorld(spec, pose, inner)];
  let p = pose;
  let contactAt: number | null = null;
  for (let s = step; s <= distance + 1e-9; s += step) {
    p = advance(p, steer, spec.wheelbase, direction * step);
    axle.push({ x: p.x, y: p.y });
    outerFront.push(cornerWorld(spec, p, outer));
    innerRear.push(cornerWorld(spec, p, inner));
    if (contactAt === null && findContact(spec, p, scene)) {
      contactAt = axle.length - 1;
      break;
    }
  }
  return { axle, outerFront, innerRear, contactAt };
}

export interface ScriptSample {
  readonly pose: Pose;
  readonly steer: number;
  readonly stepIndex: number;
}

export interface ScriptResult {
  readonly samples: ScriptSample[];
  readonly final: Pose;
  readonly contact: Contact | null;
  /** Index into `samples` where each step starts. */
  readonly stepStarts: number[];
}

/** Replay a reference solution geometrically (instant steering, constant crawl). */
export function runScript(
  spec: VehicleSpec,
  start: Pose,
  steps: readonly SolutionStep[],
  scene: CollisionScene | null,
  ds = 0.04,
): ScriptResult {
  let p = start;
  const samples: ScriptSample[] = [{ pose: p, steer: 0, stepIndex: 0 }];
  const stepStarts: number[] = [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]!;
    stepStarts.push(samples.length - 1);
    const steer = targetSteer(spec, st.wheelDeg);
    const dir = st.gear === 'D' ? 1 : -1;
    const n = Math.max(1, Math.ceil(st.distance / ds));
    const h = st.distance / n;
    for (let k = 0; k < n; k++) {
      p = advance(p, steer, spec.wheelbase, dir * h);
      samples.push({ pose: p, steer, stepIndex: i });
      if (scene) {
        const c = findContact(spec, p, scene);
        if (c) return { samples, final: p, contact: c, stepStarts };
      }
    }
  }
  return { samples, final: p, contact: null, stepStarts };
}
