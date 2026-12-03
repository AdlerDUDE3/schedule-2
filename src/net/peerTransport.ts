import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import type { NetMessage } from './messages';
import { Emitter, peerIdFor, TransportError, type Connection, type HostLink, type Transport } from './transport';

/** The slice of PeerJS's Peer this transport uses (a fake stands in for it in tests). */
export interface PeerLike {
  readonly destroyed: boolean;
  readonly disconnected: boolean;
  on(ev: string, cb: (...a: never[]) => void): unknown;
  connect(id: string, opts: { reliable: boolean; serialization: string }): DataConnection;
  reconnect(): void;
  destroy(): void;
}
export type MakePeer = (id: string | undefined, opts: PeerOptions) => PeerLike;
const realPeer: MakePeer = (id, opts) => (id ? new Peer(id, opts) : new Peer(opts)) as unknown as PeerLike;

/** Errors after which the room can't continue; anything else (one joiner's WebRTC, a signaling blip) is survivable. */
const FATAL = new Set(['browser-incompatible', 'invalid-id', 'invalid-key', 'ssl-unavailable', 'unavailable-id']);

function wrap(dc: DataConnection): Connection {
  // a data-channel 'error' (e.g. one oversized message) is not a disconnect; only 'close' is
  dc.on('error', (e) => console.warn('[net] data channel error', e));
  return {
    send: (m: NetMessage) => {
      if (dc.open) void dc.send(m);
    },
    onMessage: (cb) => dc.on('data', cb),
    onClose: (cb) => dc.on('close', cb),
    close: () => dc.close(),
  };
}

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };

/** Real multiplayer over WebRTC using the public PeerJS signaling service. */
export class PeerTransport implements Transport {
  constructor(private makePeer: MakePeer = realPeer) {}

  host(code: string): Promise<HostLink> {
    return new Promise((resolve, reject) => {
      const peer = this.makePeer(peerIdFor(code), { config: ICE, debug: 0 });
      const lost = new Emitter<[]>();
      let opened = false;
      let retry: ReturnType<typeof setTimeout> | null = null;
      let backoff = 1000;
      const timer = setTimeout(() => {
        peer.destroy();
        reject(new TransportError('unreachable', 'Connection failed — check your internet'));
      }, 10000);
      const fatal = (): void => {
        if (retry) clearTimeout(retry);
        if (!peer.destroyed) peer.destroy();
        lost.emit();
      };
      peer.on('open', () => {
        clearTimeout(timer);
        opened = true;
        backoff = 1000;
        resolve({
          onConnection: (cb) => peer.on('connection', (dc: DataConnection) => dc.on('open', () => cb(wrap(dc)))),
          onClose: (cb) => lost.on(cb),
          close: () => {
            if (retry) clearTimeout(retry);
            peer.destroy();
          },
        });
      });
      // the signaling socket dropped: existing players are unaffected; get back on the broker so
      // new players can still join, keeping the same room id
      peer.on('disconnected', () => {
        if (!opened || peer.destroyed || retry) return;
        retry = setTimeout(() => {
          retry = null;
          if (peer.destroyed || !peer.disconnected) return;
          peer.reconnect();
          backoff = Math.min(backoff * 2, 30000);
        }, backoff);
      });
      peer.on('error', (err: { type?: string }) => {
        if (opened) {
          if (FATAL.has(err.type ?? '')) fatal();
          else console.warn('[net] peer error (continuing)', err.type);
          return;
        }
        clearTimeout(timer);
        peer.destroy();
        if (err.type === 'unavailable-id') reject(new TransportError('taken', 'Room code taken'));
        else reject(new TransportError('unreachable', 'Connection failed — check your internet'));
      });
    });
  }

  join(code: string, timeoutMs = 10000): Promise<Connection> {
    return new Promise((resolve, reject) => {
      const peer = this.makePeer(undefined, { config: ICE, debug: 0 });
      let done = false;
      const fail = (e: TransportError): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        peer.destroy();
        reject(e);
      };
      const timer = setTimeout(() => fail(new TransportError('not-found', "Couldn't find that room")), timeoutMs);
      peer.on('error', (err: { type?: string }) => {
        if (err.type === 'peer-unavailable') fail(new TransportError('not-found', "Couldn't find that room"));
        else fail(new TransportError('unreachable', 'Connection failed — check your internet'));
      });
      peer.on('open', () => {
        const dc = peer.connect(peerIdFor(code), { reliable: true, serialization: 'json' });
        dc.on('open', () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          const conn = wrap(dc);
          const origClose = conn.close;
          conn.close = () => {
            origClose();
            peer.destroy();
          };
          dc.on('close', () => peer.destroy());
          resolve(conn);
        });
      });
    });
  }
}
