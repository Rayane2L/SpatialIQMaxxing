import type { VehicleSpec } from '@/core/types/vehicle';
import { rad } from '@/core/math/vec2';

const base = {
  maxSteerRate: rad(140),
  maxSpeedForward: 3.6,
  maxSpeedReverse: 2.2,
  accel: 1.6,
  brakeDecel: 4.5,
  rollingDecel: 0.45,
  creepSpeed: 0.55,
  wheelWidth: 0.22,
} as const;

/** Compact sedan — the default trainer car. Turning radius (rear axle) ≈ 3.71 m. */
export const SEDAN: VehicleSpec = {
  ...base,
  id: 'sedan',
  label: 'Berline compacte',
  length: 4.3,
  width: 1.8,
  wheelbase: 2.6,
  frontOverhang: 0.9,
  rearOverhang: 0.8,
  track: 1.55,
  wheelRadius: 0.32,
  maxSteer: rad(35),
  steeringRatio: 15,
  cornerChamfer: 0.18,
};

/** City car for old-town streets. */
export const CITY: VehicleSpec = {
  ...base,
  id: 'city',
  label: 'Citadine',
  length: 3.65,
  width: 1.66,
  wheelbase: 2.4,
  frontOverhang: 0.72,
  rearOverhang: 0.53,
  track: 1.45,
  wheelRadius: 0.29,
  maxSteer: rad(38),
  steeringRatio: 14,
  cornerChamfer: 0.2,
};

/** Delivery van — long wheelbase, wide swing. */
export const VAN: VehicleSpec = {
  ...base,
  id: 'van',
  label: 'Utilitaire',
  length: 5.4,
  width: 2.0,
  wheelbase: 3.4,
  frontOverhang: 1.0,
  rearOverhang: 1.0,
  track: 1.72,
  wheelRadius: 0.36,
  maxSteer: rad(36),
  steeringRatio: 16,
  maxSpeedForward: 3.0,
  maxSpeedReverse: 1.8,
  cornerChamfer: 0.12,
};

export const VEHICLES: Record<string, VehicleSpec> = { sedan: SEDAN, city: CITY, van: VAN };

export const vehicleById = (id: string): VehicleSpec => {
  const v = VEHICLES[id];
  if (!v) throw new Error(`Unknown vehicle "${id}"`);
  return v;
};

/** Max steering-wheel angle (deg) for a spec, e.g. 525° for the sedan. */
export const maxWheelDeg = (s: VehicleSpec): number => (s.maxSteer * 180 * s.steeringRatio) / Math.PI;
