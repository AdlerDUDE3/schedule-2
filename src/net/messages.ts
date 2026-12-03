import { validateAppearance, type Appearance } from '../character/appearance';
import type { ClientEffect, Intent } from '../core/intents';
import type { Pose, WorldState } from '../core/state';

export const PROTOCOL = 2;

export type ClientMsg =
  | { t: 'hello'; protocol: number; playerId: string; name: string; appearance: Appearance }
  | { t: 'pose'; pose: Pose }
  | { t: 'intent'; seq: number; intent: Intent }
  /** "Still here" — the reply to every state snapshot, so the host can free seats that go silent. */
  | { t: 'alive' };

export type HostMsg =
  | { t: 'welcome'; playerId: string; state: WorldState; inGame: boolean }
  | { t: 'reject'; reason: string }
  | { t: 'state'; state: WorldState }
  | { t: 'poses'; poses: Record<string, Pose> }
  | { t: 'result'; seq: number; ok: boolean; error?: string }
  | { t: 'start' }
  | { t: 'fx'; fx: ClientEffect };

export type NetMessage = ClientMsg | HostMsg;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown, max = 64): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** An id from a peer that is safe to use as a plain-object key (never `__proto__`, `constructor`, …). */
const isKey = (x: unknown): x is string => isStr(x) && !(x in Object.prototype);
const isPlayerId = (x: unknown): x is string => isKey(x) && /^[A-Za-z0-9_-]{1,32}$/.test(x);
const ANIMS = new Set(['idle', 'walk', 'run', 'crouch', 'jump']);

export function isPose(x: unknown): x is Pose {
  if (!isObj(x)) return false;
  const p = x.p;
  return Array.isArray(p) && p.length === 3 && p.every(isNum) && isNum(x.yaw) && isNum(x.pitch) && typeof x.anim === 'string' && ANIMS.has(x.anim) && typeof x.tp === 'boolean';
}

function isInvRef(x: unknown): boolean {
  return isObj(x) && (x.kind === 'player' || (x.kind === 'container' && isKey(x.id)));
}

export function isIntent(x: unknown): x is Intent {
  if (!isObj(x)) return false;
  switch (x.k) {
    case 'moveSlot':
      return isInvRef(x.from) && isInvRef(x.to) && Number.isInteger(x.fromIdx) && Number.isInteger(x.toIdx);
    case 'takeAll':
      return isKey(x.container);
    case 'interact':
      return isKey(x.target);
    case 'enterArea':
      return isKey(x.area);
    case 'readMessage':
      return isKey(x.id);
    case 'dialogDone':
      return isKey(x.dialog);
    case 'sleep':
      return isKey(x.bed);
    case 'wake':
      return true;
    case 'debugAddCard':
      return isNum(x.amount);
    default:
      return false;
  }
}

export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (!isObj(raw)) return null;
  switch (raw.t) {
    case 'hello':
      if (!isNum(raw.protocol) || !isPlayerId(raw.playerId) || typeof raw.name !== 'string' || !isObj(raw.appearance)) return null;
      return { t: 'hello', protocol: raw.protocol, playerId: raw.playerId, name: validateAppearance({ ...raw.appearance, name: raw.name }).name, appearance: validateAppearance(raw.appearance) };
    case 'pose':
      return isPose(raw.pose) ? { t: 'pose', pose: raw.pose } : null;
    case 'intent':
      return isNum(raw.seq) && isIntent(raw.intent) ? { t: 'intent', seq: raw.seq, intent: raw.intent } : null;
    case 'alive':
      return { t: 'alive' };
    default:
      return null;
  }
}

/** Host messages come from the trusted host; shallow-check the envelope only. */
export function parseHostMsg(raw: unknown): HostMsg | null {
  if (!isObj(raw)) return null;
  switch (raw.t) {
    case 'welcome':
      return isStr(raw.playerId) && isObj(raw.state) && typeof raw.inGame === 'boolean' ? (raw as unknown as HostMsg) : null;
    case 'reject':
      return typeof raw.reason === 'string' ? { t: 'reject', reason: raw.reason } : null;
    case 'state':
      return isObj(raw.state) ? (raw as unknown as HostMsg) : null;
    case 'poses':
      return isObj(raw.poses) ? (raw as unknown as HostMsg) : null;
    case 'result':
      return isNum(raw.seq) && typeof raw.ok === 'boolean' ? (raw as unknown as HostMsg) : null;
    case 'start':
      return { t: 'start' };
    case 'fx':
      return isObj(raw.fx) && typeof raw.fx.kind === 'string' ? (raw as unknown as HostMsg) : null;
    default:
      return null;
  }
}
