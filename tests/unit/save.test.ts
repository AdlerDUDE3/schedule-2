import { describe, expect, test } from 'vitest';
import { deserializeSave, exportFileName, importInto, listSlots, readSlot, serializeSave, writeSlot, type SaveStore } from '../../src/core/save';
import { createNewWorld, ensurePlayer } from '../../src/core/state';
import { defaultAppearance } from '../../src/character/appearance';

function memStore(): SaveStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return { data, get: async (k) => data.get(k), set: async (k, v) => void data.set(k, v) };
}

function world() {
  const s = createNewWorld(7);
  ensurePlayer(s, 'p1', 'Ana', defaultAppearance());
  s.org.cardBalance = 1234;
  return s;
}

describe('save', () => {
  test('round trip through JSON keeps the full state', () => {
    const s = world();
    const file = deserializeSave(JSON.parse(JSON.stringify(serializeSave(s, 1))));
    expect(file.state).toEqual(s);
    expect(file.summary).toEqual({ day: 1, card: 1234, players: ['Ana'] });
  });

  test('rejects foreign, newer and damaged files with clear messages', () => {
    expect(() => deserializeSave({ foo: 1 })).toThrow('Not a Supply X save file');
    expect(() => deserializeSave('hello')).toThrow('Not a Supply X save file');
    const newer = { ...serializeSave(world(), 1), version: 99 };
    expect(() => deserializeSave(newer)).toThrow('Save is from a newer version of Supply X');
    const damaged = JSON.parse(JSON.stringify(serializeSave(world(), 1)));
    damaged.state.players = 'x';
    expect(() => deserializeSave(damaged)).toThrow('Save file is damaged');
  });

  test('importing a bad file leaves the slot untouched', async () => {
    const store = memStore();
    await writeSlot(store, serializeSave(world(), 2));
    const before = JSON.stringify(await readSlot(store, 2));
    await expect(importInto(store, 2, '{not json')).rejects.toThrow('Not a Supply X save file');
    await expect(importInto(store, 2, JSON.stringify({ format: 'supply-x-save', version: 1 }))).rejects.toThrow('Save file is damaged');
    expect(JSON.stringify(await readSlot(store, 2))).toBe(before);
  });

  test('importing a good file writes it into the chosen slot', async () => {
    const store = memStore();
    const text = JSON.stringify(serializeSave(world(), 1));
    const file = await importInto(store, 3, text);
    expect(file.slot).toBe(3);
    expect((await readSlot(store, 3))?.state.org.cardBalance).toBe(1234);
  });

  test('listSlots shows summaries for filled slots only', async () => {
    const store = memStore();
    await writeSlot(store, serializeSave(world(), 1, new Date('2026-12-02T10:00:00Z')));
    const slots = await listSlots(store);
    expect(slots[0]).toMatchObject({ slot: 1, day: 1, card: 1234, savedAt: '2026-12-02T10:00:00.000Z' });
    expect(slots[1]).toBeNull();
    expect(slots[2]).toBeNull();
  });

  test('export file name', () => {
    expect(exportFileName(serializeSave(world(), 2))).toBe('supply-x-slot2-day1.json');
  });
});
