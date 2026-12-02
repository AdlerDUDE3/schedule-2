import * as THREE from 'three';
import type { Anim } from '../core/state';
import { shade, smoothMat } from '../render/style';
import { COLORS, EYE_COLORS, HAIR_COLORS, SKIN_TONES, type Appearance } from './appearance';

/**
 * Original Supply X character: slim cartoon body, smooth rounded shapes,
 * round head with soft cheeks and ears, big drawn eyes with colored irises.
 */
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

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const capsule = (r: number, len: number) => cached(`cap|${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10));
const sphere = (r: number) => cached(`sph|${r}`, () => new THREE.SphereGeometry(r, 18, 14));

/** Lathe profile: [radius, y] pairs, flattened front-to-back by `depth`. */
function lathe(key: string, pts: [number, number][], depth: number): THREE.BufferGeometry {
  return cached(`lathe|${key}|${depth}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 18);
    g.scale(1, 1, depth);
    g.computeVertexNormals();
    return g;
  });
}

/** Draws eyes, brows, nose, mouth and facial hair on a transparent canvas. */
function faceTexture(a: Appearance): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const hair = HAIR_COLORS[a.hairColor] ?? '#222';
  const skin = SKIN_TONES[a.skin] ?? '#e0a87c';
  const iris = EYE_COLORS[a.eyeColor] ?? '#5b3a24';
  const ink = '#1d1510';
  const eyeY = 118;
  const ex = [92, 164];
  ex.forEach((x, i) => {
    g.save();
    g.translate(x, eyeY);
    const w = a.eyes === 1 ? 26 : 23;
    const h = a.eyes === 1 ? 30 : a.eyes === 3 ? 17 : 26;
    if (a.eyes === 2) {
      // happy closed arcs
      g.strokeStyle = ink;
      g.lineWidth = 6;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, 6, 15, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
      g.restore();
      return;
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = ink;
    g.lineWidth = 3.5;
    g.beginPath();
    g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    const off = a.eyes === 4 ? 9 : 0;
    g.save();
    g.beginPath();
    g.ellipse(0, 0, w - 1.5, h - 1.5, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = iris;
    g.beginPath();
    g.arc(off, 4, a.eyes === 1 ? 17 : 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ink;
    g.beginPath();
    g.arc(off, 4, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(off - 5, -3, a.eyes === 5 ? 7 : 4.5, 0, Math.PI * 2);
    g.fill();
    if (a.eyes === 5) {
      g.beginPath();
      g.arc(off + 5, 8, 2.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.restore();
  });
  // brows
  g.strokeStyle = hair;
  g.lineCap = 'round';
  ex.forEach((x, i) => {
    const s = i === 0 ? -1 : 1;
    g.lineWidth = a.brows === 1 ? 10 : a.brows === 2 ? 4 : 7;
    const y = eyeY - 34;
    g.beginPath();
    if (a.brows === 3) {
      g.moveTo(x + 16 * s, y - 7);
      g.lineTo(x - 16 * s, y + 5);
    } else if (a.brows === 4) {
      g.moveTo(x + 16 * s, y + 5);
      g.lineTo(x - 16 * s, y - 7);
    } else {
      g.moveTo(x - 17, y + 2);
      g.quadraticCurveTo(x, y - 8, x + 17, y + 2);
    }
    g.stroke();
  });
  // nose
  g.strokeStyle = shade(skin, 0.7);
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(124, 140);
  g.quadraticCurveTo(136, 152, 124, 158);
  g.stroke();
  // facial hair
  g.fillStyle = hair;
  if (a.facialHair === 1) {
    g.globalAlpha = 0.3;
    g.beginPath();
    g.ellipse(128, 196, 66, 40, 0, 0, Math.PI);
    g.fill();
    g.globalAlpha = 1;
  } else if (a.facialHair === 2) {
    g.beginPath();
    g.ellipse(128, 170, 28, 8, 0, 0, Math.PI * 2);
    g.fill();
  } else if (a.facialHair === 3) {
    g.beginPath();
    g.ellipse(128, 168, 24, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(128, 206, 15, 17, 0, 0, Math.PI * 2);
    g.fill();
  } else if (a.facialHair === 4) {
    g.beginPath();
    g.moveTo(56, 150);
    g.quadraticCurveTo(62, 244, 128, 246);
    g.quadraticCurveTo(194, 244, 200, 150);
    g.lineTo(182, 152);
    g.quadraticCurveTo(178, 208, 128, 210);
    g.quadraticCurveTo(78, 208, 74, 152);
    g.fill();
    g.beginPath();
    g.ellipse(128, 170, 32, 9, 0, 0, Math.PI * 2);
    g.fill();
  }
  // mouth
  g.strokeStyle = ink;
  g.fillStyle = '#6b2420';
  g.lineWidth = 5;
  g.lineCap = 'round';
  const my = 186;
  g.beginPath();
  switch (a.mouth) {
    case 1:
      g.moveTo(102, my - 6);
      g.quadraticCurveTo(128, my + 24, 154, my - 6);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(110, my - 5, 36, 6);
      break;
    case 2:
      g.moveTo(112, my);
      g.lineTo(144, my);
      g.stroke();
      break;
    case 3:
      g.moveTo(108, my + 6);
      g.quadraticCurveTo(128, my - 8, 148, my + 6);
      g.stroke();
      break;
    case 4:
      g.ellipse(128, my, 10, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      break;
    default:
      g.moveTo(108, my - 2);
      g.quadraticCurveTo(130, my + 12, 150, my - 6);
      g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const HEAD_R = 0.19;

function buildHair(a: Appearance, mat: THREE.Material, hatOn: boolean): THREE.Group {
  const g = new THREE.Group();
  const R = HEAD_R;
  const cap = (scale: number, thetaLen = 0.46, tilt = -0.22): THREE.Mesh => {
    const m = mesh(cached(`cap|${scale}|${thetaLen}`, () => new THREE.SphereGeometry(R * scale, 20, 10, 0, Math.PI * 2, 0, Math.PI * thetaLen)), mat);
    m.rotation.x = tilt;
    return m;
  };
  const backPanel = (len: number): THREE.Mesh => {
    const m = mesh(cached(`hb|${len}`, () => new THREE.CapsuleGeometry(R * 0.85, len, 4, 12)), mat, 0, -len * 0.45, -R * 0.42);
    m.scale.set(1.05, 1, 0.55);
    return m;
  };
  switch (a.hair) {
    case 0:
      break;
    case 1:
      if (!hatOn) g.add(cap(1.025, 0.5));
      break;
    case 2:
      if (!hatOn) g.add(cap(1.07, 0.5));
      g.add(backPanel(0.04));
      break;
    case 3:
      if (!hatOn) {
        g.add(cap(1.07, 0.5));
        const swoop = mesh(sphere(R * 0.55), mat, R * 0.35, R * 0.78, R * 0.38);
        swoop.scale.set(1.2, 0.5, 0.9);
        g.add(swoop);
      }
      g.add(backPanel(0.04));
      break;
    case 4:
      if (!hatOn) {
        g.add(cap(1.05, 0.5));
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const cone = mesh(cached('spike', () => new THREE.ConeGeometry(R * 0.2, R * 0.75, 8)), mat, Math.cos(ang) * R * 0.5, R * 0.95, Math.sin(ang) * R * 0.5 - R * 0.1);
          cone.rotation.set(Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55);
          g.add(cone);
        }
      }
      break;
    case 5:
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const y = hatOn ? R * 0.05 : R * (0.5 + 0.28 * Math.sin(i * 1.9));
        g.add(mesh(sphere(R * 0.3), mat, Math.cos(ang) * R * 0.82, y, Math.sin(ang) * R * 0.82 - R * 0.12));
      }
      if (!hatOn) g.add(mesh(sphere(R * 0.62), mat, 0, R * 0.78, -R * 0.1));
      break;
    case 6:
      if (!hatOn) g.add(mesh(sphere(R * 1.42), mat, 0, R * 0.42, -R * 0.22));
      else g.add(backPanel(0.06));
      break;
    case 7:
      if (!hatOn) {
        g.add(cap(1.06, 0.5));
        g.add(mesh(sphere(R * 0.42), mat, 0, R * 1.0, -R * 0.62));
      }
      break;
    case 8:
      if (!hatOn) g.add(cap(1.08, 0.52));
      g.add(backPanel(0.26));
      for (const s of [-1, 1]) {
        const side = mesh(cached('lside', () => new THREE.CapsuleGeometry(R * 0.28, 0.24, 4, 8)), mat, s * R * 0.88, -R * 0.45, -R * 0.08);
        side.scale.set(0.8, 1, 1.3);
        g.add(side);
      }
      break;
    case 9:
      if (!hatOn) {
        const strip = mesh(cached('mohawk', () => new THREE.CapsuleGeometry(R * 0.16, R * 1.5, 4, 8)), mat, 0, R * 0.95, -R * 0.05);
        strip.rotation.x = Math.PI / 2;
        strip.scale.set(1, 1, 2.2);
        g.add(strip);
      }
      break;
  }
  return g;
}

function buildHat(a: Appearance): THREE.Group | null {
  if (a.hat === 0) return null;
  const R = HEAD_R;
  const g = new THREE.Group();
  const color = COLORS[a.hatColor] ?? '#333';
  const mat = smoothMat(color);
  if (a.hat === 1) {
    const dome = mesh(cached('capdome', () => new THREE.SphereGeometry(R * 1.1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), mat, 0, R * 0.1);
    dome.rotation.x = -0.12;
    const brim = mesh(cached('brim', () => new THREE.CylinderGeometry(R * 0.85, R * 0.85, 0.012, 20, 1, false, -Math.PI / 2, Math.PI)), smoothMat(shade(color, 0.85)), 0, R * 0.2, R * 0.82);
    brim.scale.set(1, 1, 0.8);
    brim.rotation.x = 0.1;
    g.add(dome, brim, mesh(sphere(R * 0.09), mat, 0, R * 1.2, 0));
  } else {
    const dome = mesh(cached('beanie', () => new THREE.SphereGeometry(R * 1.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), mat, 0, R * 0.02);
    dome.scale.y = 1.2;
    const cuff = mesh(cached('cuff', () => new THREE.TorusGeometry(R * 1.08, R * 0.13, 8, 24)), smoothMat(shade(color, 0.82)), 0, R * 0.18);
    cuff.rotation.x = Math.PI / 2;
    g.add(dome, cuff);
  }
  return g;
}

function buildGlasses(a: Appearance): THREE.Group | null {
  if (a.glasses === 0) return null;
  const R = HEAD_R;
  const g = new THREE.Group();
  const frame = smoothMat('#22232a', 0.4);
  const z = R * 0.97;
  const y = R * 0.08;
  for (const x of [-R * 0.39, R * 0.39]) {
    if (a.glasses === 3) {
      const lens = mesh(cached('shade', () => new THREE.CircleGeometry(R * 0.27, 16)), smoothMat('#101218', 0.2), x, y, z + 0.004);
      lens.scale.y = 0.75;
      g.add(lens);
    } else {
      const ring = mesh(cached(`ring${a.glasses}`, () => new THREE.TorusGeometry(R * 0.26, R * 0.03, 6, a.glasses === 2 ? 4 : 20)), frame, x, y, z);
      if (a.glasses === 2) ring.rotation.z = Math.PI / 4;
      g.add(ring);
    }
  }
  g.add(mesh(cached('bridge', () => new THREE.BoxGeometry(R * 0.26, R * 0.04, R * 0.04)), frame, 0, y + R * 0.05, z));
  return g;
}

export function buildCharacter(a: Appearance): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skinHex = SKIN_TONES[a.skin] ?? '#e0a87c';
  const skin = smoothMat(skinHex);
  const topHex = COLORS[a.topColor] ?? '#3f8f4f';
  const top = smoothMat(topHex);
  const pantsHex = COLORS[a.pantsColor] ?? '#2a3b5a';
  const pants = smoothMat(pantsHex);
  const shoes = smoothMat(COLORS[a.shoesColor] ?? '#2b2b2e', 0.7);
  const hairMat = smoothMat(HAIR_COLORS[a.hairColor] ?? '#3b2516', 0.75);
  const w = [0.86, 1, 1.2][a.build] ?? 1;
  const hipY = 0.84;

  // legs: pivot at hip
  const legR0 = 0.062 * (0.92 + w * 0.08);
  const makeLeg = (side: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.085 * w, hipY, 0);
    if (a.pantsStyle === 2) {
      leg.add(mesh(capsule(legR0 + 0.008, 0.2), pants, 0, -0.16, 0));
      leg.add(mesh(capsule(legR0 - 0.012, 0.42), skin, 0, -0.5, 0));
    } else {
      const r = legR0 + (a.pantsStyle === 1 ? 0.01 : 0);
      leg.add(mesh(capsule(r, 0.66), pants, 0, -0.4, 0));
      if (a.pantsStyle === 1) leg.add(mesh(cached('pocket', () => new THREE.BoxGeometry(0.03, 0.1, 0.09)), smoothMat(shade(pantsHex, 0.82)), side * (r + 0.008), -0.38, 0));
    }
    const shoe = mesh(sphere(0.07), shoes, 0, -hipY + 0.045, 0.04);
    shoe.scale.set(1.05, 0.7, 1.75);
    leg.add(shoe);
    body.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // torso
  const torso = new THREE.Group();
  torso.position.y = hipY;
  body.add(torso);
  const ww = Math.round(w * 100) / 100;
  torso.add(mesh(lathe(`hips${ww}`, [[0.0, -0.04], [0.15 * w, -0.03], [0.16 * w, 0.06], [0.15 * w, 0.12], [0, 0.12]], 0.68), pants));
  const torsoGeo = lathe(`torso${ww}`, [[0.0, 0.08], [0.15 * w, 0.08], [0.155 * w, 0.2], [0.175 * w, 0.38], [0.17 * w, 0.47], [0.11 * w, 0.54], [0.05, 0.56], [0, 0.56]], 0.62);
  torso.add(mesh(torsoGeo, top));
  const belt = mesh(cached('belt', () => new THREE.TorusGeometry(1, 0.08, 6, 20)), smoothMat('#2a2420', 0.6), 0, 0.1, 0);
  torso.add(belt);
  belt.scale.set(0.152 * w, 0.152 * w * 0.62, 0.16);
  belt.rotation.x = Math.PI / 2;
  if (a.topStyle === 1) {
    const hood = mesh(cached('hood', () => new THREE.TorusGeometry(0.085, 0.035, 8, 16, Math.PI * 1.3)), top, 0, 0.53, -0.04);
    hood.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.85);
    torso.add(hood);
    const pocket = mesh(cached('hpocket', () => new THREE.BoxGeometry(0.16, 0.08, 0.02)), smoothMat(shade(topHex, 0.85)), 0, 0.22, 0.1 * w);
    torso.add(pocket);
  } else if (a.topStyle === 2) {
    const inner = mesh(cached(`jin${ww}`, () => new THREE.BoxGeometry(0.07 * w, 0.4, 0.02)), smoothMat(COLORS[(a.topColor + 6) % 12] ?? '#ddd'), 0, 0.3, 0.104 * w);
    torso.add(inner);
    const collar = mesh(cached('collar', () => new THREE.TorusGeometry(0.075, 0.025, 6, 16)), smoothMat(shade(topHex, 0.8)), 0, 0.53, 0);
    collar.rotation.x = Math.PI / 2;
    torso.add(collar);
  } else if (a.topStyle === 3) {
    for (const s of [-1, 1]) torso.add(mesh(sphere(0.05), skin, s * 0.15 * w, 0.48, 0));
  }

  // neck + head
  torso.add(mesh(capsule(0.045, 0.06), skin, 0, 0.6, 0));
  const head = new THREE.Group();
  head.position.y = 0.62;
  torso.add(head);
  const shape = new THREE.Group();
  shape.position.y = HEAD_R * 1.05;
  const sc: [number, number, number] = a.face === 1 ? [1.04, 1.0, 0.98] : a.face === 2 ? [0.94, 1.12, 0.96] : [1, 1, 0.97];
  shape.scale.set(...sc);
  head.add(shape);
  shape.add(mesh(cached('skull', () => new THREE.SphereGeometry(HEAD_R, 28, 20)), skin));
  // soft cheeks / jaw give the original rounded look
  for (const s of [-1, 1]) {
    const cheek = mesh(sphere(HEAD_R * 0.46), skin, s * HEAD_R * 0.47, -HEAD_R * 0.4, HEAD_R * 0.26);
    if (a.face === 1) cheek.scale.set(1.15, 1.05, 1);
    shape.add(cheek);
    const ear = mesh(sphere(HEAD_R * 0.22), skin, s * HEAD_R * 0.98, -HEAD_R * 0.02, -HEAD_R * 0.05);
    ear.scale.set(0.5, 1, 0.8);
    shape.add(ear);
  }
  if (a.face === 1) shape.add(mesh(sphere(HEAD_R * 0.62), skin, 0, -HEAD_R * 0.55, HEAD_R * 0.2));
  const faceTex = faceTexture(a);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const facePatch = new THREE.Mesh(cached('facepatch', () => new THREE.SphereGeometry(HEAD_R * 1.012, 24, 16, Math.PI / 2 - 0.95, 1.9, 0.62, 1.85)), faceMat);
  shape.add(facePatch);
  const hat = buildHat(a);
  shape.add(buildHair(a, hairMat, !!hat));
  if (hat) shape.add(hat);
  const glasses = buildGlasses(a);
  if (glasses) shape.add(glasses);

  // arms: pivot at shoulder
  const makeArm = (side: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (0.17 * w + 0.03), hipY + 0.47, 0);
    const long = a.topStyle === 1 || a.topStyle === 2;
    const upper = a.topStyle === 3 ? skin : top;
    arm.add(mesh(capsule(0.046 * (0.9 + w * 0.1), 0.2), upper, 0, -0.13, 0));
    arm.add(mesh(capsule(0.04 * (0.9 + w * 0.1), 0.2), long ? top : skin, 0, -0.37, 0));
    const hand = mesh(sphere(0.048), skin, 0, -0.53, 0.01);
    hand.scale.set(0.85, 1.1, 0.9);
    arm.add(hand);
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
    },
  };
}

/** Procedural animation. `t` is time in seconds, `speed` is horizontal speed in m/s. */
export function animateRig(rig: CharacterRig, anim: Anim, t: number, speed: number): void {
  let swing = 0;
  let bob = 0;
  const crouch = anim === 'crouch' ? 1 : 0;
  if (anim === 'walk' || anim === 'run' || (anim === 'crouch' && speed > 0.3)) {
    const freq = anim === 'run' ? 11 : 7.5;
    const amp = anim === 'run' ? 0.9 : anim === 'crouch' ? 0.35 : 0.55;
    swing = Math.sin(t * freq) * amp;
    bob = Math.abs(Math.cos(t * freq)) * (anim === 'run' ? 0.05 : 0.025);
  }
  rig.legL.rotation.x = swing - crouch * 0.9;
  rig.legR.rotation.x = -swing - crouch * 0.9;
  rig.armL.rotation.x = -swing * 0.8;
  rig.armR.rotation.x = swing * 0.8;
  rig.armL.rotation.z = -0.07;
  rig.armR.rotation.z = 0.07;
  rig.body.position.y = bob - crouch * 0.28;
  rig.torso.rotation.x = crouch * 0.35;
  rig.head.rotation.x = -crouch * 0.25;
  if (anim === 'jump') {
    rig.legL.rotation.x = 0.5;
    rig.legR.rotation.x = -0.25;
    rig.armL.rotation.x = -0.6;
    rig.armR.rotation.x = -0.6;
    rig.armL.rotation.z = -0.5;
    rig.armR.rotation.z = 0.5;
  }
  if (anim === 'idle') {
    const b = Math.sin(t * 2);
    rig.torso.scale.y = 1 + b * 0.006;
    rig.armL.rotation.z = -0.08 - b * 0.02;
    rig.armR.rotation.z = 0.08 + b * 0.02;
  } else {
    rig.torso.scale.y = 1;
  }
}
