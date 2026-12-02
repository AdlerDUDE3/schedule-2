import * as THREE from 'three';
import type { Appearance } from '../character/appearance';
import { animateRig, buildCharacter } from '../character/model';
import { Sfx } from '../audio/sfx';
import { MAX_PLAYERS } from '../net/session';
import { screen } from './menu';

let thumbRenderer: THREE.WebGLRenderer | null = null;
const thumbCache = new Map<string, string>();

/** Renders a head-and-shoulders portrait of a character to a data URL (cached per appearance). */
export function avatarThumb(a: Appearance): string {
  const key = JSON.stringify(a);
  const hit = thumbCache.get(key);
  if (hit) return hit;
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setSize(160, 160, false);
    thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
    thumbRenderer.toneMapping = THREE.NeutralToneMapping;
  }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff1e0', '#4a3a30', 2.2));
  const key1 = new THREE.DirectionalLight('#ffd9a8', 2.6);
  key1.position.set(1.5, 3, 3);
  const rim = new THREE.DirectionalLight('#9fc0ff', 1.6);
  rim.position.set(-2, 2, -2);
  scene.add(key1, rim);
  const rig = buildCharacter(a);
  animateRig(rig, 'idle', 0, 0);
  scene.add(rig.root);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 10);
  cam.position.set(0.35, 1.62, 1.55);
  cam.lookAt(0, 1.45, 0);
  thumbRenderer.setClearColor(0x000000, 0);
  thumbRenderer.render(scene, cam);
  const url = thumbRenderer.domElement.toDataURL('image/png');
  rig.dispose();
  thumbCache.set(key, url);
  return url;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  appearance: Appearance;
  host: boolean;
}

/**
 * Room lobby. The host sees the big room code (with Copy) and a Start button; clients see
 * "Waiting for host…". Player cards show a rendered portrait of each character.
 */
export class Lobby {
  onStart: () => void = () => undefined;
  onLeave: () => void = () => undefined;
  private s: ReturnType<typeof screen>;
  private list: HTMLDivElement;
  private start: HTMLButtonElement | null = null;
  private key = '';

  constructor(ui: HTMLElement, opts: { code: string; host: boolean; me: string }) {
    this.s = screen(ui, 'lobby');
    const p = this.s.panel;
    const title = document.createElement('div');
    title.className = 'screen-title';
    title.textContent = opts.host ? 'Your room' : 'Joined room';
    p.appendChild(title);
    const codeBox = document.createElement('div');
    codeBox.className = 'room-code';
    const code = document.createElement('div');
    code.className = 'room-code-text';
    code.textContent = opts.code;
    code.dataset.testid = 'room-code';
    codeBox.appendChild(code);
    const copy = document.createElement('button');
    copy.className = 'btn';
    copy.textContent = 'Copy';
    copy.onclick = () => {
      Sfx.init();
      void navigator.clipboard?.writeText(opts.code).then(
        () => (copy.textContent = 'Copied!'),
        () => (copy.textContent = 'Copy failed'),
      );
      setTimeout(() => (copy.textContent = 'Copy'), 1500);
    };
    codeBox.appendChild(copy);
    p.appendChild(codeBox);
    const hint = document.createElement('div');
    hint.className = 'screen-hint';
    hint.textContent = opts.host ? `Friends join with this code (up to ${MAX_PLAYERS} players).` : 'Waiting for host…';
    hint.dataset.testid = 'lobby-status';
    p.appendChild(hint);
    this.list = document.createElement('div');
    this.list.className = 'lobby-players';
    p.appendChild(this.list);
    const row = document.createElement('div');
    row.className = 'row';
    if (opts.host) {
      this.start = document.createElement('button');
      this.start.className = 'btn primary big';
      this.start.textContent = 'Start';
      this.start.dataset.testid = 'lobby-start';
      this.start.onclick = () => {
        Sfx.init();
        Sfx.play('click');
        this.onStart();
      };
      row.appendChild(this.start);
    }
    const leave = document.createElement('button');
    leave.className = 'btn';
    leave.textContent = opts.host ? 'Close room' : 'Leave';
    leave.onclick = () => this.onLeave();
    row.appendChild(leave);
    p.appendChild(row);
  }

  setPlayers(players: LobbyPlayer[]): void {
    const key = JSON.stringify(players);
    if (key === this.key) return;
    this.key = key;
    this.list.innerHTML = '';
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const pl = players[i];
      const card = document.createElement('div');
      card.className = `lobby-card${pl ? '' : ' empty'}`;
      if (pl) {
        card.dataset.testid = 'lobby-player';
        const img = document.createElement('img');
        img.className = 'lobby-avatar';
        img.alt = pl.name;
        img.src = avatarThumb(pl.appearance);
        const name = document.createElement('div');
        name.className = 'lobby-name';
        name.textContent = pl.name;
        card.append(img, name);
        if (pl.host) {
          const tag = document.createElement('div');
          tag.className = 'lobby-tag';
          tag.textContent = 'HOST';
          card.appendChild(tag);
        }
      } else {
        const e = document.createElement('div');
        e.className = 'lobby-name muted';
        e.textContent = 'Open seat';
        card.appendChild(e);
      }
      this.list.appendChild(card);
    }
  }

  close(): void {
    this.s.close();
  }
}
