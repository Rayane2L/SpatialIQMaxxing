/**
 * Offline reference-solution search. Each level kind has a maneuver template
 * (classic driving-school sequences); we grid-search its free parameters and
 * keep the collision-free, parked result with the most clearance.
 * Results are written to solutions.generated.json by solve.dev.test.ts.
 */
import type { Pose } from '@/core/types/geometry';
import type { ParkingLevel, SolutionStep } from '@/core/types/level';
import type { VehicleSpec } from '@/core/types/vehicle';
import { angleDiff, toLocal } from '@/core/math/vec2';
import { advance, targetSteer } from '../physics/ackermann';
import { evaluatePlacement, scoreRun } from '../physics/scoring';
import { runScript } from '../physics/trajectory';
import { bodyObb } from '../physics/vehicleGeometry';
import { buildScene, clearance, type CollisionScene } from '../physics/world';
import { maxWheelDeg, vehicleById } from '../physics/vehiclePresets';

type Gear = 'D' | 'R';
export type ProtoStep =
  | { gear: Gear; wheelDeg: number; distance: number }
  | { gear: Gear; wheelDeg: number; untilHeading: number }
  | { center: true };

function resolve(spec: VehicleSpec, level: ParkingLevel, start: Pose, proto: ProtoStep[]): SolutionStep[] | null {
  let pose = start;
  const out: SolutionStep[] = [];
  for (const p of proto) {
    if ('center' in p) {
      const body = bodyObb(spec, pose);
      const local = toLocal(body.center, pose.heading, level.spot.obb.center);
      const d = local.x;
      if (Math.abs(d) < 0.01) continue;
      const gear: Gear = d > 0 ? 'D' : 'R';
      out.push({ gear, wheelDeg: 0, distance: +Math.abs(d).toFixed(3) });
      pose = advance(pose, 0, spec.wheelbase, d);
      continue;
    }
    const steer = targetSteer(spec, p.wheelDeg);
    const dir = p.gear === 'D' ? 1 : -1;
    let dist: number;
    if ('untilHeading' in p) {
      const k = Math.tan(steer) / spec.wheelbase;
      if (Math.abs(k) < 1e-9) return null;
      const dTheta = angleDiff(p.untilHeading, pose.heading);
      dist = dTheta / (k * dir);
      if (dist < 0) return null;
    } else {
      dist = p.distance;
    }
    if (dist < 1e-3) continue;
    out.push({ gear: p.gear, wheelDeg: p.wheelDeg, distance: +dist.toFixed(3) });
    pose = advance(pose, steer, spec.wheelbase, dir * dist);
  }
  return out;
}

const range = (a: number, b: number, step: number): number[] => {
  const r: number[] = [];
  for (let x = a; x <= b + 1e-9; x += step) r.push(+x.toFixed(3));
  return r;
};

function* candidates(level: ParkingLevel, spec: VehicleSpec): Generator<ProtoStep[]> {
  const M = Math.floor(maxWheelDeg(spec));
  const H = level.spot.heading;
  const fracs = [1, 0.92, 0.85, 0.75, 0.65];
  switch (level.kind) {
    case 'perpendicular-forward':
    case 'angled': {
      for (const a of range(0, 24, 0.1))
        for (const f of [...fracs, 0.55, 0.45])
          for (const pre of [0, 120, 240]) {
            const p: ProtoStep[] = [];
            if (pre) p.push({ gear: 'D', wheelDeg: pre, distance: 1.2 });
            p.push({ gear: 'D', wheelDeg: 0, distance: a }, { gear: 'D', wheelDeg: -M * f, untilHeading: H }, { center: true });
            yield p;
          }
      // swing out to the far side of the aisle just before turning in
      if (level.difficulty >= 1)
        for (const a of range(0, 24, 0.2))
          for (const d1 of range(0.6, 3, 0.3))
            for (const w of [0.5, 0.8, 1])
              yield [
                { gear: 'D', wheelDeg: 0, distance: a },
                { gear: 'D', wheelDeg: M * w, distance: d1 },
                { gear: 'D', wheelDeg: -M, untilHeading: H },
                { center: true },
              ];
      break;
    }
    case 'perpendicular-reverse':
    case 'turnaround': {
      const sx = level.spot.obb.center.x - level.start.x;
      for (const a of range(Math.max(0, sx - 2), sx + 9, 0.15))
        for (const swing of [0, 0.4, 0.7, 1])
          for (const d1 of swing ? range(0.5, 4, 0.5) : [0])
            for (const f of [1, 0.9, 0.8]) {
              const p: ProtoStep[] = [{ gear: 'D', wheelDeg: 0, distance: a }];
              if (swing) p.push({ gear: 'D', wheelDeg: M * swing, distance: d1 });
              p.push({ gear: 'R', wheelDeg: -M * f, untilHeading: H }, { center: true });
              yield p;
            }
      break;
    }
    case 'parallel': {
      const x1 = level.spot.obb.center.x + level.spot.obb.half.x;
      const deep = level.difficulty >= 3;
      for (const a of range(Math.max(0, x1 - level.start.x - 1), x1 - level.start.x + (deep ? 4 : 3), deep ? 0.2 : 0.1))
        for (const t1 of range(20, 60, 2.5))
          for (const b of range(0, 1.6, 0.2)) {
            const th = (t1 * Math.PI) / 180;
            // single-pass
            yield [
              { gear: 'D', wheelDeg: 0, distance: a },
              { gear: 'R', wheelDeg: M, untilHeading: H - th },
              { gear: 'R', wheelDeg: 0, distance: b },
              { gear: 'R', wheelDeg: -M, untilHeading: H },
              { center: true },
            ];
            // with one forward correction
            for (const t2 of [8, 14, 20]) {
              const th2 = (t2 * Math.PI) / 180;
              yield [
                { gear: 'D', wheelDeg: 0, distance: a },
                { gear: 'R', wheelDeg: M, untilHeading: H - th },
                { gear: 'R', wheelDeg: 0, distance: b },
                { gear: 'R', wheelDeg: -M, untilHeading: H - th2 },
                { gear: 'D', wheelDeg: M, untilHeading: H },
                { center: true },
              ];
            }
            if (!deep || b > 0.6) continue;
            // tight spots: R-left, D-right, R-left wiggle (driving-school "reprise")
            for (const t2 of range(6, 33, 3))
              for (const t3 of range(0, t2 - 3, 3)) {
                yield [
                  { gear: 'D', wheelDeg: 0, distance: a },
                  { gear: 'R', wheelDeg: M, untilHeading: H - th },
                  { gear: 'R', wheelDeg: 0, distance: b },
                  { gear: 'R', wheelDeg: -M, untilHeading: H - (t2 * Math.PI) / 180 },
                  { gear: 'D', wheelDeg: M, untilHeading: H - (t3 * Math.PI) / 180 },
                  { gear: 'R', wheelDeg: -M, untilHeading: H },
                  { center: true },
                ];
              }
          }
      break;
    }
    case 'garage': {
      for (const w1 of range(-M, M, M / 10))
        for (const d1 of range(0.4, 6, 0.2))
          for (const s of range(0, 3, 0.5))
            for (const f of [1, 0.75, 0.5, 0.3]) {
              yield [
                { gear: 'D', wheelDeg: w1, distance: d1 },
                { gear: 'D', wheelDeg: 0, distance: s },
                { gear: 'D', wheelDeg: -Math.sign(w1) * M * f, untilHeading: H },
                { center: true },
              ];
            }
      break;
    }
  }
}

function minPathClearance(spec: VehicleSpec, scene: CollisionScene, poses: Pose[]): number {
  let m = Infinity;
  for (let i = 0; i < poses.length; i += 4) {
    const c = clearance(spec, poses[i]!, scene, 1.5);
    if (c && c.distance < m) m = c.distance;
  }
  return m;
}

export interface SolveResult {
  readonly steps: SolutionStep[];
  readonly clearance: number;
  readonly precision: number;
  readonly tried: number;
}

export function solveLevel(level: ParkingLevel): SolveResult | null {
  const spec = vehicleById(level.vehicle);
  const scene = buildScene(level);
  let best: (SolveResult & { score: number }) | null = null;
  let tried = 0;
  const seen = new Set<string>();
  for (const proto of candidates(level, spec)) {
    const steps = resolve(spec, level, level.start, proto);
    if (!steps) continue;
    const key = JSON.stringify(steps);
    if (seen.has(key)) continue;
    seen.add(key);
    tried++;
    const run = runScript(spec, level.start, steps, scene);
    if (run.contact) continue;
    const place = evaluatePlacement(spec, level.spot, run.final);
    if (!place.ok) continue;
    const clear = minPathClearance(spec, scene, run.samples.map((s) => s.pose));
    if (clear < 0.08) continue;
    const sc = scoreRun(level, place, 0, 0);
    const total = steps.reduce((s, x) => s + x.distance, 0);
    const score = Math.min(clear, 0.6) * 3 + sc.precision / 100 - total * 0.01 - steps.length * 0.05;
    if (!best || score > best.score) best = { steps, clearance: clear, precision: sc.precision, tried, score };
  }
  return best ? { steps: best.steps, clearance: best.clearance, precision: best.precision, tried } : null;
}
