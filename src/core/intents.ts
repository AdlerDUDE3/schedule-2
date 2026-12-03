export type InvRef = { kind: 'player' } | { kind: 'container'; id: string };

export type Intent =
  | { k: 'moveSlot'; from: InvRef; fromIdx: number; to: InvRef; toIdx: number }
  | { k: 'takeAll'; container: string }
  | { k: 'interact'; target: string }
  | { k: 'enterArea'; area: string }
  | { k: 'readMessage'; id: string }
  | { k: 'dialogDone'; dialog: string }
  | { k: 'sleep'; bed: string }
  | { k: 'wake' }
  | { k: 'debugAddCard'; amount: number };

export type ClientEffect =
  | { kind: 'toast'; text: string }
  | { kind: 'sound'; id: string }
  | { kind: 'dialog'; id: string }
  | { kind: 'cinematic'; id: string };

export interface IntentResult {
  ok: boolean;
  error?: string;
  effects: { to: 'all' | string; fx: ClientEffect }[];
}

import { advanceTime, canSleep, wakeTime } from './clock';
import { addItem, moveSlot, type Inventory } from './inventory';
import { advanceMissions, type Signal } from './missions';
import { own, type WorldState } from './state';

function resolveInv(s: WorldState, playerId: string, ref: InvRef): Inventory | null {
  if (ref.kind === 'player') return own(s.players, playerId)?.inventory ?? null;
  return own(s.containers, ref.id) ?? null;
}

const fail = (error: string): IntentResult => ({ ok: false, error, effects: [] });

function withSignal(s: WorldState, sig: Signal, base: IntentResult): IntentResult {
  for (const fx of advanceMissions(s, sig)) base.effects.push({ to: 'all', fx });
  return base;
}

/** Host-side rules. Mutates the state and returns the outcome plus effects to deliver. */
export function applyIntent(s: WorldState, playerId: string, intent: Intent, opts: { debug?: boolean } = {}): IntentResult {
  const player = own(s.players, playerId);
  if (!player) return fail('Unknown player');
  const ok = (effects: IntentResult['effects'] = []): IntentResult => ({ ok: true, effects });
  switch (intent.k) {
    case 'moveSlot': {
      const from = resolveInv(s, playerId, intent.from);
      const to = resolveInv(s, playerId, intent.to);
      if (!from || !to) return fail('That storage is gone');
      if (intent.fromIdx < 0 || intent.fromIdx >= from.slots.length || intent.toIdx < 0 || intent.toIdx >= to.slots.length) return fail('Bad slot');
      if (!from.slots[intent.fromIdx]) return fail('Nothing there');
      moveSlot(from, intent.fromIdx, to, intent.toIdx);
      return withSignal(s, { type: 'inventoryChanged' }, ok());
    }
    case 'takeAll': {
      const c = own(s.containers, intent.container);
      if (!c) return fail('That storage is gone');
      let full = false;
      for (let i = 0; i < c.slots.length; i++) {
        const st = c.slots[i];
        if (!st) continue;
        const left = addItem(player.inventory, st.itemId, st.qty);
        if (left > 0) {
          full = true;
          st.qty = left;
        } else {
          c.slots[i] = null;
        }
      }
      const effects: IntentResult['effects'] = [{ to: playerId, fx: { kind: 'sound', id: 'pickup' } }];
      if (full) effects.push({ to: playerId, fx: { kind: 'toast', text: 'Your pockets are full' } });
      return withSignal(s, { type: 'inventoryChanged' }, ok(effects));
    }
    case 'interact': {
      if (intent.target === 'rv_phone') s.org.flags.has_phone = true;
      const effects: IntentResult['effects'] = [];
      if (intent.target === 'payphone' && s.org.missions.active.includes('m3')) {
        for (const id of Object.keys(s.players)) if (id !== playerId) effects.push({ to: id, fx: { kind: 'toast', text: `${player.name} is on the phone with Uncle Dez` } });
      }
      return withSignal(s, { type: 'interact', target: intent.target }, ok(effects));
    }
    case 'enterArea':
      player.area = intent.area;
      return withSignal(s, { type: 'enterArea', area: intent.area }, ok());
    case 'readMessage': {
      const m = s.org.messages.find((x) => x.id === intent.id);
      if (!m) return fail('No such message');
      m.read = true;
      return withSignal(s, { type: 'readMessage', id: intent.id }, ok());
    }
    case 'dialogDone':
      return withSignal(s, { type: 'dialogDone', dialog: intent.dialog }, ok());
    case 'sleep':
      if (!canSleep(s.time)) return fail('Not tired (sleep after 8 PM)');
      if (!s.sleeping.includes(playerId)) s.sleeping.push(playerId);
      return ok();
    case 'wake':
      s.sleeping = s.sleeping.filter((p) => p !== playerId);
      return ok();
    case 'debugAddCard':
      if (!opts.debug) return fail('Debug mode is off');
      s.org.cardBalance += intent.amount;
      return ok();
  }
}

/** Advances world time; skips the night when every connected player is in bed. */
export function tickWorld(s: WorldState, realDt: number, connected: string[]): ClientEffect[] {
  s.sleeping = s.sleeping.filter((p) => connected.includes(p));
  if (connected.length > 0 && connected.every((p) => s.sleeping.includes(p)) && canSleep(s.time)) {
    s.time = wakeTime(s.time);
    s.sleeping = [];
    return [{ kind: 'toast', text: `Good morning — Day ${s.time.day}` }];
  }
  s.time = advanceTime(s.time, realDt);
  return [];
}
