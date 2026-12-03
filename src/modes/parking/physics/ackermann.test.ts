import { describe, expect, it } from 'vitest';
import type { VehicleState } from '@/core/types/vehicle';
import { advance, initialState, stepVehicle, targetSteer } from './ackermann';
import { ackermann, cornerWorld, turningRadius } from './vehicleGeometry';
import { SEDAN, maxWheelDeg } from './vehiclePresets';

describe('kinematic bicycle / Ackermann', () => {
  it('sedan full lock gives 525° wheel and ~3.71 m rear-axle radius', () => {
    expect(maxWheelDeg(SEDAN)).toBeCloseTo(525, 6);
    expect(turningRadius(SEDAN, SEDAN.maxSteer)).toBeCloseTo(3.713, 3);
  });

  it('full circle at constant lock returns to the start pose', () => {
    const R = turningRadius(SEDAN, SEDAN.maxSteer);
    let p = { x: 0, y: 0, heading: 0 };
    const n = 1000;
    for (let i = 0; i < n; i++) p = advance(p, SEDAN.maxSteer, SEDAN.wheelbase, (2 * Math.PI * R) / n);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
    expect(Math.abs(p.heading)).toBeLessThan(1e-6);
  });

  it('forward then reverse along the same arc is reversible', () => {
    const s = { x: 3, y: 4, heading: 0.7 };
    const f = advance(s, 0.3, 2.6, 5);
    const b = advance(f, 0.3, 2.6, -5);
    expect(b.x).toBeCloseTo(s.x, 9);
    expect(b.y).toBeCloseTo(s.y, 9);
    expect(b.heading).toBeCloseTo(s.heading, 9);
  });

  it('positive steer turns right on screen (heading increases, y-down)', () => {
    const p = advance({ x: 0, y: 0, heading: 0 }, 0.4, 2.6, 2);
    expect(p.heading).toBeGreaterThan(0);
    expect(p.y).toBeGreaterThan(0);
  });

  it('Ackermann: inner wheel steers more than outer, both concentric', () => {
    const { frontLeft, frontRight } = ackermann(SEDAN, 0.4);
    expect(frontRight).toBeGreaterThan(frontLeft); // turning right → right is inner
    const R = SEDAN.wheelbase / Math.tan(0.4);
    expect(Math.tan(frontRight)).toBeCloseTo(SEDAN.wheelbase / (R - SEDAN.track / 2), 9);
  });

  it('outer front corner sweeps a wider radius than the rear axle (front swing)', () => {
    const steer = SEDAN.maxSteer;
    const R = turningRadius(SEDAN, steer);
    const icr = { x: 0, y: R };
    const c = cornerWorld(SEDAN, { x: 0, y: 0, heading: 0 }, 'front-left');
    expect(Math.hypot(c.x - icr.x, c.y - icr.y)).toBeGreaterThan(R + SEDAN.width / 2 + 0.5);
  });

  it('steering target clamps to max lock', () => {
    expect(targetSteer(SEDAN, 9999)).toBeCloseTo(SEDAN.maxSteer, 9);
  });

  it('automatic creep moves the car in D without throttle, brake holds it', () => {
    let st: VehicleState = { ...initialState({ x: 0, y: 0, heading: 0 }), gear: 'D' };
    for (let i = 0; i < 240; i++) st = stepVehicle(SEDAN, st, { wheelDeg: 0, throttle: 0, brake: 0, gear: 'D' }, 1 / 120);
    expect(st.speed).toBeGreaterThan(0.3);
    for (let i = 0; i < 240; i++) st = stepVehicle(SEDAN, st, { wheelDeg: 0, throttle: 0, brake: 1, gear: 'D' }, 1 / 120);
    expect(st.speed).toBe(0);
  });
});
