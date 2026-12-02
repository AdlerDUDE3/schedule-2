import type { ClientEffect } from './intents';
import type { PhoneMessage, WorldState } from './state';

export type Trigger =
  | { type: 'interact'; target: string }
  | { type: 'enterArea'; area: string }
  | { type: 'readMessage'; id: string }
  | { type: 'dialogDone'; dialog: string }
  | { type: 'containerHas'; container: string; itemId: string }
  | { type: 'playerHas'; itemId: string };

export interface MissionDef {
  id: string;
  title: string;
  objectives: { id: string; text: string; trigger: Trigger; marker?: [number, number] }[];
  reward: { xp: number; cash?: number; card?: number };
  onComplete: { messages?: PhoneMessage[]; start?: string; toast?: string };
}

export type Signal =
  | { type: 'interact'; target: string }
  | { type: 'enterArea'; area: string }
  | { type: 'readMessage'; id: string }
  | { type: 'dialogDone'; dialog: string }
  | { type: 'inventoryChanged' };

/** Advances active missions in response to a signal. Implemented in Task 11. */
export function advanceMissions(_s: WorldState, _sig: Signal): ClientEffect[] {
  return [];
}

/** The objective shown on the HUD and the map marker. Implemented in Task 11. */
export function currentObjective(_s: WorldState): { title: string; text: string; marker?: [number, number] } | null {
  return null;
}
