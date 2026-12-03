import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Sky } from '../../src/render/sky';

const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('Sky lighting', () => {
  it('keeps enough moonlit fill at 2am to read the ground and characters', () => {
    const sky = new Sky(new THREE.Scene());
    sky.update({ day: 1, minutes: 120 });
    expect(sky.night).toBe(1);
    expect(sky.hemi.intensity * lum(sky.hemi.color)).toBeGreaterThanOrEqual(0.15);
    expect(sky.hemi.intensity * lum(sky.hemi.groundColor)).toBeGreaterThanOrEqual(0.02);
  });

  it('leaves noon lighting as it was', () => {
    const sky = new Sky(new THREE.Scene());
    sky.update({ day: 1, minutes: 720 });
    expect(sky.hemi.intensity).toBeCloseTo(1.15, 2);
    expect(sky.sun.intensity).toBeCloseTo(2.8, 1);
  });
});
