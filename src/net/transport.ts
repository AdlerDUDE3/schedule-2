import type { NetMessage } from './messages';

export interface Connection {
  send(m: NetMessage): void;
  onMessage(cb: (m: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export interface HostLink {
  onConnection(cb: (c: Connection) => void): void;
  /** The room itself is gone (fatal network error); every player has been disconnected. */
  onClose(cb: () => void): void;
  close(): void;
}

export interface Transport {
  host(code: string): Promise<HostLink>;
  join(code: string, timeoutMs?: number): Promise<Connection>;
}

export type TransportErrorKind = 'not-found' | 'unreachable' | 'taken';

export class TransportError extends Error {
  constructor(public kind: TransportErrorKind, msg: string) {
    super(msg);
  }
}

export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function makeRoomCode(rng: () => number): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)] ?? 'A';
  return s;
}

export function peerIdFor(code: string): string {
  return `supplyx-${code.toLowerCase()}`;
}

/** Simple callback list helper used by all transports. */
export class Emitter<T extends unknown[]> {
  private cbs: ((...a: T) => void)[] = [];
  on(cb: (...a: T) => void): void {
    this.cbs.push(cb);
  }
  emit(...a: T): void {
    for (const cb of [...this.cbs]) cb(...a);
  }
}

/** In-memory transport for unit tests. Messages are delivered asynchronously, JSON-cloned. */
export class MemoryTransport implements Transport {
  private rooms = new Map<string, Emitter<[Connection]>>();

  async host(code: string): Promise<HostLink> {
    if (this.rooms.has(code)) throw new TransportError('taken', 'Room code taken');
    const em = new Emitter<[Connection]>();
    this.rooms.set(code, em);
    return {
      onConnection: (cb) => em.on(cb),
      onClose: () => undefined,
      close: () => {
        this.rooms.delete(code);
        for (const c of this.live.get(code) ?? []) c.close();
        this.live.delete(code);
      },
    };
  }

  private live = new Map<string, Connection[]>();

  async join(code: string): Promise<Connection> {
    const room = this.rooms.get(code);
    if (!room) throw new TransportError('not-found', "Couldn't find that room");
    const [a, b] = memoryPair();
    this.live.set(code, [...(this.live.get(code) ?? []), b]);
    room.emit(b);
    return a;
  }
}

export function memoryPair(): [Connection, Connection] {
  const msgs: [Emitter<[unknown]>, Emitter<[unknown]>] = [new Emitter(), new Emitter()];
  const closes: [Emitter<[]>, Emitter<[]>] = [new Emitter(), new Emitter()];
  let open = true;
  const make = (me: 0 | 1): Connection => {
    const other = me === 0 ? 1 : 0;
    return {
      send: (m) => {
        if (!open) return;
        const copy = JSON.parse(JSON.stringify(m));
        setTimeout(() => open && msgs[other].emit(copy), 0);
      },
      onMessage: (cb) => msgs[me].on(cb),
      onClose: (cb) => closes[me].on(cb),
      close: () => {
        if (!open) return;
        open = false;
        setTimeout(() => {
          closes[0].emit();
          closes[1].emit();
        }, 0);
      },
    };
  };
  return [make(0), make(1)];
}

export async function pickTransport(search: string): Promise<Transport> {
  if (new URLSearchParams(search).get('net') === 'local') {
    const { LocalTransport } = await import('./localTransport');
    return new LocalTransport();
  }
  const { PeerTransport } = await import('./peerTransport');
  return new PeerTransport();
}
