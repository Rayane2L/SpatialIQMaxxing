import type { Marking, Obstacle, ParkingLevel, ParkingSpot, SolutionStep } from '@/core/types/level';
import { obb } from '@/core/math/obb';
import { rad } from '@/core/math/vec2';
import { area, bollard, box, curb, line, parkedCar, perpendicularRow, pillar, resetTints, wall } from './builders';
import solutionsJson from './solutions.generated.json';

const SOLUTIONS = solutionsJson as Record<string, SolutionStep[]>;

type Draft = Omit<ParkingLevel, 'index' | 'solution' | 'stars'>;

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;

/* ───────────────────────── 1 · Supermarché, mardi matin ───────────────────────── */
function supermarketEmpty(): Draft {
  resetTints(0);
  const row = perpendicularRow({ x0: 3.5, yFront: 6.2, width: 2.7, depth: 5, count: 9, side: 'north', headingTolDeg: 6 });
  const target = 4;
  const obstacles: Obstacle[] = [
    curb('planter', 0, 0, 30, 1, 'le bac à fleurs', 0.4),
    curb('sidewalk-s', 0, 15, 30, 16, 'le trottoir'),
  ];
  for (const i of [0, 1, 7]) {
    const c = row.center(i);
    obstacles.push(parkedCar(`npc-${i}`, c.x, c.y + (i % 2 ? 0.1 : -0.05), i === 1 ? DOWN : UP, 'car'));
  }
  return {
    id: 'supermarche-vide',
    title: 'Supermarché, mardi matin',
    situation: 'Parking presque vide. Place large, aucune pression : apprends à sentir le rayon de braquage.',
    kind: 'perpendicular-forward',
    difficulty: 1,
    vehicle: 'sedan',
    world: { width: 30, height: 16 },
    start: { x: 4, y: 10.2, heading: 0 },
    spot: row.spots[target]!,
    obstacles,
    markings: row.markings,
    areas: [area(0, 0, 30, 16, 'asphalt'), area(0, 15, 30, 16, 'sidewalk')],
    constraints: {},
    briefing: [
      'Entre en marche avant dans la place surlignée.',
      'Avance jusqu’à ce que ton rétroviseur dépasse la ligne de la place précédente, puis braque à fond.',
    ],
  };
}

/* ───────────────────────── 2 · Supermarché, samedi 17h ───────────────────────── */
function supermarketBusy(): Draft {
  resetTints(3);
  const row = perpendicularRow({ x0: 3, yFront: 6.2, width: 2.5, depth: 5, count: 10, side: 'north', headingTolDeg: 5 });
  const south = perpendicularRow({ x0: 3, yFront: 13.5, width: 2.5, depth: 5, count: 10, side: 'south' });
  const target = 5;
  const obstacles: Obstacle[] = [curb('planter', 0, 0, 30, 1, 'le bac à fleurs', 0.4)];
  row.spots.forEach((_, i) => {
    if (i === target || i === 8) return;
    const c = row.center(i);
    const kind = i === target - 1 || i === target + 1 ? 'suv' : i % 3 === 0 ? 'van' : 'car';
    const where = i === target - 1 ? 'à gauche' : i === target + 1 ? 'à droite' : '';
    obstacles.push(parkedCar(`n-${i}`, c.x + (i === target + 1 ? 0.06 : i === target - 1 ? -0.06 : 0), c.y - 0.1, i % 2 ? UP : DOWN, kind, where));
  });
  south.spots.forEach((_, i) => {
    if (i === 2 || i === 6) return;
    const c = south.center(i);
    obstacles.push(parkedCar(`s-${i}`, c.x, c.y - 0.2, i % 2 ? DOWN : UP, i % 4 === 1 ? 'suv' : 'car', 'en face'));
  });
  obstacles.push(box('trolley', 'trolley', obb(26.6, 11.9, 0.45, 0.3, 0.3), 1.0, 'le caddie abandonné'));
  return {
    id: 'supermarche-samedi',
    title: 'Supermarché, samedi 17h',
    situation: 'Tout est plein. Une place entre deux SUV, et l’allée est plus étroite qu’elle n’y paraît.',
    kind: 'perpendicular-forward',
    difficulty: 1,
    vehicle: 'sedan',
    world: { width: 30, height: 18 },
    start: { x: 3.5, y: 11.3, heading: 0 },
    spot: row.spots[target]!,
    obstacles,
    markings: [...row.markings, ...south.markings],
    areas: [area(0, 0, 30, 18, 'asphalt')],
    constraints: {},
    briefing: [
      'Place de 2,50 m : il te reste ~35 cm de chaque côté.',
      'Écarte-toi vers le côté opposé de l’allée avant de braquer : plus d’angle d’attaque, moins de coupe.',
    ],
  };
}

/* ───────────────────────── 3 · Bataille en marche arrière ───────────────────────── */
function reversePerpendicular(): Draft {
  resetTints(5);
  const row = perpendicularRow({ x0: 3, yFront: 6.2, width: 2.5, depth: 5, count: 10, side: 'north', reverse: true, headingTolDeg: 4 });
  const south = perpendicularRow({ x0: 3, yFront: 12.6, width: 2.5, depth: 5, count: 10, side: 'south' });
  const target = 4;
  const obstacles: Obstacle[] = [wall('wall-n', 0, 0, 30, 1, 'le mur du fond')];
  row.spots.forEach((_, i) => {
    if (i === target || i === 7) return;
    const c = row.center(i);
    const where = i === target - 1 ? 'à gauche' : i === target + 1 ? 'à droite' : '';
    obstacles.push(parkedCar(`n-${i}`, c.x, c.y + 0.15, i % 2 ? DOWN : UP, i === target + 1 ? 'suv' : 'car', where));
  });
  south.spots.forEach((_, i) => {
    if (i === 4 || i === 5) return;
    const c = south.center(i);
    obstacles.push(parkedCar(`s-${i}`, c.x, c.y - 0.1, i % 2 ? UP : DOWN, 'car', 'en face'));
  });
  obstacles.push(pillar('pillar-s', 15.5, 12.95, 0.6, 'le poteau en béton en face'));
  return {
    id: 'bataille-arriere',
    title: 'Résidence, retour du travail',
    situation: 'Garage collectif : tout le monde se gare en marche arrière pour repartir vite. Un poteau béton t’attend en face.',
    kind: 'perpendicular-reverse',
    difficulty: 2,
    vehicle: 'sedan',
    world: { width: 30, height: 18 },
    start: { x: 3.5, y: 9.3, heading: 0 },
    spot: row.spots[target]!,
    obstacles,
    markings: [...row.markings, ...south.markings],
    areas: [area(0, 0, 30, 18, 'concrete')],
    constraints: {},
    briefing: [
      'Dépasse la place, puis recule en braquant à fond du côté de la place.',
      'En reculant, ton avant balaie vers l’extérieur : surveille le poteau en face.',
    ],
  };
}

/* ───────────────────────── 4 · Rue résidentielle — créneau ───────────────────────── */
function parallelStreet(opts: {
  id: string;
  title: string;
  situation: string;
  difficulty: Draft['difficulty'];
  vehicle: 'sedan' | 'city';
  carLength: number;
  margin: number;
  laneY: number;
  laneW: number;
  roadTop: number;
  worldW: number;
  worldH: number;
  spotX: number;
  npc: 'car' | 'city';
  aheadKind: 'car' | 'suv' | 'van' | 'city';
  curbLabel: string;
  curbHeight: number;
  north: 'parked' | 'facade';
  bollards?: boolean;
  timeLimit?: number;
  maxManeuvers?: number;
  briefing: string[];
  startY: number;
  tints: number;
}): Draft {
  resetTints(opts.tints);
  const L = opts.carLength + opts.margin;
  const x0 = opts.spotX;
  const x1 = x0 + L;
  const cy = opts.laneY + opts.laneW / 2;
  const gap = 0.08;
  const npcLen = opts.npc === 'city' ? 3.7 : 4.4;
  const aheadLen = opts.aheadKind === 'suv' ? 4.75 : opts.aheadKind === 'van' ? 5.3 : opts.aheadKind === 'city' ? 3.7 : 4.4;
  const sidewalkTop = opts.laneY + opts.laneW;
  const obstacles: Obstacle[] = [
    curb('sidewalk', 0, sidewalkTop, opts.worldW, opts.worldH, opts.curbLabel, opts.curbHeight),
    parkedCar('behind', x0 - gap - npcLen / 2, cy, 0, opts.npc, 'garée derrière'),
    parkedCar('ahead', x1 + gap + aheadLen / 2, cy, 0, opts.aheadKind, 'garé devant'),
    parkedCar('behind-2', x0 - gap - npcLen * 1.5 - 0.9, cy + 0.05, 0, opts.npc),
    parkedCar('ahead-2', x1 + gap + aheadLen + 1.1 + npcLen / 2, cy - 0.04, 0, opts.npc),
  ];
  const markings: Marking[] = [
    line(0, opts.laneY, opts.worldW, opts.laneY, { dashed: true, dim: true, width: 0.1 }),
  ];
  if (opts.north === 'parked') {
    for (let x = 3, k = 0; x < opts.worldW - 4; x += 5.4, k++) {
      if (k % 3 === 2) continue;
      obstacles.push(parkedCar(`opp-${k}`, x + 2.2, opts.roadTop - 1.05, Math.PI, opts.npc, 'en face'));
    }
    markings.push(line(0, (opts.roadTop + opts.laneY) / 2, opts.worldW, (opts.roadTop + opts.laneY) / 2, { dashed: true, width: 0.12 }));
  } else {
    obstacles.push(wall('facade', 0, 0, opts.worldW, opts.roadTop, 'la façade'));
  }
  if (opts.bollards) {
    for (let x = 1.2; x < opts.worldW; x += 1.8) obstacles.push(bollard(`b-${x.toFixed(1)}`, x, sidewalkTop + 0.35));
  }
  const spot: ParkingSpot = {
    obb: obb((x0 + x1) / 2, cy, L / 2, opts.laneW / 2, 0),
    heading: 0,
    headingTolerance: rad(4),
    bidirectional: false,
  };
  return {
    id: opts.id,
    title: opts.title,
    situation: opts.situation,
    kind: 'parallel',
    difficulty: opts.difficulty,
    vehicle: opts.vehicle,
    world: { width: opts.worldW, height: opts.worldH },
    start: { x: 3, y: opts.startY, heading: 0 },
    spot,
    obstacles,
    markings,
    areas: [area(0, 0, opts.worldW, opts.worldH, 'asphalt'), area(0, sidewalkTop, opts.worldW, opts.worldH, 'sidewalk')],
    constraints: { timeLimit: opts.timeLimit, maxManeuvers: opts.maxManeuvers },
    briefing: opts.briefing,
  };
}

/* ───────────────────────── 6 · Épi à 45° ───────────────────────── */
function angled(): Draft {
  resetTints(2);
  const axis = -Math.PI / 4;
  const W = 2.5;
  const D = 5;
  const yAisle = 7;
  const step = W / Math.sin(Math.PI / 4);
  const ca = Math.cos(axis);
  const sa = Math.sin(axis);
  const px = -sa; // perpendicular (to the right of axis)
  const py = ca;
  const spots: ParkingSpot[] = [];
  const markings: Marking[] = [];
  const count = 8;
  const target = 4;
  const obstacles: Obstacle[] = [curb('hedge', 0, 0, 34, 1.2, 'la haie', 0.9), curb('sidewalk-s', 0, 11.6, 34, 14, 'le trottoir')];
  for (let i = 0; i < count; i++) {
    // lowest corner (rear-right of the rectangle) sits on the aisle line
    const cx = 3 + step * i;
    const cy = yAisle - (D / 2) * Math.abs(sa) - (W / 2) * Math.abs(py);
    spots.push({ obb: obb(cx, cy, D / 2, W / 2, axis), heading: axis, headingTolerance: rad(5), bidirectional: false });
    // separator lines = long sides, extended down to the aisle line
    for (const s of [-1, 1]) {
      const bx = cx + ca * (D / 2) + s * px * (W / 2);
      const by = cy + sa * (D / 2) + s * py * (W / 2);
      const t = (yAisle - by) / -sa; // walk backwards along the axis to the aisle
      markings.push(line(bx, by, bx - ca * t, by - sa * t));
    }
    if (i !== target && i !== 1) {
      obstacles.push(parkedCar(`a-${i}`, cx - ca * 0.1, cy - sa * 0.1, axis + (i % 3 === 0 ? 0.03 : -0.02), i === target + 1 ? 'suv' : 'car', i === target - 1 ? 'à gauche' : i === target + 1 ? 'à droite' : ''));
    }
  }
  markings.push(line(0, yAisle + 0.02, 34, yAisle + 0.02, { dim: true, width: 0.08 }));
  return {
    id: 'epi-45',
    title: 'Gare TER, parking en épi',
    situation: 'Places à 45° le long d’une allée à sens unique : impossible de repartir en arrière si tu rates ton entrée.',
    kind: 'angled',
    difficulty: 2,
    vehicle: 'sedan',
    world: { width: 34, height: 14 },
    start: { x: 2.5, y: 9.7, heading: 0 },
    spot: spots[target]!,
    obstacles,
    markings,
    areas: [area(0, 0, 34, 14, 'asphalt'), area(0, 11.6, 34, 14, 'sidewalk')],
    constraints: { maxManeuvers: 4 },
    arrows: [
      { at: { x: 6, y: 10.4 }, heading: 0 },
      { at: { x: 18, y: 10.4 }, heading: 0 },
      { at: { x: 30, y: 10.4 }, heading: 0 },
    ],
    briefing: [
      'Sens unique vers la droite : l’entrée ne se fait que dans un sens.',
      'L’angle est de 45° seulement : braque moins fort et plus tard qu’en bataille.',
    ],
  };
}

/* ───────────────────────── 7 · Parking souterrain ───────────────────────── */
function underground(): Draft {
  resetTints(7);
  const row = perpendicularRow({ x0: 3, yFront: 6.0, width: 2.6, depth: 5, count: 11, side: 'north', reverse: true, headingTolDeg: 4 });
  const south = perpendicularRow({ x0: 3, yFront: 11.8, width: 2.6, depth: 5, count: 11, side: 'south' });
  const target = 6;
  const obstacles: Obstacle[] = [wall('wall-n', 0, 0, 34, 0.9, 'le mur du fond'), wall('wall-s', 0, 17.1, 34, 18, 'le mur')];
  for (const k of [3, 6, 9]) {
    const x = 3 + 2.6 * k;
    obstacles.push(pillar(`pn-${k}`, x, 6.0 - 0.3, 0.5, 'le pilier'));
    obstacles.push(pillar(`ps-${k}`, x, 11.8 + 0.3, 0.5, 'le pilier d’en face'));
  }
  row.spots.forEach((_, i) => {
    if (i === target || i === 2) return;
    const c = row.center(i);
    obstacles.push(parkedCar(`n-${i}`, c.x + (i === target + 1 ? -0.1 : 0), c.y + 0.1, i % 2 ? DOWN : UP, i === target + 1 ? 'suv' : i % 4 === 0 ? 'van' : 'car', i === target + 1 ? 'à droite' : ''));
  });
  south.spots.forEach((_, i) => {
    if (i === 9) return;
    const c = south.center(i);
    obstacles.push(parkedCar(`s-${i}`, c.x, c.y - 0.15, i % 2 ? UP : DOWN, i % 5 === 2 ? 'suv' : 'car', 'en face'));
  });
  return {
    id: 'souterrain',
    title: 'Parking souterrain, niveau -3',
    situation: 'Allée de 5,8 m, piliers entre les places, voitures des deux côtés. La place est collée à un pilier.',
    kind: 'perpendicular-reverse',
    difficulty: 3,
    vehicle: 'sedan',
    world: { width: 34, height: 18 },
    start: { x: 3, y: 8.9, heading: 0 },
    spot: row.spots[target]!,
    obstacles,
    markings: [...row.markings, ...south.markings],
    areas: [area(0, 0, 34, 18, 'concrete')],
    constraints: { maxManeuvers: 6 },
    briefing: [
      'Le pilier à gauche de la place mord sur l’entrée : ta roue arrière intérieure passe à quelques centimètres.',
      'Une reprise en marche avant est autorisée si l’angle est mauvais — mieux vaut corriger que toucher.',
    ],
  };
}

/* ───────────────────────── 8 · Garage de maison ───────────────────────── */
function garage(): Draft {
  resetTints(1);
  const obstacles: Obstacle[] = [
    wall('house-l', 0, 0, 5.2, 7.3, 'la façade'),
    wall('house-r', 8.8, 0, 14, 7.3, 'la façade'),
    wall('g-back', 5.2, 0.7, 8.8, 1.0, 'le mur du garage'),
    wall('g-left', 5.2, 1.0, 5.5, 7.3, 'le mur gauche du garage'),
    wall('g-right', 8.5, 1.0, 8.8, 7.3, 'le mur droit du garage'),
    wall('jamb-l', 5.5, 7.0, 5.8, 7.3, 'le montant gauche de la porte'),
    wall('jamb-r', 8.2, 7.0, 8.5, 7.3, 'le montant droit de la porte'),
    box('bench', 'bench', obb(7.0, 1.3, 1.5, 0.3, 0), 0.95, 'l’établi'),
    box('bike', 'bike', obb(5.78, 3.1, 0.9, 0.28, Math.PI / 2), 1.1, 'le vélo'),
    curb('lawn-l', 0, 9.6, 4.2, 22, 'la pelouse', 0.08),
    curb('lawn-r', 10.6, 9.6, 14, 22, 'la pelouse', 0.08),
    box('bin', 'cone', obb(9.6, 8.1, 0.35, 0.35, 0), 1.1, 'la poubelle'),
  ];
  const spot: ParkingSpot = {
    obb: obb(7.25, 4.32, 2.62, 1.18, UP),
    heading: UP,
    headingTolerance: rad(3),
    bidirectional: false,
  };
  return {
    id: 'garage',
    title: 'Garage de la maison',
    situation: 'Porte de 2,40 m pour une voiture de 1,80 m, un vélo contre le mur et l’établi au fond. Tu arrives de biais.',
    kind: 'garage',
    difficulty: 3,
    vehicle: 'sedan',
    world: { width: 14, height: 22 },
    start: { x: 8.4, y: 19.2, heading: UP + rad(8) },
    spot,
    obstacles,
    markings: [line(5.8, 7.15, 8.2, 7.15, { dim: true, width: 0.05 })],
    areas: [area(0, 0, 14, 22, 'asphalt'), area(5.5, 1, 8.5, 7.3, 'garage-floor'), area(0, 9.6, 4.2, 22, 'grass'), area(10.6, 9.6, 14, 22, 'grass')],
    constraints: { maxManeuvers: 4 },
    briefing: [
      'Aligne-toi dans l’axe de la porte bien avant d’y arriver : une fois sous le linteau, tu ne peux plus corriger.',
      'Le vélo réduit la largeur utile au fond : décale-toi légèrement à droite.',
    ],
  };
}

/* ───────────────────────── 10 · Livraison en impasse ───────────────────────── */
function delivery(): Draft {
  resetTints(4);
  const obstacles: Obstacle[] = [
    wall('bld-w', 0, 0, 24, 6.5, 'la façade'),
    wall('bld-e', 26.9, 0, 34, 6.5, 'la façade'),
    wall('dead-end', 33.4, 6.5, 34, 13.3, 'le mur de l’impasse'),
    curb('sidewalk', 0, 13.3, 34, 15, 'le trottoir'),
    parkedCar('parked-s', 21.5, 12.35, 0, 'car', 'garée en face'),
    box('cones', 'cone', obb(31.6, 7.2, 0.25, 0.25, 0), 0.7, 'le cône de chantier'),
  ];
  const spot: ParkingSpot = {
    obb: obb(25.45, 3.33, 3.12, 1.4, UP),
    heading: DOWN,
    headingTolerance: rad(4),
    bidirectional: false,
  };
  return {
    id: 'livraison',
    title: 'Livraison en impasse',
    situation: 'Tu conduis un utilitaire de 5,40 m. Le quai de livraison est au fond d’une impasse : il faut y entrer en marche arrière pour repartir en avant.',
    kind: 'turnaround',
    difficulty: 5,
    vehicle: 'van',
    world: { width: 34, height: 15 },
    start: { x: 3, y: 10.2, heading: 0 },
    spot,
    obstacles,
    markings: [line(24, 6.5, 26.9, 6.5, { dashed: true, dim: true })],
    areas: [area(0, 0, 34, 15, 'asphalt'), area(24, 0, 26.9, 6.5, 'concrete'), area(0, 13.3, 34, 15, 'sidewalk')],
    constraints: { maxManeuvers: 8 },
    briefing: [
      'Le porte-à-faux arrière d’un utilitaire fait 1 m : ton arrière déborde bien avant tes roues.',
      'Prépare l’entrée : avance en te décalant vers le trottoir d’en face pour gagner de l’angle.',
    ],
  };
}

const DRAFTS: Draft[] = [
  supermarketEmpty(),
  supermarketBusy(),
  reversePerpendicular(),
  parallelStreet({
    id: 'creneau-residentiel',
    title: 'Rue résidentielle, créneau',
    situation: 'Une place de 5,90 m entre deux voitures, rue calme. Le créneau de base, à maîtriser par cœur.',
    difficulty: 2,
    vehicle: 'sedan',
    carLength: 4.3,
    margin: 1.6,
    laneY: 8.0,
    laneW: 2.2,
    roadTop: 2.3,
    worldW: 36,
    worldH: 14,
    spotX: 15,
    npc: 'car',
    aheadKind: 'car',
    curbLabel: 'le trottoir',
    curbHeight: 0.15,
    north: 'parked',
    startY: 6.5,
    tints: 6,
    briefing: [
      'Arrête-toi à côté de la voiture de devant, ~80 cm d’écart, pare-chocs arrière alignés.',
      'Recule braqué à fond vers le trottoir jusqu’à ~45°, puis contre-braque à fond.',
    ],
  }),
  angled(),
  parallelStreet({
    id: 'creneau-centre-ville',
    title: 'Centre-ville, heure de pointe',
    situation: 'Créneau de 5,30 m, bordure haute, et une voiture qui attend derrière toi : 75 secondes maximum.',
    difficulty: 3,
    vehicle: 'sedan',
    carLength: 4.3,
    margin: 1.0,
    laneY: 7.4,
    laneW: 2.1,
    roadTop: 2.0,
    worldW: 36,
    worldH: 13,
    spotX: 16,
    npc: 'car',
    aheadKind: 'suv',
    curbLabel: 'la bordure haute',
    curbHeight: 0.22,
    north: 'parked',
    startY: 5.9,
    timeLimit: 75,
    maxManeuvers: 6,
    tints: 8,
    briefing: [
      'Place de 1 m plus longue que ta voiture : une seule reprise maximum.',
      'Commence à contre-braquer dès que ton avant a dépassé l’arrière du SUV.',
    ],
  }),
  underground(),
  garage(),
  parallelStreet({
    id: 'vieille-ville',
    title: 'Vieille ville, ruelle pavée',
    situation: 'Citadine, ruelle de 3,80 m bordée par une façade, plots sur le trottoir, place de 4,55 m.',
    difficulty: 4,
    vehicle: 'city',
    carLength: 3.65,
    margin: 0.9,
    laneY: 7.2,
    laneW: 1.9,
    roadTop: 3.4,
    worldW: 30,
    worldH: 12,
    spotX: 14,
    npc: 'city',
    aheadKind: 'city',
    curbLabel: 'le trottoir',
    curbHeight: 0.15,
    north: 'facade',
    bollards: true,
    startY: 5.9,
    maxManeuvers: 8,
    tints: 9,
    briefing: [
      'La façade limite le débattement de ton avant : plusieurs reprises seront nécessaires.',
      'Petits mouvements, volant tourné à l’arrêt si besoin : la précision prime sur la vitesse.',
    ],
  }),
  delivery(),
];

function withStars(d: Draft, index: number): ParkingLevel {
  const solution = SOLUTIONS[d.id] ?? [];
  const dist = solution.reduce((s, st) => s + st.distance, 0);
  let gearChanges = 0;
  for (let i = 1; i < solution.length; i++) if (solution[i]!.gear !== solution[i - 1]!.gear) gearChanges++;
  const base = dist / 0.9 + solution.length * 2.5 + 6;
  return {
    ...d,
    index,
    solution,
    stars: {
      three: { time: Math.ceil(base * 1.4), maneuvers: gearChanges + 1 },
      two: { time: Math.ceil(base * 2.4), maneuvers: gearChanges + 3 },
    },
  };
}

export const CAMPAIGN: readonly ParkingLevel[] = DRAFTS.map(withStars);

export const levelById = (id: string): ParkingLevel => {
  const l = CAMPAIGN.find((x) => x.id === id);
  if (!l) throw new Error(`Unknown level ${id}`);
  return l;
};
