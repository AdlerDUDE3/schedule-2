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
