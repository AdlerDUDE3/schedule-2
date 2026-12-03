import { describe, expect, test } from 'vitest';
import { applyIntent, tickWorld } from '../../src/core/intents';
import { addItem, countItem } from '../../src/core/inventory';
import { createNewWorld, ensurePlayer } from '../../src/core/state';
import { defaultAppearance } from '../../src/character/appearance';

function setup() {
  const s = createNewWorld(1);
  ensurePlayer(s, 'a', 'Ana', defaultAppearance());
  ensurePlayer(s, 'b', 'Bo', defaultAppearance());
  return s;
}

describe('applyIntent', () => {
  test('takeAll moves every item from the crate to the player', () => {
    const s = setup();
    const r = applyIntent(s, 'a', { k: 'takeAll', container: 'crate_dez' });
    expect(r.ok).toBe(true);
    expect(countItem(s.players.a!.inventory, 'seed_swamp_skunk')).toBe(5);
    expect(s.containers.crate_dez!.slots.every((x) => x === null)).toBe(true);
  });

  test('takeAll with full pockets leaves leftovers and warns', () => {
    const s = setup();
    const inv = s.players.a!.inventory;
    for (let i = 0; i < inv.slots.length; i++) inv.slots[i] = { itemId: 'planter_basic', qty: 1 };
    const r = applyIntent(s, 'a', { k: 'takeAll', container: 'crate_dez' });
    expect(countItem(s.containers.crate_dez!, 'seed_swamp_skunk')).toBe(5);
    expect(r.effects).toContainEqual({ to: 'a', fx: { kind: 'toast', text: 'Your pockets are full' } });
  });

  test('moveSlot to an unknown container fails', () => {
    const s = setup();
    addItem(s.players.a!.inventory, 'baggie', 5);
    const r = applyIntent(s, 'a', { k: 'moveSlot', from: { kind: 'player' }, fromIdx: 0, to: { kind: 'container', id: 'nope' }, toIdx: 0 });
    expect(r.ok).toBe(false);
  });

  test('moveSlot puts items on the RV shelf', () => {
    const s = setup();
    addItem(s.players.a!.inventory, 'soil_bag', 1);
    const r = applyIntent(s, 'a', { k: 'moveSlot', from: { kind: 'player' }, fromIdx: 0, to: { kind: 'container', id: 'rv_shelf' }, toIdx: 3 });
    expect(r.ok).toBe(true);
    expect(s.containers.rv_shelf!.slots[3]).toEqual({ itemId: 'soil_bag', qty: 1 });
  });

  test('moveSlot with an out-of-range index fails', () => {
    const s = setup();
    const r = applyIntent(s, 'a', { k: 'moveSlot', from: { kind: 'player' }, fromIdx: 99, to: { kind: 'container', id: 'rv_shelf' }, toIdx: 0 });
    expect(r.ok).toBe(false);
  });

  test('debugAddCard is refused unless the host runs in debug mode', () => {
    const s = setup();
    expect(applyIntent(s, 'a', { k: 'debugAddCard', amount: 100 }).ok).toBe(false);
    expect(applyIntent(s, 'a', { k: 'debugAddCard', amount: 100 }, { debug: true }).ok).toBe(true);
    expect(s.org.cardBalance).toBe(600);
  });

  test('sleep is refused during the day', () => {
    const s = setup();
    s.time = { day: 1, minutes: 600 };
    const r = applyIntent(s, 'a', { k: 'sleep', bed: 'rv_bed' });
    expect(r.ok).toBe(false);
    expect(s.sleeping).toEqual([]);
  });
});

describe('tickWorld sleeping', () => {
  test('one of two players sleeping does not skip the night', () => {
    const s = setup();
    s.time = { day: 1, minutes: 1320 };
    applyIntent(s, 'a', { k: 'sleep', bed: 'rv_bed' });
    tickWorld(s, 0.5, ['a', 'b']);
    expect(s.time.day).toBe(1);
  });

  test('everyone sleeping skips to 7 AM the next day', () => {
    const s = setup();
    s.time = { day: 1, minutes: 1320 };
    applyIntent(s, 'a', { k: 'sleep', bed: 'rv_bed' });
    applyIntent(s, 'b', { k: 'sleep', bed: 'rv_bed' });
    const fx = tickWorld(s, 0.5, ['a', 'b']);
    expect(s.time).toEqual({ day: 2, minutes: 420 });
    expect(s.sleeping).toEqual([]);
    expect(fx).toContainEqual({ kind: 'toast', text: 'Good morning — Day 2' });
  });

  test('time advances one game minute per real second', () => {
    const s = setup();
    tickWorld(s, 30, ['a']);
    expect(s.time.minutes).toBe(1140);
  });
});

describe('prototype keys never reach plain-object lookups', () => {
  test('takeAll on a prototype key fails cleanly instead of throwing', () => {
    const s = createNewWorld(1);
    ensurePlayer(s, 'a', 'Ana', defaultAppearance());
    expect(applyIntent(s, 'a', { k: 'takeAll', container: 'constructor' }).ok).toBe(false);
  });
  test('an unknown player id that is a prototype key is just unknown', () => {
    const s = createNewWorld(1);
    expect(applyIntent(s, 'constructor', { k: 'wake' }).error).toBe('Unknown player');
  });
  test('ensurePlayer makes a real own record even for a prototype-named id', () => {
    const s = createNewWorld(1);
    const rec = ensurePlayer(s, 'constructor', 'Con', defaultAppearance());
    expect(Object.prototype.hasOwnProperty.call(s.players, 'constructor')).toBe(true);
    expect(rec.id).toBe('constructor');
  });
});
