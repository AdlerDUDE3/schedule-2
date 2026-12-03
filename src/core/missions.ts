import { MISSIONS } from '../data/missions';
import type { ClientEffect } from './intents';
import { countItem } from './inventory';
import { own, type PhoneMessage, type WorldState } from './state';

export type Trigger =
  | { type: 'interact'; target: string }
  | { type: 'enterArea'; area: string }
  | { type: 'readMessage'; id: string }
  | { type: 'dialogDone'; dialog: string }
  | { type: 'containerHas'; container: string; itemId: string }
  | { type: 'playerHas'; itemId: string }
  /** Met by whichever of these happens first. */
  | { type: 'any'; of: Trigger[] };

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

/** True when a state-based trigger (`*Has`) holds right now. Event triggers never "hold". */
function holds(t: Trigger, s: WorldState): boolean {
  if (t.type === 'containerHas') {
    const c = own(s.containers, t.container);
    return !!c && countItem(c, t.itemId) > 0;
  }
  if (t.type === 'playerHas') return Object.values(s.players).some((p) => countItem(p.inventory, t.itemId) > 0);
  if (t.type === 'any') return t.of.some((x) => holds(x, s));
  return false;
}

function matches(t: Trigger, sig: Signal, s: WorldState): boolean {
  switch (t.type) {
    case 'interact':
      return sig.type === 'interact' && sig.target === t.target;
    case 'enterArea':
      return sig.type === 'enterArea' && sig.area === t.area;
    case 'readMessage':
      return sig.type === 'readMessage' && sig.id === t.id;
    case 'dialogDone':
      return sig.type === 'dialogDone' && sig.dialog === t.dialog;
    case 'any':
      return t.of.some((x) => matches(x, sig, s));
    default:
      return holds(t, s);
  }
}

/** Adds a message stamped with the current game time (skips duplicates). */
export function pushMessage(s: WorldState, m: PhoneMessage): void {
  if (s.org.messages.some((x) => x.id === m.id)) return;
  s.org.messages.push({ ...m, day: s.time.day, minutes: Math.floor(s.time.minutes), read: false });
}

function startMission(s: WorldState, id: string): void {
  if (s.org.missions.active.includes(id) || s.org.missions.completed.includes(id)) return;
  s.org.missions.active.push(id);
  s.org.missions.objectiveIndex[id] = 0;
}

function complete(s: WorldState, def: MissionDef, fx: ClientEffect[]): void {
  const m = s.org.missions;
  m.active = m.active.filter((x) => x !== def.id);
  if (!m.completed.includes(def.id)) m.completed.push(def.id);
  delete m.objectiveIndex[def.id];
  s.org.xp += def.reward.xp;
  if (def.reward.cash) for (const p of Object.values(s.players)) p.cash += def.reward.cash;
  if (def.reward.card) s.org.cardBalance += def.reward.card;
  for (const msg of def.onComplete.messages ?? []) pushMessage(s, msg);
  fx.push({ kind: 'toast', text: `Mission complete: ${def.title}` }, { kind: 'sound', id: 'mission' });
  if (def.onComplete.toast) fx.push({ kind: 'toast', text: def.onComplete.toast });
  if (def.onComplete.start) startMission(s, def.onComplete.start);
}

/** Story beats that are not mission steps. */
function storyRules(s: WorldState, sig: Signal, fx: ClientEffect[]): void {
  const m = s.org.missions;
  if (sig.type === 'enterArea' && sig.area === 'rv_interior' && !s.org.flags.voss_card && (m.active.includes('m2') || m.completed.includes('m2'))) {
    s.org.flags.voss_card = true;
    fx.push({ kind: 'toast', text: "Someone's been in here…" });
  }
}

/**
 * Advances active missions in response to a signal. The current objective advances when its
 * trigger matches; after that, any following objectives that already hold (`*Has` triggers)
 * advance too. Completing a mission pays out, sends its messages and starts the next one.
 */
export function advanceMissions(s: WorldState, sig: Signal, defs: MissionDef[] = MISSIONS): ClientEffect[] {
  const fx: ClientEffect[] = [];
  storyRules(s, sig, fx);
  const queue = [...s.org.missions.active];
  const touched = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    const def = defs.find((d) => d.id === id);
    if (!def || !s.org.missions.active.includes(id)) continue;
    const fresh = touched.has(id);
    touched.add(id);
    let idx = s.org.missions.objectiveIndex[id] ?? 0;
    let first = !fresh;
    while (idx < def.objectives.length) {
      const t = def.objectives[idx]!.trigger;
      if (!(first ? matches(t, sig, s) : holds(t, s))) break;
      idx++;
      first = false;
    }
    s.org.missions.objectiveIndex[id] = idx;
    if (idx >= def.objectives.length) {
      complete(s, def, fx);
      // a newly started mission only advances through objectives that already hold
      for (const next of s.org.missions.active) {
        if (!touched.has(next)) {
          touched.add(next);
          queue.push(next);
        }
      }
    }
  }
  return fx;
}

/** The objective shown on the HUD and the map marker: the first active mission's current step. */
export function currentObjective(s: WorldState, defs: MissionDef[] = MISSIONS): { mission: MissionDef; text: string; marker?: [number, number] } | null {
  for (const id of s.org.missions.active) {
    const def = defs.find((d) => d.id === id);
    if (!def) continue;
    const o = def.objectives[s.org.missions.objectiveIndex[id] ?? 0];
    if (!o) continue;
    return o.marker ? { mission: def, text: o.text, marker: o.marker } : { mission: def, text: o.text };
  }
  return null;
}
