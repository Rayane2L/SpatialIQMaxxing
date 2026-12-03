/**
 * Exact 3D collision queries for the moving puzzle, backed by Rapier (Wasm).
 * We use Rapier as a geometry engine (shape-vs-shape intersection, contact
 * manifolds with prediction distance), not as a dynamics solver: the player
 * carries the furniture, every requested move is swept and clamped at the
 * first contact, so nothing ever interpenetrates.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { ArchBox, Furniture, FurniturePart, GoalZone } from '@/core/types/furniture';
import { interpolate, type LivePose } from './pose';

let ready: Promise<void> | null = null;
export const initRapier = (): Promise<void> => (ready ??= RAPIER.init());

interface PartShape {
  readonly shape: RAPIER.Cuboid;
  readonly offset: Vector3;
  readonly half: Vector3;
  /** Distance from furniture origin to the part's farthest corner. */
  readonly reach: number;
}

interface ArchShape {
  readonly box: ArchBox;
  readonly shape: RAPIER.Cuboid;
  readonly min: Vector3;
  readonly max: Vector3;
}

export interface ContactPoint {
  /** World point on the furniture. */
  readonly onFurniture: Vector3;
  /** World point on the architecture. */
  readonly onArch: Vector3;
  /** Signed distance (m); ≤ 0 means touching. */
  readonly distance: number;
  readonly archId: string;
  readonly archLabel: string;
}

export interface SweepResult {
  readonly pose: LivePose;
  /** Fraction of the requested motion actually performed (0..1). */
  readonly t: number;
  readonly blocked: boolean;
  /** Architecture element that stopped the motion. */
  readonly blocker: string | null;
}

const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };
const v3 = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
const q4 = (q: Quaternion) => ({ x: q.x, y: q.y, z: q.z, w: q.w });

/** Max travel of any furniture point per collision sub-step (m). */
const SWEEP_STEP = 0.008;

export class CollisionWorld {
  private readonly parts: PartShape[];
  private readonly arch: ArchShape[];
  readonly radius: number;
  private readonly tmpPos = new Vector3();
  private readonly tmpQ = new Quaternion();

  private constructor(furniture: Furniture, architecture: readonly ArchBox[]) {
    this.parts = furniture.parts
      .filter((p) => p.collide !== false)
      .map((p: FurniturePart) => {
        const half = new Vector3(p.size[0] / 2, p.size[1] / 2, p.size[2] / 2);
        const offset = new Vector3(...p.offset);
        return { shape: new RAPIER.Cuboid(half.x, half.y, half.z), offset, half, reach: offset.length() + half.length() };
      });
    this.arch = architecture.map((b) => {
      const half = new Vector3(b.size[0] / 2, b.size[1] / 2, b.size[2] / 2);
      const c = new Vector3(...b.center);
      return {
        box: b,
        shape: new RAPIER.Cuboid(half.x, half.y, half.z),
        min: c.clone().sub(half),
        max: c.clone().add(half),
      };
    });
    this.radius = Math.max(...this.parts.map((p) => p.reach));
  }

  static async create(furniture: Furniture, architecture: readonly ArchBox[]): Promise<CollisionWorld> {
    await initRapier();
    return new CollisionWorld(furniture, architecture);
  }

  private partPose(p: PartShape, pose: LivePose): { pos: Vector3; rot: Quaternion } {
    this.tmpPos.copy(p.offset).applyQuaternion(pose.quaternion).add(pose.position);
    this.tmpQ.copy(pose.quaternion);
    return { pos: this.tmpPos, rot: this.tmpQ };
  }

  /** Cheap reject: distance from point to arch AABB. */
  private near(a: ArchShape, center: Vector3, r: number): boolean {
    const dx = Math.max(a.min.x - center.x, 0, center.x - a.max.x);
    const dy = Math.max(a.min.y - center.y, 0, center.y - a.max.y);
    const dz = Math.max(a.min.z - center.z, 0, center.z - a.max.z);
    return dx * dx + dy * dy + dz * dz <= r * r;
  }

  /** Does the furniture at `pose` overlap any architecture? Returns the first offender id. */
  overlap(pose: LivePose): string | null {
    for (const p of this.parts) {
      const { pos, rot } = this.partPose(p, pose);
      const r = p.half.length();
      for (const a of this.arch) {
        if (!this.near(a, pos, r)) continue;
        const ac = a.min.clone().add(a.max).multiplyScalar(0.5);
        if (p.shape.intersectsShape(v3(pos), q4(rot), a.shape, v3(ac), IDENTITY)) return a.box.id;
      }
    }
    return null;
  }

  /** Contact / proximity points within `prediction` metres (for friction visualisation). */
  contacts(pose: LivePose, prediction = 0.08): ContactPoint[] {
    const out: ContactPoint[] = [];
    for (const p of this.parts) {
      const { pos, rot } = this.partPose(p, pose);
      const r = p.half.length() + prediction;
      for (const a of this.arch) {
        // resting on the floor is not friction; it still blocks motion through overlap()
        if (a.box.kind === 'floor') continue;
        if (!this.near(a, pos, r)) continue;
        const ac = a.min.clone().add(a.max).multiplyScalar(0.5);
        const c = p.shape.contactShape(v3(pos), q4(rot), a.shape, v3(ac), IDENTITY, prediction);
        if (!c || c.distance > prediction) continue;
        out.push({
          onFurniture: new Vector3(c.point1.x, c.point1.y, c.point1.z),
          onArch: new Vector3(c.point2.x, c.point2.y, c.point2.z),
          distance: Math.max(0, c.distance),
          archId: a.box.id,
          archLabel: a.box.label,
        });
      }
    }
    return out.sort((x, y) => x.distance - y.distance);
  }

  /**
   * Move from `from` toward `to`, stopping at the last collision-free pose.
   * Sub-steps bound the travel of any furniture point to SWEEP_STEP, then a
   * bisection refines the contact to ~0.5 mm.
   */
  sweep(from: LivePose, to: LivePose): SweepResult {
    const lin = from.position.distanceTo(to.position);
    const ang = from.quaternion.angleTo(to.quaternion);
    const travel = lin + ang * this.radius;
    const n = Math.max(1, Math.ceil(travel / SWEEP_STEP));
    let lastFree = 0;
    const probe: LivePose = { position: new Vector3(), quaternion: new Quaternion() };
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      interpolate(from, to, t, probe);
      const hit = this.overlap(probe);
      if (hit) {
        let lo = lastFree;
        let hi = t;
        for (let k = 0; k < 8; k++) {
          const mid = (lo + hi) / 2;
          if (this.overlap(interpolate(from, to, mid, probe))) hi = mid;
          else lo = mid;
        }
        return { pose: interpolate(from, to, lo), t: lo, blocked: true, blocker: hit };
      }
      lastFree = t;
    }
    return { pose: interpolate(from, to, 1), t: 1, blocked: false, blocker: null };
  }

  /** Every collision corner of the furniture inside the goal box (and upright if required). */
  inGoal(pose: LivePose, goal: GoalZone): { inside: number; total: number; upright: boolean; ok: boolean } {
    const c = new Vector3(...goal.center);
    const h = new Vector3(goal.size[0] / 2, goal.size[1] / 2, goal.size[2] / 2);
    let inside = 0;
    let total = 0;
    const corner = new Vector3();
    for (const p of this.parts) {
      for (let i = 0; i < 8; i++) {
        corner
          .set(i & 1 ? p.half.x : -p.half.x, i & 2 ? p.half.y : -p.half.y, i & 4 ? p.half.z : -p.half.z)
          .add(p.offset)
          .applyQuaternion(pose.quaternion)
          .add(pose.position)
          .sub(c);
        total++;
        if (Math.abs(corner.x) <= h.x && Math.abs(corner.y) <= h.y && Math.abs(corner.z) <= h.z) inside++;
      }
    }
    const up = new Vector3(0, 1, 0).applyQuaternion(pose.quaternion);
    const upright = up.y > Math.cos((10 * Math.PI) / 180);
    return { inside, total, upright, ok: inside === total && (!goal.upright || upright) };
  }
}
