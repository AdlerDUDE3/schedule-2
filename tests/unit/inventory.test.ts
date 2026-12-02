import { describe, expect, test } from 'vitest';
import { addItem, countItem, createInventory, moveSlot, removeItem } from '../../src/core/inventory';

describe('inventory', () => {
  test('addItem fills stacks up to maxStack and reports leftovers', () => {
    const inv = createInventory(3);
    expect(addItem(inv, 'baggie', 120)).toBe(0);
    expect(inv.slots.map((s) => s?.qty)).toEqual([50, 50, 20]);
    const inv2 = createInventory(3);
    expect(addItem(inv2, 'baggie', 160)).toBe(10);
  });

  test('addItem tops up existing stacks before using empty slots', () => {
    const inv = createInventory(3);
    addItem(inv, 'snack_bar', 4);
    addItem(inv, 'baggie', 1);
    expect(addItem(inv, 'snack_bar', 3)).toBe(0);
    expect(inv.slots[0]).toEqual({ itemId: 'snack_bar', qty: 7 });
    expect(inv.slots[2]).toBeNull();
  });

  test('removeItem is all-or-nothing', () => {
    const inv = createInventory(3);
    addItem(inv, 'baggie', 120);
    const before = JSON.stringify(inv);
    expect(removeItem(inv, 'baggie', 200)).toBe(false);
    expect(JSON.stringify(inv)).toBe(before);
    expect(removeItem(inv, 'baggie', 70)).toBe(true);
    expect(countItem(inv, 'baggie')).toBe(50);
  });

  test('moveSlot merges same items respecting maxStack and swaps different items', () => {
    const a = createInventory(2);
    const b = createInventory(2);
    a.slots[0] = { itemId: 'baggie', qty: 10 };
    b.slots[0] = { itemId: 'baggie', qty: 45 };
    moveSlot(a, 0, b, 0);
    expect(b.slots[0]).toEqual({ itemId: 'baggie', qty: 50 });
    expect(a.slots[0]).toEqual({ itemId: 'baggie', qty: 5 });
    a.slots[1] = { itemId: 'soil_bag', qty: 1 };
    moveSlot(a, 1, b, 0);
    expect(b.slots[0]).toEqual({ itemId: 'soil_bag', qty: 1 });
    expect(a.slots[1]).toEqual({ itemId: 'baggie', qty: 50 });
  });

  test('moveSlot into an empty slot moves the stack', () => {
    const a = createInventory(1);
    const b = createInventory(1);
    a.slots[0] = { itemId: 'dez_note', qty: 1 };
    moveSlot(a, 0, b, 0);
    expect(a.slots[0]).toBeNull();
    expect(b.slots[0]).toEqual({ itemId: 'dez_note', qty: 1 });
  });
});
