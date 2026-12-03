import type { NetMessage } from './messages';
import { Emitter, TransportError, type Connection, type HostLink, type Transport } from './transport';

type Frame =
  | { kind: 'knock'; from: string }
  | { kind: 'accept'; to: string }
  | { kind: 'msg'; from: string; to: string; data: unknown }
  | { kind: 'bye'; from: string; to: string | '*' };

const rid = () => Math.random().toString(36).slice(2, 10);

/**
 * Same-browser transport over BroadcastChannel, for testing multiplayer in two tabs (?net=local).
 */
export class LocalTransport implements Transport {
  async host(code: string): Promise<HostLink> {
    const ch = new BroadcastChannel(`supplyx-${code}`);
    const me = `host-${rid()}`;
    const conns = new Map<string, { msg: Emitter<[unknown]>; close: Emitter<[]> }>();
    const em = new Emitter<[Connection]>();
    const post = (f: Frame) => ch.postMessage(f);
    ch.onmessage = (ev: MessageEvent<Frame>) => {
      const f = ev.data;
      if (f.kind === 'knock') {
        const entry = { msg: new Emitter<[unknown]>(), close: new Emitter<[]>() };
        conns.set(f.from, entry);
        post({ kind: 'accept', to: f.from });
        let open = true;
        em.emit({
          send: (m: NetMessage) => open && post({ kind: 'msg', from: me, to: f.from, data: m }),
          onMessage: (cb) => entry.msg.on(cb),
          onClose: (cb) => entry.close.on(cb),
          close: () => {
            if (!open) return;
            open = false;
            post({ kind: 'bye', from: me, to: f.from });
            entry.close.emit();
            conns.delete(f.from);
          },
        });
      } else if (f.kind === 'msg' && conns.has(f.from)) {
        conns.get(f.from)!.msg.emit(f.data);
      } else if (f.kind === 'bye' && conns.has(f.from)) {
        conns.get(f.from)!.close.emit();
        conns.delete(f.from);
      }
    };
    addEventListener('beforeunload', () => post({ kind: 'bye', from: me, to: '*' }));
    return {
      onConnection: (cb) => em.on(cb),
      onClose: () => undefined, // a BroadcastChannel room can't be lost
      close: () => {
        post({ kind: 'bye', from: me, to: '*' });
        ch.close();
      },
    };
  }

  join(code: string, timeoutMs = 3000): Promise<Connection> {
    return new Promise((resolve, reject) => {
      const ch = new BroadcastChannel(`supplyx-${code}`);
      const me = `cl-${rid()}`;
      const msg = new Emitter<[unknown]>();
      const close = new Emitter<[]>();
      let open = false;
      const timer = setTimeout(() => {
        ch.close();
        reject(new TransportError('not-found', "Couldn't find that room"));
      }, timeoutMs);
      ch.onmessage = (ev: MessageEvent<Frame>) => {
        const f = ev.data;
        if (f.kind === 'accept' && f.to === me && !open) {
          open = true;
          clearTimeout(timer);
          resolve({
            send: (m: NetMessage) => open && ch.postMessage({ kind: 'msg', from: me, to: 'host', data: m } satisfies Frame),
            onMessage: (cb) => msg.on(cb),
            onClose: (cb) => close.on(cb),
            close: () => {
              if (!open) return;
              open = false;
              ch.postMessage({ kind: 'bye', from: me, to: 'host' } satisfies Frame);
              ch.close();
              close.emit();
            },
          });
        } else if (f.kind === 'msg' && f.to === me) {
          msg.emit(f.data);
        } else if (f.kind === 'bye' && (f.to === me || f.to === '*') && open) {
          open = false;
          ch.close();
          close.emit();
        }
      };
      addEventListener('beforeunload', () => open && ch.postMessage({ kind: 'bye', from: me, to: 'host' } satisfies Frame));
      ch.postMessage({ kind: 'knock', from: me } satisfies Frame);
    });
  }
}
