import * as THREE from 'three';
import { Sfx } from '../audio/sfx';
import { PostFx } from '../render/post';
import { fitToWindow } from '../render/renderer';
import { Sky } from '../render/sky';
import { PALETTE } from '../render/style';
import { Batcher, makeSign } from '../world/builders';
import { pineGeometry } from '../world/city';
import { buildRvBody } from '../world/rv';
import type { Quality } from './settings';

export const INTRO_LENGTH = 35;
const SPEED = 17;
/** Where the welcome sign stands: the RV passes it ~29.5 s in. */
const SIGN_X = 420 - SPEED * 29.5;

/** Radio news over the drive. Original copy. */
const SUBTITLES: [number, number, string][] = [
  [1.5, 6, "…that was \"Gravel Road Heart.\" You're on KBAY 88.1, the voice of the Bay. Time for the news."],
  [6.5, 12, "The Harbor Canning Company closes its doors Friday. Four hundred jobs, gone. The plant had been open since 1952."],
  [12.5, 17.5, 'Unemployment in Blackwater Bay has now hit its highest level in thirty years.'],
  [18, 24, "And at City Hall, Councilman Ray Pruitt says the road-repair money spent on his fishing boat was \"an accounting misunderstanding.\""],
  [24.5, 30, "Police say the new county drug task force, led by Detective Harlan Voss, will be — quote — \"very, very visible.\""],
  [30.5, 33.5, "Stay with us. More music after this."],
];

/** A sunset drive into Blackwater Bay, built for the scene: highway, pines, the RV, a far-off city. */
function buildScene(quality: Quality): { scene: THREE.Scene; rv: THREE.Group; sky: Sky; dispose(): void } {
  const scene = new THREE.Scene();
  const sky = new Sky(scene);
  sky.setShadowQuality(quality === 'low' ? 'low' : 'medium');
  const disposables: { dispose(): void }[] = [];
  const bt = new Batcher();
  // ground + road (driving toward -X, into the sunset)
  bt.box(1400, 0.1, 400, -200, -0.05, 0, 'paint', '#6a8f4e');
  bt.box(1400, 0.06, 8, -200, 0.03, 0, 'asphalt', '#ffffff');
  bt.box(1400, 0.04, 1.2, -200, 0.02, 4.6, 'gravel', '#b8ab92');
  bt.box(1400, 0.04, 1.2, -200, 0.02, -4.6, 'gravel', '#b8ab92');
  for (let x = 480; x > -880; x -= 9) bt.box(3.5, 0.01, 0.16, x, 0.065, 0, 'paint', '#e8b23a');
  for (const z of [-3.7, 3.7]) bt.box(1400, 0.01, 0.14, -200, 0.065, z, 'paint', '#f4f1e8');
  // guard rail along the near side, posts every 4 m
  bt.box(1400, 0.25, 0.08, -200, 0.65, -5.6, 'paint', '#b8bcc2');
  for (let x = 480; x > -880; x -= 4) bt.box(0.12, 0.7, 0.12, x, 0.35, -5.6, 'paint', '#7d8288');
  // telephone poles on the far side
  for (let x = 470; x > -880; x -= 38) {
    bt.box(0.3, 9, 0.3, x, 4.5, 8, 'wood', '#6b4a32');
    bt.box(2.4, 0.18, 0.18, x, 8.4, 8, 'wood', '#6b4a32');
  }
  // the city on the horizon: dark blocks with a few lit windows
  const city = new Batcher();
  const r = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  for (let i = 0; i < 40; i++) {
    const w = 10 + r() * 20;
    const h = 14 + r() * 50;
    const z = -40 + (i - 20) * 9 + r() * 6;
    const x = -1000 - r() * 80;
    city.box(w, h, w, x, h / 2, z, 'paint', '#2e3346');
    for (let k = 0; k < 6; k++) if (r() > 0.35) city.box(0.4, 1.4, 1.6, x + w / 2 + 0.1, 3 + r() * (h - 6), z + (r() - 0.5) * w * 0.8, 'glow', '#ffd58a');
  }
  const cityGroup = city.build();
  scene.add(cityGroup);
  // hills between
  for (let i = 0; i < 12; i++) {
    const h = 30 + r() * 40;
    bt.add(new THREE.ConeGeometry(70 + r() * 50, h, 12), 'paint', '#55735f', new THREE.Matrix4().makeTranslation(-500 - r() * 400, h / 2 - 4, (r() < 0.5 ? -1 : 1) * (120 + r() * 120)));
  }
  // the welcome sign, on the right shoulder near the end of the drive
  const signPost = new THREE.Matrix4().makeTranslation(SIGN_X, 0, -9);
  bt.box(0.2, 2.2, 0.2, -1.6, 1.1, 0, 'wood', '#6b4a32', signPost);
  bt.box(0.2, 2.2, 0.2, 1.6, 1.1, 0, 'wood', '#6b4a32', signPost);
  const sign = makeSign({ text: 'WELCOME TO\nBLACKWATER BAY\nPop. 41,208', bg: '#2a5a43', fg: '#f4efe0', w: 4.2, h: 2.2, glow: true, matrix: new THREE.Matrix4().makeTranslation(SIGN_X, 3.1, -9.1).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - 0.25)) });
  scene.add(sign);
  scene.add(bt.build());
  // pines on both sides (instanced)
  const pine = pineGeometry();
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const count = quality === 'low' ? 500 : 900;
  const trees = new THREE.InstancedMesh(pine, pineMat, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const x = 480 - r() * 1360;
    const z = side * (11 + r() * r() * 90);
    if (Math.abs(x - SIGN_X - 8) < 22 && z < 0 && z > -40) continue; // keep the sign shot clear
    const s = 0.8 + r() * 0.7;
    m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6), new THREE.Vector3(s, s * (0.9 + r() * 0.3), s));
    trees.setMatrixAt(i, m);
  }
  trees.castShadow = quality !== 'low';
  trees.receiveShadow = true;
  scene.add(trees);
  // the RV (cab at -X = driving direction)
  const rvB = new Batcher();
  buildRvBody(rvB, new THREE.Matrix4());
  const rv = rvB.build();
  rv.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  scene.add(rv);
  // headlight beams
  const beam = new THREE.SpotLight('#ffe9b8', 30, 40, 0.5, 0.6, 1.5);
  beam.position.set(-3.8, 1.1, 0);
  beam.target.position.set(-20, 0, 0);
  rv.add(beam, beam.target);
  disposables.push(pine, pineMat);
  return {
    scene,
    rv,
    sky,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mt of mats) {
            (mt as THREE.MeshStandardMaterial).map?.dispose();
            mt.dispose();
          }
        }
      });
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Plays the intro: three camera cuts of the RV driving into Blackwater Bay at sunset, letterboxed,
 * with radio-news subtitles over the lo-fi radio. Space or Esc skips. Resolves when done.
 */
export function playIntro(renderer: THREE.WebGLRenderer, ui: HTMLElement, quality: Quality, startAt = 0): Promise<void> {
  return new Promise((resolve) => {
    const { scene, rv, sky, dispose } = buildScene(quality);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1600);
    const post = new PostFx(renderer, scene, camera, quality);
    const root = document.createElement('div');
    root.className = 'cine';
    root.dataset.testid = 'cinematic';
    root.innerHTML = '<div class="cine-bar top"></div><div class="cine-bar bottom"></div><div class="cine-radio">📻 KBAY 88.1</div><div class="cine-sub"></div><div class="cine-skip">Space — skip</div><div class="cine-fade on"></div>';
    ui.appendChild(root);
    const sub = root.querySelector('.cine-sub') as HTMLDivElement;
    const fade = root.querySelector('.cine-fade') as HTMLDivElement;
    requestAnimationFrame(() => fade.classList.remove('on'));
    Sfx.ambience('none');
    Sfx.radio(true);
    let t = startAt;
    let last = performance.now();
    let raf = 0;
    let ending = false;
    const target = new THREE.Vector3();
    const rvPos = (time: number) => new THREE.Vector3(420 - time * SPEED, 0, -2); // right-hand lane

    const finish = (): void => {
      if (ending) return;
      ending = true;
      fade.classList.add('on');
      setTimeout(() => {
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey);
        Sfx.radio(false);
        post.dispose();
        dispose();
        root.remove();
        resolve();
      }, 700);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);

    const frame = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const p = rvPos(t);
      rv.position.copy(p);
      rv.position.y = Math.sin(t * 9) * 0.015; // road rumble
      rv.rotation.x = Math.sin(t * 5.3) * 0.004;
      // three cuts
      if (t < 12) {
        // high and behind, drifting closer, looking down the road at the sunset and the city
        const k = t / 12;
        camera.position.set(p.x + 34 - k * 10, 25 - k * 9, p.z - 16 + k * 5);
        target.set(p.x - 16, 0, p.z);
      } else if (t < 22) {
        // low tracking shot from the roadside, pines whipping past
        const k = (t - 12) / 10;
        camera.position.set(p.x + 4 - k * 6, 1.2, p.z - 7);
        target.set(p.x - 1, 1.6, p.z);
      } else {
        // locked off by the welcome sign; the RV rolls past
        camera.position.set(SIGN_X + 16, 1.7, -14);
        target.copy(p).setY(1.8);
        target.lerp(new THREE.Vector3(SIGN_X, 2.6, -9), 0.4);
      }
      camera.lookAt(target);
      sky.update({ day: 1, minutes: 1158 + t * 0.35 }, p);
      sky.fog.near = 160;
      sky.fog.far = 1500;
      const line = SUBTITLES.find(([a, b]) => t >= a && t < b);
      const text = line ? line[2] : '';
      if (sub.textContent !== text) {
        sub.textContent = text;
        sub.classList.toggle('on', !!text);
      }
      fitToWindow(renderer, camera);
      post.render();
      if (t >= INTRO_LENGTH - 1.5) finish();
      if (!ending || t < INTRO_LENGTH) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
