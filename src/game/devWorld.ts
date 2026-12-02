import * as THREE from 'three';
import { defaultAppearance } from '../character/appearance';
import type { GameTime } from '../core/clock';
import type { PlayerRecord, Pose } from '../core/state';
import { createInventory } from '../core/inventory';
import { Input } from '../player/input';
import { PlayerController } from '../player/controller';
import { fitToWindow } from '../render/renderer';
import { loadSettings } from '../ui/settings';
import { LAYOUT } from '../world/layout';
import { createWorldScene } from './worldScene';
import { PostFx } from '../render/post';

/**
 * Developer walk-around of the world (`?view=world`). Query params: `at=x,z`, `yaw=rad`,
 * `pitch=rad`, `time=minutes`, `tp=1`, `remote=1` (adds a fake second player), `debug=1`.
 */
export function runDevWorld(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, ui: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const world = createWorldScene(loadSettings().quality);
  const input = new Input(canvas);
  input.allowLock = true;
  const settings = loadSettings();
  const post = new PostFx(renderer, world.scene, world.camera, (q.get('q') as 'low' | 'medium' | 'high' | null) ?? loadSettings().quality);
  const ctl = new PlayerController(world.camera, world.city.collision, input, () => settings);
  const at = (q.get('at') ?? '').split(',').map(Number);
  const spawn = LAYOUT.spawns.rvDoorOutside;
  ctl.teleport(at.length === 2 && at.every(Number.isFinite) ? [at[0]!, 0, at[1]!] : [...spawn], Number(q.get('yaw') ?? 0));
  ctl.pitch = Number(q.get('pitch') ?? 0);
  ctl.thirdPerson = q.get('tp') === '1';
  let time: GameTime = { day: 1, minutes: Number(q.get('time') ?? 720) };
  const freeze = q.has('time');
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;left:8px;top:8px;color:#fff;font:12px monospace;background:#0008;padding:4px 8px;border-radius:4px;z-index:10';
  if (q.get('debug') === '1') ui.appendChild(overlay);

  const me = { ...defaultAppearance(), name: 'Tester' };
  const fake: Record<string, PlayerRecord> = {};
  const poses: Record<string, Pose> = {};
  if (q.get('remote') === '1') {
    const p = ctl.pos;
    const pose: Pose = { p: [p[0] + 1.5, 0, p[2] - 3], yaw: Math.PI, pitch: 0, anim: 'idle', tp: false };
    fake.r1 = { id: 'r1', name: 'Friend', appearance: { ...me, name: 'Friend', topColor: 5, hair: 3, skin: 6 }, cash: 0, health: 100, inventory: createInventory(21), pose, area: 'pinecrest' };
    poses.r1 = pose;
  }

  let last = performance.now();
  let frames = 0;
  let fpsT = 0;
  let fps = 0;
  const loop = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!freeze) time = { day: 1, minutes: (time.minutes + dt) % 1440 };
    fitToWindow(renderer, world.camera);
    ctl.update(dt);
    if (fake.r1) {
      const t = now / 1000;
      poses.r1 = { p: [ctl.pos[0] + 1.5 + Math.sin(t) * 2, 0, ctl.pos[2] - 4], yaw: Math.cos(t) > 0 ? -Math.PI / 2 : Math.PI / 2, pitch: 0, anim: 'walk', tp: false };
      world.remotes.sync(fake, poses, 'me');
    }
    world.tick(time, new THREE.Vector3(...ctl.pos), dt);
    post.render();
    input.endFrame();
    frames++;
    fpsT += dt;
    if (fpsT > 0.5) {
      fps = Math.round(frames / fpsT);
      frames = 0;
      fpsT = 0;
    }
    overlay.textContent = `calls ${renderer.info.render.calls} · tris ${renderer.info.render.triangles} · fps ${fps} · ${ctl.pos.map((v) => v.toFixed(1)).join(',')}`;
    (window as unknown as { __dev: unknown }).__dev = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pos: ctl.pos, scene: world.scene };
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
