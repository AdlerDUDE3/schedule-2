import { describe, expect, test, vi } from 'vitest';
import { parseClientMsg, parseHostMsg, PROTOCOL } from '../../src/net/messages';
import { makeRoomCode, MemoryTransport, peerIdFor, TransportError } from '../../src/net/transport';
import { defaultAppearance } from '../../src/character/appearance';

const pose = { p: [0, 0, 0], yaw: 0, pitch: 0, anim: 'walk', tp: false };

describe('parseClientMsg', () => {
  test('accepts a valid pose', () => {
    expect(parseClientMsg({ t: 'pose', pose })).toEqual({ t: 'pose', pose });
  });
  test('rejects a pose with a 2-element position', () => {
    expect(parseClientMsg({ t: 'pose', pose: { ...pose, p: [0, 0] } })).toBeNull();
  });
  test('rejects unknown types and junk', () => {
    expect(parseClientMsg({ t: 'hack' })).toBeNull();
    expect(parseClientMsg(null)).toBeNull();
    expect(parseClientMsg('pose')).toBeNull();
  });
  test('hello validates appearance and ids', () => {
    const ok = parseClientMsg({ t: 'hello', protocol: PROTOCOL, playerId: 'abc', name: 'Ana', appearance: defaultAppearance() });
    expect(ok?.t).toBe('hello');
    expect(parseClientMsg({ t: 'hello', protocol: PROTOCOL, playerId: '', name: 'Ana', appearance: {} })).toBeNull();
  });
  test('intent requires a numeric seq and a known kind', () => {
    expect(parseClientMsg({ t: 'intent', seq: 1, intent: { k: 'wake' } })?.t).toBe('intent');
    expect(parseClientMsg({ t: 'intent', seq: 1, intent: { k: 'nuke' } })).toBeNull();
    expect(parseClientMsg({ t: 'intent', seq: 'x', intent: { k: 'wake' } })).toBeNull();
  });
});

describe('parseHostMsg', () => {
  test('accepts reject and start', () => {
    expect(parseHostMsg({ t: 'reject', reason: 'Room is full (4/4)' })).toEqual({ t: 'reject', reason: 'Room is full (4/4)' });
    expect(parseHostMsg({ t: 'start' })).toEqual({ t: 'start' });
    expect(parseHostMsg({ t: 'nope' })).toBeNull();
  });
});

describe('transport helpers', () => {
  test('room codes use 5 unambiguous capital letters', () => {
    for (let i = 0; i < 50; i++) expect(makeRoomCode(Math.random)).toMatch(/^[A-HJ-NP-Z]{5}$/);
  });
  test('peer ids are namespaced', () => {
    expect(peerIdFor('ABCDE')).toBe('supplyx-abcde');
  });
  test('joining a missing memory room fails with not-found', async () => {
    const t = new MemoryTransport();
    await expect(t.join('ZZZZZ')).rejects.toMatchObject({ kind: 'not-found' });
    await expect(t.join('ZZZZZ')).rejects.toBeInstanceOf(TransportError);
  });
  test('memory transport delivers messages both ways', async () => {
    const t = new MemoryTransport();
    const host = await t.host('ABCDE');
    const got: unknown[] = [];
    host.onConnection((c) => c.onMessage((m) => { got.push(m); c.send({ t: 'start' }); }));
    const conn = await t.join('ABCDE');
    const back: unknown[] = [];
    conn.onMessage((m) => back.push(m));
    conn.send({ t: 'pose', pose: pose as never });
    await vi.waitFor(() => expect(back).toEqual([{ t: 'start' }]));
    expect(got).toHaveLength(1);
  });
});

describe('untrusted ids', () => {
  const hello = (playerId: unknown) => ({ t: 'hello', protocol: PROTOCOL, playerId, name: 'X', appearance: defaultAppearance() });
  test.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'a b', 'x'.repeat(33), 'é'])('rejects playerId %j', (id) => {
    expect(parseClientMsg(hello(id))).toBeNull();
  });
  test('accepts ordinary ids', () => {
    expect(parseClientMsg(hello('a'))?.t).toBe('hello');
    expect(parseClientMsg(hello('3f9c2b7d0e1a4c5b6d7e'))?.t).toBe('hello');
    expect(parseClientMsg(hello('dev_host-2'))?.t).toBe('hello');
  });
  test.each([
    { k: 'takeAll', container: 'constructor' },
    { k: 'takeAll', container: '__proto__' },
    { k: 'moveSlot', from: { kind: 'player' }, to: { kind: 'container', id: 'toString' }, fromIdx: 0, toIdx: 0 },
    { k: 'interact', target: '__proto__' },
    { k: 'enterArea', area: 'constructor' },
  ])('rejects intents that name prototype keys: %j', (intent) => {
    expect(parseClientMsg({ t: 'intent', seq: 1, intent })).toBeNull();
  });
});
