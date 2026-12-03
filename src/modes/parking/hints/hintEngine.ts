import type { ParkingLevel } from '@/core/types/level';
import type { CarZone } from '../physics/vehicleGeometry';
import { ZONE_LABEL } from '../physics/vehicleGeometry';
import type { FailureReport } from './failureAnalyzer';

export type HintTier = 1 | 2 | 3;

export interface Hint {
  readonly tier: HintTier;
  readonly title: string;
  readonly body: string;
  /** Short general coaching line for this level. */
  readonly coaching: string | null;
  /** Tier ≥ 2: draw key positions of the reference solution. */
  readonly showPivots: boolean;
  /** Tier 3: reference ghost replay available. */
  readonly ghostAvailable: boolean;
}

const isCorner = (z: CarZone) => z.endsWith('corner');
const isFront = (z: CarZone) => z.startsWith('front');
const isRear = (z: CarZone) => z.startsWith('rear');
const isSide = (z: CarZone) => z.endsWith('side');
const sideOf = (z: CarZone): 'left' | 'right' | null => (z.includes('left') ? 'left' : z.includes('right') ? 'right' : null);

function collisionHint(level: ParkingLevel, r: FailureReport): { title: string; body: string } {
  const c = r.contact!;
  const zone = c.zone;
  const part = ZONE_LABEL[zone];
  const what = c.obstacleLabel;
  const turning = Math.abs(r.steerDeg) > 4;
  const turnSide: 'left' | 'right' | null = turning ? (r.steerDeg > 0 ? 'right' : 'left') : null;
  const side = sideOf(zone);
  const reversing = r.direction < 0;

  // Frontal / rear impacts (normal aligned with the car axis) are about stopping distance, not swing.
  const along = c.normal.x * Math.cos(r.pose.heading) + c.normal.y * Math.sin(r.pose.heading);
  if (along > 0.8 && isFront(zone) && !reversing) {
    return { title: 'Arrêt trop tardif', body: `Ton ${part} est venu buter contre ${what}. Freine plus tôt : la voiture avance au pas même sans gaz (boîte automatique).` };
  }
  if (along < -0.8 && isRear(zone) && reversing) {
    return { title: 'Recul trop long', body: `Ton ${part} a buté contre ${what}. Dose le frein en fin de recul : le bip devient continu sous 25 cm.` };
  }

  if (c.obstacleId.startsWith('bound')) {
    return { title: 'Sortie de zone', body: 'Tu as quitté la zone de manœuvre. Garde la place cible dans ton champ et manœuvre plus court.' };
  }

  // Parallel-parking specific patterns
  if (level.kind === 'parallel' && reversing) {
    if ((c.obstacleKind === 'curb' || c.obstacleKind === 'bollard') && isRear(zone)) {
      return {
        title: 'Roue arrière sur le trottoir',
        body: `Ton ${part} a touché ${what} : tu as contre-braqué trop tard. Dès que ta voiture fait ~45° avec le trottoir, braque à fond dans l’autre sens.`,
      };
    }
    if (c.obstacleId.startsWith('behind') && isRear(zone)) {
      return {
        title: 'Recul trop long',
        body: `Ton ${part} a touché ${what}. Commence ton contre-braquage plus tôt, et finis la manœuvre en marche avant si la place manque.`,
      };
    }
    if (c.obstacleId.startsWith('ahead') && (side === 'right' || zone === 'front-right-corner')) {
      return {
        title: 'Braquage trop précoce',
        body: `Ton ${part} a accroché ${what}. Recule encore ~1 m tout droit avant de braquer : ton pare-chocs arrière doit dépasser le sien.`,
      };
    }
    if (isFront(zone) && turning) {
      return {
        title: 'Déport de l’avant',
        body: `En reculant braqué, l’avant balaie vers la rue : ton ${part} a touché ${what}. Contre-braque plus tard, ou démarre la manœuvre plus près du trottoir.`,
      };
    }
  }

  if (isCorner(zone) && turning) {
    const outerFront = isFront(zone) && side !== turnSide;
    const innerRear = isRear(zone) && side === turnSide;
    if (!reversing && outerFront) {
      return {
        title: 'Déport du pare-chocs avant',
        body: `En braquant, l’avant décrit un arc plus large que les roues : ton ${part} a heurté ${what}. Braque moins fort, ou décale-toi davantage avant de tourner.`,
      };
    }
    if (!reversing && isFront(zone)) {
      return {
        title: 'Virage coupé trop tôt',
        body: `Ton ${part} a heurté ${what} : tu as braqué trop tôt. Avance encore ~50 cm avant de tourner le volant — attends que ton rétroviseur dépasse l’obstacle.`,
      };
    }
    if (reversing && innerRear) {
      return {
        title: 'Braquage trop précoce en marche arrière',
        body: `Ton ${part} coupe l’intérieur du virage et accroche ${what}. Avance un peu plus loin avant de reculer braqué : ton arrière doit dépasser l’entrée de la place.`,
      };
    }
    if (reversing && isRear(zone)) {
      return {
        title: 'Angle insuffisant',
        body: `Ton ${part} a touché ${what} : tu n’as pas assez tourné. Braque plus franchement, ou fais une reprise en marche avant pour redresser.`,
      };
    }
    if (reversing && isFront(zone)) {
      return {
        title: 'L’avant balaie l’extérieur',
        body: `En marche arrière braquée, c’est l’avant qui pivote vers l’extérieur : ton ${part} a touché ${what}. Garde plus d’espace de ce côté avant de reculer.`,
      };
    }
  }

  if (isSide(zone)) {
    return turning
      ? {
          title: 'Coupe du virage',
          body: `La roue arrière intérieure suit un rayon plus serré que l’avant : ton ${part} a frotté ${what}. Élargis ton virage ou retarde le braquage.`,
        }
      : {
          title: 'Écart latéral',
          body: `Ton ${part} frotte ${what}. Centre la voiture avant d’entrer : vise un écart égal des deux côtés.`,
        };
  }

  if (zone === 'front-bumper') {
    return { title: 'Arrêt trop tardif', body: `Pare-chocs avant contre ${what}. Ralentis en fin de manœuvre et surveille la jauge de distance.` };
  }
  if (zone === 'rear-bumper') {
    return {
      title: 'Recul trop long',
      body: `Pare-chocs arrière contre ${what}. En marche arrière, dose le frein : le bip de proximité devient continu sous 25 cm.`,
    };
  }
  return { title: 'Contact', body: `Ton ${part} a touché ${what}.` };
}

export function hintFor(level: ParkingLevel, report: FailureReport, failCount: number): Hint {
  const tier: HintTier = failCount >= 3 ? 3 : failCount === 2 ? 2 : 1;
  let core: { title: string; body: string };
  switch (report.cause) {
    case 'collision':
      core = collisionHint(level, report);
      break;
    case 'timeout':
      core = {
        title: 'Temps écoulé',
        body: `Limite de ${level.constraints.timeLimit ?? 0} s dépassée. Tourne le volant pendant que la voiture roule au pas plutôt qu’à l’arrêt, et prépare ta position de départ avant de bouger.`,
      };
      break;
    case 'maneuvers':
      core = {
        title: 'Trop de reprises',
        body: `${report.maneuvers} changements de sens pour ${level.constraints.maxManeuvers ?? 0} autorisés. L’erreur est en amont : ta position de départ. Observe les points de pivot.`,
      };
      break;
  }
  const coaching = level.briefing[(failCount - 1) % level.briefing.length] ?? null;
  return {
    tier,
    title: core.title,
    body: core.body,
    coaching,
    showPivots: tier >= 2,
    ghostAvailable: tier >= 3,
  };
}
