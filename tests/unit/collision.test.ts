import { describe, expect, test } from 'vitest';
import { CollisionWorld } from '../../src/physics/collision';

const R = 0.35;
const H = 1.8;

function wallWorld(): CollisionWorld {
  const w = new CollisionWorld();
  w.addBox({ min: [2, 0, -10], max: [2.1, 3, 10] });
  return w;
}

describe('CollisionWorld', () => {
  test('walking into a wall stops in front of it', () => {
    const r = wallWorld().moveAndCollide([0, 0, 0], [5, 0, 0], R, H);
    expect(r.pos[0]).toBeLessThanOrEqual(2 - R + 1e-6);
    expect(r.pos[0]).toBeGreaterThan(1.5);
  });

  test('a diagonal move slides along the wall', () => {
    const r = wallWorld().moveAndCollide([1.6, 0, 0], [1, 0, 1], R, H);
    expect(r.pos[0]).toBeLessThanOrEqual(2 - R + 1e-6);
    expect(r.pos[2]).toBeCloseTo(1, 5);
  });

  test('a huge move never tunnels through a thin wall', () => {
    const r = wallWorld().moveAndCollide([0, 0, 0], [50, 0, 0], R, H);
    expect(r.pos[0]).toBeLessThan(2);
  });

  test('low boxes are stepped onto, tall ones block', () => {
    const w = new CollisionWorld();
    w.addBox({ min: [1, 0, -1], max: [3, 0.3, 1] });
    w.addBox({ min: [1, 0, 4], max: [3, 0.6, 6] });
    const step = w.moveAndCollide([0, 0, 0], [2, 0, 0], R, H);
    expect(step.pos[1]).toBeCloseTo(0.3, 5);
    expect(step.pos[0]).toBeCloseTo(2, 5);
    const block = w.moveAndCollide([0, 0, 5], [2, 0, 0], R, H);
    expect(block.pos[0]).toBeLessThanOrEqual(1 - R + 1e-6);
    expect(block.pos[1]).toBe(0);
  });

  test('falling lands on the ground', () => {
    const w = new CollisionWorld();
    const r = w.moveAndCollide([0, 3, 0], [0, -5, 0], R, H);
    expect(r.pos[1]).toBe(0);
    expect(r.grounded).toBe(true);
  });

  test('falling lands on top of a box', () => {
    const w = new CollisionWorld();
    w.addBox({ min: [-1, 0, -1], max: [1, 1, 1] });
    const r = w.moveAndCollide([0, 3, 0], [0, -5, 0], R, H);
    expect(r.pos[1]).toBeCloseTo(1, 5);
    expect(r.grounded).toBe(true);
  });

  test('raycast returns distance to the first box', () => {
    const d = wallWorld().raycast([0, 1, 0], [1, 0, 0], 10);
    expect(d).toBeCloseTo(2, 5);
    expect(wallWorld().raycast([0, 1, 0], [-1, 0, 0], 10)).toBe(10);
  });
});
