import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CollisionWorld } from '../physics/collision';
import { PALETTE, shade } from '../render/style';
import { signTexture } from '../render/textures';
import { addLocalCollider, type Batcher } from './builders';
import { blocked, buildingFootprint, type Layout } from './layout';

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Merges pieces into one geometry with a baked vertex color per piece (for instancing). */
function colored(parts: [THREE.BufferGeometry, string, THREE.Matrix4][]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const list = parts.map(([geo, color, m]) => {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    c.set(color).convertSRGBToLinear();
    const arr = new Float32Array(g.getAttribute('position').count * 3);
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] = c.r;
      arr[i + 1] = c.g;
      arr[i + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  });
  return mergeGeometries(list, false)!;
}

const M = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

function bushGeo(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(0.5, 1);
  return colored([
    [ico, '#4f8a3e', M(0, 0.42, 0, 1.1, 0.85, 1)],
    [ico, '#5d9a46', M(0.42, 0.34, 0.1, 0.75, 0.7, 0.8)],
    [ico, '#447a36', M(-0.38, 0.32, -0.08, 0.8, 0.7, 0.75)],
    [ico, '#68a650', M(0.05, 0.66, 0.12, 0.6, 0.55, 0.6)],
    [ico, '#3f7232', M(0.1, 0.3, -0.38, 0.7, 0.6, 0.7)],
  ]);
}

function tuftGeo(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string, THREE.Matrix4][] = [];
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.ConeGeometry(0.035, 0.34 + (i % 3) * 0.08, 3, 1, true);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(i * 1.3) * 0.06, 0.17, Math.sin(i * 1.3) * 0.06),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(i * 2.1) * 0.35, i, Math.cos(i * 1.7) * 0.35)),
      new THREE.Vector3(1, 1, 1),
    );
    parts.push([blade, i % 2 ? '#6e9c48' : '#86b25a', m]);
  }
  return colored(parts);
}

function flowerGeo(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string, THREE.Matrix4][] = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    const x = Math.cos(a) * 0.08;
    const z = Math.sin(a) * 0.08;
    const h = 0.26 + i * 0.05;
    parts.push([new THREE.CylinderGeometry(0.008, 0.01, h, 4), '#4f7f36', M(x, h / 2, z)]);
    // petals are white so the instance color tints them; centers stay warm
    parts.push([new THREE.IcosahedronGeometry(0.045, 0), '#ffffff', M(x, h, z, 1, 0.5, 1)]);
  }
  return colored(parts);
}

function rockGeo(): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry(0.5, 1);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 1 + Math.sin(v.x * 7.1) * 0.08 + Math.sin(v.z * 6.3 + v.y * 5) * 0.08;
    pos.setXYZ(i, v.x * n, Math.max(-0.1, v.y * n * 0.7), v.z * n);
  }
  g.computeVertexNormals();
  return colored([[g, '#9a968c', new THREE.Matrix4()]]);
}

function reedGeo(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string, THREE.Matrix4][] = [];
  for (let i = 0; i < 4; i++) {
    const x = Math.cos(i * 1.7) * 0.1;
    const z = Math.sin(i * 1.7) * 0.1;
    const h = 1.0 + (i % 2) * 0.3;
    parts.push([new THREE.CylinderGeometry(0.012, 0.016, h, 4), '#6f8f42', M(x, h / 2, z)]);
    if (i % 2 === 0) parts.push([new THREE.CapsuleGeometry(0.03, 0.12, 2, 6), '#6b4a2e', M(x, h - 0.05, z)]);
  }
  return colored(parts);
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: { x: number; y?: number; z: number; s: number; r: number; color?: THREE.Color }[], shadows: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, it.r);
    m.compose(new THREE.Vector3(it.x, it.y ?? 0, it.z), q, new THREE.Vector3(it.s, it.s, it.s));
    mesh.setMatrixAt(i, m);
    if (it.color) mesh.setColorAt(i, it.color);
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

/** Bushes, grass tufts, wildflowers, rocks and lakeside reeds, all instanced. */
export function buildFoliage(layout: Layout, col: CollisionWorld, quality: 'low' | 'medium' | 'high'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'foliage';
  const r = rng(9001);
  const density = quality === 'low' ? 0.35 : quality === 'medium' ? 0.7 : 1;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const { min, max } = layout.bounds;
  const randomOpen = (margin: number, tries = 30): [number, number] | null => {
    for (let t = 0; t < tries; t++) {
      const x = min[0] + 40 + r() * (max[0] - min[0] - 42);
      const z = min[1] + 2 + r() * (max[1] - min[1] - 4);
      if (!blocked(x, z, margin)) return [x, z];
    }
    return null;
  };

  // bushes: foundation plantings in front of houses + shops, then scattered
  const bushes: { x: number; z: number; s: number; r: number }[] = [];
  for (const b of layout.buildings) {
    if (b.style !== 'house' && b.style !== 'cabin') continue;
    const rot = ((b.rotY ?? 0) * Math.PI) / 180;
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(b.x, 0, b.z);
    for (const x of [-b.w / 2 + 0.9, -b.w / 2 + 2.3, b.w / 2 - 2.3, b.w / 2 - 0.9]) {
      const p = new THREE.Vector3(x, 0, b.d / 2 + 0.75).applyMatrix4(m);
      bushes.push({ x: p.x, z: p.z, s: 0.75 + r() * 0.35, r: r() * 6.28 });
    }
  }
  for (let i = 0; i < 90 * density; i++) {
    const p = randomOpen(2);
    if (!p) continue;
    const b = { x: p[0], z: p[1], s: 0.8 + r() * 0.9, r: r() * 6.28 };
    bushes.push(b);
    col.addBox({ min: [b.x - 0.45 * b.s, 0, b.z - 0.45 * b.s], max: [b.x + 0.45 * b.s, 0.8 * b.s, b.z + 0.45 * b.s] });
  }
  group.add(instanced(bushGeo(), mat, bushes, quality !== 'low'));

  // grass tufts (no collision, no shadows)
  const tufts: { x: number; z: number; s: number; r: number }[] = [];
  for (let i = 0; i < 4200 * density; i++) {
    const p = randomOpen(0.6, 4);
    if (p) tufts.push({ x: p[0], z: p[1], s: 0.7 + r() * 0.8, r: r() * 6.28 });
  }
  // extra tufts around the RV pads and along fence lines
  for (let i = 0; i < 500 * density; i++) {
    const x = -300 + r() * 95;
    const z = -45 + r() * 90;
    const onPad = layout.lots.some((l) => x > l.min[0] - 0.3 && x < l.max[0] + 0.3 && z > l.min[1] - 0.3 && z < l.max[1] + 0.3);
    const onRoad = layout.roads.some((rd) => x > Math.min(rd.from[0], rd.to[0]) - rd.width / 2 - 0.2 && x < Math.max(rd.from[0], rd.to[0]) + rd.width / 2 + 0.2 && z > Math.min(rd.from[1], rd.to[1]) - rd.width / 2 - 0.2 && z < Math.max(rd.from[1], rd.to[1]) + rd.width / 2 + 0.2);
    const inBuilding = layout.buildings.some((b) => {
      const f = buildingFootprint(b);
      return x > f.min[0] - 1 && x < f.max[0] + 1 && z > f.min[1] - 1 && z < f.max[1] + 1;
    });
    if (!onPad && !onRoad && !inBuilding && x > layout.water.max[0] + 3) tufts.push({ x, z, s: 0.6 + r() * 0.7, r: r() * 6.28 });
  }
  group.add(instanced(tuftGeo(), grassMat, tufts, false));

  // wildflowers in small patches
  const flowers: { x: number; z: number; s: number; r: number; color: THREE.Color }[] = [];
  const petal = ['#f2e15c', '#f4f1ea', '#e87aa8', '#9d7ad8', '#f29a4a'];
  for (let k = 0; k < 40 * density; k++) {
    const p = randomOpen(1.5);
    if (!p) continue;
    const c = new THREE.Color(petal[k % petal.length]!);
    for (let i = 0; i < 10; i++) flowers.push({ x: p[0] + (r() - 0.5) * 3, z: p[1] + (r() - 0.5) * 3, s: 0.8 + r() * 0.5, r: r() * 6.28, color: c });
  }
  if (flowers.length) group.add(instanced(flowerGeo(), mat, flowers, false));

  // rocks: lake shore + scattered
  const rocks: { x: number; y: number; z: number; s: number; r: number }[] = [];
  for (let i = 0; i < 70; i++) rocks.push({ x: layout.water.max[0] + 0.5 + r() * 4, y: 0, z: -110 + r() * 220, s: 0.4 + r() * 1.1, r: r() * 6.28 });
  for (let i = 0; i < 50 * density; i++) {
    const p = randomOpen(1.5);
    if (p) rocks.push({ x: p[0], y: 0, z: p[1], s: 0.3 + r() * 0.8, r: r() * 6.28 });
  }
  for (const k of rocks) if (k.s > 0.8) col.addBox({ min: [k.x - 0.4 * k.s, 0, k.z - 0.4 * k.s], max: [k.x + 0.4 * k.s, 0.35 * k.s, k.z + 0.4 * k.s] });
  group.add(instanced(rockGeo(), mat, rocks, quality !== 'low'));

  // reeds / cattails in the shallows
  const reeds: { x: number; y: number; z: number; s: number; r: number }[] = [];
  for (let i = 0; i < 260 * density; i++) reeds.push({ x: layout.water.max[0] - 3 + r() * 4, y: -0.05, z: -115 + r() * 230, s: 0.7 + r() * 0.6, r: r() * 6.28 });
  group.add(instanced(reedGeo(), grassMat, reeds, false));
  return group;
}

/** A rounded little car built into the batcher, with a collider. */
export function addCar(bt: Batcher, col: CollisionWorld, m: THREE.Matrix4, color: string, kind: 'sedan' | 'pickup' | 'hatch' = 'sedan'): void {
  const body = new RoundedBoxGeometry(1.9, 0.62, 4.3, 3, 0.22);
  const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)).premultiply(m);
  bt.add(body, 'paint', color, at(0, 0.72, 0));
  // cabin + glass
  const cabLen = kind === 'pickup' ? 1.6 : kind === 'hatch' ? 2.4 : 2.2;
  const cabZ = kind === 'pickup' ? 0.35 : kind === 'hatch' ? -0.45 : -0.2;
  bt.add(new RoundedBoxGeometry(1.74, 0.66, cabLen, 3, 0.2), 'paint', color, at(0, 1.3, cabZ));
  bt.add(new RoundedBoxGeometry(1.78, 0.46, cabLen - 0.25, 2, 0.12), 'glassDark', '#5a7088', at(0, 1.33, cabZ));
  if (kind === 'pickup') {
    bt.add(new RoundedBoxGeometry(1.86, 0.5, 1.7, 2, 0.06), 'paint', shade(color, 0.8), at(0, 1.05, -1.2));
    bt.add(new THREE.BoxGeometry(1.6, 0.05, 1.55), 'paint', '#2a2a2e', at(0, 1.02, -1.2));
  }
  // bumpers, grille, lights, mirrors, handles, plate
  for (const s of [-1, 1]) {
    bt.add(new RoundedBoxGeometry(1.95, 0.22, 0.22, 2, 0.08), 'paint', '#b8b8bc', at(0, 0.5, s * 2.15));
    for (const x of [-0.68, 0.68]) bt.add(new THREE.BoxGeometry(0.34, 0.16, 0.06), 'glow', s > 0 ? '#fff1c4' : '#ff4a3a', at(x, 0.86, s * 2.14));
    bt.add(new RoundedBoxGeometry(0.1, 0.12, 0.22, 2, 0.04), 'paint', shade(color, 0.85), at(s * 0.95, 1.2, cabZ + cabLen / 2 - 0.15));
    bt.add(new THREE.BoxGeometry(0.03, 0.05, 0.18), 'paint', '#d0d0d4', at(s * 0.96, 0.95, 0.2));
  }
  bt.add(new THREE.BoxGeometry(1.0, 0.22, 0.05), 'paint', '#1f2124', at(0, 0.72, 2.16));
  bt.add(new THREE.BoxGeometry(0.5, 0.16, 0.03), 'paint', '#f1ede4', at(0, 0.62, -2.18));
  // wheels with hubs, tucked under arches
  for (const x of [-0.86, 0.86]) {
    for (const z of [-1.35, 1.35]) {
      bt.add(new THREE.CylinderGeometry(0.37, 0.37, 0.26, 16), 'paint', '#1d1d20', at(x, 0.37, z, 0, 0, Math.PI / 2));
      bt.add(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12), 'paint', '#c9c9cc', at(x * 1.01, 0.37, z, 0, 0, Math.PI / 2));
      bt.add(new THREE.TorusGeometry(0.42, 0.06, 6, 14, Math.PI), 'paint', '#2a2a2d', at(x * 1.04, 0.42, z, 0, Math.PI / 2, 0));
    }
  }
  addLocalCollider(col, m, 1.95, 1.8, 4.4, 0, 0.9, 0);
}

/** Stop signs and street-name signs at the crossroads, merged into two meshes. */
export function intersectionSigns(cx: number, cz: number): THREE.Group {
  const g = new THREE.Group();
  const stopTex = signTexture('STOP', '#c8342f', '#ffffff', 256, 256, '#ffffff');
  const octs: THREE.BufferGeometry[] = [];
  const blades: THREE.BufferGeometry[] = [];
  // each sign faces the traffic that drives up to it (right-hand traffic)
  const corners: [number, number, number][] = [
    [cx + 6.4, cz + 6.4, 0], // northbound
    [cx - 6.4, cz - 6.4, Math.PI], // southbound
    [cx - 6.4, cz + 6.4, -Math.PI / 2], // eastbound
    [cx + 6.4, cz - 6.4, Math.PI / 2], // westbound
  ];
  const poles: THREE.BufferGeometry[] = [];
  for (const [x, z, ry] of corners) {
    const oct = new THREE.CircleGeometry(0.42, 8, Math.PI / 8);
    oct.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 2.2, z));
    octs.push(oct);
    poles.push(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6).translate(x, 1.45, z));
  }
  const stop = new THREE.Mesh(mergeGeometries(octs)!, new THREE.MeshStandardMaterial({ map: stopTex, roughness: 0.6 }));
  const pole = new THREE.Mesh(mergeGeometries(poles)!, new THREE.MeshStandardMaterial({ color: PALETTE.metal, roughness: 0.6 }));
  pole.castShadow = true;
  // street names on the north-west pole
  const nameTex = signTexture('CEDAR AVE\nMILL RD', '#2f6b4a', '#ffffff', 256, 128, '#ffffff');
  const b1 = new THREE.PlaneGeometry(1.3, 0.55);
  b1.applyMatrix4(new THREE.Matrix4().setPosition(cx - 6.4, 3.0, cz - 6.35));
  blades.push(b1);
  const b2 = new THREE.PlaneGeometry(1.3, 0.55);
  b2.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(cx - 6.35, 3.0, cz - 6.4));
  blades.push(b2);
  const names = new THREE.Mesh(mergeGeometries(blades)!, new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.6, side: THREE.DoubleSide }));
  g.add(stop, pole, names);
  return g;
}

/** Dumpsters, trash bags, newspaper boxes, utility boxes, manholes, patches, oil stains. */
export function streetClutter(bt: Batcher, col: CollisionWorld, layout: Layout): void {
  const r = rng(555);
  // dumpsters + bags behind every shop
  for (const b of layout.buildings) {
    if (b.style !== 'shop' && b.style !== 'gas' && b.style !== 'motel') continue;
    const rot = ((b.rotY ?? 0) * Math.PI) / 180;
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(b.x, 0, b.z);
    const dm = new THREE.Matrix4().makeTranslation(b.w / 2 - 2.2, 0, -b.d / 2 - 1.4).premultiply(m);
    const c = r() > 0.5 ? '#2f6b4a' : '#2a4f7a';
    bt.add(new RoundedBoxGeometry(2.0, 1.2, 1.2, 2, 0.08), 'paint', c, new THREE.Matrix4().makeTranslation(0, 0.7, 0).premultiply(dm));
    bt.add(new THREE.BoxGeometry(2.05, 0.08, 1.3), 'paint', '#1f2326', new THREE.Matrix4().makeRotationX(-0.12).setPosition(0, 1.36, 0.02).premultiply(dm));
    for (const x of [-0.85, 0.85]) bt.add(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8), 'paint', '#1d1d20', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.07, 0.45).premultiply(dm));
    addLocalCollider(col, dm, 2.05, 1.4, 1.25, 0, 0.7, 0);
    for (let i = 0; i < 3; i++) bt.add(new THREE.IcosahedronGeometry(0.32, 1), 'paint', '#1f2124', new THREE.Matrix4().compose(new THREE.Vector3(-1.4 - i * 0.45, 0.25, (r() - 0.5) * 0.6), new THREE.Quaternion(), new THREE.Vector3(1, 0.8, 1)).premultiply(dm));
  }
  // newspaper + utility boxes along the main sidewalk
  for (const [x, z, c] of [
    [-30, -6.4, '#2f6fb8'],
    [-28.9, -6.4, '#c8433a'],
    [40, -6.4, '#e3c94b'],
  ] as const) {
    bt.add(new RoundedBoxGeometry(0.5, 1.0, 0.45, 2, 0.04), 'paint', c, new THREE.Matrix4().makeTranslation(x, 0.66, z));
    bt.add(new THREE.BoxGeometry(0.36, 0.22, 0.02), 'glassDark', '#9fb6c8', new THREE.Matrix4().makeTranslation(x, 0.9, z + 0.235));
    col.addBox({ min: [x - 0.25, 0, z - 0.23], max: [x + 0.25, 1.16, z + 0.23] });
  }
  for (const [x, z] of [
    [-90, 7.2],
    [10, 7.2],
    [-170, -7.2],
  ] as const) {
    bt.add(new RoundedBoxGeometry(0.8, 1.2, 0.5, 2, 0.05), 'paint', '#7d8a7a', new THREE.Matrix4().makeTranslation(x, 0.76, z));
    col.addBox({ min: [x - 0.4, 0, z - 0.25], max: [x + 0.4, 1.36, z + 0.25] });
  }
  // manholes, storm drains, asphalt patches on the roads
  for (const x of [-180, -120, -60, 20, 60]) bt.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 16), 'paint', '#3a3a3c', new THREE.Matrix4().makeTranslation(x, 0.058, 1.8));
  for (const z of [-80, -40, 40, 80]) bt.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 16), 'paint', '#3a3a3c', new THREE.Matrix4().makeTranslation(-8.2, 0.058, z));
  for (let x = -200; x < 76; x += 24) for (const s of [-1, 1]) bt.box(0.9, 0.02, 0.35, x + 7, 0.056, s * 4.65, 'paint', '#202022');
  for (let i = 0; i < 26; i++) {
    const x = -205 + r() * 280;
    const z = (r() - 0.5) * 7;
    bt.box(1.2 + r() * 2.5, 0.006, 0.8 + r() * 1.4, x, 0.053, z, 'asphalt', '#dedee2', undefined, r() * 3);
  }
  // oil stains + parking bumpers in the lots
  for (const lot of layout.lots) {
    if (lot.surface !== 'asphalt') continue;
    for (let x = lot.min[0] + 4.5; x < lot.max[0] - 1; x += 3) {
      bt.box(1.6, 0.12, 0.25, x, 0.08, lot.max[1] - 4.6, 'concrete', PALETTE.concrete);
      if (r() > 0.5) bt.add(new THREE.CircleGeometry(0.5 + r() * 0.4, 12), 'paint', '#2a2a2e', new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x + (r() - 0.5), 0.052, lot.max[1] - 2.6 + (r() - 0.5)));
    }
  }
  // RV park: dirt paths worn into the grass, a woodpile, an old tire swing frame
  for (const [x0, z0, x1, z1] of [
    [-249, 0, -226, -19],
    [-249, 0, -262, 12],
    [-249, 0, -239, 12],
  ] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    bt.box(1.3, 0.02, len, (x0 + x1) / 2, 0.01, (z0 + z1) / 2, 'gravel', '#a58a64', undefined, Math.atan2(x1 - x0, z1 - z0));
  }
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 4);
    bt.add(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 8), 'wood', i % 2 ? PALETTE.trunk : PALETTE.woodDark, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-233 + (i % 4) * 0.3 + row * 0.15, 0.14 + row * 0.26, -21));
  }
  col.addBox({ min: [-233.3, 0, -21.5], max: [-231.8, 0.7, -20.5] });
}
