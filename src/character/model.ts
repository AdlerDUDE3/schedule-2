import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Anim } from '../core/state';
import { addRim, shade } from '../render/style';
import { COLORS, EYE_COLORS, HAIR_COLORS, SKIN_TONES, type Appearance } from './appearance';

/**
 * Original Supply X character: slim cartoon body built from smooth shaped parts —
 * jointed arms and legs, hands with fingers, sneakers, layered clothing details —
 * and a round head with soft cheeks, ears, a button nose and big drawn eyes.
 * Each body part merges into one vertex-colored mesh, so detail costs no extra draw calls.
 */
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
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // upper lash line, a little heavier with a flick at the outer corner
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(0, 0, w, h, 0, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
    const outer = i === 0 ? -1 : 1;
    g.beginPath();
    g.moveTo(outer * w * 0.92, -h * 0.35);
    g.lineTo(outer * (w + 6), -h * 0.62);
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
  // soft blush under the eyes
  for (const x of [76, 180]) {
    const grd = g.createRadialGradient(x, 160, 2, x, 160, 26);
    grd.addColorStop(0, 'rgba(230,110,110,0.32)');
    grd.addColorStop(1, 'rgba(230,110,110,0)');
    g.fillStyle = grd;
    g.fillRect(x - 30, 130, 60, 60);
  }
  // nostril hint under the 3D nose
  g.fillStyle = shade(skin, 0.62);
  g.globalAlpha = 0.5;
  for (const x of [119, 137]) {
    g.beginPath();
    g.ellipse(x, 160, 4, 2.6, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // facial hair
  g.fillStyle = hair;
  if (a.facialHair === 1) {
    // stubble: fine speckles along the jaw and upper lip
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    g.globalAlpha = 0.45;
    for (let i = 0; i < 900; i++) {
      const ang = r() * Math.PI;
      const rad = 0.55 + r() * 0.45;
      const x = 128 + Math.cos(ang) * 70 * rad;
      const y = 178 + Math.sin(ang) * 62 * rad;
      if (Math.abs(x - 128) < 30 && y > 178 && y < 200) continue; // keep the mouth clear
      g.fillRect(x, y, 1.6, 1.6);
    }
    for (let i = 0; i < 160; i++) g.fillRect(104 + r() * 48, 166 + r() * 8, 1.5, 1.5);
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

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Shapes a sphere into the head: fuller cheeks and jaw, a soft chin, a slightly deeper face.
 * Applied identically to the skull and the face decal so the drawn face always sits on the skin.
 */
function deformHead(g: THREE.BufferGeometry, face: number, r: number): void {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / r;
    const ny = pos.getY(i) / r;
    const nz = pos.getZ(i) / r;
    const low = smoothstep(0.2, -0.5, ny);
    const chin = smoothstep(-0.55, -1.0, ny);
    const front = smoothstep(-0.2, 0.8, nz);
    let sx = 1 + 0.12 * low - 0.16 * chin;
    let sy = ny < 0 ? 1.06 : 1;
    const sz = 1 + 0.08 * low * front - 0.04 * chin;
    if (face === 1) {
      sx += 0.08 * low - 0.04 * chin; // strong, squarer jaw
      sy = ny < -0.55 ? 1.0 : sy;
    } else if (face === 2) {
      sx -= 0.04 * low; // long face: narrower jaw
    }
    pos.setXYZ(i, nx * r * sx, ny * r * sy, nz * r * sz);
  }
  g.computeVertexNormals();
}

// ---------------------------------------------------------------- part builder

/** One shared, vertex-colored character material with a soft rim light. */
const CHAR_MAT = addRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 }), 0.32);
const tmpColor = new THREE.Color();

/** Collects shaped pieces with their colors and merges them into one mesh (one draw call per body part). */
class Part {
  private list: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: string, m?: THREE.Matrix4): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    tmpColor.set(color).convertSRGBToLinear();
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c[i * 3] = tmpColor.r;
      c[i * 3 + 1] = tmpColor.g;
      c[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.list.push(g);
    return this;
  }
  mesh(): THREE.Mesh {
    const merged = this.list.length ? mergeGeometries(this.list, false) : new THREE.BufferGeometry();
    for (const g of this.list) g.dispose();
    this.list = [];
    const m = new THREE.Mesh(merged ?? new THREE.BufferGeometry(), CHAR_MAT);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
}

/** Matrix from position, Euler rotation and scale. */
function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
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
const sph = (r: number, ws = 20, hs = 14) => cached(`s|${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const cap = (r: number, len: number) => cached(`c|${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 5, 12));
const rbox = (w: number, h: number, d: number, r: number) => cached(`rb|${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)));
const torus = (r: number, t: number, arc = Math.PI * 2) => cached(`t|${r}|${t}|${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));
const cone = (r: number, h: number) => cached(`co|${r}|${h}`, () => new THREE.ConeGeometry(r, h, 10));

/** A lathe from [radius, y] pairs (bottom → top), flattened front-to-back by `depth`. */
function lathe(key: string, pts: [number, number][], depth = 1, segs = 22): THREE.BufferGeometry {
  return cached(`l|${key}|${depth}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), segs);
    g.scale(1, 1, depth);
    g.computeVertexNormals();
    return g;
  });
}

/** A smooth tapered limb hanging down from its pivot: radius r0 at the top, rm at 35 %, r1 at the bottom. */
function limb(r0: number, rm: number, r1: number, len: number): THREE.BufferGeometry {
  const k = (v: number) => Math.round(v * 1000) / 1000;
  return cached(`limb|${k(r0)}|${k(rm)}|${k(r1)}|${k(len)}`, () => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      pts.push([r1 * Math.sin(a), -len - r1 * Math.cos(a)]);
    }
    pts.push([rm, -len * 0.35]);
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      pts.push([r0 * Math.cos(a), r0 * Math.sin(a)]);
    }
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), 16);
    g.computeVertexNormals();
    return g;
  });
}

/** An open band (cuff, hem, belt) around a limb or the waist. */
function band(r: number, y0: number, y1: number, depth = 1, flare = 0): THREE.BufferGeometry {
  return lathe(`band|${r}|${y0}|${y1}|${flare}`, [
    [r - 0.004, y0 - 0.002],
    [r + flare, y0],
    [r, y1],
    [r - 0.004, y1 + 0.002],
  ], depth, 20);
}

/** Radius of a lathe profile at height y (linear between points). */
function radiusAt(pts: [number, number][], y: number): number {
  for (let i = 0; i < pts.length - 1; i++) {
    const [r0, y0] = pts[i]!;
    const [r1, y1] = pts[i + 1]!;
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) {
      const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return pts[Math.floor(pts.length / 2)]![0];
}

// ---------------------------------------------------------------- rig

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  foreL: THREE.Object3D;
  foreR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  shinL: THREE.Object3D;
  shinR: THREE.Object3D;
  dispose(): void;
}

const HIP_Y = 0.85;
const THIGH = 0.41;
const SHIN_TO_GROUND = HIP_Y - THIGH; // knee height
const WAIST = 0.1;
const SHOULDER_Y = 0.4;
const UPPER_ARM = 0.27;
const FOREARM = 0.24;

function buildHead(p: Part, a: Appearance, skin: string, hair: string, hatOn: boolean): void {
  const R = HEAD_R;
  // skull, soft cheeks, jaw
  p.add(cached(`skull${a.face}`, () => {
    const g = new THREE.SphereGeometry(R, 40, 30);
    deformHead(g, a.face, R);
    return g;
  }), skin);
  for (const s of [-1, 1]) {
    // ears: outer shell + darker inner bowl
    p.add(sph(R * 0.23, 14, 10), skin, T(s * R * 0.97, -R * 0.03, -R * 0.06, 0, 0, 0, 0.48, 1, 0.8));
    p.add(sph(R * 0.13, 10, 8), shade(skin, 0.78), T(s * R * 1.04, -R * 0.03, -R * 0.03, 0, 0, 0, 0.3, 0.9, 0.7));
  }
  // nose: a soft rounded button with a hint of bridge
  p.add(sph(R * 0.14, 14, 10), shade(skin, 0.98), T(0, -R * 0.2, R * 0.98, 0, 0, 0, 0.95, 0.78, 0.85));
  p.add(cap(R * 0.06, R * 0.22), skin, T(0, -R * 0.04, R * 0.95, -0.35, 0, 0));

  buildHair(p, a, hair, hatOn);
  buildHat(p, a);
  if (a.glasses > 0) {
    const frame = '#24252c';
    const z = R * 0.99;
    const y = R * 0.1;
    for (const s of [-1, 1]) {
      const x = s * R * 0.39;
      if (a.glasses === 3) {
        p.add(cached('shadeLens', () => new THREE.CircleGeometry(R * 0.28, 20)), '#121419', T(x, y, z + 0.006, 0, s * 0.12, 0, 1, 0.76, 1));
        p.add(torus(R * 0.28, R * 0.025), frame, T(x, y, z + 0.004, 0, s * 0.12, 0, 1, 0.76, 1));
      } else {
        p.add(cached(`rim${a.glasses}`, () => new THREE.TorusGeometry(R * 0.26, R * 0.028, 6, a.glasses === 2 ? 4 : 22)), frame, T(x, y, z, 0, s * 0.12, a.glasses === 2 ? Math.PI / 4 : 0, a.glasses === 2 ? 1.15 : 1, a.glasses === 2 ? 0.85 : 1, 1));
      }
      // temple arm: around the side of the head back to the ear
      const seg = (x0: number, z0: number, x1: number, z1: number) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        p.add(rbox(0.011, 0.01, len, 0.004), frame, T(s * (x0 + x1) / 2, y + 0.004, (z0 + z1) / 2, 0, Math.atan2(s * (x1 - x0), z1 - z0), 0));
      };
      seg(R * 0.64, R * 0.97, R * 0.99, R * 0.6);
      seg(R * 0.99, R * 0.6, R * 0.97, -R * 0.1);
    }
    p.add(rbox(R * 0.24, R * 0.045, R * 0.045, 0.006), frame, T(0, y + R * 0.06, z + 0.002));
  }
}

function buildHair(p: Part, a: Appearance, hair: string, hatOn: boolean): void {
  const R = HEAD_R;
  const dark = shade(hair, 0.82);
  const light = shade(hair, 1.12);
  const capGeo = (scale: number, theta: number) => cached(`hcap|${scale}|${theta}`, () => new THREE.SphereGeometry(R * scale, 28, 14, 0, Math.PI * 2, 0, Math.PI * theta));
  const capOn = (scale: number, theta = 0.5, tilt = -0.24, color = hair) => p.add(capGeo(scale, theta), color, T(0, 0, 0, tilt));
  const back = (len: number, color = hair) => p.add(cap(R * 0.86, len), color, T(0, -len * 0.45 - R * 0.05, -R * 0.4, 0, 0, 0, 1.06, 1, 0.56));
  const fringe = (n: number, spread: number, y: number, size: number, sideBias = 0) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const ang = t * spread + sideBias;
      const x = Math.sin(ang) * R * 0.9;
      const z = Math.cos(ang) * R * 0.86;
      p.add(sph(R * size, 14, 10), i % 2 ? hair : light, T(x, y - Math.abs(t) * R * 0.12, z, -0.5, ang, 0, 1.25, 0.6, 0.85));
    }
  };
  const sideburns = () => {
    for (const s of [-1, 1]) p.add(rbox(R * 0.13, R * 0.36, R * 0.22, R * 0.05), hair, T(s * R * 0.9, -R * 0.12, R * 0.12, 0, 0, s * 0.08));
  };
  switch (a.hair) {
    case 0:
      break;
    case 1: // buzz
      if (!hatOn) capOn(1.012, 0.52, -0.26, dark);
      sideburns();
      break;
    case 2: // short and neat
      if (!hatOn) {
        capOn(1.06, 0.5);
        fringe(5, 1.4, R * 0.62, 0.26);
      }
      back(0.04);
      sideburns();
      break;
    case 3: // side swoop
      if (!hatOn) {
        capOn(1.065, 0.5);
        p.add(sph(R * 0.58, 18, 12), light, T(R * 0.34, R * 0.78, R * 0.36, -0.2, 0.3, -0.35, 1.25, 0.5, 0.95));
        p.add(sph(R * 0.42, 16, 10), hair, T(-R * 0.1, R * 0.86, R * 0.3, -0.25, -0.2, 0.2, 1.2, 0.5, 0.9));
        fringe(3, 0.8, R * 0.6, 0.22, 0.45);
      }
      back(0.05);
      sideburns();
      break;
    case 4: // spiky
      if (!hatOn) {
        capOn(1.05, 0.5);
        for (let i = 0; i < 13; i++) {
          const ang = (i / 13) * Math.PI * 2;
          const ring = i % 2 ? 0.55 : 0.3;
          const h = R * (0.62 + ((i * 37) % 5) * 0.06);
          p.add(cone(R * 0.2, h), i % 3 ? hair : light, T(Math.cos(ang) * R * ring, R * 0.92, Math.sin(ang) * R * ring - R * 0.08, Math.sin(ang) * 0.7, 0, -Math.cos(ang) * 0.7));
        }
      }
      back(0.03);
      break;
    case 5: // curls
      capOn(1.04, hatOn ? 0.62 : 0.55, -0.2);
      for (let i = 0; i < 40; i++) {
        const u = (i * 2.399) % (Math.PI * 2);
        const v = 0.15 + ((i * 0.618) % 1) * (hatOn ? 0.35 : 0.95);
        if (hatOn && v < 0.55) continue;
        const r = R * 1.04;
        const x = Math.sin(v) * Math.cos(u) * r;
        const z = Math.sin(v) * Math.sin(u) * r;
        const y = Math.cos(v) * r;
        if (z > R * 0.55 && y < R * 0.5) continue; // keep the face clear
        p.add(sph(R * 0.22, 10, 8), i % 3 ? hair : light, T(x, y, z));
      }
      break;
    case 6: // big round afro (bumpy)
      if (!hatOn) {
        const g = cached('afro', () => {
          const s = new THREE.IcosahedronGeometry(R * 1.45, 4);
          const pos = s.getAttribute('position');
          const v = new THREE.Vector3();
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            const n = Math.sin(v.x * 60) * Math.sin(v.y * 55) * Math.sin(v.z * 58);
            v.multiplyScalar(1 + n * 0.035);
            pos.setXYZ(i, v.x, v.y, v.z);
          }
          s.computeVertexNormals();
          return s;
        });
        p.add(g, hair, T(0, R * 0.42, -R * 0.24));
      } else back(0.08);
      break;
    case 7: // bun
      if (!hatOn) {
        capOn(1.055, 0.5, -0.3);
        p.add(sph(R * 0.44, 18, 12), hair, T(0, R * 1.02, -R * 0.62));
        p.add(torus(R * 0.24, R * 0.06), '#c8433a', T(0, R * 0.86, -R * 0.52, 1.0));
      }
      break;
    case 8: // long
      if (!hatOn) {
        capOn(1.075, 0.52);
        fringe(4, 1.2, R * 0.6, 0.25, -0.15);
      }
      back(0.3);
      for (const s of [-1, 1]) {
        p.add(cap(R * 0.3, 0.26), hair, T(s * R * 0.86, -R * 0.55, -R * 0.08, 0, 0, s * 0.06, 0.8, 1, 1.25));
        p.add(cap(R * 0.22, 0.2), light, T(s * R * 0.92, -R * 0.65, R * 0.15, 0, 0, s * 0.05, 0.7, 1, 1));
      }
      break;
    case 9: // mohawk with shaved sides
      if (!hatOn) {
        capOn(1.008, 0.52, -0.26, shade(hair, 0.6));
        for (let i = 0; i < 7; i++) {
          const t = i / 6;
          const th = 0.55 - t * 2.1; // front of the head → back, over the top
          const h = R * (0.5 + Math.sin(t * Math.PI) * 0.22);
          p.add(cone(R * 0.16, h), i % 2 ? hair : light, T(0, Math.cos(th) * R * 1.0, Math.sin(th) * R * 1.0, th, 0, 0, 0.45, 1, 1.6));
        }
      }
      break;
  }
}

function buildHat(p: Part, a: Appearance): void {
  if (a.hat === 0) return;
  const R = HEAD_R;
  const color = COLORS[a.hatColor] ?? '#333';
  if (a.hat === 1) {
    // ball cap: six-panel dome, curved brim, button, back strap
    p.add(cached('capdome', () => new THREE.SphereGeometry(R * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), color, T(0, R * 0.1, 0, -0.12));
    p.add(cached('brim', () => new THREE.CylinderGeometry(R * 0.88, R * 0.88, 0.014, 24, 1, false, -Math.PI / 2, Math.PI)), shade(color, 0.86), T(0, R * 0.22, R * 0.8, 0.12, 0, 0, 1, 1, 0.82));
    p.add(sph(R * 0.09, 10, 8), shade(color, 0.86), T(0, R * 1.2, -R * 0.12));
    p.add(rbox(R * 0.5, R * 0.08, 0.02, 0.006), shade(color, 0.7), T(0, R * 0.2, -R * 1.06));
    // front logo patch sitting on the dome (tilted with it)
    const th = 0.5;
    p.add(cached('capPatch', () => new THREE.CircleGeometry(R * 0.17, 18)), '#f4efe2', T(0, R * 0.1 + Math.sin(th - 0.12) * R * 1.104, Math.cos(th - 0.12) * R * 1.104, -(th - 0.12)));
  } else {
    // beanie: ribbed cuff + pom-pom
    p.add(cached('beanie', () => new THREE.SphereGeometry(R * 1.12, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45)), color, T(0, R * 0.08, 0, 0, 0, 0, 1, 1.2, 1));
    p.add(torus(R * 1.06, R * 0.13), shade(color, 0.82), T(0, R * 0.36, 0, Math.PI / 2));
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      p.add(rbox(0.008, R * 0.24, 0.01, 0.003), shade(color, 0.7), T(Math.sin(ang) * R * 1.185, R * 0.36, Math.cos(ang) * R * 1.185, 0, ang, 0));
    }
    p.add(sph(R * 0.26, 14, 10), shade(color, 1.15), T(0, R * 1.52, -R * 0.06));
  }
}

export function buildCharacter(a: Appearance): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = SKIN_TONES[a.skin] ?? '#e0a87c';
  const topC = COLORS[a.topColor] ?? '#3f8f4f';
  const pantsC = COLORS[a.pantsColor] ?? '#2a3b5a';
  const shoeC = COLORS[a.shoesColor] ?? '#2b2b2e';
  const hairC = HAIR_COLORS[a.hairColor] ?? '#3b2516';
  const w = [0.88, 1, 1.22][a.build] ?? 1;
  const limbW = 0.92 + w * 0.08;
  const disposables: THREE.BufferGeometry[] = [];
  const attach = (parent: THREE.Object3D, p: Part): THREE.Mesh => {
    const m = p.mesh();
    disposables.push(m.geometry);
    parent.add(m);
    return m;
  };
  const longSleeves = a.topStyle === 1 || a.topStyle === 2;
  const hoodie = a.topStyle === 1;
  const jacket = a.topStyle === 2;
  const tank = a.topStyle === 3;
  const shorts = a.pantsStyle === 2;
  const cargo = a.pantsStyle === 1;
  const puff = hoodie ? 0.01 : jacket ? 0.008 : 0;

  // ---- pelvis (in the body; legs hang from it) -------------------------------------
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  body.add(hips);
  {
    const p = new Part();
    const ww = Math.round(w * 100);
    const prof: [number, number][] = [[0, -0.01], [0.07 * w, -0.025], [0.14 * w, 0.0], [0.158 * w, 0.05], [0.155 * w, 0.13], [0, 0.13]];
    p.add(lathe(`pelvis${ww}`, prof, 0.68), pantsC);
    // belt with loops and a buckle
    p.add(band(0.158 * w, 0.085, 0.12, 0.69), '#2a2420');
    const fz = 0.158 * w * 0.69;
    p.add(rbox(0.045, 0.034, 0.012, 0.004), '#c9b27a', T(0, 0.102, fz + 0.004));
    p.add(rbox(0.026, 0.018, 0.014, 0.003), '#2a2420', T(0, 0.102, fz + 0.007));
    for (const ang of [-1.1, -0.45, 0.45, 1.1, Math.PI - 0.4, Math.PI + 0.4]) p.add(rbox(0.012, 0.045, 0.008, 0.003), shade(pantsC, 0.85), T(Math.sin(ang) * 0.162 * w, 0.102, Math.cos(ang) * 0.162 * w * 0.7, 0, ang, 0));
    // fly seam + back pockets
    p.add(rbox(0.006, 0.1, 0.006, 0.002), shade(pantsC, 0.72), T(0.012, 0.03, radiusAt(prof, 0.03) * 0.68 + 0.001));
    for (const s of [-1, 1]) p.add(rbox(0.07, 0.075, 0.01, 0.01), shade(pantsC, 0.88), T(s * 0.065 * w, 0.03, -radiusAt(prof, 0.03) * 0.68 + 0.002, 0, Math.PI, 0));
    attach(hips, p);
  }

  // ---- legs: thigh (pivot at hip) → shin + foot (pivot at knee) ----------------------
  const makeLeg = (side: number): [THREE.Group, THREE.Group] => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.088 * w, HIP_Y, 0);
    body.add(leg);
    const tp = new Part();
    const r0 = 0.084 * limbW;
    if (shorts) {
      tp.add(limb(r0 - 0.008, 0.07 * limbW, 0.056 * limbW, THIGH - 0.02), skin);
      tp.add(limb(r0 + 0.006, r0 + 0.006, 0.08 * limbW, 0.2), pantsC);
      tp.add(band(0.08 * limbW, -0.25, -0.215, 1, 0.006), shade(pantsC, 0.84));
    } else {
      const baggy = cargo ? 0.008 : 0;
      tp.add(limb(r0 + baggy, 0.081 * limbW + baggy, 0.064 * limbW + baggy, THIGH), pantsC);
      // outer side seam
      tp.add(rbox(0.006, THIGH * 0.9, 0.006, 0.002), shade(pantsC, 0.75), T(side * (0.073 * limbW + baggy + 0.001), -THIGH * 0.48, 0, 0, 0, side * 0.03));
      if (cargo) {
        // side cargo pocket with flap and button
        const px = side * (0.078 * limbW + baggy);
        tp.add(rbox(0.024, 0.11, 0.1, 0.012), shade(pantsC, 0.9), T(px, -0.22, 0));
        tp.add(rbox(0.03, 0.03, 0.105, 0.01), shade(pantsC, 0.8), T(px + side * 0.003, -0.16, 0));
        tp.add(sph(0.007, 8, 6), '#c9b27a', T(px + side * 0.017, -0.165, 0));
      }
    }
    attach(leg, tp);

    const shin = new THREE.Group();
    shin.position.y = -THIGH;
    leg.add(shin);
    const sp = new Part();
    const g = -SHIN_TO_GROUND; // ground in shin space
    if (shorts) {
      sp.add(limb(0.056 * limbW, 0.058 * limbW, 0.04, -g - 0.12), skin);
      sp.add(band(0.043, g + 0.1, g + 0.135, 1), '#f2efe8'); // sock
    } else {
      const r = 0.062 * limbW + (cargo ? 0.008 : 0);
      sp.add(limb(r, r - 0.002, r - 0.012, -g - 0.1), pantsC);
      if (cargo) sp.add(band(0.046, g + 0.11, g + 0.135, 1), shade(pantsC, 0.8)); // elastic cuff
      else sp.add(band(r - 0.008, g + 0.1, g + 0.135, 1, 0.006), shade(pantsC, 0.86)); // rolled hem
    }
    // sneaker: sole, upper, toe cap, collar, tongue, laces, side stripe
    const accent = shoeC === '#f2efe8' || shoeC.toLowerCase() === '#ffffff' ? '#c8433a' : '#f4f1ea';
    sp.add(rbox(0.1, 0.036, 0.24, 0.016), '#f1ede4', T(0, g + 0.018, 0.035));
    sp.add(rbox(0.102, 0.012, 0.242, 0.006), shade('#f1ede4', 0.75), T(0, g + 0.004, 0.035));
    sp.add(rbox(0.094, 0.08, 0.19, 0.038), shoeC, T(0, g + 0.072, 0.02));
    sp.add(sph(0.048, 14, 10), shade(shoeC, 1.08), T(0, g + 0.058, 0.115, 0, 0, 0, 0.98, 0.62, 0.9));
    sp.add(torus(0.044, 0.011), shade(shoeC, 0.75), T(0, g + 0.112, -0.02, Math.PI / 2 - 0.15));
    sp.add(rbox(0.05, 0.012, 0.075, 0.006), shade(shoeC, 0.9), T(0, g + 0.113, 0.06, 0.32));
    for (let i = 0; i < 3; i++) sp.add(rbox(0.056, 0.008, 0.012, 0.003), '#f7f5ef', T(0, g + 0.108 - i * 0.012, 0.04 + i * 0.024, 0.32));
    for (const s of [-1, 1]) sp.add(rbox(0.004, 0.022, 0.1, 0.006), accent, T(s * 0.048, g + 0.07, 0.035, 0.25, 0, 0));
    attach(shin, sp);
    return [leg, shin];
  };
  const [legL, shinL] = makeLeg(-1);
  const [legR, shinR] = makeLeg(1);

  // ---- torso (pivot at waist), neck, head ----------------------------------------------
  const torso = new THREE.Group();
  torso.position.y = HIP_Y + WAIST;
  body.add(torso);
  const ww = Math.round(w * 100);
  const tProf: [number, number][] = [
    [0, -0.04],
    [0.152 * w + puff, -0.04],
    [0.154 * w + puff, 0.06],
    [0.164 * w + puff, 0.2],
    [0.178 * w + puff, 0.31],
    [0.176 * w + puff, 0.37],
    [0.15 * w + puff, 0.42],
    [0.09 * w, 0.455],
    [0.05, 0.465],
    [0, 0.465],
  ];
  const depth = 0.62;
  const front = (y: number) => radiusAt(tProf, y) * depth;
  {
    const p = new Part();
    p.add(lathe(`torso${ww}|${a.topStyle}`, tProf, depth, 26), topC);
    if (w > 1.1) p.add(sph(0.13, 18, 12), topC, T(0, 0.1, 0.035, 0, 0, 0, 1.1, 0.9, 0.85)); // belly
    // shoulders bridge to the arms
    for (const s of [-1, 1]) p.add(sph(0.058 * limbW, 16, 12), tank ? skin : topC, T(s * 0.148 * w, SHOULDER_Y - 0.01, 0, 0, 0, 0, 1.1, 0.8, 0.95));
    // hem
    p.add(band(0.153 * w + puff, -0.045, -0.005, depth, 0.004), shade(topC, hoodie ? 0.84 : 0.92));
    // neck (skin) rising out of the collar
    p.add(limb(0.058, 0.056, 0.055, 0.08), skin, T(0, 0.52, 0));
    if (a.topStyle === 0) {
      p.add(torus(0.064, 0.012), shade(topC, 0.86), T(0, 0.448, 0, Math.PI / 2, 0, 0, 1, 0.82, 1));
      p.add(rbox(0.07, 0.075, 0.012, 0.01), shade(topC, 0.9), T(0.07 * w, 0.29, front(0.29) + 0.002, -0.08));
      p.add(rbox(0.07, 0.008, 0.013, 0.003), shade(topC, 0.78), T(0.07 * w, 0.327, front(0.327) + 0.004, -0.08));
    } else if (hoodie) {
      // hood bunched behind the neck, drawstrings with aglets, kangaroo pocket
      p.add(torus(0.088, 0.038, Math.PI * 1.35), topC, T(0, 0.47, -0.02, Math.PI / 2 + 0.25, 0, Math.PI * 0.82));
      p.add(sph(0.11, 16, 12), shade(topC, 0.95), T(0, 0.44, -0.09, -0.3, 0, 0, 1.05, 0.62, 0.7));
      for (const s of [-1, 1]) {
        p.add(cap(0.0055, 0.12), '#f2efe8', T(s * 0.03, 0.36, front(0.36) + 0.01, -0.12));
        p.add(cap(0.008, 0.016), '#d7d0c2', T(s * 0.03, 0.29, front(0.29) + 0.014));
      }
      p.add(rbox(0.21 * w, 0.11, 0.024, 0.02), shade(topC, 0.97), T(0, 0.08, front(0.08) + 0.004));
      for (const s of [-1, 1]) p.add(rbox(0.006, 0.09, 0.02, 0.003), shade(topC, 0.7), T(s * 0.093 * w, 0.08, front(0.08) + 0.012, 0, 0, s * 0.25));
    } else if (jacket) {
      const inner = COLORS[(a.topColor + 6) % 12] ?? '#ddd';
      p.add(rbox(0.1 * w, 0.42, 0.02, 0.008), inner, T(0, 0.2, front(0.2) - 0.002));
      for (const s of [-1, 1]) {
        p.add(rbox(0.007, 0.42, 0.012, 0.003), '#b9bcc2', T(s * 0.052 * w, 0.2, front(0.2) + 0.006)); // zip edges
        p.add(rbox(0.05, 0.11, 0.02, 0.01), shade(topC, 0.85), T(s * 0.06, 0.43, 0.065, -0.5, s * 0.5, s * 0.3)); // collar
        p.add(rbox(0.075, 0.016, 0.02, 0.006), shade(topC, 0.8), T(s * 0.09 * w, 0.1, front(0.1) + 0.006)); // pocket flap
      }
      p.add(torus(0.07, 0.02, Math.PI), shade(topC, 0.85), T(0, 0.45, -0.01, Math.PI / 2 - 0.2, 0, Math.PI));
    } else {
      // tank: straps, scoop neckline, arm-hole trim
      p.add(sph(0.075, 16, 10), skin, T(0, 0.42, 0.04, -0.4, 0, 0, 1.3, 0.75, 0.6));
      for (const s of [-1, 1]) p.add(rbox(0.032, 0.03, 0.14, 0.008), topC, T(s * 0.085 * w, 0.44, 0, 0, 0, s * 0.35));
    }
    attach(torso, p);
  }
  const head = new THREE.Group();
  head.position.y = 0.55;
  torso.add(head);
  const shape = new THREE.Group();
  shape.position.y = HEAD_R * 1.0;
  const sc: [number, number, number] = a.face === 1 ? [1.04, 1.0, 0.98] : a.face === 2 ? [0.94, 1.12, 0.96] : [1, 1, 0.97];
  shape.scale.set(...sc);
  head.add(shape);
  {
    const p = new Part();
    buildHead(p, a, skin, hairC, a.hat !== 0);
    attach(shape, p);
  }
  const faceTex = faceTexture(a);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const facePatch = new THREE.Mesh(
    cached(`facepatch${a.face}`, () => {
      const g = new THREE.SphereGeometry(HEAD_R * 1.012, 32, 24, Math.PI / 2 - 0.95, 1.9, 0.62, 1.85);
      deformHead(g, a.face, HEAD_R * 1.012);
      return g;
    }),
    faceMat,
  );
  shape.add(facePatch);
  let lensMat: THREE.MeshStandardMaterial | null = null;
  if (a.glasses === 1 || a.glasses === 2) {
    lensMat = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(cached(`lens${a.glasses}`, () => new THREE.CircleGeometry(HEAD_R * 0.25, a.glasses === 2 ? 4 : 20)), lensMat);
      lens.position.set(s * HEAD_R * 0.39, HEAD_R * 0.1, HEAD_R * 0.995);
      lens.rotation.set(0, s * 0.12, a.glasses === 2 ? Math.PI / 4 : 0);
      if (a.glasses === 2) lens.scale.set(1.15, 0.85, 1);
      shape.add(lens);
    }
  }

  // ---- arms: upper (pivot at shoulder) → forearm + hand (pivot at elbow) -----------------
  const makeArm = (side: number): [THREE.Group, THREE.Group] => {
    const arm = new THREE.Group();
    arm.position.set(side * (0.158 * w + 0.016), HIP_Y + WAIST + SHOULDER_Y - 0.025, 0);
    body.add(arm);
    const up = new Part();
    const ar = 0.054 * limbW;
    up.add(limb(ar * 0.86, ar * 1.0, ar * 0.84, UPPER_ARM), tank ? skin : longSleeves ? topC : skin);
    if (a.topStyle === 0) {
      up.add(limb(ar * 0.86 + 0.006, ar + 0.008, ar + 0.007, 0.11), topC);
      up.add(band(ar + 0.008, -0.13, -0.11, 1, 0.003), shade(topC, 0.86));
    } else if (tank) {
      up.add(band(ar + 0.004, 0.0, 0.025, 1), topC);
    }
    attach(arm, up);

    const fore = new THREE.Group();
    fore.position.y = -UPPER_ARM - 0.01;
    arm.add(fore);
    const fp = new Part();
    const fr = ar * 0.86;
    fp.add(limb(fr, fr * 1.02, fr * 0.76, FOREARM - 0.02), longSleeves ? topC : skin);
    if (longSleeves) {
      fp.add(band(fr * 0.8 + 0.006, -FOREARM + 0.0, -FOREARM + 0.04, 1, 0.002), shade(topC, hoodie ? 0.82 : 0.88));
      fp.add(limb(fr * 0.72, fr * 0.72, fr * 0.7, 0.04), skin, T(0, -FOREARM + 0.01, 0)); // wrist
    }
    // hand: palm, four slightly curled fingers, thumb toward the front
    const hy = -FOREARM - 0.03;
    fp.add(rbox(0.04, 0.088, 0.08, 0.018), skin, T(-side * 0.002, hy - 0.03, 0.004));
    for (let i = 0; i < 4; i++) {
      const z = -0.027 + i * 0.019;
      const len = i === 0 ? 0.032 : i === 3 ? 0.036 : 0.042;
      fp.add(cap(0.012, len), skin, T(-side * 0.007, hy - 0.072 - len * 0.4, z, 0.05, 0, -side * 0.26));
    }
    fp.add(cap(0.013, 0.034), skin, T(-side * 0.014, hy - 0.03, 0.048, 0.75, 0, -side * 0.25));
    fp.add(sph(0.026, 10, 8), shade(skin, 0.97), T(-side * 0.004, hy + 0.002, 0, 0, 0, 0, 0.85, 0.7, 1));
    attach(fore, fp);
    return [arm, fore];
  };
  const [armL, foreL] = makeArm(-1);
  const [armR, foreR] = makeArm(1);

  return {
    root,
    body,
    head,
    torso,
    armL,
    armR,
    foreL,
    foreR,
    legL,
    legR,
    shinL,
    shinR,
    dispose() {
      faceTex.dispose();
      faceMat.dispose();
      lensMat?.dispose();
      for (const g of disposables) g.dispose();
    },
  };
}

/** Procedural animation. `t` is time in seconds, `speed` is horizontal speed in m/s. */
export function animateRig(rig: CharacterRig, anim: Anim, t: number, speed: number): void {
  let swing = 0;
  let bob = 0;
  let knee = 0.04;
  let kneeR = 0.04;
  let elbow = -0.14;
  const crouch = anim === 'crouch' ? 1 : 0;
  const moving = anim === 'walk' || anim === 'run' || (anim === 'crouch' && speed > 0.3);
  if (moving) {
    const run = anim === 'run';
    const freq = run ? 11 : 7.5;
    const amp = run ? 0.85 : anim === 'crouch' ? 0.35 : 0.5;
    const ph = t * freq;
    swing = Math.sin(ph) * amp;
    bob = Math.abs(Math.cos(ph)) * (run ? 0.05 : 0.025);
    // knees bend while the leg swings back and through
    knee = 0.08 + Math.max(0, Math.sin(ph + Math.PI * 0.6)) * amp * (run ? 1.6 : 1.1);
    kneeR = 0.08 + Math.max(0, Math.sin(ph + Math.PI * 1.6)) * amp * (run ? 1.6 : 1.1);
    elbow = run ? -1.2 : -0.3;
  }
  rig.legL.rotation.x = -swing - crouch * 1.15;
  rig.legR.rotation.x = swing - crouch * 1.15;
  rig.shinL.rotation.x = knee + crouch * 1.7;
  rig.shinR.rotation.x = kneeR + crouch * 1.7;
  rig.armL.rotation.x = swing * 0.8;
  rig.armR.rotation.x = -swing * 0.8;
  rig.foreL.rotation.x = elbow;
  rig.foreR.rotation.x = elbow;
  rig.armL.rotation.z = -0.08;
  rig.armR.rotation.z = 0.08;
  rig.body.position.y = bob - crouch * 0.2;
  rig.torso.rotation.x = crouch * 0.38 + (anim === 'run' ? 0.12 : 0);
  rig.head.rotation.x = -crouch * 0.25 - (anim === 'run' ? 0.1 : 0);
  if (anim === 'jump') {
    rig.legL.rotation.x = -0.6;
    rig.legR.rotation.x = 0.15;
    rig.shinL.rotation.x = 1.0;
    rig.shinR.rotation.x = 0.4;
    rig.armL.rotation.x = -0.5;
    rig.armR.rotation.x = -0.5;
    rig.armL.rotation.z = -0.55;
    rig.armR.rotation.z = 0.55;
    rig.foreL.rotation.x = -0.5;
    rig.foreR.rotation.x = -0.5;
  }
  if (anim === 'idle') {
    const b = Math.sin(t * 2);
    rig.torso.scale.set(1 + b * 0.004, 1 + b * 0.006, 1 + b * 0.008);
    rig.armL.rotation.z = -0.09 - b * 0.02;
    rig.armR.rotation.z = 0.09 + b * 0.02;
    rig.head.rotation.y = Math.sin(t * 0.37) * 0.12;
  } else {
    rig.torso.scale.set(1, 1, 1);
    rig.head.rotation.y = 0;
  }
}
