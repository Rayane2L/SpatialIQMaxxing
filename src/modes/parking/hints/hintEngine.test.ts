import { describe, expect, it } from 'vitest';
import { levelById } from '../levels/campaign';
import { hintFor } from './hintEngine';
import type { FailureReport } from './failureAnalyzer';

const base = (over: Partial<FailureReport>): FailureReport => ({
  cause: 'collision',
  contact: null,
  direction: 1,
  gear: 'D',
  steerDeg: 0,
  wheelDeg: 0,
  pose: { x: 0, y: 0, heading: 0 },
  timeSec: 10,
  maneuvers: 0,
  placement: { contained: false, overlap: 0, headingError: 0, lateral: 0, longitudinal: 0, aligned: false, ok: false },
  ...over,
});

const contact = (zone: NonNullable<FailureReport['contact']>['zone'], id = 'n-4', kind: 'car' | 'curb' = 'car') => ({
  obstacleId: id,
  obstacleKind: kind,
  obstacleLabel: 'le SUV à gauche',
  point: { x: 0, y: 0 },
  normal: { x: 0, y: 1 },
  depth: 0.01,
  zone,
});

describe('hint engine', () => {
  const lvl = levelById('supermarche-samedi');

  it('diagnoses front swing when the outer front corner hits while turning forward', () => {
    const h = hintFor(lvl, base({ steerDeg: -30, wheelDeg: -500, contact: contact('front-right-corner') }), 1);
    expect(h.title).toMatch(/Déport/);
    expect(h.tier).toBe(1);
  });

  it('diagnoses an early turn-in when the inner front corner hits', () => {
    const h = hintFor(lvl, base({ steerDeg: -30, contact: contact('front-left-corner') }), 1);
    expect(h.title).toMatch(/trop tôt/);
  });

  it('parallel: rear on the curb → counter-steer earlier', () => {
    const par = levelById('creneau-residentiel');
    const h = hintFor(par, base({ direction: -1, gear: 'R', steerDeg: 30, contact: contact('rear-right-corner', 'sidewalk', 'curb') }), 1);
    expect(h.title).toMatch(/trottoir/);
  });

  it('escalates tiers with repeated failures', () => {
    const r = base({ contact: contact('front-bumper') });
    expect(hintFor(lvl, r, 1).showPivots).toBe(false);
    expect(hintFor(lvl, r, 2).showPivots).toBe(true);
    expect(hintFor(lvl, r, 2).ghostAvailable).toBe(false);
    expect(hintFor(lvl, r, 3).ghostAvailable).toBe(true);
  });
});

describe('hint engine — frontal impacts', () => {
  it('a corner hitting straight ahead is a stopping-distance problem, not front swing', () => {
    const lvl = levelById('supermarche-vide');
    const h = hintFor(lvl, base({ steerDeg: -28, contact: { ...contact('front-right-corner', 'planter', 'curb'), normal: { x: 1, y: 0 } } }), 1);
    expect(h.title).toMatch(/Arrêt trop tardif/);
  });
});
