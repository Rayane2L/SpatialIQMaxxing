import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CollisionWorld, initRapier } from '../physics/collisionWorld';
import { interpolate, toLive } from '../physics/pose';
import { MOVING_LEVELS } from './levels';
import { bookcase } from './furnitureCatalog';

beforeAll(async () => {
  await initRapier();
});

describe('collision world', () => {
  it('sweep stops a box at a wall within a millimetre', async () => {
    const world = await CollisionWorld.create(bookcase(), [
      { id: 'w', kind: 'wall', label: 'mur', center: [2, 1, 0], size: [0.2, 2, 4] },
    ]);
    const from = toLive({ position: [0, 1, 0], quaternion: [0, 0, 0, 1] });
    const to = toLive({ position: [3, 1, 0], quaternion: [0, 0, 0, 1] });
    const r = world.sweep(from, to);
    expect(r.blocked).toBe(true);
    // bookcase half width 0.45, wall face at x = 1.9
    expect(r.pose.position.x + 0.45).toBeGreaterThan(1.897);
    expect(r.pose.position.x + 0.45).toBeLessThanOrEqual(1.9);
    expect(world.overlap(r.pose)).toBeNull();
  });

  it('reports a near contact with its distance', async () => {
    const world = await CollisionWorld.create(bookcase(), [
      { id: 'w', kind: 'wall', label: 'mur', center: [2, 1, 0], size: [0.2, 2, 4] },
    ]);
    const p = toLive({ position: [1.4, 1, 0], quaternion: [0, 0, 0, 1] });
    const c = world.contacts(p, 0.1);
    expect(c.length).toBeGreaterThan(0);
    expect(c[0]!.distance).toBeCloseTo(0.05, 2);
  });
});

for (const level of MOVING_LEVELS) {
  describe(level.id, () => {
    let world: CollisionWorld;
    beforeAll(async () => {
      world = await CollisionWorld.create(level.furniture, level.architecture);
    });

    it('starts collision-free and outside the goal', () => {
      const s = toLive(level.start);
      expect(world.overlap(s)).toBeNull();
      expect(world.inGoal(s, level.goal).ok).toBe(false);
    });

    it('reference solution is collision-free and ends in the goal', () => {
      const poses = level.solution.map(toLive);
      for (let i = 1; i < poses.length; i++) {
        const r = world.sweep(poses[i - 1]!, poses[i]!);
        if (r.blocked) throw new Error(`segment ${i - 1}→${i} blocked by ${r.blocker} at t=${r.t.toFixed(3)}`);
      }
      const end = poses[poses.length - 1]!;
      const g = world.inGoal(end, level.goal);
      expect(g, JSON.stringify(g)).toMatchObject({ ok: true });
    });

    it('cannot be solved by a straight carry (a rotation is required)', () => {
      const s = toLive(level.start);
      const goal = new Vector3(...level.goal.center);
      goal.y = s.position.y;
      const r = world.sweep(s, { position: goal, quaternion: s.quaternion.clone() });
      expect(r.blocked).toBe(true);
    });

    it('interpolation helper is consistent', () => {
      const a = toLive(level.solution[0]!);
      const b = toLive(level.solution[1]!);
      expect(interpolate(a, b, 1).position.distanceTo(b.position)).toBeLessThan(1e-9);
    });
  });
}

describe('session', () => {
  it('counts one friction per blocked episode and squares up orientation', async () => {
    const { MovingSession } = await import('../engine/session');
    const s = await MovingSession.create(MOVING_LEVELS[0]!);
    // push into the partition wall twice in a row → one friction
    s.translate(new Vector3(3, 0, 0));
    s.translate(new Vector3(0.5, 0, 0));
    expect(s.frictions).toBe(1);
    s.rotate('y', (3 * Math.PI) / 180);
    expect(s.squareUp()).toBe(true);
    expect(s.pose.quaternion.angleTo(toLive(MOVING_LEVELS[0]!.start).quaternion)).toBeLessThan(1e-6);
  });
});
