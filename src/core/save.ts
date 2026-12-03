import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { WorldState } from './state';

export const SAVE_FORMAT = 'supply-x-save';
export const SAVE_VERSION = 1;
export type SlotId = 1 | 2 | 3;

export interface SaveSummary {
  day: number;
  card: number;
  players: string[];
}

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  slot: SlotId;
  summary: SaveSummary;
  state: WorldState;
}

export class SaveError extends Error {}

export interface SaveStore {
  get(key: string): Promise<unknown>;
  set(key: string, v: unknown): Promise<void>;
}

export function serializeSave(state: WorldState, slot: SlotId, now: Date = new Date()): SaveFile {
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: now.toISOString(),
    slot,
    summary: {
      day: state.time.day,
      card: state.org.cardBalance,
      players: Object.values(state.players).map((p) => p.name),
    },
    state: structuredClone(state),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStrArr = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');
const isStack = (x: unknown): boolean => x === null || (isObj(x) && typeof x.itemId === 'string' && Number.isInteger(x.qty) && (x.qty as number) > 0);
const isInv = (x: unknown): boolean => isObj(x) && Array.isArray(x.slots) && x.slots.every(isStack);
const isPose = (x: unknown): boolean =>
  isObj(x) && Array.isArray(x.p) && x.p.length === 3 && x.p.every(isNum) && isNum(x.yaw) && isNum(x.pitch) && typeof x.anim === 'string' && typeof x.tp === 'boolean';
const isMessage = (m: unknown): boolean =>
  isObj(m) && typeof m.id === 'string' && typeof m.from === 'string' && typeof m.text === 'string' && isNum(m.day) && isNum(m.minutes) && typeof m.read === 'boolean';

/**
 * Checks the whole tree, not just the top level: a hand-edited save that is broken deep inside
 * must be refused at import, not crash the game later (and must never overwrite a good slot).
 */
function looksLikeState(s: unknown): s is WorldState {
  if (!isObj(s)) return false;
  const { time, org, players, containers, sleeping } = s;
  if (!isObj(time) || !isNum(time.day) || !isNum(time.minutes)) return false;
  if (!isObj(org) || !isNum(org.cardBalance) || !isNum(org.xp)) return false;
  if (!isObj(org.flags) || !Object.values(org.flags).every((v) => typeof v === 'boolean')) return false;
  const m = org.missions;
  if (!isObj(m) || !isStrArr(m.active) || !isStrArr(m.completed) || !isObj(m.objectiveIndex)) return false;
  if (!Object.values(m.objectiveIndex).every((v) => Number.isInteger(v) && (v as number) >= 0)) return false;
  if (!Array.isArray(org.messages) || !org.messages.every(isMessage)) return false;
  if (!isObj(players) || !isObj(containers) || !isStrArr(sleeping)) return false;
  for (const p of Object.values(players)) {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.name !== 'string' || !isObj(p.appearance)) return false;
    if (!isNum(p.cash) || !isNum(p.health) || typeof p.area !== 'string' || !isInv(p.inventory) || !isPose(p.pose)) return false;
  }
  return Object.values(containers).every(isInv);
}

/** Migration table: index = version being upgraded from. */
const MIGRATIONS: ((f: SaveFile) => SaveFile)[] = [];

export function migrate(file: SaveFile): SaveFile {
  let f = file;
  while (f.version < SAVE_VERSION) {
    const step = MIGRATIONS[f.version];
    if (!step) throw new SaveError('Save file is damaged');
    f = step(f);
  }
  return f;
}

export function deserializeSave(raw: unknown): SaveFile {
  if (!isObj(raw) || raw.format !== SAVE_FORMAT) throw new SaveError('Not a Supply X save file');
  if (typeof raw.version !== 'number') throw new SaveError('Save file is damaged');
  if (raw.version > SAVE_VERSION) throw new SaveError('Save is from a newer version of Supply X');
  if (!looksLikeState(raw.state)) throw new SaveError('Save file is damaged');
  const slot = raw.slot === 2 || raw.slot === 3 ? raw.slot : 1;
  const f = raw as unknown as SaveFile;
  return migrate({ ...f, slot });
}

const key = (slot: number) => `supplyx/save/${slot}`;

export function idbStore(): SaveStore {
  return { get: (k) => idbGet(k), set: (k, v) => idbSet(k, v) };
}

export async function writeSlot(store: SaveStore, file: SaveFile): Promise<void> {
  await store.set(key(file.slot), file);
}

export async function readSlot(store: SaveStore, slot: SlotId): Promise<SaveFile | null> {
  const raw = await store.get(key(slot));
  if (raw === undefined || raw === null) return null;
  try {
    return deserializeSave(raw);
  } catch {
    return null;
  }
}

export async function listSlots(store: SaveStore): Promise<((SaveSummary & { slot: number; savedAt: string }) | null)[]> {
  const out: ((SaveSummary & { slot: number; savedAt: string }) | null)[] = [];
  for (const slot of [1, 2, 3] as SlotId[]) {
    const f = await readSlot(store, slot);
    out.push(f ? { ...f.summary, slot, savedAt: f.savedAt } : null);
  }
  return out;
}

export async function importInto(store: SaveStore, slot: SlotId, text: string): Promise<SaveFile> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SaveError('Not a Supply X save file');
  }
  const file = { ...deserializeSave(parsed), slot };
  await writeSlot(store, file);
  return file;
}

export function exportFileName(file: SaveFile): string {
  return `supply-x-slot${file.slot}-day${file.summary.day}.json`;
}
