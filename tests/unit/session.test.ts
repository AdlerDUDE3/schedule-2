import { describe, expect, test, vi } from 'vitest';
import { ClientSession, HostSession } from '../../src/net/session';
import { MemoryTransport, type Transport } from '../../src/net/transport';
import { createNewWorld } from '../../src/core/state';
import { PROTOCOL } from '../../src/net/messages';
import { defaultAppearance } from '../../src/character/appearance';

const me = (id: string) => ({ playerId: id, name: id.toUpperCase(), appearance: defaultAppearance() });

async function hostUp(debug = false) {
  const t = new MemoryTransport();
  const host = new HostSession(t, createNewWorld(1), me('h'), { debug });
  const code = await host.start();
  return { t, host, code };
}

describe('sessions', () => {
  test('three clients join; a fourth is told the room is full', async () => {
    const { t, host, code } = await hostUp();
    for (const id of ['c1', 'c2', 'c3']) await ClientSession.join(t, code, me(id));
    expect(host.connected().sort()).toEqual(['c1', 'c2', 'c3', 'h']);
    await expect(ClientSession.join(t, code, me('c4'))).rejects.toThrow('Room is full (4/4)');
    expect(host.connected()).toHaveLength(4);
  });

  test('a duplicate playerId is rejected', async () => {
    const { t, code } = await hostUp();
    await ClientSession.join(t, code, me('c1'));
    await expect(ClientSession.join(t, code, me('c1'))).rejects.toThrow("You're already in this game in another tab");
  });

  test('cancelling a join that is still connecting leaves no ghost behind', async () => {
    const { t, host, code } = await hostUp();
    const ac = new AbortController();
    const pending = ClientSession.join(t, code, me('c1'), 10000, ac.signal);
    ac.abort();
    await expect(pending).rejects.toThrow('Cancelled');
    await new Promise((r) => setTimeout(r, 20));
    expect(host.connected()).toEqual(['h']);
    const again = await ClientSession.join(t, code, me('c1'));
    expect(again.myId).toBe('c1');
    expect(host.connected().sort()).toEqual(['c1', 'h']);
  });

  test('a wrong room code fails with a friendly message', async () => {
    const { t } = await hostUp();
    await expect(ClientSession.join(t, 'QQQQQ', me('c1'))).rejects.toThrow("Couldn't find that room");
  });

  test('client intents change shared state that every client receives', async () => {
    const { t, host, code } = await hostUp(true);
    const c1 = await ClientSession.join(t, code, me('c1'));
    const c2 = await ClientSession.join(t, code, me('c2'));
    const r = await c1.submit({ k: 'debugAddCard', amount: 100 });
    expect(r.ok).toBe(true);
    host.update(0.3);
    await vi.waitFor(() => expect(c2.state.org.cardBalance).toBe(600));
  });

  test('host closing tells clients the host left', async () => {
    const { t, host, code } = await hostUp();
    const c1 = await ClientSession.join(t, code, me('c1'));
    const left = vi.fn();
    c1.on('hostLeft', left);
    host.close();
    await vi.waitFor(() => expect(left).toHaveBeenCalled());
  });

  test('a returning player keeps their cash', async () => {
    const { t, host, code } = await hostUp();
    const c1 = await ClientSession.join(t, code, me('c1'));
    host.state.players.c1!.cash = 777;
    c1.close();
    await vi.waitFor(() => expect(host.connected()).not.toContain('c1'));
    const again = await ClientSession.join(t, code, me('c1'));
    expect(again.state.players.c1!.cash).toBe(777);
  });

  test('poses are relayed between players', async () => {
    const { t, host, code } = await hostUp();
    const c1 = await ClientSession.join(t, code, me('c1'));
    const c2 = await ClientSession.join(t, code, me('c2'));
    c1.setMyPose({ p: [5, 0, 5], yaw: 1, pitch: 0, anim: 'walk', tp: false });
    c1.flush();
    await vi.waitFor(() => expect(host.poses.c1?.p).toEqual([5, 0, 5]));
    host.update(0.06);
    await vi.waitFor(() => expect(c2.poses.c1?.p).toEqual([5, 0, 5]));
  });
});

describe('liveness', () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));

  test('the host frees the seat of a connection that goes silent for 30 s', async () => {
    const { t, host, code } = await hostUp();
    const raw = await t.join(code);
    raw.send({ t: 'hello', protocol: PROTOCOL, playerId: 'zombie', name: 'Z', appearance: defaultAppearance() });
    await vi.waitFor(() => expect(host.connected()).toContain('zombie'));
    for (let i = 0; i < 25; i++) {
      host.update(1);
      await tick();
    }
    expect(host.connected()).toContain('zombie'); // a long load freeze is not a disconnect
    for (let i = 0; i < 6; i++) {
      host.update(1);
      await tick();
    }
    expect(host.connected()).toEqual(['h']);
  });

  test('a player whose old tab died can rejoin straight away (the silent ghost is replaced)', async () => {
    const { t, host, code } = await hostUp();
    const raw = await t.join(code); // the crashed tab: joined, then never speaks again
    raw.send({ t: 'hello', protocol: PROTOCOL, playerId: 'c1', name: 'C1', appearance: defaultAppearance() });
    await vi.waitFor(() => expect(host.connected()).toContain('c1'));
    for (let i = 0; i < 6; i++) {
      host.update(1);
      await tick();
    }
    const again = await ClientSession.join(t, code, me('c1'));
    expect(again.myId).toBe('c1');
    expect(host.connected().sort()).toEqual(['c1', 'h']);
  });

  test('a client that is only listening keeps its seat', async () => {
    const { t, host, code } = await hostUp();
    await ClientSession.join(t, code, me('c1'));
    for (let i = 0; i < 40; i++) {
      host.update(1);
      await tick();
    }
    expect(host.connected().sort()).toEqual(['c1', 'h']);
  });

  test('a client gives up on a host that has gone silent', async () => {
    const { t, code } = await hostUp();
    const c1 = await ClientSession.join(t, code, me('c1'));
    const left = vi.fn();
    c1.on('hostLeft', left);
    const t0 = performance.now();
    for (let ms = 500; ms <= 19500; ms += 500) c1.checkAlive(t0 + ms);
    expect(left).not.toHaveBeenCalled();
    for (let ms = 20000; ms <= 21000; ms += 500) c1.checkAlive(t0 + ms);
    expect(left).toHaveBeenCalledTimes(1);
    c1.checkAlive(t0 + 40000);
    expect(left).toHaveBeenCalledTimes(1);
  });

  test("a client's own stall (building the world, hidden tab) is not blamed on the host", async () => {
    const { t, code } = await hostUp();
    const c1 = await ClientSession.join(t, code, me('c1'));
    const left = vi.fn();
    c1.on('hostLeft', left);
    const t0 = performance.now();
    c1.checkAlive(t0 + 12000); // first check after a 12 s freeze of our own
    expect(left).not.toHaveBeenCalled();
    for (let ms = 12500; ms <= 31500; ms += 500) c1.checkAlive(t0 + ms);
    expect(left).not.toHaveBeenCalled();
    for (let ms = 32000; ms <= 33000; ms += 500) c1.checkAlive(t0 + ms);
    expect(left).toHaveBeenCalledTimes(1);
  });
});

describe('room loss', () => {
  test('the host is told when the room itself is lost', async () => {
    let lose = (): void => undefined;
    const t: Transport = {
      host: async () => ({ onConnection: () => undefined, onClose: (cb) => void (lose = cb), close: () => undefined }),
      join: async () => {
        throw new Error('unused');
      },
    };
    const host = new HostSession(t, createNewWorld(1), me('h'));
    await host.start();
    const lost = vi.fn();
    host.on('linkLost', lost);
    lose();
    expect(lost).toHaveBeenCalledTimes(1);
  });
});
