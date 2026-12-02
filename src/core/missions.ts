import type { ClientEffect } from './intents';
import type { WorldState } from './state';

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
