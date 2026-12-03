import type { Appearance } from '../character/appearance';
import { applyIntent, tickWorld, type ClientEffect, type Intent, type IntentResult } from '../core/intents';
import { ensurePlayer, type Pose, type WorldState } from '../core/state';
import { parseClientMsg, parseHostMsg, PROTOCOL, type HostMsg } from './messages';
import { startHostLoop } from './hostLoop';
import { Emitter, makeRoomCode, TransportError, type Connection, type HostLink, type Transport } from './transport';

export interface Me {
  playerId: string;
  name: string;
  appearance: Appearance;
}

export const MAX_PLAYERS = 4;
const STATE_INTERVAL = 0.2;
const STATE_KEEPALIVE = 2;
const POSE_INTERVAL = 0.05;
/** Seconds of silence after which the host frees a client's seat (clients answer every state snapshot, ≥ every 2 s). */
/** A seat this silent can be taken over by the same player reconnecting (live tabs speak every ≤ 2 s). */
const STALE_SEAT = 5;
const CLIENT_TIMEOUT = 30; // generous: a slow laptop can freeze for seconds building the world
/** Milliseconds of silence after which a client decides the host is gone (the host speaks 20×/s, but can freeze while loading). */
const HOST_TIMEOUT = 20000;

type HostEvents = {
  players: [string[]];
  fx: [ClientEffect];
  state: [WorldState];
  /** The room was lost (fatal network error): every client is gone and nobody new can join. */
  linkLost: [];
};

/** Runs the authoritative world in the host's browser. */
export class HostSession {
  state: WorldState;
  poses: Record<string, Pose> = {};
  code = '';
  inGame = false;
  private link: HostLink | null = null;
  private conns = new Map<string, Connection>();
  private lastSeen = new Map<string, number>();
  private clock = 0;
  private stopLoop: (() => void) | null = null;
  private dirty = true;
  private sinceState = Infinity;
  private sincePoses = 0;
  private ev = { players: new Emitter<HostEvents['players']>(), fx: new Emitter<HostEvents['fx']>(), state: new Emitter<HostEvents['state']>(), linkLost: new Emitter<[]>() };

  constructor(
    private transport: Transport,
    state: WorldState,
    private me: Me,
    private opts: { debug?: boolean; rng?: () => number } = {},
  ) {
    this.state = state;
    const rec = ensurePlayer(this.state, me.playerId, me.name, me.appearance);
    this.poses[me.playerId] = rec.pose;
  }

  async start(): Promise<string> {
    const rng = this.opts.rng ?? Math.random;
    let lastErr: unknown;
    for (let i = 0; i < 4; i++) {
      const code = makeRoomCode(rng);
      try {
        this.link = await this.transport.host(code);
        this.code = code;
        this.link.onConnection((c) => this.accept(c));
        this.link.onClose(() => this.ev.linkLost.emit());
        return code;
      } catch (e) {
        lastErr = e;
        if (!(e instanceof TransportError) || e.kind !== 'taken') throw e;
      }
    }
    throw lastErr;
  }

  get myId(): string {
    return this.me.playerId;
  }

  connected(): string[] {
    return [this.me.playerId, ...this.conns.keys()];
  }

  on<K extends keyof HostEvents>(ev: K, cb: (...a: HostEvents[K]) => void): void {
    (this.ev[ev] as unknown as Emitter<HostEvents[K]>).on(cb);
  }

  private accept(c: Connection): void {
    let id: string | null = null;
    c.onMessage((raw) => {
      const m = parseClientMsg(raw);
      if (!m) return;
      if (m.t === 'hello') {
        if (id) return;
        const reject = (reason: string): void => {
          c.send({ t: 'reject', reason });
          setTimeout(() => c.close(), 50);
        };
        if (m.protocol !== PROTOCOL) return reject('Version mismatch — refresh the page');
        const old = this.conns.get(m.playerId);
        // a live tab answers every snapshot (≥ every 2 s); one silent for 5 s is a crashed/killed
        // tab whose close never arrived, so the same player reconnecting replaces it
        if (old && this.clock - (this.lastSeen.get(m.playerId) ?? this.clock) > STALE_SEAT) this.drop(m.playerId, old);
        if (m.playerId === this.me.playerId || this.conns.has(m.playerId)) return reject("You're already in this game in another tab");
        if (this.conns.size + 1 >= MAX_PLAYERS) return reject(`Room is full (${MAX_PLAYERS}/${MAX_PLAYERS})`);
        id = m.playerId;
        this.conns.set(id, c);
        this.lastSeen.set(id, this.clock);
        const rec = ensurePlayer(this.state, id, m.name, m.appearance);
        this.poses[id] = rec.pose;
        c.send({ t: 'welcome', playerId: id, state: this.state, inGame: this.inGame });
        this.dirty = true;
        this.ev.players.emit(this.connected());
        return;
      }
      if (!id) return;
      this.lastSeen.set(id, this.clock);
      if (m.t === 'pose') {
        this.poses[id] = m.pose;
        const rec = this.state.players[id];
        if (rec) rec.pose = m.pose;
      } else if (m.t === 'intent') {
        const res = this.run(id, m.intent);
        c.send({ t: 'result', seq: m.seq, ok: res.ok, error: res.error });
      }
    });
    c.onClose(() => {
      if (id) this.drop(id, c);
    });
  }

  /** Frees a seat (connection closed, or silent too long). */
  private drop(id: string, c: Connection): void {
    if (this.conns.get(id) !== c) return;
    this.conns.delete(id);
    this.lastSeen.delete(id);
    delete this.poses[id];
    this.state.sleeping = this.state.sleeping.filter((p) => p !== id);
    this.dirty = true;
    this.ev.players.emit(this.connected());
    c.close();
  }

  private run(playerId: string, intent: Intent): IntentResult {
    const res = applyIntent(this.state, playerId, intent, { debug: this.opts.debug });
    if (res.ok) this.dirty = true;
    for (const e of res.effects) this.deliver(e.to, e.fx);
    return res;
  }

  private deliver(to: string, fx: ClientEffect): void {
    if (to === 'all' || to === this.me.playerId) this.ev.fx.emit(fx);
    if (to === 'all') this.broadcast({ t: 'fx', fx });
    else this.conns.get(to)?.send({ t: 'fx', fx });
  }

  /** Sends an effect to everyone, including the host. */
  broadcastFx(fx: ClientEffect): void {
    this.deliver('all', fx);
  }

  private broadcast(m: HostMsg): void {
    for (const c of this.conns.values()) c.send(m);
  }

  submit(intent: Intent): IntentResult {
    return this.run(this.me.playerId, intent);
  }

  setMyPose(p: Pose): void {
    this.poses[this.me.playerId] = p;
    const rec = this.state.players[this.me.playerId];
    if (rec) rec.pose = p;
  }

  markDirty(): void {
    this.dirty = true;
  }

  beginGame(): void {
    this.inGame = true;
    this.broadcast({ t: 'start' });
  }

  update(realDt: number): void {
    this.clock += realDt;
    for (const [id, c] of [...this.conns]) {
      if (this.clock - (this.lastSeen.get(id) ?? this.clock) > CLIENT_TIMEOUT) this.drop(id, c);
    }
    if (this.inGame) {
      for (const fx of tickWorld(this.state, realDt, this.connected())) {
        this.dirty = true;
        this.deliver('all', fx);
      }
    }
    this.sinceState += realDt;
    this.sincePoses += realDt;
    if ((this.dirty && this.sinceState >= STATE_INTERVAL) || this.sinceState >= STATE_KEEPALIVE) {
      this.broadcast({ t: 'state', state: this.state });
      this.ev.state.emit(this.state);
      this.dirty = false;
      this.sinceState = 0;
    }
    if (this.sincePoses >= POSE_INTERVAL) {
      this.broadcast({ t: 'poses', poses: this.poses });
      this.sincePoses = 0;
    }
  }

  /** Runs `update` on a real-time beat (independent of rendering) until `close()`. */
  runLoop(start: typeof startHostLoop = startHostLoop): void {
    this.stopLoop ??= start((dt) => this.update(dt));
  }

  close(): void {
    this.stopLoop?.();
    this.stopLoop = null;
    for (const c of this.conns.values()) c.close();
    this.conns.clear();
    this.link?.close();
    this.link = null;
  }
}

type ClientEvents = {
  start: [];
  state: [WorldState];
  fx: [ClientEffect];
  hostLeft: [];
};

/** A joined player's view of the host's world. */
export class ClientSession {
  state!: WorldState;
  poses: Record<string, Pose> = {};
  inGame = false;
  private seq = 0;
  private pending = new Map<number, (r: IntentResult) => void>();
  private closedByMe = false;
  private gone = false;
  private lastHeard = performance.now();
  private lastCheck = performance.now();
  private lastPoseAt = -Infinity;
  private pendingPose: Pose | null = null;
  private ev = { start: new Emitter<[]>(), state: new Emitter<[WorldState]>(), fx: new Emitter<[ClientEffect]>(), hostLeft: new Emitter<[]>() };

  private constructor(
    private conn: Connection,
    readonly myId: string,
  ) {}

  /** Joins a room. Aborting `signal` (the player pressed Cancel) closes any connection made meanwhile. */
  static async join(transport: Transport, code: string, me: Me, timeoutMs = 10000, signal?: AbortSignal): Promise<ClientSession> {
    const cancelled = (): Error => new Error('Cancelled');
    if (signal?.aborted) throw cancelled();
    const conn = await transport.join(code.toUpperCase().trim(), timeoutMs);
    if (signal?.aborted) {
      conn.close();
      throw cancelled();
    }
    const session = new ClientSession(conn, me.playerId);
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        conn.close();
        reject(new Error('Connection failed — the host did not answer'));
      }, timeoutMs);
      signal?.addEventListener(
        'abort',
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          session.closedByMe = true;
          conn.close();
          reject(cancelled());
        },
        { once: true },
      );
      conn.onMessage((raw) => {
        const m = parseHostMsg(raw);
        if (!m) return;
        if (!settled) {
          if (m.t === 'welcome') {
            settled = true;
            clearTimeout(timer);
            session.state = m.state;
            session.inGame = m.inGame;
            resolve(session);
          } else if (m.t === 'reject') {
            settled = true;
            clearTimeout(timer);
            session.closedByMe = true;
            conn.close();
            reject(new Error(m.reason));
          }
          return;
        }
        session.heard();
        session.handle(m);
      });
      conn.onClose(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('Connection failed — the host closed the connection'));
          return;
        }
        if (!session.closedByMe) session.hostGone();
      });
      conn.send({ t: 'hello', protocol: PROTOCOL, playerId: me.playerId, name: me.name, appearance: me.appearance });
    });
  }

  private heard(): void {
    this.lastHeard = performance.now();
  }

  private hostGone(): void {
    if (this.gone) return;
    this.gone = true;
    this.ev.hostLeft.emit();
  }

  /** Call regularly: a host that has said nothing for 20 s is treated as gone (e.g. its network died). */
  checkAlive(now = performance.now()): void {
    // if *we* were frozen (world build, shader compile, hidden tab), the host's messages are just
    // queued behind us — start a fresh window instead of blaming the host
    if (now - this.lastCheck > 2000) this.lastHeard = Math.max(this.lastHeard, now);
    this.lastCheck = now;
    if (this.gone || this.closedByMe || now - this.lastHeard <= HOST_TIMEOUT) return;
    this.closedByMe = true;
    this.conn.close();
    this.hostGone();
  }

  private handle(m: HostMsg): void {
    switch (m.t) {
      case 'state':
        this.conn.send({ t: 'alive' });
        this.state = m.state;
        this.ev.state.emit(m.state);
        break;
      case 'poses':
        this.poses = m.poses;
        break;
      case 'result': {
        const cb = this.pending.get(m.seq);
        this.pending.delete(m.seq);
        cb?.({ ok: m.ok, error: m.error, effects: [] });
        break;
      }
      case 'start':
        this.inGame = true;
        this.ev.start.emit();
        break;
      case 'fx':
        this.ev.fx.emit(m.fx);
        break;
      default:
        break;
    }
  }

  on<K extends keyof ClientEvents>(ev: K, cb: (...a: ClientEvents[K]) => void): void {
    (this.ev[ev] as unknown as Emitter<ClientEvents[K]>).on(cb);
  }

  submit(intent: Intent): Promise<IntentResult> {
    const seq = ++this.seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(seq);
        resolve({ ok: false, error: 'No response from host', effects: [] });
      }, 10000);
      this.pending.set(seq, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.conn.send({ t: 'intent', seq, intent });
    });
  }

  /** Queues the local pose; sent at most 20 times per second. */
  setMyPose(p: Pose): void {
    this.pendingPose = p;
    const now = performance.now();
    if (now - this.lastPoseAt >= 50) this.flush();
  }

  flush(): void {
    if (!this.pendingPose) return;
    this.conn.send({ t: 'pose', pose: this.pendingPose });
    this.lastPoseAt = performance.now();
    this.pendingPose = null;
  }

  close(): void {
    this.closedByMe = true;
    this.conn.close();
  }
}

export type AnySession = HostSession | ClientSession;
