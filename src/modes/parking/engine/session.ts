/**
 * Parking simulation session — framework-free, fixed-step, deterministic.
 * React only reads snapshots (via the Zustand store); the canvas reads the
 * session directly each animation frame.
 */
import type { Pose } from '@/core/types/geometry';
import type { ParkingLevel } from '@/core/types/level';
import type { Gear, VehicleInput, VehicleSpec, VehicleState } from '@/core/types/vehicle';
import { clamp } from '@/core/math/vec2';
import { initialState, stepVehicle } from '../physics/ackermann';
import { evaluatePlacement, scoreRun, type Placement, type Score } from '../physics/scoring';
import { runScript, type ScriptResult } from '../physics/trajectory';
import { buildScene, clearance, findContact, type Clearance, type CollisionScene, type Contact } from '../physics/world';
import { maxWheelDeg, vehicleById } from '../physics/vehiclePresets';
import { advise, buildFailure, type Advisory, type FailureReport } from '../hints/failureAnalyzer';

export const STEP = 1 / 120;
const SETTLE_TIME = 0.6;
const HISTORY_LEN = 960; // 8 s at 120 Hz

export type SessionStatus = 'ready' | 'driving' | 'parked' | 'failed';

export interface MutableInput {
  wheelDeg: number;
  throttle: number;
  brake: number;
  gear: Gear;
}

export class ParkingSession {
  readonly level: ParkingLevel;
  readonly spec: VehicleSpec;
  readonly scene: CollisionScene;
  readonly maxWheel: number;
  readonly reference: ScriptResult;

  vehicle: VehicleState;
  prevPose: Pose;
  input: MutableInput = { wheelDeg: 0, throttle: 0, brake: 0, gear: 'N' };
  status: SessionStatus = 'ready';
  time = 0;
  maneuvers = 0;
  private lastDir: 0 | 1 | -1 = 0;
  private stillTime = 0;
  placement: Placement;
  clearance: Clearance | null = null;
  contact: Contact | null = null;
  failure: FailureReport | null = null;
  score: Score | null = null;
  advisory: Advisory | null = null;
  /** Ring buffer of past poses (for failure replay). */
  readonly history: Pose[] = [];
  /** Wall-clock of last contact, used for flash FX. */
  contactAt = -1;
  /** Event queue consumed by audio / UI. */
  events: SessionEvent[] = [];

  constructor(level: ParkingLevel) {
    this.level = level;
    this.spec = vehicleById(level.vehicle);
    this.scene = buildScene(level);
    this.maxWheel = maxWheelDeg(this.spec);
    this.vehicle = initialState(level.start);
    this.prevPose = level.start;
    this.placement = evaluatePlacement(this.spec, level.spot, level.start);
    this.reference = runScript(this.spec, level.start, level.solution, null);
  }

  setGear(g: Gear): boolean {
    if (this.status === 'parked' || this.status === 'failed') return false;
    if (g === this.input.gear) return true;
    if (Math.abs(this.vehicle.speed) > 0.25 && g !== 'N') {
      this.events.push({ type: 'gear-denied' });
      return false;
    }
    this.input.gear = g;
    this.events.push({ type: 'gear', gear: g });
    return true;
  }

  setWheel(deg: number): void {
    this.input.wheelDeg = clamp(deg, -this.maxWheel, this.maxWheel);
  }

  get inputSnapshot(): VehicleInput {
    return { ...this.input };
  }

  /** Advance one fixed step. */
  tick(): void {
    if (this.status === 'parked' || this.status === 'failed') return;
    const prev = this.vehicle;
    const next = stepVehicle(this.spec, prev, this.input, STEP);

    const contact = findContact(this.spec, next.pose, this.scene);
    if (contact) {
      this.vehicle = { ...prev, speed: 0, steer: next.steer };
      this.contact = contact;
      this.contactAt = this.time;
      this.fail('collision', contact, prev.speed);
      this.events.push({ type: 'impact', strength: clamp(Math.abs(prev.speed) / 1.5, 0.2, 1) });
      return;
    }

    this.prevPose = prev.pose;
    this.vehicle = next;
    const moving = Math.abs(next.speed) > 0.02;
    if (this.status === 'ready' && moving) this.status = 'driving';
    if (this.status === 'driving') this.time += STEP;

    // maneuver counting = direction reversals while actually moving
    if (Math.abs(next.speed) > 0.05) {
      const dir = next.speed > 0 ? 1 : -1;
      if (this.lastDir !== 0 && dir !== this.lastDir) {
        this.maneuvers++;
        this.events.push({ type: 'maneuver', count: this.maneuvers });
      }
      this.lastDir = dir;
    }

    this.history.push(next.pose);
    if (this.history.length > HISTORY_LEN) this.history.shift();

    this.placement = evaluatePlacement(this.spec, this.level.spot, next.pose);
    const { maxManeuvers, timeLimit } = this.level.constraints;
    if (maxManeuvers !== undefined && this.maneuvers > maxManeuvers) {
      this.fail('maneuvers', null, next.speed);
      return;
    }
    if (timeLimit !== undefined && this.time > timeLimit) {
      this.fail('timeout', null, next.speed);
      return;
    }

    const stopped = Math.abs(next.speed) < 0.015;
    const holding = this.input.gear === 'N' || this.input.brake > 0.5;
    if (stopped) this.stillTime += STEP;
    else this.stillTime = 0;

    this.advisory = stopped && this.stillTime > 0.3 && !this.placement.ok ? advise(this.level, this.spec, this.placement) : null;

    if (this.placement.ok && stopped && holding && this.stillTime > SETTLE_TIME && this.status === 'driving') {
      this.status = 'parked';
      this.score = scoreRun(this.level, this.placement, this.time, this.maneuvers);
      this.events.push({ type: 'parked', stars: this.score.stars });
    }
  }

  /** Lower-rate updates (clearance is O(n·m)). */
  updateSensors(): void {
    this.clearance = clearance(this.spec, this.vehicle.pose, this.scene, 2.0);
  }

  private fail(cause: FailureReport['cause'], contact: Contact | null, speed: number): void {
    this.status = 'failed';
    this.failure = buildFailure({
      cause,
      contact,
      speed,
      gear: this.input.gear,
      steer: this.vehicle.steer,
      wheelDeg: this.input.wheelDeg,
      pose: this.vehicle.pose,
      timeSec: this.time,
      maneuvers: this.maneuvers,
      placement: this.placement,
    });
    this.events.push({ type: 'failed', cause });
  }

  drainEvents(): SessionEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}

export type SessionEvent =
  | { type: 'gear'; gear: Gear }
  | { type: 'gear-denied' }
  | { type: 'impact'; strength: number }
  | { type: 'maneuver'; count: number }
  | { type: 'parked'; stars: number }
  | { type: 'failed'; cause: FailureReport['cause'] };
