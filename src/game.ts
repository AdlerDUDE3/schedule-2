import * as THREE from 'three';
import { animateRig, buildCharacter, type CharacterRig } from './character/model';
import { advanceTime } from './core/clock';
import type { ClientEffect, Intent, IntentResult } from './core/intents';
import { Sfx, type SfxId } from './audio/sfx';
import { serializeSave, writeSlot, type SaveStore, type SlotId } from './core/save';
import { RV_INTERIOR_SPAWN, type WorldState } from './core/state';
import { createWorldScene, type WorldScene } from './game/worldScene';
import { type Interactable, type InteractCtx, Interactor } from './interaction/interact';
import { stage1Interactables } from './interaction/stage1';
import { HostSession, type AnySession } from './net/session';
import { PlayerController } from './player/controller';
import { Input } from './player/input';
import { PostFx } from './render/post';
import { applyQuality, fitToWindow } from './render/renderer';
import { playIntro } from './ui/cinematic';
import { DialogUi } from './ui/dialog';
import { exportSave } from './ui/menu';
import { PauseMenu } from './ui/pause';
import { Hud } from './ui/hud';
import { InventoryUi } from './ui/inventoryUi';
import { Phone, type PhoneApp } from './ui/phone';
import { loadSettings, SettingsPanel, type Settings } from './ui/settings';
import { Toasts } from './ui/toast';
import { areaAt, LAYOUT } from './world/layout';

export interface GameOpts {
  /** Host only: the save slot autosave writes to. */
  slot?: SlotId;
  store?: SaveStore;
  /** Room code shown in the pause menu ('' for a private in-memory game). */
  code?: string;
  debug: boolean;
  /** Called when the game ends (quit, or the host left). The app returns to the menu. */
  onExit?: (notice?: string) => void;
}

const AUTOSAVE_EVERY = 60;
/** Each player's own spot along the RV aisle, so nobody spawns inside someone else. */
const SPAWN_OFFSETS_Z = [0, -0.9, 0.9, -1.8];

/** One running game for the local player: world, controls, HUD and the session it plays through. */
export class Game {
  readonly world: WorldScene;
  readonly input: Input;
  readonly ctl: PlayerController;
  readonly hud: Hud;
  readonly inventory: InventoryUi;
  readonly toasts: Toasts;
  readonly interactor: Interactor;
  readonly phone: Phone;
  readonly dialog: DialogUi;
  readonly pause: PauseMenu;
  readonly settingsPanel: SettingsPanel;
  settings: Settings = loadSettings();
  /** Plays a sound effect by id. */
  onSound: (id: string) => void = (id) => Sfx.play(id as SfxId);
  /** Extra per-frame hooks (phone, dialog, pause screens). */
  readonly frameHooks: ((dt: number) => void)[] = [];
  /** Extra "is a menu open" checks that freeze movement. */
  readonly blockers: (() => boolean)[] = [];
  private post: PostFx;
  private root: HTMLDivElement;
  private fade: HTMLDivElement;
  private overlay: HTMLDivElement | null = null;
  private avatar: CharacterRig | null = null;
  private avatarKey = '';
  private area: string | null = null;
  private look: Interactable | null = null;
  private raf = 0;
  private last = 0;
  private t = 0;
  private fading = false;
  private disposed = false;
  private fps = { frames: 0, t: 0, value: 0 };
  private cinematic = false;
  /** Game time (real seconds since start) after which the phone may buzz. */
  private phoneReadyAt = 0;
  private sinceSave = 0;
  private ended = false;
  private cleanup: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    ui: HTMLElement,
    readonly session: AnySession,
    readonly me: string,
    readonly opts: GameOpts,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.world = createWorldScene(this.settings.quality);
    applyQuality(renderer, this.settings.quality);
    this.world.sky.setShadowQuality(this.settings.quality);
    this.post = new PostFx(renderer, this.world.scene, this.world.camera, this.settings.quality);
    this.input = new Input(canvas);
    this.ctl = new PlayerController(this.world.camera, this.world.city.collision, this.input, () => this.settings);
    this.root = document.createElement('div');
    this.root.className = 'game-ui';
    ui.appendChild(this.root);
    this.hud = new Hud(this.root);
    this.hud.onWake = () => void this.submit({ k: 'wake' });
    this.toasts = new Toasts(this.root);
    this.inventory = new InventoryUi(this.root, {
      state: () => this.state,
      me,
      submit: (i) => void this.submit(i),
      onClose: () => this.resumeControls(),
    });
    this.settingsPanel = new SettingsPanel(this.settings);
    this.settingsPanel.onChange((st) => {
      this.settings = st;
      this.post.setQuality(st.quality);
      applyQuality(this.renderer, st.quality);
      this.world.sky.setShadowQuality(st.quality);
      Sfx.setVolumes(st);
    });
    Sfx.setVolumes(this.settings);
    this.phone = new Phone(this.root, {
      state: () => this.state,
      me,
      submit: (i) => void this.submit(i),
      settings: this.settingsPanel,
      poses: () => this.session.poses,
    });
    this.phone.onBuzz = () => this.onSound('buzz');
    this.phone.onOpenChange = (open) => (open ? this.pauseControls() : this.resumeControls());
    this.dialog = new DialogUi(this.root, (i) => void this.submit(i));
    this.dialog.onClose = () => this.resumeControls();
    this.pause = new PauseMenu(this.root, {
      host: session instanceof HostSession,
      code: opts.code ?? '',
      settings: this.settingsPanel,
      onResume: () => this.resume(),
      onSave: () => void this.save(true),
      onExport: () => exportSave(serializeSave(this.state, opts.slot ?? 1)),
      onQuit: () => void this.quit(),
    });
    this.fade = document.createElement('div');
    this.fade.className = 'fade';
    this.root.appendChild(this.fade);
    this.interactor = new Interactor(this.world.camera, stage1Interactables(this.world.city.anchors, LAYOUT));
    if (opts.debug) {
      this.overlay = document.createElement('div');
      this.overlay.className = 'debug-overlay';
      this.root.appendChild(this.overlay);
    }
    this.ctl.onStep = () => this.onSound(this.area === 'rv_interior' ? 'step_wood' : this.onRoad() ? 'step_asphalt' : 'step_grass');
    if (session instanceof HostSession) {
      session.on('fx', (fx) => this.handleFx(fx));
      session.on('linkLost', () => this.toasts.show('Lost the connection to the multiplayer service — friends were disconnected. Save, then host again to play together.', 9000));
    }
    else session.on('fx', (fx) => this.handleFx(fx));
    if (!(session instanceof HostSession)) session.on('hostLeft', () => this.end('Host left — session ended'));
    // losing the mouse (Esc in the browser) with nothing open → pause
    const onLock = (): void => {
      if (!document.pointerLockElement && !this.menuOpen() && !this.cinematic && !this.ended) this.openPause();
    };
    document.addEventListener('pointerlockchange', onLock);
    this.cleanup.push(() => document.removeEventListener('pointerlockchange', onLock));
    // save when the tab is hidden or closed (an IndexedDB write started in beforeunload alone may not finish)
    const onUnload = (): void => void this.save(false);
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') void this.save(false);
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    document.addEventListener('visibilitychange', onHide);
    this.cleanup.push(() => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      document.removeEventListener('visibilitychange', onHide);
    });
    const wakeAudio = (): void => Sfx.init();
    window.addEventListener('pointerdown', wakeAudio);
    window.addEventListener('keydown', wakeAudio);
    this.cleanup.push(() => {
      window.removeEventListener('pointerdown', wakeAudio);
      window.removeEventListener('keydown', wakeAudio);
    });
    const onWheel = (e: WheelEvent): void => {
      if (!this.input.locked) return;
      this.hud.selected = (this.hud.selected + (e.deltaY > 0 ? 1 : 8)) % 9;
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    this.cleanup.push(() => window.removeEventListener('wheel', onWheel));
  }

  get state(): WorldState {
    return this.session.state;
  }

  /** Every player currently in the session (host + connected clients). */
  connected(): string[] {
    if (this.session instanceof HostSession) return this.session.connected();
    return Array.from(new Set([this.me, ...Object.keys(this.session.poses)]));
  }

  submit(i: Intent): Promise<IntentResult> {
    const r = Promise.resolve(this.session.submit(i));
    return r.then((res) => {
      if (!res.ok && res.error && i.k !== 'sleep') this.toasts.show(res.error);
      return res;
    });
  }

  ctx(): InteractCtx {
    return {
      state: () => this.state,
      me: this.me,
      submit: (i) => this.submit(i),
      openContainer: (id, title) => this.openInventory({ id, title }),
      openDialog: (id) => this.openDialog(id),
      teleport: (p, yaw) => this.teleport(p, yaw),
      openPhone: (app) => this.openPhone(app as PhoneApp | undefined),
      toast: (t) => this.toasts.show(t),
      sound: (id) => this.onSound(id),
    };
  }

  openInventory(container?: { id: string; title: string }): void {
    this.inventory.open(container);
    this.pauseControls();
  }

  /** Frees the mouse for a menu. */
  pauseControls(): void {
    this.input.allowLock = false;
    this.input.unlock();
  }

  /** Gives the mouse back to the game after a menu closes. */
  resumeControls(): void {
    if (this.menuOpen()) return;
    this.input.allowLock = true;
    this.input.lock();
  }

  menuOpen(): boolean {
    return this.inventory.isOpen() || this.phone.isOpen() || this.dialog.isOpen() || this.pause.isOpen() || this.blockers.some((b) => b());
  }

  openPause(): void {
    if (this.inventory.isOpen()) this.inventory.close();
    if (this.phone.isOpen()) this.phone.close();
    this.pause.open();
    this.pauseControls();
  }

  resume(): void {
    this.pause.close();
    this.resumeControls();
  }

  /** Host: writes the current world to the save slot. */
  async save(notify: boolean): Promise<void> {
    if (!(this.session instanceof HostSession) || !this.opts.store || !this.opts.slot) return;
    this.sinceSave = 0;
    try {
      await writeSlot(this.opts.store, serializeSave(this.state, this.opts.slot));
      if (notify) this.toasts.small('Saved');
    } catch {
      this.toasts.show("Couldn't save — browser storage is full or blocked");
    }
  }

  /** Quit to menu (host saves first and closes the room). */
  async quit(): Promise<void> {
    if (this.session instanceof HostSession) await this.save(false);
    this.end();
  }

  private end(notice?: string): void {
    if (this.ended) return;
    this.ended = true;
    this.session.close();
    this.dispose();
    this.opts.onExit?.(notice);
  }

  /** The new-game intro; the world loop keeps running underneath, the view resumes after. */
  async playIntro(): Promise<void> {
    if (this.cinematic) return;
    this.cinematic = true;
    this.pauseControls();
    this.root.classList.add('hidden');
    await playIntro(this.renderer, this.root.parentElement ?? document.body, this.settings.quality);
    if (this.disposed) return;
    this.cinematic = false;
    this.root.classList.remove('hidden');
    this.fade.classList.add('on');
    this.ctl.teleport(this.spawnPoint(), Math.PI / 2 - 0.5);
    setTimeout(() => this.fade.classList.remove('on'), 60);
    this.phoneReadyAt = this.t + 2;
    this.toasts.show('Click to look around · WASD to move · E to interact', 5000);
    this.resumeControls();
  }

  openDialog(id: string): void {
    if (this.inventory.isOpen()) this.inventory.close();
    if (this.phone.isOpen()) this.phone.close();
    this.dialog.open(id);
    this.pauseControls();
  }

  /** Toggles the phone (only once the player has picked it up). */
  openPhone(app?: PhoneApp): void {
    if (!this.state.org.flags.has_phone) return;
    if (!this.phone.isOpen() && this.menuOpen()) return;
    this.phone.toggle(app);
  }

  teleport(p: [number, number, number], yaw: number): void {
    if (this.fading) return;
    this.fading = true;
    this.fade.classList.add('on');
    setTimeout(() => {
      this.ctl.teleport(p, yaw);
      this.updateArea();
      setTimeout(() => {
        this.fade.classList.remove('on');
        this.fading = false;
      }, 120);
    }, 260);
  }

  /** This player's RV spawn: the shared spawn shifted along the aisle by join order. */
  spawnPoint(): [number, number, number] {
    const i = Math.max(0, Object.keys(this.state.players).indexOf(this.me));
    const [x, y, z] = LAYOUT.spawns.rvInterior;
    return [x, y, z + (SPAWN_OFFSETS_Z[i % SPAWN_OFFSETS_Z.length] ?? 0)];
  }

  start(playIntro: boolean): void {
    if (playIntro) void this.playIntro();
    if (this.opts.debug) {
      const w = window as unknown as Record<string, unknown>;
      w.__game = this;
      w.__supplyx = {
        debug: () => ({
          players: this.connected().length,
          remoteRendered: this.world.remotes.count(),
          card: this.state.org.cardBalance,
          area: this.area,
          inGame: this.session.inGame,
        }),
        addCard: (n: number) => void this.submit({ k: 'debugAddCard', amount: n }),
      };
    }
    const rec = this.state.players[this.me];
    const pose = rec?.pose;
    const fresh = !pose || (pose.p[0] === RV_INTERIOR_SPAWN[0] && pose.p[2] === RV_INTERIOR_SPAWN[2]);
    this.ctl.teleport(fresh ? this.spawnPoint() : [...pose.p], fresh ? Math.PI / 2 - 0.5 : pose.yaw);
    this.updateArea();
    this.last = performance.now();
    const loop = (now: number): void => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private onRoad(): boolean {
    const [x, , z] = this.ctl.pos;
    return LAYOUT.roads.some((r) => r.surface === 'asphalt' && x > Math.min(r.from[0], r.to[0]) - r.width / 2 && x < Math.max(r.from[0], r.to[0]) + r.width / 2 && z > Math.min(r.from[1], r.to[1]) - r.width / 2 && z < Math.max(r.from[1], r.to[1]) + r.width / 2);
  }

  private updateArea(): void {
    const a = areaAt(LAYOUT, this.ctl.pos[0], this.ctl.pos[2]);
    if (a && a !== this.area) {
      this.area = a;
      void this.submit({ k: 'enterArea', area: a });
    }
  }

  private handleFx(fx: ClientEffect): void {
    if (fx.kind === 'toast') this.toasts.show(fx.text);
    else if (fx.kind === 'sound') this.onSound(fx.id);
    else if (fx.kind === 'dialog') this.openDialog(fx.id);
    else if (fx.kind === 'cinematic' && fx.id === 'intro') void this.playIntro();
    if (fx.kind === 'sound' && fx.id === 'mission') void this.save(true);
  }

  private frame(dt: number): void {
    this.t += dt;
    if (this.session instanceof HostSession) {
      this.sinceSave += dt;
      if (this.sinceSave >= AUTOSAVE_EVERY) void this.save(true);
    }
    if (!(this.session instanceof HostSession)) this.session.checkAlive();
    if (this.cinematic) {
      // the intro owns the screen; the host's world keeps ticking on its own beat (HostSession.runLoop)
      this.input.endFrame();
      return;
    }
    const s = this.state;
    const asleep = s.sleeping.includes(this.me);
    const blocked = this.menuOpen() || this.fading || asleep;
    this.ctl.enabled = !blocked;
    const inp = this.input;

    // keys
    if (!this.fading) {
      if (inp.consumePressed('KeyI')) {
        if (this.inventory.isOpen()) this.inventory.close();
        else if (!this.menuOpen() && !asleep) this.openInventory();
      }
      const tab = inp.consumePressed('Tab');
      const m = inp.consumePressed('KeyM');
      if (!asleep && (tab || m)) {
        if (!s.org.flags.has_phone) {
          if (tab) this.toasts.show('Your phone is still on the table in the RV');
        } else this.openPhone(m ? 'map' : undefined);
      }
      if (inp.consumePressed('Escape')) {
        if (this.inventory.isOpen()) this.inventory.close();
        else if (this.phone.isOpen()) this.phone.close();
        else if (this.dialog.isOpen()) this.dialog.close();
        else if (this.pause.isOpen()) this.resume();
        else this.openPause();
      }
      for (let i = 0; i < 9; i++) if (inp.consumePressed(`Digit${i + 1}`) && !this.menuOpen()) this.hud.selected = i;
    }

    fitToWindow(this.renderer, this.world.camera);
    if (this.world.camera.fov !== this.settings.fov) {
      this.world.camera.fov = this.settings.fov;
      this.world.camera.updateProjectionMatrix();
    }
    this.ctl.update(dt);
    this.session.setMyPose(this.ctl.pose());
    this.updateArea();

    // what are we looking at?
    const eye = new THREE.Vector3(this.ctl.pos[0], this.ctl.pos[1] + 1.5, this.ctl.pos[2]);
    this.look = blocked ? null : this.interactor.update(eye, (it) => it.prompt(s, this.me) !== null);
    const prompt = this.look ? this.look.prompt(s, this.me) : null;
    if (this.look && !blocked && inp.consumePressed('KeyE')) this.look.action(this.ctx());
    inp.consumePressed('KeyE');

    // the world
    if (!(this.session instanceof HostSession)) s.time = advanceTime(s.time, dt); // smooth clock between host snapshots
    const phone = this.world.city.anchors.rv_phone;
    if (phone) phone.visible = !s.org.flags.has_phone;
    const card = this.world.city.anchors.voss_card;
    if (card) card.visible = !!s.org.flags.voss_card;
    const conn = this.connected();
    this.world.remotes.sync(s.players, this.session.poses, this.me, conn);
    this.updateAvatar(dt);
    this.world.tick(s.time, new THREE.Vector3(...this.ctl.pos), dt);
    if (this.t >= this.phoneReadyAt) this.phone.update(dt);
    Sfx.ambience(this.area === 'rv_interior' ? 'interior' : this.world.sky.night > 0.55 ? 'night' : 'day');
    this.dialog.update(dt);
    for (const h of this.frameHooks) h(dt);

    this.hud.update(s, this.me, prompt, this.area, conn.length);
    this.inventory.refresh();
    this.post.render();
    inp.endFrame();

    if (this.overlay) {
      this.fps.frames++;
      this.fps.t += dt;
      if (this.fps.t > 0.5) {
        this.fps.value = Math.round(this.fps.frames / this.fps.t);
        this.fps.frames = 0;
        this.fps.t = 0;
      }
      const info = this.renderer.info.render;
      this.overlay.textContent = `${this.fps.value} fps · ${info.calls} calls · ${(info.triangles / 1000).toFixed(0)}k tris · ${this.ctl.pos.map((v) => v.toFixed(1)).join(', ')} · ${this.area ?? '-'}`;
    }
  }

  /** The local player's own body, shown in third person. */
  private updateAvatar(dt: number): void {
    const rec = this.state.players[this.me];
    if (!rec) return;
    const key = JSON.stringify(rec.appearance);
    if (key !== this.avatarKey) {
      if (this.avatar) {
        this.world.scene.remove(this.avatar.root);
        this.avatar.dispose();
      }
      this.avatar = buildCharacter(rec.appearance);
      this.avatarKey = key;
      this.world.scene.add(this.avatar.root);
    }
    const a = this.avatar!;
    a.root.visible = this.ctl.thirdPerson && this.ctl.showBody;
    if (!a.root.visible) return;
    a.root.position.set(...this.ctl.pos);
    a.root.rotation.y = this.ctl.yaw + Math.PI;
    animateRig(a, this.ctl.anim, this.t, this.ctl.speed);
    void dt;
  }

  /** Where the local player is and what they see — used by debug hooks and tests. */
  debugInfo(): { area: string | null; pos: number[]; look: string | null; remoteRendered: number } {
    return { area: this.area, pos: [...this.ctl.pos], look: this.look?.id ?? null, remoteRendered: this.world.remotes.count() };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    Sfx.ambience('none');
    cancelAnimationFrame(this.raf);
    for (const c of this.cleanup) c();
    this.input.unlock();
    this.input.dispose();
    this.hud.dispose();
    this.inventory.dispose();
    this.phone.dispose();
    this.pause.dispose();
    this.dialog.dispose();
    this.toasts.dispose();
    this.post.dispose();
    this.avatar?.dispose();
    this.world.dispose();
    this.root.remove();
  }
}
