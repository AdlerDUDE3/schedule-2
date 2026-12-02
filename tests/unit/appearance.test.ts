import { expect, test } from 'vitest';
import { OPTION_COUNTS, randomAppearance, validateAppearance, type Appearance } from '../../src/character/appearance';

test('validateAppearance clamps out-of-range values and fixes blank names', () => {
  const a = validateAppearance({ skin: 99, name: '   ', hair: -3, glasses: 2.7 });
  expect(a.skin).toBe(11);
  expect(a.hair).toBe(0);
  expect(a.glasses).toBe(2);
  expect(a.name).toBe('Player');
});

test('validateAppearance trims long names to 16 chars', () => {
  expect(validateAppearance({ name: '  Abcdefghijklmnopqrstuvwxyz ' }).name).toBe('Abcdefghijklmnop');
});

test('validateAppearance returns a full default for garbage input', () => {
  const a = validateAppearance('nope');
  for (const k of Object.keys(OPTION_COUNTS) as (keyof typeof OPTION_COUNTS)[]) {
    expect(Number.isInteger(a[k])).toBe(true);
  }
  expect(a.name).toBe('Player');
});

test('randomAppearance stays inside every option range', () => {
  let seed = 42;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 200; i++) {
    const a: Appearance = randomAppearance(rng);
    for (const [k, count] of Object.entries(OPTION_COUNTS)) {
      const v = a[k as keyof typeof OPTION_COUNTS];
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(count);
    }
  }
});
