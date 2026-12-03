import type * as THREE from 'three';
import { Sfx } from './audio/sfx';
import { loadLocalAppearance, saveLocalAppearance, type Appearance } from './character/appearance';
import { idbStore, type SaveStore, type SlotId } from './core/save';
import { createNewWorld, type WorldState } from './core/state';
import { Game } from './game';
import { ClientSession, HostSession, type Me } from './net/session';
import { pickTransport, TransportError } from './net/transport';
import { runCreator } from './ui/creator';
import { Lobby, type LobbyPlayer } from './ui/lobby';
import { joinScreen, mainMenu, slotScreen } from './ui/menu';
import { loadSettings, SettingsPanel } from './ui/settings';

const PID_KEY = 'supplyx/playerId';

/** This browser's player id; `?pid=x` overrides it together with `?net=local` (testing in tabs). */
export function playerId(search = location.search): string {
  const q = new URLSearchParams(search);
  const override = q.get('pid');
  if (override && q.get('net') === 'local') return override.slice(0, 32);
  try {
    const have = localStorage.getItem(PID_KEY);
    if (have) return have;
    const id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 20);
    localStorage.setItem(PID_KEY, id);
    return id;
  } catch {
    return `p${Math.random().toString(36).slice(2, 12)}`;
  }
}

function joinError(e: unknown): Error {
  if (e instanceof TransportError) {
    if (e.kind === 'not-found') return new Error("Couldn't find that room");
    return new Error('Connection failed — check your internet');
  }
  return e instanceof Error ? e : new Error('Connection failed — check your internet');
}

/** Main menu → host/join → lobby → game, and back again. */
export class App {
  private settings = new SettingsPanel(loadSettings());
  private store: SaveStore = idbStore();
  private debug = new URLSearchParams(location.search).get('debug') === '1';
  private appearance: Appearance | null = loadLocalAppearance();
  private pid = playerId();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private canvas: HTMLCanvasElement,
    private ui: HTMLElement,
  ) {
    this.settings.onChange((s) => Sfx.setVolumes(s));
    Sfx.setVolumes(this.settings.value);
  }

  private me(): Me {
    const a = this.appearance!;
    return { playerId: this.pid, name: a.name || 'Player', appearance: a };
  }

  async run(notice?: string): Promise<void> {
    if (!this.appearance) await this.editCharacter();
    this.renderer.clear();
    const choice = await mainMenu(this.ui, this.settings, this.appearance!.name || 'Player', notice);
    if (choice === 'edit') {
      await this.editCharacter();
      return this.run();
    }
    if (choice === 'host') return this.host();
    return this.join();
  }

  private async editCharacter(): Promise<void> {
    const a = await runCreator(this.renderer, this.ui, this.appearance);
    saveLocalAppearance(a);
    this.appearance = a;
  }

  private async host(): Promise<void> {
    const pick = await slotScreen(this.ui, this.store);
    if (pick.kind === 'back') return this.run();
    const isNew = pick.kind === 'new';
    const state: WorldState = pick.kind === 'continue' ? pick.file.state : createNewWorld(Math.floor(Math.random() * 1e9));
    let session: HostSession;
    let code: string;
    try {
      const transport = await pickTransport(location.search);
      session = new HostSession(transport, state, this.me(), { debug: this.debug });
      code = await session.start();
    } catch {
      return this.run("Couldn't open a room — check your internet");
    }
    const lobby = new Lobby(this.ui, { code, host: true, me: this.pid });
    const refresh = (): void => lobby.setPlayers(this.lobbyPlayers(session.state, session.connected(), this.pid));
    refresh();
    session.on('players', refresh);
    session.on('state', refresh);
    const timer = window.setInterval(() => session.update(0.1), 100); // keep pinging clients in the lobby
    lobby.onLeave = () => {
      clearInterval(timer);
      session.close();
      lobby.close();
      void this.run();
    };
    lobby.onStart = () => {
      clearInterval(timer);
      lobby.close();
      session.beginGame();
      const game = this.startGame(session, { slot: pick.slot, code });
      if (isNew) {
        session.broadcastFx({ kind: 'cinematic', id: 'intro' });
        void game.save(false);
      }
    };
  }

  private lobbyPlayers(s: WorldState | undefined, connected: string[], hostId: string | null): LobbyPlayer[] {
    if (!s) return [];
    return connected
      .map((id) => s.players[id])
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ id: p.id, name: p.name, appearance: p.appearance, host: p.id === hostId }));
  }

  private async join(): Promise<void> {
    let session: ClientSession | null = null;
    let code = '';
    const ok = await joinScreen(this.ui, async (c, signal) => {
      code = c;
      try {
        const transport = await pickTransport(location.search);
        session = await ClientSession.join(transport, c, this.me(), 10000, signal);
      } catch (e) {
        throw joinError(e);
      }
    });
    const s = session as ClientSession | null;
    if (!ok || !s) {
      s?.close();
      return this.run();
    }
    if (s.inGame) {
      this.startGame(s, { code });
      return;
    }
    const lobby = new Lobby(this.ui, { code, host: false, me: this.pid });
    // the host is whoever is in the world but isn't us and was there first; poses list who is connected
    const refresh = (): void => {
      const ids = Array.from(new Set([...Object.keys(s.poses), this.pid]));
      const hostId = Object.keys(s.state.players).find((id) => id !== this.pid && ids.includes(id)) ?? null;
      lobby.setPlayers(this.lobbyPlayers(s.state, ids, hostId));
    };
    refresh();
    const timer = window.setInterval(refresh, 300);
    let left = false;
    s.on('hostLeft', () => {
      if (left) return;
      left = true;
      clearInterval(timer);
      lobby.close();
      void this.run('Host left — session ended');
    });
    lobby.onLeave = () => {
      left = true;
      clearInterval(timer);
      s.close();
      lobby.close();
      void this.run();
    };
    s.on('start', () => {
      if (left) return;
      left = true;
      clearInterval(timer);
      lobby.close();
      this.startGame(s, { code });
    });
  }

  private startGame(session: HostSession | ClientSession, o: { slot?: SlotId; code: string }): Game {
    const game = new Game(this.canvas, this.ui, session, this.pid, {
      slot: o.slot,
      store: this.store,
      code: o.code,
      debug: this.debug,
      onExit: (notice) => void this.run(notice),
    }, this.renderer);
    game.input.allowLock = true;
    game.start(false);
    return game;
  }
}
