import * as THREE from 'three';
import { animateRig, buildCharacter, type CharacterRig } from '../character/model';
import type { Anim, PlayerRecord, Pose } from '../core/state';

interface Remote {
  id: string;
  rig: CharacterRig;
  tag: THREE.Sprite;
  appearanceKey: string;
  name: string;
  target: Pose;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  anim: Anim;
  t: number;
}

function nameTag(name: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '700 30px "Trebuchet MS", sans-serif';
  const w = Math.min(248, g.measureText(name).width + 28);
  g.fillStyle = 'rgba(15,18,24,0.62)';
  g.beginPath();
  g.roundRect((256 - w) / 2, 10, w, 44, 16);
  g.fill();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.3, 1);
  s.renderOrder = 10;
  return s;
}

function angleLerp(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/**
 * Other players' avatars. Poses arrive at ~20 Hz; avatars chase them with exponential
 * smoothing (≈100 ms time constant) so motion stays smooth without a jitter buffer.
 */
export class RemotePlayers {
  private remotes = new Map<string, Remote>();

  constructor(private scene: THREE.Scene) {}

  sync(records: Record<string, PlayerRecord>, poses: Record<string, Pose>, myId: string, connected?: Iterable<string>): void {
    const live = new Set(connected ?? Object.keys(records));
    for (const [id, r] of this.remotes) {
      if (id === myId || !records[id] || !live.has(id)) this.remove(id, r);
    }
    for (const [id, rec] of Object.entries(records)) {
      if (id === myId || !live.has(id)) continue;
      const pose = poses[id] ?? rec.pose;
      const key = JSON.stringify(rec.appearance);
      let r = this.remotes.get(id);
      if (r && r.appearanceKey !== key) {
        this.remove(id, r);
        r = undefined;
      }
      if (!r) {
        const rig = buildCharacter(rec.appearance);
        const tag = nameTag(rec.name);
        tag.position.set(0, 2.15, 0);
        rig.root.add(tag);
        rig.root.position.set(...pose.p);
        rig.root.rotation.y = pose.yaw + Math.PI;
        this.scene.add(rig.root);
        r = { id, rig, tag, appearanceKey: key, name: rec.name, target: pose, pos: new THREE.Vector3(...pose.p), yaw: pose.yaw, speed: 0, anim: pose.anim, t: 0 };
        this.remotes.set(id, r);
      }
      r.target = pose;
    }
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt / 0.1);
    for (const r of this.remotes.values()) {
      const tx = r.target.p[0];
      const ty = r.target.p[1];
      const tz = r.target.p[2];
      const dist = Math.hypot(tx - r.pos.x, tz - r.pos.z);
      if (dist > 12) {
        // teleports (entering / leaving the RV) snap instead of sliding across the map
        r.pos.set(tx, ty, tz);
        r.speed = 0;
      } else {
        const before = r.pos.clone();
        r.pos.x += (tx - r.pos.x) * k;
        r.pos.y += (ty - r.pos.y) * k;
        r.pos.z += (tz - r.pos.z) * k;
        const moved = Math.hypot(r.pos.x - before.x, r.pos.z - before.z) / Math.max(dt, 1e-4);
        r.speed += (moved - r.speed) * Math.min(1, dt * 10);
      }
      r.yaw = angleLerp(r.yaw, r.target.yaw, k);
      r.anim = r.target.anim;
      r.t += dt;
      r.rig.root.position.copy(r.pos);
      r.rig.root.rotation.y = r.yaw + Math.PI;
      r.tag.position.y = r.anim === 'crouch' ? 1.6 : 2.15;
      animateRig(r.rig, r.anim, r.t, r.speed);
    }
  }

  count(): number {
    return this.remotes.size;
  }

  positionOf(id: string): THREE.Vector3 | null {
    return this.remotes.get(id)?.pos ?? null;
  }

  dispose(): void {
    for (const [id, r] of this.remotes) this.remove(id, r);
  }

  private remove(id: string, r: Remote): void {
    this.scene.remove(r.rig.root);
    r.rig.dispose();
    const mat = r.tag.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.remotes.delete(id);
  }
}
