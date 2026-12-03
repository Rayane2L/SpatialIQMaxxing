import { Quaternion, Vector3 } from 'three';
import type { Pose3, QuatTuple, Vec3Tuple } from '@/core/types/furniture';

export type Axis = 'x' | 'y' | 'z';

const AXES: Record<Axis, Vector3> = {
  x: new Vector3(1, 0, 0),
  y: new Vector3(0, 1, 0),
  z: new Vector3(0, 0, 1),
};

export const axisVector = (a: Axis): Vector3 => AXES[a].clone();

/** Mutable working pose. */
export interface LivePose {
  position: Vector3;
  quaternion: Quaternion;
}

export const toLive = (p: Pose3): LivePose => ({
  position: new Vector3(...p.position),
  quaternion: new Quaternion(...p.quaternion).normalize(),
});

export const toPose3 = (p: LivePose): Pose3 => ({
  position: [p.position.x, p.position.y, p.position.z],
  quaternion: [p.quaternion.x, p.quaternion.y, p.quaternion.z, p.quaternion.w],
});

export const clonePose = (p: LivePose): LivePose => ({ position: p.position.clone(), quaternion: p.quaternion.clone() });

/**
 * Compose rotations about WORLD axes, applied in the given order.
 * worldRot(['z', -90], ['x', 90]) = first −90° about Z, then 90° about X.
 */
export function worldRot(...steps: [Axis, number][]): QuatTuple {
  const q = new Quaternion();
  for (const [axis, deg] of steps) {
    const r = new Quaternion().setFromAxisAngle(AXES[axis], (deg * Math.PI) / 180);
    q.premultiply(r);
  }
  return [q.x, q.y, q.z, q.w];
}

export const pose = (position: Vec3Tuple, ...rot: [Axis, number][]): Pose3 => ({ position, quaternion: worldRot(...rot) });

/** Linear position + spherical rotation interpolation. */
export function interpolate(a: LivePose, b: LivePose, t: number, out?: LivePose): LivePose {
  const o = out ?? { position: new Vector3(), quaternion: new Quaternion() };
  o.position.lerpVectors(a.position, b.position, t);
  o.quaternion.slerpQuaternions(a.quaternion, b.quaternion, t);
  return o;
}

/** Angle (rad) between two orientations. */
export const angleBetween = (a: Quaternion, b: Quaternion): number => a.angleTo(b);

/** Tait-Bryan angles for display: pitch (X), yaw (Y), roll (Z) in degrees, order YXZ. */
export function displayAngles(q: Quaternion): { pitch: number; yaw: number; roll: number } {
  // derive from rotation matrix (YXZ)
  const { x, y, z, w } = q;
  const m13 = 2 * (x * z + w * y);
  const m23 = 2 * (y * z - w * x);
  const m33 = 1 - 2 * (x * x + y * y);
  const m21 = 2 * (x * y + w * z);
  const m22 = 1 - 2 * (x * x + z * z);
  const pitch = Math.asin(Math.max(-1, Math.min(1, -m23)));
  const yaw = Math.abs(m23) < 0.9999 ? Math.atan2(m13, m33) : 0;
  const roll = Math.abs(m23) < 0.9999 ? Math.atan2(m21, m22) : 0;
  const d = 180 / Math.PI;
  return { pitch: pitch * d, yaw: yaw * d, roll: roll * d };
}
