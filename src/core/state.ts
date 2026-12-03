import type { Appearance } from '../character/appearance';
import { DEZ_1 } from '../data/missions';
import type { GameTime } from './clock';
import { addItem, createInventory, PLAYER_INV_SIZE, type Inventory } from './inventory';

export type Anim = 'idle' | 'walk' | 'run' | 'crouch' | 'jump';

export interface Pose {
  p: [number, number, number];
  yaw: number;
  pitch: number;
  anim: Anim;
  tp: boolean;
}

export interface PlayerRecord {
  id: string;
  name: string;
  appearance: Appearance;
  cash: number;
  health: number;
  inventory: Inventory;
  pose: Pose;
  area: string;
}

export interface PhoneMessage {
  id: string;
  from: string;
  text: string;
  day: number;
  minutes: number;
  read: boolean;
}

export interface MissionProgress {
  active: string[];
  completed: string[];
  objectiveIndex: Record<string, number>;
}

export interface OrgState {
  cardBalance: number;
  xp: number;
  flags: Record<string, boolean>;
  missions: MissionProgress;
  messages: PhoneMessage[];
}

export interface WorldState {
  version: 1;
  seed: number;
  time: GameTime;
  org: OrgState;
  players: Record<string, PlayerRecord>;
  containers: Record<string, Inventory>;
  sleeping: string[];
}

export const START_CARD = 500;
export const START_CASH = 100;
/** Spawn point inside the RV interior (off-map interior space). */
export const RV_INTERIOR_SPAWN: [number, number, number] = [1000, 0, 1.5];

export function createNewWorld(seed: number): WorldState {
  const crate = createInventory(8);
  addItem(crate, 'seed_swamp_skunk', 5);
  addItem(crate, 'soil_bag', 2);
  addItem(crate, 'planter_basic', 1);
  addItem(crate, 'watering_can', 1);
  addItem(crate, 'baggie', 20);
  addItem(crate, 'dez_note', 1);
  const cupboard = createInventory(4);
  addItem(cupboard, 'snack_bar', 3);
  return {
    version: 1,
    seed,
    time: { day: 1, minutes: 1110 },
    org: {
      cardBalance: START_CARD,
      xp: 0,
      flags: {},
      missions: { active: ['m1'], completed: [], objectiveIndex: { m1: 0 } },
      messages: [{ ...DEZ_1, day: 1, minutes: 1110 }],
    },
    players: {},
    containers: {
      rv_shelf: createInventory(10),
      rv_fridge: createInventory(4),
      rv_cupboard: cupboard,
      crate_dez: crate,
    },
    sleeping: [],
  };
}

/** Own-property lookup, so ids like `constructor` never resolve to Object.prototype members. */
export function own<T>(rec: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;
}

export function ensurePlayer(s: WorldState, id: string, name: string, appearance: Appearance): PlayerRecord {
  const existing = own(s.players, id);
  if (existing) {
    existing.name = name;
    existing.appearance = appearance;
    return existing;
  }
  const rec: PlayerRecord = {
    id,
    name,
    appearance,
    cash: START_CASH,
    health: 100,
    inventory: createInventory(PLAYER_INV_SIZE),
    pose: { p: [...RV_INTERIOR_SPAWN], yaw: 0, pitch: 0, anim: 'idle', tp: false },
    area: 'rv_interior',
  };
  s.players[id] = rec;
  return rec;
}

export function xpToNext(level: number): number {
  return Math.round(120 * 1.11 ** (level - 1));
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let left = xp;
  while (left >= xpToNext(level) && level < 45) {
    left -= xpToNext(level);
    level++;
  }
  return { level, into: left, need: xpToNext(level) };
}
