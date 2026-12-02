import { expect, test } from 'vitest';
import { advanceTime, canSleep, formatClock, sunFactor, wakeTime } from '../../src/core/clock';

test('advanceTime rolls over midnight', () => {
  expect(advanceTime({ day: 1, minutes: 1430 }, 20)).toEqual({ day: 2, minutes: 10 });
});

test('formatClock uses 12-hour time', () => {
  expect(formatClock({ day: 1, minutes: 1110 })).toBe('6:30 PM');
  expect(formatClock({ day: 1, minutes: 0 })).toBe('12:00 AM');
  expect(formatClock({ day: 1, minutes: 725 })).toBe('12:05 PM');
});

test('canSleep only at night', () => {
  expect(canSleep({ day: 1, minutes: 1200 })).toBe(true);
  expect(canSleep({ day: 1, minutes: 120 })).toBe(true);
  expect(canSleep({ day: 1, minutes: 1100 })).toBe(false);
  expect(canSleep({ day: 1, minutes: 300 })).toBe(false);
});

test('wakeTime is the next 7 AM', () => {
  expect(wakeTime({ day: 1, minutes: 1300 })).toEqual({ day: 2, minutes: 420 });
  expect(wakeTime({ day: 2, minutes: 100 })).toEqual({ day: 2, minutes: 420 });
});

test('sunFactor is 1 at noon, 0 at midnight, partial at dusk', () => {
  expect(sunFactor(720)).toBe(1);
  expect(sunFactor(0)).toBe(0);
  const dusk = sunFactor(1170);
  expect(dusk).toBeGreaterThan(0);
  expect(dusk).toBeLessThan(1);
});
