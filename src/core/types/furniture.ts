/**
 * Mode 2 (Déménagement 3D) domain types. Engine: @react-three/rapier.
 * A piece of furniture is a compound of convex parts so Rapier can build
 * exact compound colliders (cuboid / convex hull) instead of a coarse box.
 */
import type { OBB } from './geometry';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Euler angles in radians, order XYZ. pitch = X, yaw = Y, roll = Z. */
export interface Euler3 {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
}

export type FurniturePart =
  | { readonly kind: 'box'; readonly size: Vec3; readonly offset: Vec3; readonly rotation?: Euler3 }
  | { readonly kind: 'cylinder'; readonly radius: number; readonly height: number; readonly offset: Vec3 }
  | { readonly kind: 'hull'; readonly points: readonly Vec3[]; readonly offset: Vec3 };

export type FurnitureArchetype = 'l-table' | 'corner-sofa' | 'wardrobe' | 'bookshelf' | 'armchair' | 'piano';

export interface Furniture {
  readonly id: string;
  readonly name: string;
  readonly archetype: FurnitureArchetype;
  readonly parts: readonly FurniturePart[];
  readonly massKg: number;
  /** Floor footprint for 2D minimap / quick broad-phase. */
  readonly footprint: OBB;
  /** Optional detailed render mesh (glTF). Collision always uses `parts`. */
  readonly meshUrl?: string;
}

export interface Transform3 {
  readonly position: Vec3;
  readonly rotation: Euler3;
}

export type ArchitectureElement =
  | { readonly kind: 'wall'; readonly size: Vec3; readonly transform: Transform3 }
  | { readonly kind: 'door-frame'; readonly opening: { readonly width: number; readonly height: number }; readonly transform: Transform3 }
  | { readonly kind: 'stairs'; readonly steps: number; readonly rise: number; readonly run: number; readonly width: number; readonly transform: Transform3 };

export interface MovingLevel {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly situation: string;
  readonly furniture: Furniture;
  readonly start: Transform3;
  /** Target zone the furniture must fully enter. */
  readonly goal: { readonly center: Vec3; readonly size: Vec3 };
  readonly architecture: readonly ArchitectureElement[];
  readonly constraints: { readonly maxContacts?: number; readonly timeLimit?: number };
}
