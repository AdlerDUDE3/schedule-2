import * as THREE from 'three';
import type { Intent, IntentResult } from '../core/intents';
import type { WorldState } from '../core/state';

export interface InteractCtx {
  state(): WorldState;
  me: string;
  submit(i: Intent): Promise<IntentResult>;
  openContainer(id: string, title: string): void;
  openDialog(id: string): void;
  teleport(p: [number, number, number], yaw: number): void;
  openPhone(app?: string): void;
  toast(text: string): void;
  sound(id: string): void;
}

export interface Interactable {
  id: string;
  object: THREE.Object3D;
  /** How far from its anchor the look ray may pass and still hit it (m). */
  radius?: number;
  /** Text after "E —"; null = not interactable right now. */
  prompt(s: WorldState, me: string): string | null;
  action(ctx: InteractCtx): void;
}

export const REACH = 2.5;

/**
 * Finds what the player is looking at: the interactable whose anchor lies closest along the
 * centre-screen ray, within `radius` of the ray and `REACH` of the player's eye.
 */
export class Interactor {
  private origin = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(
    private camera: THREE.Camera,
    public list: Interactable[],
  ) {}

  /** `eye` is the player's head (differs from the camera in third person). */
  update(eye?: THREE.Vector3, accept?: (it: Interactable) => boolean): Interactable | null {
    this.camera.getWorldPosition(this.origin);
    this.camera.getWorldDirection(this.dir);
    const from = eye ?? this.origin;
    let best: Interactable | null = null;
    let bestT = Infinity;
    for (const it of this.list) {
      if (!it.object.visible && it.object.parent) continue;
      it.object.getWorldPosition(this.p);
      if (this.p.distanceTo(from) > REACH + (it.radius ?? 0.5)) continue;
      const v = this.p.clone().sub(this.origin);
      const t = v.dot(this.dir);
      if (t <= 0) continue;
      const perp = v.sub(this.dir.clone().multiplyScalar(t)).length();
      if (perp > (it.radius ?? 0.5)) continue;
      if (accept && !accept(it)) continue;
      if (t < bestT) {
        bestT = t;
        best = it;
      }
    }
    return best;
  }
}
