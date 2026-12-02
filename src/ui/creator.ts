import * as THREE from 'three';
import { COLORS, EYE_COLORS, HAIR_COLORS, OPTION_COUNTS, OPTION_LABELS, SKIN_TONES, randomAppearance, saveLocalAppearance, validateAppearance, type Appearance } from '../character/appearance';
import { animateRig, buildCharacter, type CharacterRig } from '../character/model';
import { fitToWindow } from '../render/renderer';
import { el } from './dom';

type Key = keyof typeof OPTION_COUNTS;

const SECTIONS: { title: string; rows: { key: Key; label: string; palette?: string[] }[] }[] = [
  { title: 'Body', rows: [{ key: 'build', label: 'Build' }, { key: 'skin', label: 'Skin', palette: SKIN_TONES }] },
  { title: 'Face', rows: [{ key: 'face', label: 'Head' }, { key: 'eyes', label: 'Eyes' }, { key: 'eyeColor', label: 'Eye color', palette: EYE_COLORS }, { key: 'brows', label: 'Brows' }, { key: 'mouth', label: 'Mouth' }, { key: 'facialHair', label: 'Facial hair' }] },
  { title: 'Hair', rows: [{ key: 'hair', label: 'Style' }, { key: 'hairColor', label: 'Color', palette: HAIR_COLORS }] },
  { title: 'Clothes', rows: [{ key: 'topStyle', label: 'Top' }, { key: 'topColor', label: 'Top color', palette: COLORS }, { key: 'pantsStyle', label: 'Pants' }, { key: 'pantsColor', label: 'Pants color', palette: COLORS }, { key: 'shoesColor', label: 'Shoes', palette: COLORS }] },
  { title: 'Extras', rows: [{ key: 'hat', label: 'Hat' }, { key: 'hatColor', label: 'Hat color', palette: COLORS }, { key: 'glasses', label: 'Glasses' }] },
];

/** Shows the character creator and resolves with the saved appearance. */
export function runCreator(renderer: THREE.WebGLRenderer, ui: HTMLElement, initial: Appearance | null): Promise<Appearance> {
  return new Promise((resolve) => {
    let a = validateAppearance(initial ?? randomAppearance(Math.random));
    const scene = new THREE.Scene();
    // warm dusk backdrop, like the evening you arrive at Pinecrest
    const bg = document.createElement('canvas');
    bg.width = 4;
    bg.height = 256;
    const bgc = bg.getContext('2d')!;
    const grd = bgc.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#2c3556');
    grd.addColorStop(0.55, '#7a5a78');
    grd.addColorStop(1, '#e39a64');
    bgc.fillStyle = grd;
    bgc.fillRect(0, 0, 4, 256);
    const bgTex = new THREE.CanvasTexture(bg);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = bgTex;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    const hemi = new THREE.HemisphereLight('#ffeedd', '#5a4638', 2.1);
    const key = new THREE.DirectionalLight('#ffd9a8', 3.0);
    key.position.set(2, 4, 3);
    key.castShadow = true;
    const rim = new THREE.DirectionalLight('#9fc0ff', 1.8);
    rim.position.set(-3, 2, -3);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.45, 0.08, 48), new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 }));
    floor.position.y = -0.04;
    floor.receiveShadow = true;
    scene.add(hemi, key, rim, floor);
    let rig: CharacterRig | null = null;
    const turntable = new THREE.Group();
    scene.add(turntable);
    const rebuild = (): void => {
      if (rig) {
        turntable.remove(rig.root);
        rig.dispose();
      }
      rig = buildCharacter(a);
      turntable.add(rig.root);
    };
    rebuild();

    const root = el('div', 'creator');
    const panel = el('div', 'creator-panel');
    const heading = el('h1', 'creator-title', 'Create your character');
    const nameRow = el('label', 'creator-name');
    nameRow.append(el('span', '', 'Name'));
    const nameInput = el('input') as HTMLInputElement;
    nameInput.maxLength = 16;
    nameInput.value = a.name === 'Player' ? '' : a.name;
    nameInput.placeholder = 'Your name';
    nameInput.addEventListener('input', () => {
      a = validateAppearance({ ...a, name: nameInput.value });
    });
    nameRow.append(nameInput);
    panel.append(heading, nameRow);
    const refreshers: (() => void)[] = [];
    for (const section of SECTIONS) {
      panel.append(el('h2', 'creator-section', section.title));
      for (const row of section.rows) {
        const r = el('div', 'creator-row');
        r.append(el('span', 'creator-label', row.label));
        if (row.palette) {
          const sw = el('div', 'swatches');
          row.palette.forEach((color, i) => {
            const b = el('button', 'swatch') as HTMLButtonElement;
            b.style.background = color;
            b.title = `${row.label} ${i + 1}`;
            b.addEventListener('click', () => {
              a = { ...a, [row.key]: i };
              rebuild();
              refresh();
            });
            sw.append(b);
          });
          r.append(sw);
          refreshers.push(() => sw.querySelectorAll('.swatch').forEach((b, i) => b.classList.toggle('on', a[row.key] === i)));
        } else {
          const prev = el('button', 'arrow', '◀') as HTMLButtonElement;
          const value = el('span', 'creator-value');
          const next = el('button', 'arrow', '▶') as HTMLButtonElement;
          const step = (d: number): void => {
            const n = OPTION_COUNTS[row.key];
            a = { ...a, [row.key]: (a[row.key] + d + n) % n };
            rebuild();
            refresh();
          };
          prev.addEventListener('click', () => step(-1));
          next.addEventListener('click', () => step(1));
          r.append(prev, value, next);
          refreshers.push(() => {
            value.textContent = OPTION_LABELS[row.key]?.[a[row.key]] ?? String(a[row.key] + 1);
          });
        }
        panel.append(r);
      }
    }
    const buttons = el('div', 'creator-buttons');
    const rand = el('button', 'btn', '🎲 Randomize') as HTMLButtonElement;
    const done = el('button', 'btn primary', 'Continue ▶') as HTMLButtonElement;
    done.dataset.testid = 'creator-continue';
    rand.addEventListener('click', () => {
      a = randomAppearance(Math.random, a.name);
      rebuild();
      refresh();
    });
    buttons.append(rand, done);
    panel.append(buttons);
    const hint = el('div', 'creator-hint', 'Drag to rotate');
    root.append(panel, hint);
    ui.append(root);
    const refresh = (): void => refreshers.forEach((f) => f());
    refresh();

    const fixedYaw = new URLSearchParams(location.search).get('creatorYaw');
    let yaw = fixedYaw !== null ? Number(fixedYaw) : 0.5;
    let dragging = false;
    let lastX = 0;
    const canvas = renderer.domElement;
    const onDown = (e: PointerEvent): void => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent): void => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.01;
      lastX = e.clientX;
    };
    const onUp = (): void => {
      dragging = false;
    };
    canvas.addEventListener('pointerdown', onDown);
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);

    let raf = 0;
    const t0 = performance.now();
    const frame = (): void => {
      fitToWindow(renderer, camera);
      // Frame the character on the right side of the screen, clear of the panel.
      const wide = innerWidth > 800;
      camera.position.set(wide ? -1.3 : 0, 1.2, 5.6);
      camera.lookAt(wide ? -1.3 : 0, 0.95, 0);
      turntable.position.x = 0;
      if (!dragging && fixedYaw === null) yaw += 0.004;
      turntable.rotation.y = yaw;
      const t = (performance.now() - t0) / 1000;
      if (rig) animateRig(rig, 'idle', t, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    frame();

    done.addEventListener('click', () => {
      a = validateAppearance({ ...a, name: nameInput.value });
      saveLocalAppearance(a);
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      rig?.dispose();
      root.remove();
      resolve(a);
    });
  });
}
