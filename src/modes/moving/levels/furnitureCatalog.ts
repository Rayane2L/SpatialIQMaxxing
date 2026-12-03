import type { Furniture, FurniturePart, Vec3Tuple } from '@/core/types/furniture';

const part = (size: Vec3Tuple, offset: Vec3Tuple, material: FurniturePart['material'], extra: Partial<FurniturePart> = {}): FurniturePart => ({
  size,
  offset,
  material,
  ...extra,
});

/** Bookcase 0.90 × 1.90 × 0.35. Collides as a solid block, rendered as boards. */
export function bookcase(): Furniture {
  const W = 0.9;
  const H = 1.9;
  const D = 0.35;
  const t = 0.022;
  const boards: FurniturePart[] = [
    part([t, H, D], [-W / 2 + t / 2, 0, 0], 'wood', { collide: false }),
    part([t, H, D], [W / 2 - t / 2, 0, 0], 'wood', { collide: false }),
    part([W - 2 * t, t, D], [0, H / 2 - t / 2, 0], 'wood', { collide: false }),
    part([W - 2 * t, 0.06, D], [0, -H / 2 + 0.03, 0], 'wood', { collide: false }),
    part([W - 2 * t, H - 0.08, 0.008], [0, 0.01, -D / 2 + 0.004], 'laminate', { collide: false }),
  ];
  for (let i = 1; i <= 4; i++) {
    const y = -H / 2 + 0.06 + (i * (H - 0.08)) / 5;
    boards.push(part([W - 2 * t, t, D - 0.02], [0, y, 0.01], 'wood', { collide: false }));
  }
  return {
    id: 'bookcase',
    name: 'Bibliothèque',
    archetype: 'bookcase',
    dims: [W, H, D],
    parts: [...boards, part([W, H, D], [0, 0, 0], 'wood', { visual: false })],
  };
}

/** Corner desk: L-shaped top 1.60 × 1.60, height 0.76, five legs. */
export function lDesk(): Furniture {
  const top = 0.03;
  const yTop = 0.38 - top / 2;
  const legH = 0.76 - top;
  const legY = -0.38 + legH / 2;
  const leg = (x: number, z: number) => part([0.05, legH, 0.05], [x, legY, z], 'metal');
  return {
    id: 'l-desk',
    name: 'Bureau d’angle',
    archetype: 'l-desk',
    dims: [1.6, 0.76, 1.6],
    parts: [
      part([1.6, top, 0.7], [0, yTop, -0.45], 'laminate'),
      part([0.7, top, 0.9], [0.45, yTop, 0.35], 'laminate'),
      leg(-0.76, -0.76),
      leg(-0.76, -0.14),
      leg(0.76, -0.76),
      leg(0.76, 0.76),
      leg(0.14, 0.76),
      // modesty panel
      part([1.5, 0.35, 0.018], [0, 0.18, -0.79], 'laminate'),
    ],
  };
}

/** Three-seat sofa 2.10 × 0.80 × 0.85 (seat, backrest, arms). */
export function sofa(): Furniture {
  return {
    id: 'sofa',
    name: 'Canapé trois places',
    archetype: 'sofa',
    dims: [2.1, 0.8, 0.85],
    parts: [
      part([2.1, 0.42, 0.85], [0, -0.19, 0], 'fabric'),
      part([2.1, 0.38, 0.2], [0, 0.21, -0.325], 'fabric'),
      part([0.18, 0.2, 0.65], [-0.96, 0.12, 0.1], 'fabric'),
      part([0.18, 0.2, 0.65], [0.96, 0.12, 0.1], 'fabric'),
    ],
  };
}

/** Wardrobe on legs: 1.00 × 1.95 × 0.55, legs 10 cm. */
export function wardrobe(): Furniture {
  const leg = (x: number, z: number) => part([0.06, 0.1, 0.06], [x, -0.925, z], 'metal');
  return {
    id: 'wardrobe',
    name: 'Armoire sur pieds',
    archetype: 'wardrobe',
    dims: [1.0, 1.95, 0.55],
    parts: [
      part([1.0, 1.85, 0.55], [0, 0.05, 0], 'wood'),
      // door split line + handles (visual only)
      part([0.006, 1.7, 0.004], [0, 0.07, 0.277], 'metal', { collide: false }),
      part([0.02, 0.18, 0.02], [-0.04, 0.12, 0.285], 'metal', { collide: false }),
      part([0.02, 0.18, 0.02], [0.04, 0.12, 0.285], 'metal', { collide: false }),
      leg(-0.44, -0.215),
      leg(0.44, -0.215),
      leg(-0.44, 0.215),
      leg(0.44, 0.215),
    ],
  };
}
