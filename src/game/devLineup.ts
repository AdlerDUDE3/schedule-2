import * as THREE from 'three';
import { randomAppearance } from '../character/appearance';
import { animateRig, buildCharacter, type CharacterRig } from '../character/model';
import type { Anim } from '../core/state';
import { fitToWindow } from '../render/renderer';
import { Sky } from '../render/sky';

/** Developer view (`?view=lineup`): six varied characters for checking the art. `close=N` frames one. */
export function runDevLineup(renderer: THREE.WebGLRenderer): void {
  const q = new URLSearchParams(location.search);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 2000);
  const sky = new Sky(scene);
  sky.update({ day: 1, minutes: Number(q.get('time') ?? 700) }, new THREE.Vector3());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: '#7fa65a', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  let seed = Number(q.get('seed') ?? 7);
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rigs: CharacterRig[] = [];
  const anims: Anim[] = ['idle', 'idle', 'walk', 'idle', 'run', 'crouch'];
  for (let i = 0; i < 6; i++) {
    const a = randomAppearance(rng, `P${i}`);
    a.topStyle = i % 4;
    a.pantsStyle = i % 3;
    a.hair = (i * 3 + 1) % 10;
    a.hat = i === 4 ? 1 : i === 5 ? 2 : 0;
    a.glasses = i === 1 ? 1 : i === 3 ? 3 : 0;
    a.build = i % 3;
    const rig = buildCharacter(a);
    rig.root.position.set((i - 2.5) * 1.1, 0, 0);
    scene.add(rig.root);
    rigs.push(rig);
  }
  const close = q.get('close');
  const yaw = Number(q.get('yaw') ?? 0);
  if (close !== null) {
    const r = rigs[Number(close)]!;
    camera.position.set(r.root.position.x + Math.sin(yaw) * 2.2, 1.3, Math.cos(yaw) * 2.2);
    camera.lookAt(r.root.position.x, 1.05, 0);
    if (q.get('face') === '1') {
      camera.position.set(r.root.position.x + Math.sin(yaw) * 0.9, 1.72, Math.cos(yaw) * 0.9);
      camera.lookAt(r.root.position.x, 1.68, 0);
    }
  } else {
    camera.position.set(0, 1.5, 8.2);
    camera.lookAt(0, 0.95, 0);
  }
  const t0 = performance.now();
  const loop = (now: number): void => {
    const t = q.has('t') ? Number(q.get('t')) : (now - t0) / 1000;
    rigs.forEach((r, i) => animateRig(r, close !== null ? (anims[Number(close)] ?? 'idle') : anims[i]!, t + i * 0.3, 3));
    fitToWindow(renderer, camera);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
