import { describe, expect, test, vi } from 'vitest';
import { PeerTransport, type PeerLike } from '../../src/net/peerTransport';

type Cb = (...a: unknown[]) => void;
class FakeEmitter {
  private cbs = new Map<string, Cb[]>();
  on(ev: string, cb: Cb): this {
    this.cbs.set(ev, [...(this.cbs.get(ev) ?? []), cb]);
    return this;
  }
  emit(ev: string, ...a: unknown[]): void {
    for (const cb of this.cbs.get(ev) ?? []) cb(...a);
  }
}
class FakePeer extends FakeEmitter {
  destroyed = false;
  disconnected = false;
  destroy = vi.fn(() => {
    this.destroyed = true;
  });
  reconnect = vi.fn(() => {
    this.disconnected = false;
  });
  connect = vi.fn(() => new FakeDc());
}
class FakeDc extends FakeEmitter {
  open = true;
  send = vi.fn();
  close = vi.fn();
}

async function openRoom() {
  const peer = new FakePeer();
  const t = new PeerTransport(() => peer as unknown as PeerLike);
  const pending = t.host('ABCDE');
  peer.emit('open', 'supplyx-abcde');
  const link = await pending;
  const closed = vi.fn();
  link.onClose(closed);
  return { peer, link, closed };
}

describe('PeerTransport host link', () => {
  test('a joiner whose WebRTC setup fails does not take the room down', async () => {
    const { peer, closed } = await openRoom();
    peer.emit('error', { type: 'webrtc' });
    peer.emit('error', { type: 'peer-unavailable' });
    expect(peer.destroy).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  test('losing the signaling server reconnects instead of ending the session', async () => {
    vi.useFakeTimers();
    try {
      const { peer, closed } = await openRoom();
      peer.disconnected = true;
      peer.emit('error', { type: 'network' });
      peer.emit('disconnected');
      await vi.advanceTimersByTimeAsync(5000);
      expect(peer.reconnect).toHaveBeenCalled();
      expect(peer.destroy).not.toHaveBeenCalled();
      expect(closed).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('a fatal error closes the link and says so', async () => {
    const { peer, closed } = await openRoom();
    peer.emit('error', { type: 'unavailable-id' });
    expect(peer.destroy).toHaveBeenCalled();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  test('a data-channel error is not treated as the player leaving', async () => {
    const { peer, link } = await openRoom();
    const got = vi.fn();
    link.onConnection((c) => c.onClose(got));
    const dc = new FakeDc();
    peer.emit('connection', dc);
    dc.emit('open');
    dc.emit('error', new Error('message too big'));
    expect(got).not.toHaveBeenCalled();
    dc.emit('close');
    expect(got).toHaveBeenCalledTimes(1);
  });
});
