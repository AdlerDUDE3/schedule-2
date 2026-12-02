import { expect, test } from 'vitest';
import { countItem } from '../../src/core/inventory';
import { createNewWorld, ensurePlayer, levelFromXp, xpToNext } from '../../src/core/state';
import { defaultAppearance } from '../../src/character/appearance';

test('new world starts at 6:30 PM on day 1 with a $500 card and the Dez crate', () => {
  const s = createNewWorld(1);
  expect(s.org.cardBalance).toBe(500);
  expect(s.time).toEqual({ day: 1, minutes: 1110 });
  expect(countItem(s.containers.crate_dez!, 'seed_swamp_skunk')).toBe(5);
  expect(s.containers.rv_shelf!.slots.length).toBe(10);
});

test('ensurePlayer creates once and keeps progress on rejoin', () => {
  const s = createNewWorld(1);
  const p = ensurePlayer(s, 'p1', 'Ana', defaultAppearance());
  expect(p.cash).toBe(100);
  expect(p.inventory.slots.length).toBe(21);
  p.cash = 777;
  const again = ensurePlayer(s, 'p1', 'Ana B', defaultAppearance());
  expect(again.cash).toBe(777);
  expect(again.name).toBe('Ana B');
});

test('xp curve', () => {
  expect(xpToNext(1)).toBe(120);
  expect(xpToNext(2)).toBe(133);
  expect(levelFromXp(130)).toEqual({ level: 2, into: 10, need: 133 });
  expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: 120 });
});
