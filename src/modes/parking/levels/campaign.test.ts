import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from './campaign';
import { buildScene, findContact } from '../physics/world';
import { runScript } from '../physics/trajectory';
import { evaluatePlacement } from '../physics/scoring';
import { vehicleById } from '../physics/vehiclePresets';

describe('campaign', () => {
  it('has 10 levels with non-decreasing difficulty', () => {
    expect(CAMPAIGN).toHaveLength(10);
    for (let i = 1; i < CAMPAIGN.length; i++) expect(CAMPAIGN[i]!.difficulty).toBeGreaterThanOrEqual(CAMPAIGN[i - 1]!.difficulty);
  });

  for (const level of CAMPAIGN) {
    describe(level.id, () => {
      const spec = vehicleById(level.vehicle);
      const scene = buildScene(level);
      it('start pose is collision-free', () => {
        expect(findContact(spec, level.start, scene)).toBeNull();
      });
      it('reference solution parks without contact', () => {
        expect(level.solution.length).toBeGreaterThan(0);
        const run = runScript(spec, level.start, level.solution, scene);
        expect(run.contact).toBeNull();
        expect(evaluatePlacement(spec, level.spot, run.final).ok).toBe(true);
      });
    });
  }
});
