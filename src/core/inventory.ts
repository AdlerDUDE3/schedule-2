import { itemDef } from './items';

export interface ItemStack {
  itemId: string;
  qty: number;
}

export interface Inventory {
  slots: (ItemStack | null)[];
}

export const PLAYER_INV_SIZE = 21;
export const HOTBAR_SIZE = 9;

export function createInventory(size: number): Inventory {
  return { slots: Array.from({ length: size }, () => null) };
}

/** Adds qty of an item. Returns the quantity that did not fit. */
export function addItem(inv: Inventory, itemId: string, qty: number): number {
  const max = itemDef(itemId).maxStack;
  let left = qty;
  for (const s of inv.slots) {
    if (left <= 0) break;
    if (s && s.itemId === itemId && s.qty < max) {
      const n = Math.min(max - s.qty, left);
      s.qty += n;
      left -= n;
    }
  }
  for (let i = 0; i < inv.slots.length && left > 0; i++) {
    if (!inv.slots[i]) {
      const n = Math.min(max, left);
      inv.slots[i] = { itemId, qty: n };
      left -= n;
    }
  }
  return left;
}

export function countItem(inv: Inventory, itemId: string): number {
  return inv.slots.reduce((n, s) => n + (s && s.itemId === itemId ? s.qty : 0), 0);
}

/** Removes qty of an item; does nothing and returns false if there is not enough. */
export function removeItem(inv: Inventory, itemId: string, qty: number): boolean {
  if (countItem(inv, itemId) < qty) return false;
  let left = qty;
  for (let i = inv.slots.length - 1; i >= 0 && left > 0; i--) {
    const s = inv.slots[i];
    if (s && s.itemId === itemId) {
      const n = Math.min(s.qty, left);
      s.qty -= n;
      left -= n;
      if (s.qty === 0) inv.slots[i] = null;
    }
  }
  return true;
}

export function moveSlot(from: Inventory, fromIdx: number, to: Inventory, toIdx: number): void {
  const src = from.slots[fromIdx];
  if (!src) return;
  if (from === to && fromIdx === toIdx) return;
  const dst = to.slots[toIdx] ?? null;
  if (dst && dst.itemId === src.itemId) {
    const max = itemDef(src.itemId).maxStack;
    const n = Math.min(max - dst.qty, src.qty);
    dst.qty += n;
    src.qty -= n;
    if (src.qty === 0) from.slots[fromIdx] = null;
    return;
  }
  to.slots[toIdx] = src;
  from.slots[fromIdx] = dst;
}
