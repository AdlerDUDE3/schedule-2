import { describe, expect, it } from 'vitest';
import { worldToMap } from '../../src/ui/phone';
import { LAYOUT } from '../../src/world/layout';

describe('worldToMap', () => {
  it('maps the north-west corner of the bounds to the top-left pixel', () => {
    expect(worldToMap(-340, -120, LAYOUT.bounds, 420, 240)).toEqual([0, 0]);
  });
  it('maps the south-east corner of the bounds to the bottom-right pixel', () => {
    expect(worldToMap(80, 120, LAYOUT.bounds, 420, 240)).toEqual([420, 240]);
  });
  it('maps the centre to the middle', () => {
    expect(worldToMap(-130, 0, LAYOUT.bounds, 420, 240)).toEqual([210, 120]);
  });
});
