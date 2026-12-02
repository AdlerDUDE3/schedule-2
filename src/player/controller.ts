import * as THREE from 'three';
import type { Anim, Pose } from '../core/state';
import type { CollisionWorld, Vec3 } from '../physics/collision';
import type { Settings } from '../ui/settings';
import type { Input } from './input';

export const MOVE = { walk: 4, sprint: 6.5, crouch: 2, jumpV: 5, gravity: 15, radius: 0.35, height: 1.8, crouchHeight: 1.2, eye: 1.62, crouchEye: 1.05 };

/** First/third-person movement and camera. Yaw 0 looks toward -Z. */
export class PlayerController {
  pos: Vec3 = [0, 0, 0];
  yaw = 0;
  pitch = 0;
  thirdPerson = false;
  /** When false, ignores movement and look input (menus open) but keeps gravity. */
  enabled = true;
  grounded = true;
  speed = 0;
  anim: Anim = 'idle';
  onStep: (() => void) | null = null;
  private vy = 0;
  private vel = new THREE.Vector2();
  private crouching = false;
  private eyeH = MOVE.eye;
  private stepDist = 0;
  private bobT = 0;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    public world: CollisionWorld,
    private input: Input,
    private settings: () => Settings,
  ) {}

  teleport(p: Vec3, yaw: number): void {
    this.pos = [...p];
    this.yaw = yaw;
    this.pitch = 0;
    this.vy = 0;
    this.vel.set(0, 0);
  }

  update(dt: number): void {
    const s = this.settings();
    const inp = this.input;
    if (this.enabled) {
      const [mx, my] = inp.consumeMouse();
      const k = 0.0022 * s.sensitivity;
      this.yaw -= mx * k;
      this.pitch -= my * k * (s.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
      if (inp.consumePressed('KeyV')) this.thirdPerson = !this.thirdPerson;
    } else {
      inp.consumeMouse();
    }
    const f = this.enabled ? (inp.isDown('KeyW') || inp.isDown('ArrowUp') ? 1 : 0) - (inp.isDown('KeyS') || inp.isDown('ArrowDown') ? 1 : 0) : 0;
    const r = this.enabled ? (inp.isDown('KeyD') ? 1 : 0) - (inp.isDown('KeyA') ? 1 : 0) : 0;
    this.crouching = this.enabled && inp.isDown('KeyC');
    const sprint = this.enabled && inp.isDown('ShiftLeft') && f > 0 && !this.crouching;
    const max = this.crouching ? MOVE.crouch : sprint ? MOVE.sprint : MOVE.walk;
    const fwd = new THREE.Vector2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    const right = new THREE.Vector2(Math.cos(this.yaw), -Math.sin(this.yaw));
    const wish = fwd.multiplyScalar(f).add(right.multiplyScalar(r));
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(max);
    const accel = this.grounded ? 14 : 3;
    this.vel.lerp(wish, Math.min(1, accel * dt));
    if (this.enabled && this.grounded && inp.consumePressed('Space')) {
      this.vy = MOVE.jumpV;
      this.grounded = false;
    }
    this.vy -= MOVE.gravity * dt;
    const h = this.crouching ? MOVE.crouchHeight : MOVE.height;
    const res = this.world.moveAndCollide(this.pos, [this.vel.x * dt, this.vy * dt, this.vel.y * dt], MOVE.radius, h);
    const moved = Math.hypot(res.pos[0] - this.pos[0], res.pos[2] - this.pos[2]);
    this.pos = res.pos;
    this.grounded = res.grounded;
    if (this.grounded && this.vy < 0) this.vy = 0;
    this.speed = dt > 0 ? moved / dt : 0;
    this.anim = !this.grounded ? 'jump' : this.crouching ? 'crouch' : this.speed > 5 ? 'run' : this.speed > 0.4 ? 'walk' : 'idle';
    if (this.grounded && moved > 0) {
      this.stepDist += moved;
      if (this.stepDist > (sprint ? 2.1 : 1.6)) {
        this.stepDist = 0;
        this.onStep?.();
      }
    }
    this.eyeH += ((this.crouching ? MOVE.crouchEye : MOVE.eye) - this.eyeH) * Math.min(1, dt * 12);
    this.bobT += this.speed * dt;
    this.placeCamera(s);
  }

  private placeCamera(s: Settings): void {
    const cam = this.camera;
    if (cam.fov !== s.fov) {
      cam.fov = s.fov;
      cam.updateProjectionMatrix();
    }
    const bob = this.grounded ? Math.sin(this.bobT * 2.2) * Math.min(this.speed, 6) * 0.006 : 0;
    const head = new THREE.Vector3(this.pos[0], this.pos[1] + this.eyeH + bob, this.pos[2]);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (!this.thirdPerson) {
      cam.position.copy(head);
      return;
    }
    const back = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = head.clone().add(side.multiplyScalar(0.5));
    const dist = this.world.raycast([pivot.x, pivot.y, pivot.z], [back.x, back.y, back.z], 3);
    cam.position.copy(pivot).add(back.multiplyScalar(Math.max(0.3, dist - 0.2)));
  }

  pose(): Pose {
    return { p: [...this.pos], yaw: this.yaw, pitch: this.pitch, anim: this.anim, tp: this.thirdPerson };
  }
}
