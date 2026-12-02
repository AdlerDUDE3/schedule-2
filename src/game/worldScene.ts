import * as THREE from 'three';
import type { GameTime } from '../core/clock';
import { type Quality } from '../render/renderer';
import { Sky } from '../render/sky';
import { buildCity, type City } from '../world/city';
import { LAYOUT } from '../world/layout';
import { RemotePlayers } from '../world/remotePlayers';

/** The 3D world shared by every screen that shows the town: scene, camera, city, sky, other players. */
export interface WorldScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  city: City;
  sky: Sky;
  remotes: RemotePlayers;
  /** Updates sky/night effects for the given time; `focus` is the local player's position. */
  tick(time: GameTime, focus: THREE.Vector3, dt: number): void;
  dispose(): void;
}

export function createWorldScene(quality: Quality): WorldScene {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 1200);
  scene.add(camera);
  const city = buildCity(LAYOUT, quality);
  scene.add(city.group);
  const sky = new Sky(scene);
  sky.setShadowQuality(quality);
  const remotes = new RemotePlayers(scene);
  let lastNight = -1;
  return {
    scene,
    camera,
    city,
    sky,
    remotes,
    tick(time, focus, dt) {
      sky.update(time, focus);
      if (Math.abs(sky.night - lastNight) > 0.005) {
        lastNight = sky.night;
        city.setNight(sky.night);
      }
      remotes.update(dt);
    },
    dispose() {
      remotes.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    },
  };
}
