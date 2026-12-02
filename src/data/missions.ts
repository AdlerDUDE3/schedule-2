import type { MissionDef } from '../core/missions';

/** Story missions in order. Filled in by the mission task. */
export const MISSIONS: MissionDef[] = [];

export function missionDef(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
