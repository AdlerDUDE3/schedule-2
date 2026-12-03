import { describe, expect, it } from 'vitest';
import { thirdPersonRig } from '../../src/player/camera';

type V = [number, number, number];
const head: V = [0, 1.6, 0];
const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const open = (_f: V, _d: V, max: number) => max;

describe('thirdPersonRig', () => {
  it('sits well behind the shoulder in open space and shows the body', () => {
    const r = thirdPersonRig(head, 0, 0, open);
    expect(r.showBody).toBe(true);
    expect(dist(r.pos, head)).toBeGreaterThan(2.5);
    expect(r.pos[2]).toBeGreaterThan(2.5); // yaw 0 looks toward -Z, so the camera is at +Z
  });

  it('falls back to the eyes and hides the body when a wall is right behind', () => {
    // anything cast backwards (+Z) hits a wall 0.6 m away
    const wallBehind = (_f: V, d: V, max: number) => (d[2] > 0.5 ? 0.6 : max);
    const r = thirdPersonRig(head, 0, 0, wallBehind);
    expect(r.showBody).toBe(false);
    expect(dist(r.pos, head)).toBeLessThan(1e-6);
  });

  it('does not push the shoulder offset through a wall on the right', () => {
    // casting to the right (+X at yaw 0) hits a wall 0.2 m away
    const wallRight = (_f: V, d: V, max: number) => (d[0] > 0.5 ? 0.2 : max);
    const r = thirdPersonRig(head, 0, 0, wallRight);
    expect(r.pos[0]).toBeLessThan(0.2);
  });
});
