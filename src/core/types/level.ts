import type { OBB, Pose, Segment, Vec2 } from './geometry';
import type { Gear } from './vehicle';

export type ParkingKind =
  | 'perpendicular-forward'
  | 'perpendicular-reverse'
  | 'parallel'
  | 'angled'
  | 'garage'
  | 'turnaround';

export type ObstacleKind =
  | 'car'
  | 'suv'
  | 'van'
  | 'pillar'
  | 'wall'
  | 'curb'
  | 'bollard'
  | 'bike'
  | 'bench'
  | 'cone'
  | 'trolley';

export interface Obstacle {
  readonly id: string;
  readonly kind: ObstacleKind;
  readonly obb: OBB;
  /** Visual height (m) for 2.5D shadows/extrusion. */
  readonly height: number;
  /** Human-readable name used in failure hints ("la SUV à droite"). */
  readonly label: string;
  readonly tint?: string;
}

export interface Marking {
  readonly segment: Segment;
  readonly width: number;
  readonly dashed?: boolean;
  readonly dim?: boolean;
}

export interface Area {
  readonly obb: OBB;
  readonly surface: 'asphalt' | 'concrete' | 'sidewalk' | 'garage-floor' | 'grass';
}

export interface ParkingSpot {
  readonly obb: OBB;
  /** Expected vehicle heading once parked. */
  readonly heading: number;
  readonly headingTolerance: number;
  /** Accept heading + π as well. */
  readonly bidirectional: boolean;
}

/** One scripted step of a reference solution: hold gear + wheel angle for a distance. */
export interface SolutionStep {
  readonly gear: Exclude<Gear, 'N'>;
  readonly wheelDeg: number;
  readonly distance: number;
}

export interface StarThresholds {
  /** Seconds. */
  readonly time: number;
  readonly maneuvers: number;
}

export interface ParkingLevel {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  /** Concrete real-world situation. */
  readonly situation: string;
  readonly kind: ParkingKind;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly vehicle: string;
  readonly world: { readonly width: number; readonly height: number };
  readonly start: Pose;
  readonly spot: ParkingSpot;
  readonly obstacles: readonly Obstacle[];
  readonly markings: readonly Marking[];
  readonly areas: readonly Area[];
  readonly constraints: {
    readonly timeLimit?: number;
    readonly maxManeuvers?: number;
  };
  readonly stars: { readonly two: StarThresholds; readonly three: StarThresholds };
  /** Tier-1 coaching tips shown before / after first failure. */
  readonly briefing: readonly string[];
  readonly solution: readonly SolutionStep[];
  /** Optional decorative arrows (one-way traffic, etc.). */
  readonly arrows?: readonly { readonly at: Vec2; readonly heading: number }[];
}
