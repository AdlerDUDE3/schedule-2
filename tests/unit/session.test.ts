import { describe, expect, test, vi } from 'vitest';
import { ClientSession, HostSession } from '../../src/net/session';
import { MemoryTransport } from '../../src/net/transport';
import { createNewWorld } from '../../src/core/state';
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
