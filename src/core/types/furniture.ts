/**
 * Mode 2 (Déménagement 3D) domain types.
 * World: metres, Y up (three.js convention). Floor at y = 0.
 * Collision engine: Rapier (Wasm) shape queries on compound cuboids.
 */

export type Vec3Tuple = readonly [number, number, number];
/** Quaternion as [x, y, z, w]. */
export type QuatTuple = readonly [number, number, number, number];

export interface Pose3 {
  readonly position: Vec3Tuple;
  readonly quaternion: QuatTuple;
}

export type FurnitureMaterial = 'wood' | 'fabric' | 'metal' | 'laminate';

/**
 * Convex part of a piece of furniture, in the furniture's local frame
 * (origin = centre of its bounding box). Parts may be visual-only or
 * collision-only, so a bookcase can look like boards but collide as a solid box.
 */
export interface FurniturePart {
  readonly size: Vec3Tuple;
  readonly offset: Vec3Tuple;
  readonly material: FurnitureMaterial;
  /** Default true. */
  readonly collide?: boolean;
  /** Default true. */
  readonly visual?: boolean;
}

export type FurnitureArchetype = 'bookcase' | 'l-desk' | 'sofa' | 'wardrobe';

export interface Furniture {
  readonly id: string;
  readonly name: string;
  readonly archetype: FurnitureArchetype;
  /** Bounding dimensions (width x, height y, depth z) for display. */
  readonly dims: Vec3Tuple;
  readonly parts: readonly FurniturePart[];
}

export type ArchKind = 'floor' | 'wall' | 'ceiling' | 'lintel';

/** Axis-aligned architectural box (walls, floor, ceiling, door lintels). */
export interface ArchBox {
  readonly id: string;
  readonly kind: ArchKind;
  readonly label: string;
  readonly center: Vec3Tuple;
  readonly size: Vec3Tuple;
}

export interface GoalZone {
  readonly center: Vec3Tuple;
  readonly size: Vec3Tuple;
  /** Furniture must stand on its feet (local +Y ≈ world +Y). */
  readonly upright?: boolean;
}

export interface MovingLevel {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly situation: string;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly furniture: Furniture;
  readonly start: Pose3;
  readonly goal: GoalZone;
  readonly architecture: readonly ArchBox[];
  readonly briefing: readonly string[];
  /** Escalating hints: [tier 1 text, tier 2 text]. Tier 2 also shows `solution` key poses. */
  readonly hints: readonly [string, string];
  /** Reference path: poses interpolated linearly / by slerp. Verified collision-free in tests. */
  readonly solution: readonly Pose3[];
  /** Indices into `solution` shown as ghost poses at hint tier 2. */
  readonly keyPoses: readonly number[];
  readonly par: { readonly time: number; readonly frictions: number };
  readonly camera: { readonly position: Vec3Tuple; readonly target: Vec3Tuple };
}
