import Peer, { type DataConnection } from 'peerjs';
import type { NetMessage } from './messages';
import { peerIdFor, TransportError, type Connection, type HostLink, type Transport } from './transport';

function wrap(dc: DataConnection): Connection {
  return {
    send: (m: NetMessage) => {
      if (dc.open) void dc.send(m);
    },
    onMessage: (cb) => dc.on('data', cb),
    onClose: (cb) => {
      dc.on('close', cb);
      dc.on('error', cb);
    },
    close: () => dc.close(),
  };
}

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };

/** Real multiplayer over WebRTC using the public PeerJS signaling service. */
export class PeerTransport implements Transport {
  host(code: string): Promise<HostLink> {
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerIdFor(code), { config: ICE, debug: 0 });
      const timer = setTimeout(() => {
        peer.destroy();
        reject(new TransportError('unreachable', 'Connection failed — check your internet'));
      }, 10000);
      peer.on('open', () => {
        clearTimeout(timer);
        resolve({
          onConnection: (cb) => peer.on('connection', (dc) => dc.on('open', () => cb(wrap(dc)))),
          close: () => peer.destroy(),
        });
      });
      peer.on('error', (err: { type?: string }) => {
        clearTimeout(timer);
        peer.destroy();
        if (err.type === 'unavailable-id') reject(new TransportError('taken', 'Room code taken'));
        else reject(new TransportError('unreachable', 'Connection failed — check your internet'));
      });
    });
  }

  join(code: string, timeoutMs = 10000): Promise<Connection> {
    return new Promise((resolve, reject) => {
      const peer = new Peer({ config: ICE, debug: 0 });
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
