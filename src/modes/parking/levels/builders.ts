import type { OBB } from '@/core/types/geometry';
import type { Area, Marking, Obstacle, ParkingSpot } from '@/core/types/level';
import { obb, rectObb } from '@/core/math/obb';
import { rad } from '@/core/math/vec2';

/** Muted, desaturated NPC paints — no candy colours. */
const TINTS = ['#3a3f46', '#4a4f55', '#2d3640', '#5a5650', '#3d3434', '#53585e', '#2f3a35', '#6b6e72', '#26292d', '#47423b'];

const DIMS = {
  car: { l: 4.4, w: 1.82, h: 1.45, label: 'la voiture' },
  suv: { l: 4.75, w: 1.96, h: 1.72, label: 'le SUV' },
  van: { l: 5.3, w: 2.05, h: 2.25, label: 'la camionnette' },
  city: { l: 3.7, w: 1.66, h: 1.48, label: 'la citadine' },
} as const;

export type NpcKind = keyof typeof DIMS;

let tintCursor = 0;
export const resetTints = (seed = 0) => {
  tintCursor = seed;
};

export function parkedCar(id: string, cx: number, cy: number, heading: number, kind: NpcKind = 'car', where = ''): Obstacle {
  const d = DIMS[kind];
  return {
    id,
    kind: kind === 'city' ? 'car' : kind,
    obb: obb(cx, cy, d.l / 2, d.w / 2, heading),
    height: d.h,
    label: where ? `${d.label} ${where}` : d.label,
    tint: TINTS[tintCursor++ % TINTS.length],
  };
}

export const npcLength = (kind: NpcKind) => DIMS[kind].l;

export const wall = (id: string, x0: number, y0: number, x1: number, y1: number, label = 'le mur'): Obstacle => ({
  id,
  kind: 'wall',
  obb: rectObb(x0, y0, x1, y1),
  height: 2.6,
  label,
});

export const curb = (id: string, x0: number, y0: number, x1: number, y1: number, label = 'le trottoir', height = 0.15): Obstacle => ({
  id,
  kind: 'curb',
  obb: rectObb(x0, y0, x1, y1),
  height,
  label,
});

export const pillar = (id: string, cx: number, cy: number, size = 0.5, label = 'le pilier'): Obstacle => ({
  id,
  kind: 'pillar',
  obb: obb(cx, cy, size / 2, size / 2, 0),
  height: 3.2,
  label,
});

export const bollard = (id: string, cx: number, cy: number): Obstacle => ({
  id,
  kind: 'bollard',
  obb: obb(cx, cy, 0.13, 0.13, 0),
  height: 0.9,
  label: 'le plot',
});

export const box = (id: string, kind: Obstacle['kind'], b: OBB, height: number, label: string): Obstacle => ({
  id,
  kind,
  obb: b,
  height,
  label,
});

export const line = (x0: number, y0: number, x1: number, y1: number, opts: Partial<Omit<Marking, 'segment'>> = {}): Marking => ({
  segment: { a: { x: x0, y: y0 }, b: { x: x1, y: y1 } },
  width: opts.width ?? 0.12,
  dashed: opts.dashed,
  dim: opts.dim,
});

export const area = (x0: number, y0: number, x1: number, y1: number, surface: Area['surface']): Area => ({
  obb: rectObb(x0, y0, x1, y1),
  surface,
});

export interface PerpRow {
  readonly spots: ParkingSpot[];
  readonly markings: Marking[];
  /** Centre of spot i, convenient for placing NPC cars. */
  readonly center: (i: number) => { x: number; y: number };
}

/**
 * Row of perpendicular spots whose entrance line is `yFront`.
 * side 'north' → spots extend upward (−y) from the aisle; 'south' → downward.
 */
export function perpendicularRow(opts: {
  x0: number;
  yFront: number;
  width: number;
  depth: number;
  count: number;
  side: 'north' | 'south';
  headingTolDeg?: number;
  reverse?: boolean;
}): PerpRow {
  const { x0, yFront, width, depth, count, side } = opts;
  const dir = side === 'north' ? -1 : 1;
  const yBack = yFront + dir * depth;
  const cy = (yFront + yBack) / 2;
  const axis = side === 'north' ? -Math.PI / 2 : Math.PI / 2;
  const inHeading = opts.reverse ? axis + Math.PI : axis;
  const spots: ParkingSpot[] = [];
  const markings: Marking[] = [];
  for (let i = 0; i < count; i++) {
    const cx = x0 + width * (i + 0.5);
    spots.push({
      obb: obb(cx, cy, depth / 2, width / 2, axis),
      heading: Math.atan2(Math.sin(inHeading), Math.cos(inHeading)),
      headingTolerance: rad(opts.headingTolDeg ?? 4),
      bidirectional: false,
    });
  }
  for (let i = 0; i <= count; i++) {
    const x = x0 + width * i;
    markings.push(line(x, yFront, x, yBack));
  }
  markings.push(line(x0, yBack, x0 + width * count, yBack, { dim: true }));
  return { spots, markings, center: (i) => ({ x: x0 + width * (i + 0.5), y: cy }) };
}
