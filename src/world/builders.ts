import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box, CollisionWorld } from '../physics/collision';
import { PALETTE, shade } from '../render/style';
import { asphaltTex, brickTex, concreteTex, gravelTex, paintTex, shingleTex, sidingTex, signTexture, woodTex } from '../render/textures';
import type { BuildingDef } from './layout';

export type Bucket = 'paint' | 'siding' | 'brick' | 'roof' | 'asphalt' | 'gravel' | 'concrete' | 'wood' | 'glassDark' | 'glassLit' | 'glow';

/** Texture tile size in meters per bucket (world-space UVs keep patterns consistent). */
const TILE: Record<Bucket, number> = { paint: 2, siding: 1, brick: 1, roof: 1, asphalt: 4, gravel: 3, concrete: 2, wood: 1, glassDark: 1, glassLit: 1, glow: 1 };

let litMat: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;

function bucketMaterial(b: Bucket): THREE.Material {
  const base = { vertexColors: true, roughness: 0.9, metalness: 0 } as const;
  switch (b) {
    case 'siding':
      return new THREE.MeshStandardMaterial({ ...base, map: sidingTex() });
    case 'brick':
      return new THREE.MeshStandardMaterial({ ...base, map: brickTex() });
    case 'roof':
      return new THREE.MeshStandardMaterial({ ...base, map: shingleTex() });
    case 'asphalt':
      return new THREE.MeshStandardMaterial({ ...base, map: asphaltTex(), roughness: 0.95 });
    case 'gravel':
      return new THREE.MeshStandardMaterial({ ...base, map: gravelTex() });
    case 'concrete':
      return new THREE.MeshStandardMaterial({ ...base, map: concreteTex() });
    case 'wood':
      return new THREE.MeshStandardMaterial({ ...base, map: woodTex() });
    case 'glassDark':
      return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0, emissive: new THREE.Color('#1c2a3a'), emissiveIntensity: 1 });
    case 'glassLit':
      litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, emissive: new THREE.Color(PALETTE.glassLit), emissiveIntensity: 0 });
      return litMat;
    case 'glow':
      glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      return glowMat;
    default:
      return new THREE.MeshStandardMaterial({ ...base, map: paintTex() });
  }
}

/** Night factor 0..1 drives lit windows. */
export function setWindowGlow(night: number): void {
  if (litMat) litMat.emissiveIntensity = night * 0.9;
}

function worldUV(geo: THREE.BufferGeometry, tile: number): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  let uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ny >= nx && ny >= nz) {
      u = x;
      v = z;
    } else if (nx >= nz) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
}

/** Collects static geometry into one merged mesh per material bucket (few draw calls). */
export class Batcher {
  private parts = new Map<Bucket, THREE.BufferGeometry[]>();
  private tmpColor = new THREE.Color();

  add(src: THREE.BufferGeometry, bucket: Bucket, color: string, matrix?: THREE.Matrix4): void {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    worldUV(g, TILE[bucket]);
    this.tmpColor.set(color);
    this.tmpColor.convertSRGBToLinear();
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = this.tmpColor.r;
      col[i * 3 + 1] = this.tmpColor.g;
      col[i * 3 + 2] = this.tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const list = this.parts.get(bucket);
    if (list) list.push(g);
    else this.parts.set(bucket, [g]);
  }

  /** Axis-aligned box helper, positioned by its center. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, bucket: Bucket, color: string, parent?: THREE.Matrix4, rotY = 0): void {
    const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    if (parent) m.premultiply(parent);
    this.add(unitBox(w, h, d), bucket, color, m);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [bucket, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, bucketMaterial(bucket));
      mesh.castShadow = bucket !== 'asphalt' && bucket !== 'gravel' && bucket !== 'glow';
      mesh.receiveShadow = bucket !== 'glow';
      mesh.name = `batch:${bucket}`;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    return group;
  }
}

const boxCache = new Map<string, THREE.BoxGeometry>();
export function unitBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const k = `${w}|${h}|${d}`;
  let g = boxCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    boxCache.set(k, g);
  }
  return g;
}

/** Gable roof prism: ridge along local X, width w (X), depth d (Z), height h. */
export function gableGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const p = [
    // south slope (+z)
    -hw, 0, hd, hw, 0, hd, hw, h, 0, -hw, 0, hd, hw, h, 0, -hw, h, 0,
    // north slope (-z)
    hw, 0, -hd, -hw, 0, -hd, -hw, h, 0, hw, 0, -hd, -hw, h, 0, hw, h, 0,
    // gable ends
    -hw, 0, -hd, -hw, 0, hd, -hw, h, 0,
    hw, 0, hd, hw, 0, -hd, hw, h, 0,
    // underside
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function placement(b: BuildingDef): THREE.Matrix4 {
  const rot = ((b.rotY ?? 0) * Math.PI) / 180;
  return new THREE.Matrix4().makeRotationY(rot).setPosition(b.x, 0, b.z);
}

function worldBox(m: THREE.Matrix4, w: number, h: number, d: number, cx: number, cy: number, cz: number): Box {
  const corners = [
    [-w / 2, -h / 2, -d / 2],
    [w / 2, h / 2, d / 2],
    [-w / 2, h / 2, d / 2],
    [w / 2, -h / 2, -d / 2],
  ].map(([x, y, z]) => new THREE.Vector3(cx + x!, cy + y!, cz + z!).applyMatrix4(m));
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const c of corners) {
    min.min(c);
    max.max(c);
  }
  return { min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] };
}

/** Adds a collider for a local-space box of a placed object. */
export function addLocalCollider(col: CollisionWorld, m: THREE.Matrix4, w: number, h: number, d: number, cx: number, cy: number, cz: number): void {
  col.addBox(worldBox(m, w, h, d, cx, cy, cz));
}

export interface SignPlacement {
  text: string;
  bg: string;
  fg: string;
  w: number;
  h: number;
  matrix: THREE.Matrix4;
  glow?: boolean;
}

/** Creates a sign mesh (individual draw call — used sparingly). */
export function makeSign(s: SignPlacement): THREE.Mesh {
  const tex = signTexture(s.text, s.bg, s.fg, 512, Math.round((512 * s.h) / s.w));
  const mat = s.glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
  mesh.applyMatrix4(s.matrix);
  mesh.name = `sign:${s.text}`;
  return mesh;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** Windows along one wall (local space). Wall runs along X at z=zFace, facing sign(nz). */
function windowsRow(bt: Batcher, m: THREE.Matrix4, id: string, length: number, y: number, zFace: number, nz: 1 | -1, spacing: number, skipCenter: boolean, trim: string, size: [number, number] = [1.1, 1.3]): void {
  const count = Math.max(1, Math.floor(length / spacing));
  const start = -((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    const x = start + i * spacing;
    if (skipCenter && Math.abs(x) < 1.2) continue;
    const lit = hash(`${id}:${i}:${y}:${nz}`) > 0.45;
    bt.box(size[0] + 0.24, size[1] + 0.24, 0.08, x, y, zFace + nz * 0.04, 'paint', trim, m);
    bt.box(size[0], size[1], 0.06, x, y, zFace + nz * 0.08, lit ? 'glassLit' : 'glassDark', lit ? '#8a9bb0' : PALETTE.glass, m);
    bt.box(0.06, size[1], 0.07, x, y, zFace + nz * 0.1, 'paint', trim, m);
    bt.box(size[0], 0.06, 0.07, x, y, zFace + nz * 0.1, 'paint', trim, m);
    bt.box(size[0] + 0.4, 0.08, 0.18, x, y - size[1] / 2 - 0.13, zFace + nz * 0.09, 'paint', trim, m);
  }
}

/** Same as windowsRow but for side walls (wall runs along Z at x=xFace). */
function windowsSide(bt: Batcher, m: THREE.Matrix4, id: string, length: number, y: number, xFace: number, nx: 1 | -1, spacing: number, trim: string): void {
  const count = Math.max(1, Math.floor(length / spacing));
  const start = -((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    const z = start + i * spacing;
    const lit = hash(`${id}:s${i}:${y}:${nx}`) > 0.5;
    bt.box(0.08, 1.54, 1.34, xFace + nx * 0.04, y, z, 'paint', trim, m);
    bt.box(0.06, 1.3, 1.1, xFace + nx * 0.08, y, z, lit ? 'glassLit' : 'glassDark', lit ? '#8a9bb0' : PALETTE.glass, m);
    bt.box(0.18, 0.08, 1.5, xFace + nx * 0.09, y - 0.78, z, 'paint', trim, m);
  }
}

export interface BuiltBuilding {
  signs: THREE.Mesh[];
  /** Local-space anchor points transformed to world, e.g. door positions. */
  anchors: Record<string, THREE.Vector3>;
}

/** Builds one building into the batcher; returns signs + anchors. Front faces local +Z. */
export function buildBuilding(bt: Batcher, col: CollisionWorld, b: BuildingDef): BuiltBuilding {
  const m = placement(b);
  const signs: THREE.Mesh[] = [];
  const anchors: Record<string, THREE.Vector3> = {};
  const floorH = 3.1;
  const H = b.floors * floorH + (b.style === 'house' || b.style === 'cabin' ? 0 : 0.6);
  const trim = PALETTE.trim;
  const hw = b.w / 2;
  const hd = b.d / 2;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const signAt = (text: string, bg: string, fg: string, w: number, h: number, x: number, y: number, z: number, glow = false, rotY = 0): void => {
    const sm = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z).premultiply(m);
    signs.push(makeSign({ text, bg, fg, w, h, matrix: sm, glow }));
  };
  // foundation
  bt.box(b.w + 0.3, 0.35, b.d + 0.3, 0, 0.175, 0, 'concrete', PALETTE.concrete, m);
  addLocalCollider(col, m, b.w, H, b.d, 0, H / 2, 0);

  switch (b.style) {
    case 'house':
    case 'cabin': {
      const bucket = b.style === 'cabin' ? 'wood' : 'siding';
      bt.box(b.w, H, b.d, 0, H / 2 + 0.3, 0, bucket, b.color, m);
      // corner boards
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bt.box(0.22, H, 0.22, sx * hw, H / 2 + 0.3, sz * hd, 'paint', trim, m);
      bt.box(b.w + 0.1, 0.18, b.d + 0.1, 0, H + 0.3, 0, 'paint', trim, m);
      // roof
      const roofColor = b.style === 'cabin' ? PALETTE.roofGreen : hash(b.id) > 0.5 ? PALETTE.roofGray : PALETTE.roofBrown;
      bt.add(gableGeometry(b.w + 1, b.d + 1.2, 2.2 + b.d * 0.08), 'roof', roofColor, new THREE.Matrix4().makeTranslation(0, H + 0.38, 0).premultiply(m));
      // windows
      for (let f = 0; f < b.floors; f++) {
        const y = 0.3 + f * floorH + 1.6;
        windowsRow(bt, m, b.id, b.w - 1, y, hd, 1, 3, f === 0, trim);
        windowsRow(bt, m, b.id + 'b', b.w - 1, y, -hd, -1, 3.2, false, trim);
        windowsSide(bt, m, b.id, b.d - 2, y, hw, 1, 3.5, trim);
        windowsSide(bt, m, b.id, b.d - 2, y, -hw, -1, 3.5, trim);
      }
      // door + porch
      bt.box(1.3, 2.35, 0.1, 0, 1.45, hd + 0.05, 'paint', trim, m);
      bt.box(1.0, 2.1, 0.12, 0, 1.35, hd + 0.08, 'wood', shade(b.color, 0.55), m);
      bt.box(0.08, 0.08, 0.06, 0.32, 1.3, hd + 0.16, 'paint', '#d9b44a', m);
      bt.box(3.2, 0.3, 1.6, 0, 0.15, hd + 0.8, 'wood', PALETTE.woodDark, m);
      bt.box(3.4, 0.14, 1.9, 0, 2.95, hd + 0.9, 'paint', trim, m);
      for (const sx of [-1.45, 1.45]) {
        bt.box(0.14, 2.6, 0.14, sx, 1.6, hd + 1.65, 'paint', trim, m);
        addLocalCollider(col, m, 0.2, 2.6, 0.2, sx, 1.6, hd + 1.65);
      }
      addLocalCollider(col, m, 3.2, 0.3, 1.6, 0, 0.15, hd + 0.8);
      anchors.door = at(0, 0, hd + 1.2);
      // shutters beside the front windows
      const shutter = ['#2f4a3a', '#2a3550', '#3a2a24', '#f1ede4', '#7a2f2a'][Math.floor(hash(b.id + 'sh') * 5)]!;
      for (let f = 0; f < b.floors; f++) {
        const y = 0.3 + f * floorH + 1.6;
        const count = Math.max(1, Math.floor((b.w - 1) / 3));
        for (let i = 0; i < count; i++) {
          const x = -((count - 1) * 3) / 2 + i * 3;
          if (f === 0 && Math.abs(x) < 1.2) continue;
          for (const sx of [-1, 1]) {
            bt.box(0.42, 1.5, 0.06, x + sx * 0.88, y, hd + 0.06, 'paint', shutter, m);
            for (let k = 0; k < 5; k++) bt.box(0.36, 0.03, 0.03, x + sx * 0.88, y - 0.6 + k * 0.3, hd + 0.1, 'paint', shade(shutter, 0.8), m);
          }
        }
      }
      // chimney
      if (b.style === 'house' && hash(b.id + 'ch') > 0.35) {
        bt.box(0.9, 2.6, 0.9, hw * 0.45, H + 1.4, -hd * 0.25, 'brick', '#9a5040', m);
        bt.box(1.05, 0.15, 1.05, hw * 0.45, H + 2.75, -hd * 0.25, 'paint', PALETTE.concrete, m);
      }
      // gutters along the eaves + downspouts at the corners
      for (const sz of [-1, 1]) {
        bt.box(b.w + 1, 0.12, 0.14, 0, H + 0.34, sz * (hd + 0.62), 'paint', trim, m);
        for (const sx of [-1, 1]) bt.box(0.1, H + 0.1, 0.1, sx * (hw + 0.38), (H + 0.3) / 2, sz * (hd + 0.55), 'paint', trim, m);
      }
      // porch: steps, railings, light, house number
      bt.box(1.4, 0.15, 0.4, 0, 0.075, hd + 1.8, 'wood', PALETTE.woodDark, m);
      for (const sx of [-1, 1]) {
        bt.box(0.06, 0.9, 1.4, sx * 1.55, 0.75, hd + 0.85, 'paint', trim, m);
        bt.box(0.06, 0.06, 1.5, sx * 1.55, 1.2, hd + 0.85, 'paint', trim, m);
        for (let k = 0; k < 5; k++) bt.box(0.04, 0.85, 0.04, sx * 1.55, 0.72, hd + 0.25 + k * 0.3, 'paint', trim, m);
      }
      bt.box(0.16, 0.24, 0.12, 0.95, 2.3, hd + 0.12, 'glow', '#ffe6b0', m);
      bt.box(0.36, 0.2, 0.03, -0.95, 2.2, hd + 0.11, 'paint', '#2a2a2e', m);
      // mailbox
      bt.box(0.1, 1.1, 0.1, 2.6, 0.55, hd + 3.2, 'wood', PALETTE.woodDark, m);
      bt.box(0.3, 0.3, 0.5, 2.6, 1.2, hd + 3.2, 'paint', '#3b4a5c', m);
      if (b.style === 'cabin' && b.sign) signAt(b.sign, '#3c2a1c', '#f3e2b8', 4.2, 0.8, 0, H + 0.1, hd + 0.2);
      break;
    }
    case 'shop':
    case 'apartment': {
      const bucket = hash(b.id) > 0.3 ? 'brick' : 'paint';
      bt.box(b.w, H, b.d, 0, H / 2 + 0.3, 0, bucket, b.color, m);
      // parapet + cornice
      bt.box(b.w + 0.3, 0.5, b.d + 0.3, 0, H + 0.55, 0, 'paint', shade(b.color, 0.8), m);
      bt.box(b.w + 0.1, 0.08, b.d + 0.1, 0, H + 0.3, 0, 'paint', trim, m);
      // rooftop AC units
      bt.box(1.6, 0.9, 1.2, -hw * 0.4, H + 0.9, -hd * 0.3, 'paint', PALETTE.metal, m);
      bt.box(1.2, 0.7, 1.2, hw * 0.3, H + 0.8, 0, 'paint', PALETTE.metal, m);
      if (b.style === 'shop') {
        // storefront
        bt.box(b.w - 2, 2.4, 0.08, 0, 1.75, hd + 0.04, 'paint', '#2a2a2e', m);
        bt.box(b.w - 2.3, 2.1, 0.06, 0, 1.75, hd + 0.08, 'glassLit', '#8fa7bd', m);
        bt.box(1.4, 2.3, 0.1, 0, 1.45, hd + 0.12, 'glassDark', '#3a4a5a', m);
        // awning
        const awn = hash(b.id + 'a') > 0.5 ? PALETTE.red : '#2f6fb8';
        const am = new THREE.Matrix4().makeRotationX(0.35).setPosition(0, 3.45, hd + 0.75).premultiply(m);
        bt.add(unitBox(b.w - 1, 0.12, 1.7), 'paint', awn, am);
        if (b.sign) signAt(b.sign, '#f4ead2', '#2a2320', Math.min(b.w - 1.5, 8), 1.1, 0, H - 0.2, hd + 0.08);
        if (b.id !== 'tires') signAt('OPEN', '#140c14', '#ff5a4f', 0.9, 0.36, -b.w / 2 + 2.2, 2.2, hd + 0.13, true);
        // posters + downspouts
        const posters = ['#e3c94b', '#2f6fb8', '#c8433a', '#f1ede4'];
        for (let i = 0; i < 2; i++) bt.box(0.6, 0.8, 0.02, hw - 0.55, 1.6 + i * 0.95, hd + 0.02, 'paint', posters[Math.floor(hash(b.id + i) * 4)]!, m);
        for (const sx of [-1, 1]) bt.box(0.12, H, 0.12, sx * (hw - 0.1), H / 2 + 0.3, hd + 0.08, 'paint', PALETTE.metalDark, m);
        for (let f = 1; f < b.floors; f++) windowsRow(bt, m, b.id, b.w - 1, 0.3 + f * floorH + 1.6, hd, 1, 2.6, false, trim);
        windowsSide(bt, m, b.id, b.d - 2, 2.0, hw, 1, 3.5, trim);
        anchors.door = at(0, 0, hd + 1.2);
      } else {
        for (let f = 0; f < b.floors; f++) {
          const y = 0.3 + f * floorH + 1.6;
          windowsRow(bt, m, b.id, b.w - 1, y, hd, 1, 2.6, f === 0, trim);
          windowsRow(bt, m, b.id + 'b', b.w - 1, y, -hd, -1, 2.6, false, trim);
          windowsSide(bt, m, b.id, b.d - 2, y, hw, 1, 3, trim);
          windowsSide(bt, m, b.id, b.d - 2, y, -hw, -1, 3, trim);
          // small balconies on upper floors
          if (f > 0) for (const x of [-hw + 3, hw - 3]) bt.box(2.2, 0.12, 0.9, x, y - 1.0, hd + 0.45, 'paint', shade(b.color, 0.7), m);
        }
        bt.box(1.8, 2.5, 0.12, 0, 1.55, hd + 0.06, 'glassDark', '#3a4a5a', m);
        bt.box(2.6, 0.15, 1.4, 0, 3.0, hd + 0.7, 'paint', trim, m);
        signAt('MAPLE COURT APTS', '#2b2f3a', '#f2e6c8', 4.5, 0.6, 0, 3.4, hd + 0.08);
        anchors.door = at(0, 0, hd + 1.2);
      }
      break;
    }
    case 'motel': {
      bt.box(b.w, H, b.d, 0, H / 2 + 0.3, 0, 'paint', b.color, m);
      bt.box(b.w + 0.6, 0.35, b.d + 2.4, 0, H + 0.45, 1.0, 'paint', '#c9794a', m);
      // second-floor walkway + railing
      bt.box(b.w, 0.2, 1.8, 0, floorH + 0.3, hd + 0.9, 'concrete', PALETTE.concrete, m);
      bt.box(b.w, 0.9, 0.06, 0, floorH + 0.85, hd + 1.78, 'paint', '#d8d2c4', m);
      for (let x = -hw; x <= hw; x += 3.2) bt.box(0.16, floorH, 0.16, x, floorH / 2 + 0.3, hd + 1.7, 'paint', '#d8d2c4', m);
      // stairs at the east end
      bt.box(1.4, floorH, 3.2, hw + 0.9, floorH / 2 + 0.3, hd - 0.6, 'concrete', PALETTE.concrete, m);
      addLocalCollider(col, m, 1.4, floorH, 3.2, hw + 0.9, floorH / 2 + 0.3, hd - 0.6);
      // doors + windows per room
      const rooms = Math.floor(b.w / 4);
      for (let f = 0; f < b.floors; f++) {
        for (let r = 0; r < rooms; r++) {
          const x = -hw + 2 + r * 4;
          const y0 = 0.3 + f * floorH;
          const doorColor = ['#2f6fb8', '#c8433a', '#3f8f4f', '#e3c94b'][r % 4]!;
          bt.box(0.95, 2.1, 0.08, x - 0.8, y0 + 1.05, hd + 0.05, 'paint', doorColor, m);
          bt.box(0.4, 0.2, 0.04, x - 0.8, y0 + 1.75, hd + 0.1, 'paint', '#f2e6c8', m);
          const lit = hash(`${b.id}${f}${r}`) > 0.5;
          bt.box(1.4, 1.1, 0.06, x + 0.8, y0 + 1.5, hd + 0.05, lit ? 'glassLit' : 'glassDark', lit ? '#8a9bb0' : PALETTE.glass, m);
        }
      }
      // office at the west end with sign
      signAt(b.sign ?? 'MOTEL', '#1f2a44', '#ff7ab8', 6, 1.4, -hw + 1.5, H + 2.4, hd + 2.3, true);
      bt.box(0.3, H + 2.2, 0.3, -hw + 1.5, (H + 2.2) / 2, hd + 2.2, 'paint', PALETTE.metalDark, m);
      addLocalCollider(col, m, 0.35, H + 2, 0.35, -hw + 1.5, (H + 2) / 2, hd + 2.2);
      signAt('VACANCY', '#140c14', '#ff5a4f', 2.4, 0.5, -hw + 1.5, H + 1.3, hd + 2.36, true);
      anchors.door = at(-hw + 2, 0, hd + 1.2);
      break;
    }
    case 'gas': {
      bt.box(b.w, H, b.d, 0, H / 2 + 0.3, 0, 'paint', b.color, m);
      bt.box(b.w + 0.2, 0.7, b.d + 0.2, 0, H + 0.2, 0, 'paint', PALETTE.red, m);
      bt.box(b.w + 0.22, 0.18, b.d + 0.22, 0, H - 0.25, 0, 'paint', PALETTE.yellow, m);
      // storefront glass
      bt.box(b.w - 3, 2.3, 0.08, -1, 1.75, hd + 0.04, 'paint', '#2a2a2e', m);
      bt.box(b.w - 3.3, 2.0, 0.06, -1, 1.75, hd + 0.08, 'glassLit', '#9fb6c8', m);
      bt.box(1.6, 2.4, 0.1, hw - 2.2, 1.5, hd + 0.12, 'glassDark', '#3a4a5a', m);
      anchors.door = at(hw - 2.2, 0, hd + 0.6);
      signAt(b.sign ?? 'GAS', PALETTE.red, '#fff6dc', 8, 1.2, -1, H + 0.2, hd + 0.13);
      // ice box + soda machine
      bt.box(1.6, 1.2, 0.8, -hw + 1.4, 0.9, hd + 0.6, 'paint', '#e8eef4', m);
      bt.box(1.0, 2.0, 0.8, -hw + 3.0, 1.3, hd + 0.6, 'paint', '#2f6fb8', m);
      addLocalCollider(col, m, 3.6, 2.2, 0.9, -hw + 2.2, 1.1, hd + 0.6);
      // canopy + pumps in front
      const cz = hd + 12;
      bt.box(18, 0.8, 11, 0, 5.3, cz, 'paint', '#f1ede4', m);
      bt.box(18.1, 0.35, 11.1, 0, 5.0, cz, 'paint', PALETTE.red, m);
      bt.box(17.6, 0.06, 10.6, 0, 4.86, cz, 'glow', '#fff4dd', m);
      for (const sx of [-6, 6]) {
        for (const sz of [-3, 3]) {
          bt.box(0.5, 4.9, 0.5, sx, 2.45, cz + sz, 'paint', '#f1ede4', m);
          addLocalCollider(col, m, 0.5, 4.9, 0.5, sx, 2.45, cz + sz);
        }
        // pump island
        bt.box(1.4, 0.25, 7.4, sx, 0.125, cz, 'concrete', PALETTE.concrete, m);
        for (const pz of [-1.6, 1.6]) {
          bt.box(0.8, 1.7, 0.6, sx, 1.1, cz + pz, 'paint', PALETTE.red, m);
          bt.box(0.6, 0.5, 0.62, sx, 1.6, cz + pz, 'glassDark', '#22303c', m);
          bt.box(0.82, 0.18, 0.62, sx, 1.95, cz + pz, 'paint', PALETTE.yellow, m);
        }
        addLocalCollider(col, m, 1.4, 1.9, 4.2, sx, 0.95, cz);
      }
      signAt(b.sign ?? 'GAS', PALETTE.red, '#ffffff', 7, 1.0, 0, 5.3, cz + 5.56);
      // price pylon by the road
      const pz = hd + 22;
      bt.box(0.5, 6, 0.5, -hw - 1, 3, pz, 'paint', PALETTE.metalDark, m);
      addLocalCollider(col, m, 0.5, 6, 0.5, -hw - 1, 3, pz);
      signAt(`${b.sign ?? 'GAS'}\nREG 3.49  •  OPEN 24/7`, PALETTE.red, '#fff6dc', 3.6, 2.2, -hw - 1, 6.6, pz + 0.3);
      signAt(`${b.sign ?? 'GAS'}\nREG 3.49  •  OPEN 24/7`, PALETTE.red, '#fff6dc', 3.6, 2.2, -hw - 1, 6.6, pz - 0.3, false, Math.PI);
      break;
    }
    case 'carwash': {
      // open tunnel: two side walls + roof
      bt.box(0.4, 4.2, b.d, -hw + 0.2, 2.4, 0, 'paint', b.color, m);
      bt.box(0.4, 4.2, b.d, hw - 0.2, 2.4, 0, 'paint', b.color, m);
      bt.box(b.w, 0.6, b.d, 0, 4.8, 0, 'paint', '#2f6fb8', m);
      for (let z = -hd + 2; z < hd; z += 3) bt.box(0.5, 2.5, 0.5, 0, 3.2, z, 'paint', '#3f8fc8', m);
      if (b.sign) signAt(b.sign, '#2f6fb8', '#ffffff', 6, 1.0, 0, 5.6, hd + 0.05);
      break;
    }
  }
  return { signs, anchors };
}
