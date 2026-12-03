import type * as THREE from 'three';
import { defaultAppearance, loadLocalAppearance } from '../character/appearance';
import { createNewWorld } from '../core/state';
import { Game } from '../game';
import { HostSession } from '../net/session';
import { MemoryTransport } from '../net/transport';

/**
 * Developer single-player game (`?view=game`), hosted in memory with no room.
 * Params: `at=x,z`, `yaw`, `pitch`, `time=minutes`, `tp=1`, `debug=1`.
 * Exposes `window.__game` for scripted checks.
 */
export function runDevGame(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, ui: HTMLElement): Game {
  const q = new URLSearchParams(location.search);
  const state = createNewWorld(1);
  if (q.has('time')) state.time.minutes = Number(q.get('time'));
  const appearance = loadLocalAppearance() ?? { ...defaultAppearance(), name: 'Tester' };
  const me = { playerId: 'dev-host', name: appearance.name || 'Tester', appearance };
  const session = new HostSession(new MemoryTransport(), state, me);
  session.beginGame();
  session.runLoop();
  const game = new Game(canvas, ui, session, me.playerId, { debug: q.get('debug') === '1' }, renderer);
  game.input.allowLock = true;
  game.start(false);
  const at = (q.get('at') ?? '').split(',').map(Number);
  if (at.length === 2 && at.every(Number.isFinite)) game.ctl.teleport([at[0]!, 0, at[1]!], Number(q.get('yaw') ?? 0));
  else if (q.has('yaw')) game.ctl.yaw = Number(q.get('yaw'));
  game.ctl.pitch = Number(q.get('pitch') ?? 0);
  game.ctl.thirdPerson = q.get('tp') === '1';
  (window as unknown as { __game: Game }).__game = game;
  return game;
}
