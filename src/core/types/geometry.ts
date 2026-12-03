/** World units: metres, radians. X → right, Y → down (canvas-aligned). */
export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** Heading 0 = +X, increases clockwise on screen (because Y points down). */
export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
}

/** Oriented bounding box. `half.x` runs along the box's local X (rotation direction). */
export interface OBB {
  readonly center: Vec2;
  readonly half: Vec2;
  readonly rotation: number;
}

/** Convex polygon, vertices in clockwise screen order. */
export type Polygon = readonly Vec2[];

export interface Segment {
  readonly a: Vec2;
  readonly b: Vec2;
}
