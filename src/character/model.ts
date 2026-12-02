import * as THREE from 'three';
import type { Anim } from '../core/state';
import { COLORS, HAIR_COLORS, SKIN_TONES, type Appearance } from './appearance';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  dispose(): void;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function flatMat(color: string, rough = 0.85): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: true });
    matCache.set(key, m);
  }
  return m;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function ball(r: number, mat: THREE.Material, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/** Draws the face (eyes, brows, mouth, facial hair) onto a transparent canvas. */
function faceTexture(a: Appearance): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const hair = HAIR_COLORS[a.hairColor] ?? '#222';
  const skin = SKIN_TONES[a.skin] ?? '#e0a87c';
  const ink = '#1d1510';
  const eyeY = 112;
  const ex = [92, 164];
  // eyes
  for (const x of ex) {
    g.save();
    g.translate(x, eyeY);
    switch (a.eyes) {
      case 1: // wide
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(0, 0, 17, 19, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(0, 2, 8, 0, Math.PI * 2); g.fill();
        break;
      case 2: // sleepy
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(0, 4, 14, 9, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(0, 6, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = shade(skin, 0.85); g.fillRect(-16, -10, 32, 12);
        break;
      case 3: // sharp
        g.fillStyle = '#fff';
        g.beginPath(); g.moveTo(-16, 2); g.quadraticCurveTo(0, -12, 16, 0); g.quadraticCurveTo(0, 10, -16, 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(1, 1, 6, 0, Math.PI * 2); g.fill();
        break;
      case 4: // shifty
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(0, 0, 14, 12, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(x < 128 ? 7 : 7, 1, 6, 0, Math.PI * 2); g.fill();
        break;
      case 5: // starry
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(0, 0, 15, 15, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(0, 1, 9, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-3, -3, 3.5, 0, Math.PI * 2); g.fill();
        break;
      default: // easygoing
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(0, 0, 14, 13, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(0, 1, 7, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  // brows
  g.strokeStyle = hair;
  g.lineCap = 'round';
  for (const [i, x] of ex.entries()) {
    const side = i === 0 ? -1 : 1;
    g.lineWidth = a.brows === 1 ? 9 : a.brows === 2 ? 3 : 6;
    g.beginPath();
    const y = eyeY - 26;
    if (a.brows === 3) { g.moveTo(x - 15 * side * -1, y - 6); g.lineTo(x + 15 * side * -1, y + 4); }
    else if (a.brows === 4) { g.moveTo(x - 15 * side * -1, y + 4); g.lineTo(x + 15 * side * -1, y - 6); }
    else { g.moveTo(x - 15, y); g.quadraticCurveTo(x, y - 7, x + 15, y); }
    g.stroke();
  }
  // facial hair (behind mouth)
  g.fillStyle = hair;
  if (a.facialHair === 1) {
    g.globalAlpha = 0.35;
    g.beginPath(); g.ellipse(128, 190, 70, 42, 0, 0, Math.PI); g.fill();
    g.globalAlpha = 1;
  } else if (a.facialHair === 2) {
    g.beginPath(); g.ellipse(128, 158, 30, 9, 0, 0, Math.PI * 2); g.fill();
  } else if (a.facialHair === 3) {
    g.beginPath(); g.ellipse(128, 158, 26, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(128, 196, 16, 18, 0, 0, Math.PI * 2); g.fill();
  } else if (a.facialHair === 4) {
    g.beginPath(); g.moveTo(52, 140); g.quadraticCurveTo(60, 236, 128, 240); g.quadraticCurveTo(196, 236, 204, 140);
    g.lineTo(184, 140); g.quadraticCurveTo(180, 200, 128, 204); g.quadraticCurveTo(76, 200, 72, 140); g.fill();
    g.beginPath(); g.ellipse(128, 160, 34, 10, 0, 0, Math.PI * 2); g.fill();
  }
  // mouth
  g.strokeStyle = ink;
  g.fillStyle = '#5a1f1a';
  g.lineWidth = 5;
  g.beginPath();
  const my = 176;
  switch (a.mouth) {
    case 1: g.moveTo(104, my - 4); g.quadraticCurveTo(128, my + 22, 152, my - 4); g.closePath(); g.fill(); g.stroke(); break;
    case 2: g.moveTo(110, my); g.lineTo(146, my); g.stroke(); break;
    case 3: g.moveTo(108, my + 6); g.quadraticCurveTo(128, my - 10, 148, my + 6); g.stroke(); break;
    case 4: g.ellipse(128, my, 11, 13, 0, 0, Math.PI * 2); g.fill(); g.stroke(); break;
    default: g.moveTo(108, my); g.quadraticCurveTo(132, my + 10, 150, my - 6); g.stroke();
  }
  // nose
  g.fillStyle = shade(skin, 0.82);
  g.beginPath(); g.ellipse(128, 142, 10, 7, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildHair(a: Appearance, headR: number, hairMat: THREE.Material, hatOn: boolean): THREE.Group {
  const g = new THREE.Group();
  const capTop = (scale: number, yOff = 0): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(headR * scale, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat);
    m.position.y = yOff;
    m.rotation.x = -0.18;
    m.castShadow = true;
    return m;
  };
  const back = (len: number): THREE.Mesh => box(headR * 1.9, len, headR * 0.5, hairMat, 0, headR * 0.2 - len / 2, -headR * 0.72);
  switch (a.hair) {
    case 0: break; // bald
    case 1: if (!hatOn) g.add(capTop(1.03)); break;
    case 2: if (!hatOn) g.add(capTop(1.08)); g.add(back(headR * 0.7)); break;
    case 3: if (!hatOn) { g.add(capTop(1.08)); g.add(box(headR * 0.9, headR * 0.25, headR * 1.2, hairMat, headR * 0.45, headR * 0.82, headR * 0.1)); } g.add(back(headR * 0.7)); break;
    case 4:
      if (!hatOn) {
        g.add(capTop(1.05));
        for (let i = 0; i < 7; i++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.22, headR * 0.6, 4), hairMat);
          const ang = (i / 7) * Math.PI * 2;
          cone.position.set(Math.cos(ang) * headR * 0.45, headR * 1.0, Math.sin(ang) * headR * 0.45 - headR * 0.1);
          cone.rotation.set(Math.sin(ang) * 0.5, 0, -Math.cos(ang) * 0.5);
          g.add(cone);
        }
      }
      break;
    case 5:
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const y = hatOn ? headR * 0.2 : headR * (0.55 + 0.25 * Math.sin(i * 1.7));
        g.add(ball(headR * 0.32, hairMat, Math.cos(ang) * headR * 0.8, y, Math.sin(ang) * headR * 0.8 - headR * 0.1, 0));
      }
      if (!hatOn) g.add(ball(headR * 0.5, hairMat, 0, headR * 0.95, -headR * 0.1, 0));
      break;
    case 6: if (!hatOn) g.add(ball(headR * 1.35, hairMat, 0, headR * 0.45, -headR * 0.2, 1)); else g.add(back(headR * 0.9)); break;
    case 7: if (!hatOn) { g.add(capTop(1.06)); g.add(ball(headR * 0.42, hairMat, 0, headR * 1.05, -headR * 0.55, 0)); } break;
    case 8: if (!hatOn) g.add(capTop(1.08)); g.add(back(headR * 2.2)); g.add(box(headR * 0.35, headR * 1.8, headR * 0.9, hairMat, -headR * 0.92, -headR * 0.3, -headR * 0.15)); g.add(box(headR * 0.35, headR * 1.8, headR * 0.9, hairMat, headR * 0.92, -headR * 0.3, -headR * 0.15)); break;
    case 9: if (!hatOn) g.add(box(headR * 0.35, headR * 0.6, headR * 1.9, hairMat, 0, headR * 1.05, -headR * 0.1)); break;
  }
  return g;
}

function buildHat(a: Appearance, headR: number): THREE.Group | null {
  if (a.hat === 0) return null;
  const g = new THREE.Group();
  const mat = flatMat(COLORS[a.hatColor] ?? '#333');
  if (a.hat === 1) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    dome.position.y = headR * 0.15;
    const brim = box(headR * 1.5, headR * 0.08, headR * 0.9, mat, 0, headR * 0.18, headR * 1.15);
    brim.rotation.x = 0.12;
    g.add(dome, brim, ball(headR * 0.1, mat, 0, headR * 1.25, 0, 0));
  } else {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.12, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
    dome.scale.y = 1.25;
    dome.position.y = headR * 0.05;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(headR * 1.14, headR * 1.14, headR * 0.3, 12), flatMat(shade(COLORS[a.hatColor] ?? '#333', 0.8)));
    cuff.position.y = headR * 0.2;
    g.add(dome, cuff);
  }
  return g;
}

function buildGlasses(a: Appearance, headR: number): THREE.Group | null {
  if (a.glasses === 0) return null;
  const g = new THREE.Group();
  const frame = flatMat(a.glasses === 3 ? '#111' : '#2a2a2a', 0.4);
  const z = headR * 0.98;
  const y = headR * 0.12;
  for (const x of [-headR * 0.36, headR * 0.36]) {
    if (a.glasses === 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.2, headR * 0.03, 4, 12), frame);
      ring.position.set(x, y, z);
      g.add(ring);
    } else if (a.glasses === 2) {
      g.add(box(headR * 0.42, headR * 0.05, headR * 0.05, frame, x, y + headR * 0.15, z));
      g.add(box(headR * 0.42, headR * 0.05, headR * 0.05, frame, x, y - headR * 0.15, z));
      g.add(box(headR * 0.05, headR * 0.3, headR * 0.05, frame, x - headR * 0.19, y, z));
      g.add(box(headR * 0.05, headR * 0.3, headR * 0.05, frame, x + headR * 0.19, y, z));
    } else {
      g.add(box(headR * 0.44, headR * 0.26, headR * 0.05, flatMat('#0d0d12', 0.2), x, y, z));
    }
  }
  g.add(box(headR * 0.3, headR * 0.04, headR * 0.04, frame, 0, y + headR * 0.08, z));
  return g;
}

/** Builds a stylized low-poly character ~1.8 m tall facing +Z. */
export function buildCharacter(a: Appearance): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skinHex = SKIN_TONES[a.skin] ?? '#e0a87c';
  const skin = flatMat(skinHex);
  const topHex = COLORS[a.topColor] ?? '#3f8f4f';
  const top = flatMat(topHex);
  const pants = flatMat(COLORS[a.pantsColor] ?? '#2a3b5a');
  const shoes = flatMat(COLORS[a.shoesColor] ?? '#2b2b2e');
  const hairMat = flatMat(HAIR_COLORS[a.hairColor] ?? '#3b2516');
  const widthK = [0.86, 1, 1.18][a.build] ?? 1;
  const legH = 0.82;
  const torsoH = 0.56;
  const torsoW = 0.46 * widthK;
  const torsoD = 0.26 * (0.9 + widthK * 0.1);

  // legs (pivot at hip)
  const makeLeg = (side: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * torsoW * 0.26, legH, 0);
    const lw = 0.16 * (0.9 + widthK * 0.1);
    if (a.pantsStyle === 2) {
      leg.add(box(lw + 0.02, 0.32, lw + 0.02, pants, 0, -0.16, 0));
      leg.add(box(lw - 0.02, 0.44, lw - 0.02, skin, 0, -0.54, 0));
    } else {
      const extra = a.pantsStyle === 1 ? 0.03 : 0;
      leg.add(box(lw + extra, legH - 0.08, lw + extra, pants, 0, -(legH - 0.08) / 2, 0));
      if (a.pantsStyle === 1) leg.add(box(0.05, 0.12, 0.1, flatMat(shade(COLORS[a.pantsColor] ?? '#555', 0.8)), side * (lw / 2 + 0.03), -0.42, 0));
    }
    leg.add(box(lw + 0.02, 0.09, 0.27, shoes, 0, -legH + 0.045, 0.04));
    body.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // torso
  const torso = new THREE.Group();
  torso.position.y = legH;
  body.add(torso);
  torso.add(box(torsoW * 0.96, 0.14, torsoD, pants, 0, 0.05, 0)); // waist / belt line
  torso.add(box(torsoW, torsoH - 0.06, torsoD, top, 0, 0.06 + (torsoH - 0.06) / 2, 0));
  if (a.topStyle === 1) {
    torso.add(box(torsoW * 0.55, 0.13, 0.03, flatMat(shade(topHex, 0.85)), 0, 0.2, torsoD / 2 + 0.01));
    torso.add(box(torsoW * 0.7, 0.16, 0.14, top, 0, torsoH - 0.02, -torsoD / 2 - 0.02)); // hood
  } else if (a.topStyle === 2) {
    torso.add(box(torsoW * 0.32, torsoH - 0.1, 0.02, flatMat(COLORS[(a.topColor + 6) % 12] ?? '#ddd'), 0, 0.06 + (torsoH - 0.06) / 2, torsoD / 2 + 0.005));
    torso.add(box(torsoW * 1.02, 0.08, torsoD * 1.05, flatMat(shade(topHex, 0.8)), 0, torsoH - 0.03, 0));
  } else if (a.topStyle === 3) {
    torso.add(box(torsoW * 0.98, 0.1, torsoD * 0.98, skin, 0, torsoH - 0.03, 0));
  }
  // neck + head
  torso.add(box(0.12, 0.1, 0.12, skin, 0, torsoH + 0.04, 0));
  const head = new THREE.Group();
  head.position.y = torsoH + 0.06;
  torso.add(head);
  const headR = 0.2;
  const shape = new THREE.Group();
  shape.position.y = headR * 1.02;
  const shapeScale: [number, number, number] = a.face === 1 ? [1.05, 0.98, 1.0] : a.face === 2 ? [0.94, 1.14, 0.98] : [1, 1, 1];
  shape.scale.set(...shapeScale);
  head.add(shape);
  const skull = a.face === 1
    ? new THREE.Mesh(new THREE.BoxGeometry(headR * 1.85, headR * 1.95, headR * 1.85, 1, 1, 1), skin)
    : new THREE.Mesh(new THREE.IcosahedronGeometry(headR, 2), skin);
  skull.castShadow = true;
  shape.add(skull);
  const ears = [-1, 1].map((s) => ball(headR * 0.2, skin, s * headR * (a.face === 1 ? 0.95 : 0.98), 0, 0, 0));
  shape.add(...ears);
  const faceTex = faceTexture(a);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false });
  const facePatch = a.face === 1
    ? new THREE.Mesh(new THREE.PlaneGeometry(headR * 1.8, headR * 1.8), faceMat)
    : new THREE.Mesh(new THREE.SphereGeometry(headR * 1.015, 16, 12, Math.PI / 2 - 0.95, 1.9, 0.55, 1.95), faceMat);
  if (a.face === 1) facePatch.position.z = headR * 0.93;
  shape.add(facePatch);
  const hat = buildHat(a, headR);
  shape.add(buildHair(a, headR, hairMat, !!hat));
  if (hat) shape.add(hat);
  const glasses = buildGlasses(a, headR);
  if (glasses) shape.add(glasses);

  // arms (pivot at shoulder)
  const makeArm = (side: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (torsoW / 2 + 0.07), legH + torsoH - 0.05, 0);
    const aw = 0.12 * (0.92 + widthK * 0.08);
    const sleeveLong = a.topStyle === 1 || a.topStyle === 2;
    const upperMat = a.topStyle === 3 ? skin : top;
    arm.add(box(aw + 0.02, 0.3, aw + 0.02, upperMat, 0, -0.15, 0));
    arm.add(box(aw, 0.28, aw, sleeveLong ? top : skin, 0, -0.43, 0));
    arm.add(ball(aw * 0.62, skin, 0, -0.62, 0.01, 0));
    body.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  return {
    root,
    body,
    head,
    torso,
    armL,
    armR,
    legL,
    legR,
    dispose() {
      faceTex.dispose();
      faceMat.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}

/** Procedural animation. `t` is time in seconds, `speed` is horizontal speed in m/s. */
export function animateRig(rig: CharacterRig, anim: Anim, t: number, speed: number): void {
  let swing = 0;
  let bob = 0;
  let crouch = 0;
  if (anim === 'walk' || anim === 'run' || (anim === 'crouch' && speed > 0.3)) {
    const freq = anim === 'run' ? 11 : 7.5;
    const amp = anim === 'run' ? 0.95 : 0.6;
    swing = Math.sin(t * freq) * amp;
    bob = Math.abs(Math.cos(t * freq)) * (anim === 'run' ? 0.06 : 0.03);
  }
  if (anim === 'crouch') crouch = 1;
  rig.legL.rotation.x = swing - crouch * 0.9;
  rig.legR.rotation.x = -swing - crouch * 0.9;
  rig.armL.rotation.x = -swing * 0.8;
  rig.armR.rotation.x = swing * 0.8;
  rig.armL.rotation.z = -0.06;
  rig.armR.rotation.z = 0.06;
  rig.body.position.y = bob - crouch * 0.3;
  rig.torso.rotation.x = crouch * 0.35;
  rig.legL.position.z = crouch * 0.1;
  rig.legR.position.z = crouch * 0.1;
  if (anim === 'jump') {
    rig.legL.rotation.x = 0.6;
    rig.legR.rotation.x = -0.2;
    rig.armL.rotation.x = -2.4;
    rig.armR.rotation.x = -2.4;
  }
  if (anim === 'idle') {
    rig.torso.scale.y = 1 + Math.sin(t * 2) * 0.008;
    rig.armL.rotation.z = -0.08 - Math.sin(t * 2) * 0.02;
    rig.armR.rotation.z = 0.08 + Math.sin(t * 2) * 0.02;
  } else {
    rig.torso.scale.y = 1;
  }
}
