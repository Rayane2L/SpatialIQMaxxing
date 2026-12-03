import type { ArchBox, MovingLevel, Vec3Tuple } from '@/core/types/furniture';
import { pose } from '../physics/pose';
import { bookcase, lDesk, sofa, wardrobe } from './furnitureCatalog';

/** Axis-aligned box from min/max corners. */
function box(id: string, kind: ArchBox['kind'], label: string, min: Vec3Tuple, max: Vec3Tuple): ArchBox {
  return {
    id,
    kind,
    label,
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

/**
 * Two rooms along X separated by a wall at x ∈ [0, t] with a door
 * (width `doorW`, height `doorH`) centred on z = 0.
 */
function twoRooms(opts: {
  xMin: number;
  xMax: number;
  zHalf: number;
  wallT: number;
  doorW: number;
  doorH: number;
  ceilA: number;
  ceilB: number;
  doorLabel: string;
}): ArchBox[] {
  const { xMin, xMax, zHalf: Z, wallT: t, doorW, doorH, ceilA, ceilB } = opts;
  const w = 0.12;
  const hi = Math.max(ceilA, ceilB);
  const d = doorW / 2;
  return [
    box('floor', 'floor', 'le sol', [xMin - w, -0.1, -Z - w], [xMax + w, 0, Z + w]),
    box('ceil-a', 'ceiling', 'le plafond', [xMin - w, ceilA, -Z - w], [0, ceilA + 0.1, Z + w]),
    box('ceil-b', 'ceiling', 'le plafond', [t, ceilB, -Z - w], [xMax + w, ceilB + 0.1, Z + w]),
    box('wall-n', 'wall', 'le mur', [xMin - w, 0, Z], [xMax + w, hi, Z + w]),
    box('wall-s', 'wall', 'le mur', [xMin - w, 0, -Z - w], [xMax + w, hi, -Z]),
    box('wall-w', 'wall', 'le mur du fond', [xMin - w, 0, -Z], [xMin, hi, Z]),
    box('wall-e', 'wall', 'le mur du fond', [xMax, 0, -Z], [xMax + w, hi, Z]),
    box('jamb-s', 'wall', 'le montant gauche de la porte', [0, 0, -Z], [t, hi, -d]),
    box('jamb-n', 'wall', 'le montant droit de la porte', [0, 0, d], [t, hi, Z]),
    box('lintel', 'lintel', opts.doorLabel, [0, doorH, -d], [t, hi, d]),
  ];
}

/* ───────────────────────── 1 · Bibliothèque ───────────────────────── */
function level1(): Omit<MovingLevel, 'index'> {
  return {
    id: 'm-bibliotheque',
    title: 'Bibliothèque, porte de chambre',
    situation: 'Une bibliothèque de 90 cm de large devant une porte de 83 cm. Elle passe, mais pas dans ce sens.',
    difficulty: 1,
    furniture: bookcase(),
    start: pose([-2.4, 0.951, 0], ['y', 90]),
    goal: { center: [2.6, 1.15, 0], size: [2.6, 2.3, 3.0] },
    architecture: twoRooms({ xMin: -4.5, xMax: 4.5, zHalf: 2.5, wallT: 0.12, doorW: 0.83, doorH: 2.04, ceilA: 2.5, ceilB: 2.5, doorLabel: 'le haut de la porte' }),
    briefing: ['Amène la bibliothèque dans la zone de la chambre.', 'Largeur 90 cm, porte 83 cm : quelle dimension doit passer en travers ?'],
    hints: [
      'La profondeur (35 cm) est la plus petite dimension : c’est elle qui doit traverser l’embrasure.',
      'Un quart de tour autour de l’axe vertical (touche Y) avant d’approcher la porte.',
    ],
    solution: [pose([-2.4, 0.951, 0], ['y', 90]), pose([-1.6, 0.951, 0], ['y', 90]), pose([-1.6, 0.951, 0]), pose([2.6, 0.951, 0])],
    keyPoses: [2],
    par: { time: 35, frictions: 1 },
    camera: { position: [-5.5, 5.2, 6.2], target: [0, 0.9, 0] },
  };
}

/* ───────────────────────── 2 · Bureau d'angle ───────────────────────── */
function level2(): Omit<MovingLevel, 'index'> {
  return {
    id: 'm-bureau-angle',
    title: 'Bureau d’angle, nouveau bureau',
    situation: 'Un bureau en L de 1,60 × 1,60 m. La porte fait 83 cm : il faudra le mettre sur la tranche.',
    difficulty: 2,
    furniture: lDesk(),
    start: pose([-2.6, 0.381, 0]),
    goal: { center: [2.6, 1.15, 0], size: [2.6, 2.3, 3.0] },
    architecture: twoRooms({ xMin: -4.5, xMax: 4.5, zHalf: 2.5, wallT: 0.12, doorW: 0.83, doorH: 2.04, ceilA: 2.5, ceilB: 2.5, doorLabel: 'le haut de la porte' }),
    briefing: ['Fais passer le bureau dans la pièce voisine.', 'Sa hauteur (76 cm) est sa seule dimension plus petite que la porte.'],
    hints: [
      'Bascule le bureau pour que sa hauteur passe en travers de la porte : rotation autour de l’axe de déplacement (X).',
      'Soulève-le d’abord (Page↑) : en basculant, ses angles décrivent un cercle de 1,8 m de diamètre.',
    ],
    solution: [pose([-2.6, 0.381, 0]), pose([-2.6, 1.02, 0]), pose([-2.6, 1.02, 0], ['x', 90]), pose([2.5, 1.02, 0], ['x', 90])],
    keyPoses: [2],
    par: { time: 50, frictions: 2 },
    camera: { position: [-5.5, 5.2, 6.2], target: [0, 0.9, 0] },
  };
}

/* ───────────────────────── 3 · Canapé, couloir en L ───────────────────────── */
function level3(): Omit<MovingLevel, 'index'> {
  const w = 0.12;
  const H = 2.4;
  const arch: ArchBox[] = [
    box('floor', 'floor', 'le sol', [-6.2, -0.1, -6.2], [0.7, 0, 0.7]),
    box('ceil-a', 'ceiling', 'le plafond', [-6.2, H, -0.5], [0.7, H + 0.1, 0.7]),
    box('ceil-b', 'ceiling', 'le plafond', [-0.7, H, -6.2], [0.7, H + 0.1, -0.5]),
    box('a-north', 'wall', 'le mur du couloir', [-6.2, 0, 0.5], [0.5 + w, H, 0.5 + w]),
    box('a-south', 'wall', 'l’angle du couloir', [-6.2, 0, -0.5 - w], [-0.5, H, -0.5]),
    box('a-end', 'wall', 'le mur du fond', [-6.2, 0, -0.5], [-6, H, 0.5]),
    box('east', 'wall', 'le mur du couloir', [0.5, 0, -6.2], [0.5 + w, H, 0.5]),
    box('b-west', 'wall', 'l’angle du couloir', [-0.5 - w, 0, -6.2], [-0.5, H, -0.5]),
    box('b-end', 'wall', 'le mur du fond', [-0.5, 0, -6.2], [0.5, H, -6]),
  ];
  const up: ['z', number] = ['z', 90];
  const side: ['x', number] = ['x', 90];
  return {
    id: 'm-canape-couloir',
    title: 'Canapé, couloir en L',
    situation: 'Un canapé de 2,10 m dans un couloir d’un mètre qui tourne à angle droit. À plat, il ne passera jamais l’angle.',
    difficulty: 3,
    furniture: sofa(),
    start: pose([-4.2, 0.401, 0]),
    goal: { center: [0, 1.2, -4.6], size: [1.0, 2.4, 2.4] },
    architecture: arch,
    briefing: ['Amène le canapé au fond du second couloir.', 'Le plafond est à 2,40 m : c’est la seule direction où il y a de la place.'],
    hints: [
      'Redresse le canapé à la verticale juste avant l’angle : debout, il ne mesure plus que 80 × 85 cm au sol.',
      'Soulève-le, recule de 70 cm du mur, rotation de 90° autour de Z, avance dans l’angle, puis bascule-le autour de X dans le second couloir.',
    ],
    solution: [
      pose([-4.2, 0.401, 0]),
      pose([-0.75, 0.401, 0]),
      pose([-0.75, 1.2, 0]),
      pose([-0.75, 1.2, 0], up),
      pose([0, 1.2, 0], up),
      pose([0, 1.2, -1.6], up),
      pose([0, 1.2, -1.6], up, side),
      pose([0, 1.2, -4.6], up, side),
      pose([0, 0.44, -4.6], up, side),
    ],
    keyPoses: [3, 6],
    par: { time: 80, frictions: 3 },
    camera: { position: [-4.6, 6.4, 4.2], target: [-1.2, 1, -1.2] },
  };
}

/* ───────────────────────── 4 · Armoire, porte de cave ───────────────────────── */
function level4(): Omit<MovingLevel, 'index'> {
  return {
    id: 'm-armoire-cave',
    title: 'Armoire sur pieds, porte de cave',
    situation: 'Porte de cave de 80 × 180 cm, voûte à 2,10 m. L’armoire doit finir debout, sur ses pieds.',
    difficulty: 4,
    furniture: wardrobe(),
    start: pose([-3, 0.976, 0]),
    goal: { center: [3.3, 1.05, 0], size: [1.8, 2.1, 2.4], upright: true },
    architecture: twoRooms({ xMin: -5, xMax: 4.5, zHalf: 2.5, wallT: 0.2, doorW: 0.8, doorH: 1.8, ceilA: 2.5, ceilB: 2.1, doorLabel: 'le linteau de la cave' }),
    briefing: ['Descends l’armoire à la cave et remets-la debout dans la zone.', 'Couchée sur le dos, elle est trop large pour la porte ; debout, trop haute pour la voûte.'],
    hints: [
      'Pour la porte : couchée sur le côté (largeur à la verticale, profondeur en travers).',
      'Dans la cave, la voûte empêche de la relever depuis le côté : couche-la d’abord sur le dos (rotation X), puis relève-la (rotation Z).',
    ],
    solution: [
      pose([-3, 0.976, 0]),
      pose([-3, 1.2, 0]),
      pose([-3, 1.2, 0], ['z', -90]),
      pose([-1.4, 1.2, 0], ['z', -90]),
      pose([2.2, 1.2, 0], ['z', -90]),
      pose([2.2, 1.05, 0], ['z', -90]),
      pose([2.2, 1.05, 0], ['z', -90], ['x', 90]),
      pose([2.2, 1.05, 0], ['z', -90], ['x', 90], ['z', 90]),
      pose([3.3, 0.976, 0], ['z', -90], ['x', 90], ['z', 90]),
    ],
    keyPoses: [2, 6],
    par: { time: 90, frictions: 3 },
    camera: { position: [-5, 6, 6.4], target: [0, 0.9, 0] },
  };
}

export const MOVING_LEVELS: readonly MovingLevel[] = [level1(), level2(), level3(), level4()].map((l, index) => ({ ...l, index }));

export const movingLevelById = (id: string): MovingLevel => {
  const l = MOVING_LEVELS.find((x) => x.id === id);
  if (!l) throw new Error(`Unknown moving level ${id}`);
  return l;
};
