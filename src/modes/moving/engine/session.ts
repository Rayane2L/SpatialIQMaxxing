/**
 * Moving-puzzle session: owns the furniture pose and validates every move
 * through the Rapier collision world. Framework-free; the R3F scene reads
 * it every frame, React reads throttled snapshots via the store.
 */
import { Quaternion, Vector3 } from 'three';
import type { MovingLevel } from '@/core/types/furniture';
import { CollisionWorld, type ContactPoint } from '../physics/collisionWorld';
import { axisVector, clonePose, toLive, type Axis, type LivePose } from '../physics/pose';

export type MovingStatus = 'ready' | 'moving' | 'done';

export type MovingEvent = { type: 'friction'; label: string } | { type: 'done'; stars: number } | { type: 'rotate-step' };

export interface MovingScore {
  readonly stars: 1 | 2 | 3;
  readonly time: number;
  readonly frictions: number;
}

const SETTLE = 0.6;

export class MovingSession {
  readonly level: MovingLevel;
  readonly world: CollisionWorld;
  pose: LivePose;
  status: MovingStatus = 'ready';
  time = 0;
  frictions = 0;
  contacts: ContactPoint[] = [];
  /** Label of the element currently blocking, if the last move was clamped. */
  blocker: string | null = null;
  /** performance.now()/1000 of the last block, for flash FX. */
  blockedAt = -10;
  dragging = false;
  goal = { inside: 0, total: 1, upright: false, ok: false };
  score: MovingScore | null = null;
  events: MovingEvent[] = [];
  private settle = 0;
  private wasBlocked = false;

  private constructor(level: MovingLevel, world: CollisionWorld) {
    this.level = level;
    this.world = world;
    this.pose = toLive(level.start);
    this.refresh();
  }

  static async create(level: MovingLevel): Promise<MovingSession> {
    const world = await CollisionWorld.create(level.furniture, level.architecture);
    return new MovingSession(level, world);
  }

  /** Attempt to reach `target`; the furniture stops at first contact. */
  tryMove(target: LivePose): boolean {
    if (this.status === 'done') return false;
    const moved = target.position.distanceToSquared(this.pose.position) > 1e-12 || target.quaternion.angleTo(this.pose.quaternion) > 1e-7;
    if (!moved) return true;
    if (this.status === 'ready') this.status = 'moving';
    const r = this.world.sweep(this.pose, target);
    this.pose = r.pose;
    const blockerBox = r.blocked ? this.level.architecture.find((a) => a.id === r.blocker) : undefined;
    if (r.blocked && blockerBox?.kind !== 'floor') {
      const label = blockerBox?.label ?? 'un obstacle';
      this.blocker = label;
      this.blockedAt = performance.now() / 1000;
      if (!this.wasBlocked) {
        this.frictions++;
        this.events.push({ type: 'friction', label });
      }
      this.wasBlocked = true;
    } else {
      this.blocker = null;
      this.wasBlocked = false;
    }
    this.settle = 0;
    return !r.blocked;
  }

  translate(delta: Vector3): boolean {
    const target = clonePose(this.pose);
    target.position.add(delta);
    return this.tryMove(target);
  }

  /** Rotate about a WORLD axis through the furniture centre. */
  rotate(axis: Axis, radians: number): boolean {
    const target = clonePose(this.pose);
    target.quaternion.premultiply(new Quaternion().setFromAxisAngle(axisVector(axis), radians));
    return this.tryMove(target);
  }

  /** Snap orientation to the nearest multiple of 90° about each world axis (cleans drift). */
  squareUp(): boolean {
    const target = clonePose(this.pose);
    const m = new Vector3();
    const basis = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((b) => {
      m.copy(b).applyQuaternion(target.quaternion);
      const ax = [Math.abs(m.x), Math.abs(m.y), Math.abs(m.z)];
      const i = ax.indexOf(Math.max(...ax));
      const out = new Vector3();
      out.setComponent(i, Math.sign(m.getComponent(i)));
      return out;
    });
    const [bx, by, bz] = basis as [Vector3, Vector3, Vector3];
    // rotation matrix whose columns are the snapped images of the local axes (row-major)
    const q = quatFromMatrix3([bx.x, by.x, bz.x, bx.y, by.y, bz.y, bx.z, by.z, bz.z]);
    if (!q) return false;
    target.quaternion.copy(q);
    return this.tryMove(target);
  }

  private refresh(): void {
    this.contacts = this.world.contacts(this.pose, 0.08);
    this.goal = this.world.inGoal(this.pose, this.level.goal);
  }

  tick(dt: number): void {
    if (this.status === 'done') return;
    if (this.status === 'moving') this.time += dt;
    this.refresh();
    if (this.goal.ok && !this.dragging && this.status === 'moving') {
      this.settle += dt;
      if (this.settle >= SETTLE) {
        this.status = 'done';
        const { par } = this.level;
        const stars: MovingScore['stars'] =
          this.frictions <= par.frictions && this.time <= par.time ? 3 : this.frictions <= par.frictions * 3 ? 2 : 1;
        this.score = { stars, time: this.time, frictions: this.frictions };
        this.events.push({ type: 'done', stars });
      }
    } else {
      this.settle = 0;
    }
  }

  drainEvents(): MovingEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}

/** Quaternion from a row-major 3×3 rotation matrix (null if not a proper rotation). */
function quatFromMatrix3(m: number[]): Quaternion | null {
  const [m11, m12, m13, m21, m22, m23, m31, m32, m33] = m as [number, number, number, number, number, number, number, number, number];
  const det = m11 * (m22 * m33 - m23 * m32) - m12 * (m21 * m33 - m23 * m31) + m13 * (m21 * m32 - m22 * m31);
  if (Math.abs(det - 1) > 1e-6) return null;
  const tr = m11 + m22 + m33;
  let x: number, y: number, z: number, w: number;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    w = 0.25 / s;
    x = (m32 - m23) * s;
    y = (m13 - m31) * s;
    z = (m21 - m12) * s;
  } else if (m11 > m22 && m11 > m33) {
    const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
    w = (m32 - m23) / s;
    x = 0.25 * s;
    y = (m12 + m21) / s;
    z = (m13 + m31) / s;
  } else if (m22 > m33) {
    const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
    w = (m13 - m31) / s;
    x = (m12 + m21) / s;
    y = 0.25 * s;
    z = (m23 + m32) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
    w = (m21 - m12) / s;
    x = (m13 + m31) / s;
    y = (m23 + m32) / s;
    z = 0.25 * s;
  }
  return new Quaternion(x, y, z, w).normalize();
}
