import { describe, expect, test } from 'vitest';
import { areaAt, LAYOUT, buildingFootprint, fenceSegments } from '../../src/world/layout';

describe('layout', () => {
  test('payphone area is found at the payphone', () => {
    expect(areaAt(LAYOUT, -225, -18)).toBe('payphone');
  });
  test('the road by Pump N Go is in the corner strip', () => {
    expect(['corner_strip', 'pumpngo_lot']).toContain(areaAt(LAYOUT, -120, 0));
  });
  test('the RV interior is its own area', () => {
    expect(areaAt(LAYOUT, 1000, 1)).toBe('rv_interior');
  });
  test('every building sits inside the map bounds', () => {
    for (const b of LAYOUT.buildings) {
      const f = buildingFootprint(b);
      expect(f.min[0]).toBeGreaterThanOrEqual(LAYOUT.bounds.min[0]);
      expect(f.min[1]).toBeGreaterThanOrEqual(LAYOUT.bounds.min[1]);
      expect(f.max[0]).toBeLessThanOrEqual(LAYOUT.bounds.max[0]);
      expect(f.max[1]).toBeLessThanOrEqual(LAYOUT.bounds.max[1]);
    }
  });
  test('no two buildings overlap', () => {
    const fs = LAYOUT.buildings.map((b) => ({ id: b.id, f: buildingFootprint(b) }));
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        const a = fs[i]!.f;
        const b = fs[j]!.f;
        const overlap = a.min[0] < b.max[0] && a.max[0] > b.min[0] && a.min[1] < b.max[1] && a.max[1] > b.min[1];
        expect(overlap, `${fs[i]!.id} overlaps ${fs[j]!.id}`).toBe(false);
      }
    }
  });
  test('no building sits on a road', () => {
    for (const b of LAYOUT.buildings) {
      const f = buildingFootprint(b);
      for (const r of LAYOUT.roads) {
        const minX = Math.min(r.from[0], r.to[0]) - r.width / 2;
        const maxX = Math.max(r.from[0], r.to[0]) + r.width / 2;
        const minZ = Math.min(r.from[1], r.to[1]) - r.width / 2;
        const maxZ = Math.max(r.from[1], r.to[1]) + r.width / 2;
        const overlap = f.min[0] < maxX && f.max[0] > minX && f.min[1] < maxZ && f.max[1] > minZ;
        expect(overlap, `${b.id} is on a road`).toBe(false);
      }
    }
  });
  test('walking straight from the payphone to Pump N\' Go passes through a gate in the park fence', () => {
    const [x0, , z0] = LAYOUT.places.payphone!;
    const [x1, , z1] = LAYOUT.places.pumpngoDoor!;
    const f = LAYOUT.parkFence;
    const z = z0 + ((f.x - x0) / (x1 - x0)) * (z1 - z0); // where the straight line crosses the fence
    const solid = fenceSegments(f);
    // shoulder room: a 0.8 m-wide player fits through
    expect(solid.some(([a, b]) => z + 0.4 > a && z - 0.4 < b)).toBe(false);
  });
  test('the main entrance by the sign stays open', () => {
    expect(fenceSegments(LAYOUT.parkFence).some(([a, b]) => a < 0 && b > 0)).toBe(false);
  });
});
