import * as THREE from 'three';
import { CollisionWorld } from '../physics/collision';
import { PALETTE, shade } from '../render/style';
import { glowTex, grassTex } from '../render/textures';
import { addLocalCollider, Batcher, buildBuilding, makeSign, setWindowGlow, unitBox } from './builders';
import { fenceSegments, type Layout } from './layout';
import { addCar, buildFoliage, intersectionSigns, streetClutter } from './props';
import { buildRV } from './rv';

export interface City {
  group: THREE.Group;
  collision: CollisionWorld;
  /** Named world positions / objects used by interactables (doors, crate, payphone, ...). */
  anchors: Record<string, THREE.Object3D>;
  /** 0 = day, 1 = night: lamps, windows, neon. */
  setNight(k: number): void;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** One merged, vertex-colored pine: trunk + four jagged layered cones. */
export function pineGeometry(): THREE.BufferGeometry {
  const bt = new Batcher();
  bt.add(new THREE.CylinderGeometry(0.18, 0.3, 2.4, 7), 'paint', PALETTE.trunk, new THREE.Matrix4().makeTranslation(0, 1.2, 0));
  const layers = [
    [2.6, 3.0, 1.9],
    [2.1, 2.7, 3.4],
    [1.6, 2.4, 4.8],
    [1.0, 2.0, 6.1],
  ] as const;
  layers.forEach(([r, h, y], i) => {
    const cone = new THREE.ConeGeometry(r, h, 9, 1);
    const pos = cone.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      if (pos.getY(k) < 0) {
        const j = 1 + (k % 2 === 0 ? 0.14 : -0.08);
        pos.setX(k, pos.getX(k) * j);
        pos.setZ(k, pos.getZ(k) * j);
        pos.setY(k, pos.getY(k) - (k % 2 === 0 ? 0.25 : 0));
      }
    }
    cone.computeVertexNormals();
    bt.add(cone, 'paint', i % 2 ? PALETTE.pine : PALETTE.pineLight, new THREE.Matrix4().makeTranslation(0, y + h / 2 - 0.4, 0));
  });
  const mesh = bt.build().children[0] as THREE.Mesh;
  return mesh.geometry;
}

function lampGeometry(): THREE.BufferGeometry {
  const bt = new Batcher();
  bt.add(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8), 'paint', PALETTE.metalDark, new THREE.Matrix4().makeTranslation(0, 3.1, 0));
  bt.add(unitBox(0.1, 0.1, 1.8), 'paint', PALETTE.metalDark, new THREE.Matrix4().makeTranslation(0, 6.1, 0.85));
  bt.add(unitBox(0.5, 0.18, 0.8), 'paint', PALETTE.metalDark, new THREE.Matrix4().makeTranslation(0, 6.05, 1.7));
  return (bt.build().children[0] as THREE.Mesh).geometry;
}

export function buildCity(layout: Layout, quality: 'low' | 'medium' | 'high' = 'high'): City {
  const group = new THREE.Group();
  const col = new CollisionWorld();
  const bt = new Batcher();
  const anchors: Record<string, THREE.Object3D> = {};
  const r = rng(77);
  const night: ((k: number) => void)[] = [];
  const anchor = (name: string, x: number, y: number, z: number): THREE.Object3D => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    o.name = name;
    group.add(o);
    anchors[name] = o;
    return o;
  };

  // ---- ground ----
  const gw = 900;
  const grass = grassTex().clone();
  grass.needsUpdate = true;
  grass.repeat.set(gw / 8, gw / 8);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gw, gw), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-130, 0, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // ---- water (lake west of the RV park) ----
  const w = layout.water;
  const lake = new THREE.Mesh(
    new THREE.PlaneGeometry(w.max[0] - w.min[0] + 200, w.max[1] - w.min[1] + 200),
    new THREE.MeshStandardMaterial({ color: PALETTE.water, roughness: 0.15, metalness: 0.2 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set((w.min[0] + w.max[0]) / 2 - 100, 0.03, 0);
  group.add(lake);
  bt.box(3, 0.08, w.max[1] - w.min[1], w.max[0] + 1.5, 0.04, 0, 'gravel', '#d8c9a0');
  // dock
  bt.box(14, 0.25, 2.2, w.max[0] - 6, 0.35, 20, 'wood', PALETTE.wood);
  for (let x = w.max[0] - 12; x <= w.max[0]; x += 3) for (const z of [19, 21]) bt.box(0.22, 1, 0.22, x, 0.1, z, 'wood', PALETTE.woodDark);

  // ---- roads ----
  for (const road of layout.roads) {
    const len = Math.hypot(road.to[0] - road.from[0], road.to[1] - road.from[1]);
    const cx = (road.from[0] + road.to[0]) / 2;
    const cz = (road.from[1] + road.to[1]) / 2;
    const alongX = Math.abs(road.to[0] - road.from[0]) > Math.abs(road.to[1] - road.from[1]);
    const sx = alongX ? len + road.width : road.width;
    const sz = alongX ? road.width : len + road.width;
    if (road.surface === 'gravel') {
      bt.box(sx, 0.04, sz, cx, 0.02, cz, 'gravel', '#b8ab92');
      continue;
    }
    bt.box(sx, 0.05, sz, cx, 0.025, cz, 'asphalt', '#ffffff');
    // center dashes + edge lines
    for (let t = -len / 2; t < len / 2; t += 6) {
      const x = alongX ? cx + t : cx;
      const z = alongX ? cz : cz + t;
      if (alongX && Math.abs(x + 10) < 6) continue;
      if (!alongX && Math.abs(z) < 6) continue;
      bt.box(alongX ? 3 : 0.18, 0.012, alongX ? 0.18 : 3, x, 0.056, z, 'paint', PALETTE.lineYellow);
    }
    for (const side of [-1, 1]) {
      const off = (road.width / 2 - 0.3) * side;
      bt.box(alongX ? sx : 0.14, 0.012, alongX ? 0.14 : sz, alongX ? cx : cx + off, 0.056, alongX ? cz + off : cz, 'paint', PALETTE.line);
    }
    // sidewalks + curbs (steppable colliders)
    for (const side of [-1, 1]) {
      const off = (road.width / 2 + 1.25) * side;
      const swx = alongX ? sx : 2.5;
      const swz = alongX ? 2.5 : sz;
      const x = alongX ? cx : cx + off;
      const z = alongX ? cz + off : cz;
      if (alongX && x < -190) continue;
      // split sidewalks at the crossing so the cross street stays clear
      if (alongX) {
        for (const [a, b] of [
          [cx - sx / 2, -16],
          [-4, cx + sx / 2],
        ] as const) {
          if (b <= a) continue;
          const mx = Math.max(a, -205);
          bt.box(b - mx, 0.16, 2.5, (mx + b) / 2, 0.08, z, 'concrete', PALETTE.sidewalk);
          col.addBox({ min: [mx, 0, z - 1.25], max: [b, 0.16, z + 1.25] });
        }
      } else {
        for (const [a, b] of [
          [cz - sz / 2, -16],
          [16, cz + sz / 2],
        ] as const) {
          bt.box(2.5, 0.16, b - a, x, 0.08, (a + b) / 2, 'concrete', PALETTE.sidewalk);
          col.addBox({ min: [x - 1.25, 0, a], max: [x + 1.25, 0.16, b] });
        }
      }
      void swx;
      void swz;
    }
  }
  // crosswalk stripes
  for (let i = -4; i < 5; i++) {
    bt.box(0.6, 0.012, 3, -10 + i * 1.0, 0.057, 8.5, 'paint', PALETTE.line);
    bt.box(0.6, 0.012, 3, -10 + i * 1.0, 0.057, -8.5, 'paint', PALETTE.line);
  }

  // ---- lots ----
  for (const lot of layout.lots) {
    const sx = lot.max[0] - lot.min[0];
    const sz = lot.max[1] - lot.min[1];
    const cx = (lot.min[0] + lot.max[0]) / 2;
    const cz = (lot.min[1] + lot.max[1]) / 2;
    if (lot.surface === 'asphalt') {
      bt.box(sx, 0.045, sz, cx, 0.022, cz, 'asphalt', '#f2f2f2');
      for (let x = lot.min[0] + 3; x < lot.max[0] - 1; x += 3) bt.box(0.12, 0.01, 4.5, x, 0.05, lot.max[1] - 2.6, 'paint', PALETTE.line);
    } else {
      bt.box(sx, 0.04, sz, cx, 0.02, cz, 'gravel', lot.surface === 'dirt' ? '#a58a64' : '#bfb39b');
    }
  }

  // ---- buildings ----
  for (const b of layout.buildings) {
    const built = buildBuilding(bt, col, b);
    for (const s of built.signs) group.add(s);
    for (const [k, v] of Object.entries(built.anchors)) anchor(`${b.id}.${k}`, v.x, v.y + 1.2, v.z);
    // driveway / front path to the sidewalk for houses
    if (b.style === 'house') {
      const rot = ((b.rotY ?? 0) * Math.PI) / 180;
      const m = new THREE.Matrix4().makeRotationY(rot).setPosition(b.x, 0, b.z);
      bt.box(1.4, 0.06, 6, 0, 0.03, b.d / 2 + 4.6, 'concrete', PALETTE.sidewalk, m);
      // picket fence segments
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 6; k++) bt.box(0.1, 0.9, 0.06, sx * (1.4 + k * 0.6), 0.45, b.d / 2 + 6.2, 'paint', PALETTE.trim, m);
        bt.box(3.2, 0.08, 0.05, sx * 2.9, 0.7, b.d / 2 + 6.2, 'paint', PALETTE.trim, m);
        addLocalCollider(col, m, 3.4, 0.9, 0.2, sx * 2.9, 0.45, b.d / 2 + 6.2);
      }
    }
  }

  // ---- RV park props ----
  // wooden rail fence along the park's east side, open at the entrance and at a side gate
  const fence = layout.parkFence;
  for (const [a, b] of fenceSegments(fence)) {
    for (let z = a; z <= b + 0.01; z += Math.max(1, (b - a) / Math.max(1, Math.round((b - a) / 3)))) bt.box(0.18, 1.1, 0.18, fence.x, 0.55, z, 'wood', PALETTE.woodDark);
    bt.box(0.1, 0.12, b - a, fence.x, 0.85, (a + b) / 2, 'wood', PALETTE.wood);
    bt.box(0.1, 0.12, b - a, fence.x, 0.45, (a + b) / 2, 'wood', PALETTE.wood);
    col.addBox({ min: [fence.x - 0.2, 0, a], max: [fence.x + 0.2, 1.1, b] });
  }
  // side gate: taller painted posts so the opening reads from a distance (and at night)
  for (const [a, b] of fence.gaps) {
    if (a < 0 && b > 0) continue; // the main entrance has its sign
    for (const z of [a, b]) {
      bt.box(0.26, 1.7, 0.26, fence.x, 0.85, z, 'paint', '#e8e2d0');
      bt.box(0.3, 0.12, 0.3, fence.x, 1.76, z, 'paint', PALETTE.red);
    }
  }
  // entrance sign
  bt.box(0.3, 3.2, 0.3, -204, 1.6, -7, 'wood', PALETTE.woodDark);
  bt.box(0.3, 3.2, 0.3, -204, 1.6, 7, 'wood', PALETTE.woodDark);
  group.add(makeSign({ text: 'PINECREST RV PARK\nWeekly rates', bg: '#2f5a3a', fg: '#f3e2b8', w: 6, h: 1.6, matrix: new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-203.8, 3.6, 0) }));
  group.add(makeSign({ text: 'PINECREST RV PARK\nWeekly rates', bg: '#2f5a3a', fg: '#f3e2b8', w: 6, h: 1.6, matrix: new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-204.2, 3.6, 0) }));
  bt.box(0.2, 0.3, 14.4, -204, 3.0, 0, 'wood', PALETTE.wood);
  // fire pit + logs
  const fp = layout.places.firePit!;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    bt.box(0.45, 0.35, 0.4, fp[0] + Math.cos(a) * 1.0, 0.18, fp[2] + Math.sin(a) * 1.0, 'paint', '#8d8a84', undefined, a);
  }
  bt.box(0.9, 0.15, 0.2, fp[0], 0.2, fp[2], 'wood', PALETTE.woodDark, undefined, 0.5);
  bt.box(0.9, 0.15, 0.2, fp[0], 0.25, fp[2], 'wood', PALETTE.woodDark, undefined, -0.7);
  col.addBox({ min: [fp[0] - 1.2, 0, fp[2] - 1.2], max: [fp[0] + 1.2, 0.35, fp[2] + 1.2] });
  for (const [lx, lz, rot] of [
    [fp[0] - 3.2, fp[2], Math.PI / 2],
    [fp[0] + 3.2, fp[2], Math.PI / 2],
    [fp[0], fp[2] + 3.2, 0],
  ] as const) {
    bt.add(new THREE.CylinderGeometry(0.28, 0.28, 2.2, 8), 'wood', PALETTE.trunk, new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationY(rot)).setPosition(lx, 0.28, lz));
  }
  // picnic tables
  for (const [tx, tz] of [
    [-240, 26],
    [-275, -26],
    [-238, -28],
  ] as const) {
    bt.box(2.2, 0.1, 0.9, tx, 0.78, tz, 'wood', PALETTE.wood);
    for (const s of [-1, 1]) {
      bt.box(2.2, 0.08, 0.32, tx, 0.45, tz + s * 0.75, 'wood', PALETTE.wood);
      bt.box(0.1, 0.78, 1.8, tx + s * 0.85, 0.39, tz, 'wood', PALETTE.woodDark, undefined, 0);
    }
    col.addBox({ min: [tx - 1.1, 0, tz - 0.95], max: [tx + 1.1, 0.8, tz + 0.95] });
  }
  // payphone
  const pp = layout.places.payphone!;
  bt.box(0.14, 2.2, 0.14, pp[0], 1.1, pp[2] - 0.3, 'paint', PALETTE.metalDark);
  bt.box(0.8, 1.2, 0.5, pp[0], 1.5, pp[2] - 0.1, 'paint', '#2f6fb8');
  bt.box(0.5, 0.7, 0.08, pp[0], 1.45, pp[2] + 0.16, 'paint', '#c8ccd2');
  bt.box(0.12, 0.42, 0.12, pp[0] - 0.18, 1.5, pp[2] + 0.22, 'paint', '#1c1c1f');
  col.addBox({ min: [pp[0] - 0.4, 0, pp[2] - 0.4], max: [pp[0] + 0.4, 2.2, pp[2] + 0.15] });
  group.add(makeSign({ text: 'PHONE', bg: '#2f6fb8', fg: '#ffffff', w: 0.8, h: 0.25, matrix: new THREE.Matrix4().setPosition(pp[0], 2.27, pp[2] + 0.16) }));
  anchor('payphone', pp[0], 1.4, pp[2] + 0.2);
  // Dez's crate behind the office
  const cr = layout.places.crate!;
  const crate = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: '#b07c4a', roughness: 0.9 });
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), crateMat);
  lid.position.y = 0.35;
  lid.castShadow = true;
  const bands = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.82), new THREE.MeshStandardMaterial({ color: '#5a3d24' }));
  bands.position.y = 0.55;
  crate.add(lid, bands);
  crate.position.set(cr[0], 0, cr[2]);
  crate.rotation.y = 0.2;
  crate.name = 'crate_dez';
  group.add(crate);
  const crateHit = new THREE.Object3D();
  crateHit.position.y = 0.45;
  crate.add(crateHit);
  anchors.crate_dez = crateHit;
  col.addBox({ min: [cr[0] - 0.6, 0, cr[2] - 0.5], max: [cr[0] + 0.6, 0.7, cr[2] + 0.5] });
  // other (decorative) campers on the pads
  for (const [cx, cz, color] of [
    [-239, -14, '#d8cdb4'],
    [-239, 14, '#b8c2c2'],
  ] as const) {
    bt.box(6.5, 2.4, 2.4, cx, 1.6, cz, 'paint', color);
    bt.box(6.6, 0.3, 2.45, cx, 2.1, cz, 'paint', '#5a8fb0');
    bt.box(1.6, 0.8, 0.06, cx + 1.5, 2.0, cz + 1.22, 'glassDark', PALETTE.glass);
    bt.box(0.9, 1.9, 0.06, cx - 1.2, 1.3, cz + 1.22, 'paint', shade(color, 0.7));
    for (const wx of [-1.8, 1.6]) for (const wz of [-1.25, 1.25]) bt.add(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 10), 'paint', '#202022', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(cx + wx, 0.38, cz + wz));
    col.addBox({ min: [cx - 3.25, 0, cz - 1.25], max: [cx + 3.25, 2.8, cz + 1.25] });
  }

  // ---- the player's RV (exterior + off-map interior) ----
  const rv = buildRV(bt, col, layout);
  group.add(rv.group);
  Object.assign(anchors, rv.anchors);
  night.push((k) => rv.setNight(k));

  // Pump N' Go is closed for Stage 1: a hand-written note on the door
  const pd = anchors['pumpngo.door'];
  if (pd) group.add(makeSign({ text: 'CLOSED — restocking.\nBack soon! — Gus', bg: '#fbf6e4', fg: '#2a2a2a', w: 0.9, h: 0.5, matrix: new THREE.Matrix4().setPosition(pd.position.x, 1.55, pd.position.z - 0.42) }));

  // ---- parked cars (decor) ----
  const carColors = ['#c8433a', '#2f6fb8', '#e3c94b', '#5f6b75', '#3f8f4f', '#e7e2d6', '#6b3fa0'];
  const parked: [number, number, number][] = [
    [-128, -10, 0],
    [-106, -10, 0],
    [-60, -12, 0],
    [-44, -12, 0],
    [20, -22, Math.PI / 2],
    [-18, 14, Math.PI / 2],
    [44, 14, Math.PI / 2],
    [-142, 12, 0],
  ];
  const kinds = ['sedan', 'pickup', 'hatch'] as const;
  parked.forEach(([x, z, rot], i) => {
    const m = new THREE.Matrix4().makeRotationY(rot + (r() - 0.5) * 0.1).setPosition(x, 0, z);
    addCar(bt, col, m, carColors[i % carColors.length]!, kinds[i % 3]!);
  });

  // ---- detail: foliage, signs at the crossroads, street clutter ----
  group.add(buildFoliage(layout, col, quality));
  group.add(intersectionSigns(-10, 0));
  streetClutter(bt, col, layout);

  // ---- street furniture ----
  const furniture: [number, number, 'can' | 'hydrant' | 'bench'][] = [
    [-112, 7, 'can'],
    [-58, -7, 'can'],
    [-22, 7, 'hydrant'],
    [6, -7, 'hydrant'],
    [30, -7, 'bench'],
    [-80, 7, 'bench'],
    [52, 7, 'can'],
  ];
  for (const [x, z, kind] of furniture) {
    if (kind === 'can') {
      bt.add(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 12), 'paint', '#3f6b4a', new THREE.Matrix4().makeTranslation(x, 0.63, z));
      col.addBox({ min: [x - 0.32, 0, z - 0.32], max: [x + 0.32, 1.1, z + 0.32] });
    } else if (kind === 'hydrant') {
      bt.add(new THREE.CylinderGeometry(0.16, 0.2, 0.75, 10), 'paint', PALETTE.red, new THREE.Matrix4().makeTranslation(x, 0.53, z));
      bt.add(new THREE.SphereGeometry(0.17, 10, 6), 'paint', PALETTE.red, new THREE.Matrix4().makeTranslation(x, 0.92, z));
      col.addBox({ min: [x - 0.2, 0, z - 0.2], max: [x + 0.2, 1.0, z + 0.2] });
    } else {
      bt.box(2, 0.08, 0.5, x, 0.55, z, 'wood', PALETTE.wood);
      bt.box(2, 0.5, 0.08, x, 0.85, z + (z > 0 ? 0.25 : -0.25), 'wood', PALETTE.wood);
      bt.box(0.08, 0.55, 0.5, x - 0.9, 0.27, z, 'paint', PALETTE.metalDark);
      bt.box(0.08, 0.55, 0.5, x + 0.9, 0.27, z, 'paint', PALETTE.metalDark);
      col.addBox({ min: [x - 1, 0, z - 0.3], max: [x + 1, 0.6, z + 0.3] });
    }
  }

  // ---- roadblocks ----
  for (const rb of layout.roadblocks) {
    const m = new THREE.Matrix4().makeRotationY(rb.rotY).setPosition(rb.x, 0, rb.z);
    for (let i = -2; i <= 2; i++) {
      bt.add(unitBox(2.2, 0.3, 0.12), 'paint', i % 2 ? '#f1ede4' : PALETTE.orange, new THREE.Matrix4().makeTranslation(i * 2.3, 0.95, 0).premultiply(m));
      bt.add(unitBox(2.2, 0.3, 0.12), 'paint', i % 2 ? PALETTE.orange : '#f1ede4', new THREE.Matrix4().makeTranslation(i * 2.3, 0.55, 0).premultiply(m));
      bt.add(unitBox(0.1, 1.2, 0.5), 'paint', PALETTE.metalDark, new THREE.Matrix4().makeTranslation(i * 2.3 - 1, 0.6, 0).premultiply(m));
    }
    const sm = new THREE.Matrix4().makeTranslation(0, 1.9, 0.1).premultiply(m);
    group.add(makeSign({ text: rb.text, bg: PALETTE.orange, fg: '#1b1b1b', w: 4.4, h: 0.9, matrix: sm }));
    const back = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 1.9, -0.1).premultiply(m);
    group.add(makeSign({ text: rb.text, bg: PALETTE.orange, fg: '#1b1b1b', w: 4.4, h: 0.9, matrix: back }));
    addLocalCollider(col, m, 12, 3, 0.6, 0, 1.5, 0);
  }

  // ---- power poles + wires ----
  const wirePts: number[] = [];
  layout.poles.forEach(([x, z], i) => {
    bt.add(new THREE.CylinderGeometry(0.14, 0.18, 9, 7), 'wood', PALETTE.trunk, new THREE.Matrix4().makeTranslation(x, 4.5, z));
    bt.box(2.2, 0.14, 0.14, x, 8.3, z, 'wood', PALETTE.trunk);
    col.addBox({ min: [x - 0.2, 0, z - 0.2], max: [x + 0.2, 9, z + 0.2] });
    const next = layout.poles[i + 1];
    if (next) {
      for (const off of [-0.9, 0, 0.9]) {
        const seg = 10;
        for (let k = 0; k < seg; k++) {
          const t0 = k / seg;
          const t1 = (k + 1) / seg;
          const sag = (t: number) => 8.3 - Math.sin(t * Math.PI) * 0.8;
          wirePts.push(x + (next[0] - x) * t0 + off, sag(t0), z, x + (next[0] - x) * t1 + off, sag(t1), z);
        }
      }
    }
  });
  const wires = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3)), new THREE.LineBasicMaterial({ color: '#1e1e22' }));
  group.add(wires);

  // ---- trees (instanced) ----
  const pine = pineGeometry();
  const outer: [number, number, number][] = [];
  const ro = rng(4242);
  const outerCount = quality === 'low' ? 220 : quality === 'medium' ? 380 : 520;
  for (let i = 0; i < outerCount; i++) {
    const side = ro();
    let x: number;
    let z: number;
    if (side < 0.35) {
      x = -300 + ro() * 400;
      z = -125 - ro() * 60;
    } else if (side < 0.7) {
      x = -300 + ro() * 400;
      z = 125 + ro() * 60;
    } else {
      x = 85 + ro() * 60;
      z = -180 + ro() * 360;
      if (Math.abs(z) < 12) continue;
    }
    outer.push([x, z, 0.9 + ro() * 0.8]);
  }
  const allTrees = [...layout.trees, ...outer];
  const trees = new THREE.InstancedMesh(pine, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), allTrees.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tint = new THREE.Color();
  allTrees.forEach(([x, z, s], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ro() * Math.PI * 2);
    m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.9 + ro() * 0.3), s));
    trees.setMatrixAt(i, m4);
    const v = ro();
    tint.setRGB(0.85 + v * 0.3, 0.9 + ro() * 0.25, 0.8 + v * 0.25);
    trees.setColorAt(i, tint);
    if (i < layout.trees.length) col.addBox({ min: [x - 0.3 * s, 0, z - 0.3 * s], max: [x + 0.3 * s, 6, z + 0.3 * s] });
  });
  trees.castShadow = quality !== 'low';
  trees.receiveShadow = true;
  group.add(trees);

  // ---- distant hills ----
  // an ellipse around the map, far enough to read as distance; hazy blue-green like far forest.
  // Own mesh with a faint fill glow so backlit slopes never go black at dusk (fades at night).
  const hb = new Batcher();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + ro() * 0.15;
    const k = 1 + ro() * 0.15;
    const h = 45 + ro() * 55;
    hb.add(new THREE.ConeGeometry(110 + ro() * 60, h, 14, 1), 'paint', shade('#6f9a8a', 0.92 + ro() * 0.16), new THREE.Matrix4().makeTranslation(-130 + Math.cos(a) * 400 * k, h / 2 - 8, Math.sin(a) * 300 * k));
  }
  const hills = hb.build();
  hills.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = false;
    o.receiveShadow = false;
    const m = o.material as THREE.MeshStandardMaterial;
    m.emissive.set('#58786e');
    m.emissiveIntensity = 0.5;
    night.push((n) => (m.emissiveIntensity = 0.5 * (1 - n) + 0.02));
  });
  group.add(hills);

  // ---- lamps (instanced) + bulbs + light pools ----
  const lampGeo = lampGeometry();
  const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), layout.lamps.length);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false });
  const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.06, 0.6), bulbMat, layout.lamps.length);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), poolMat, layout.lamps.length);
  layout.lamps.forEach(([x, z, rot], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
    lamps.setMatrixAt(i, m4);
    const head = new THREE.Vector3(0, 5.94, 1.7).applyQuaternion(q).add(new THREE.Vector3(x, 0, z));
    m4.compose(head, q, new THREE.Vector3(1, 1, 1));
    bulbs.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(head.x, 0.07, head.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    pools.setMatrixAt(i, m4);
    col.addBox({ min: [x - 0.15, 0, z - 0.15], max: [x + 0.15, 6, z + 0.15] });
  });
  lamps.castShadow = true;
  group.add(lamps, bulbs, pools);
  night.push((k) => {
    poolMat.opacity = k * 0.55;
    bulbMat.color.setRGB(0.55 + k * 0.45, 0.5 + k * 0.44, 0.42 + k * 0.36);
  });

  // ---- invisible map bounds ----
  const b = layout.bounds;
  col.addBox({ min: [b.min[0] - 2, 0, b.min[1] - 10], max: [layout.water.max[0], 10, b.max[1] + 10] });
  col.addBox({ min: [b.max[0], 0, b.min[1] - 10], max: [b.max[0] + 2, 10, b.max[1] + 10] });
  col.addBox({ min: [b.min[0], 0, b.min[1] - 2], max: [b.max[0], 10, b.min[1]] });
  col.addBox({ min: [b.min[0], 0, b.max[1]], max: [b.max[0], 10, b.max[1] + 2] });

  group.add(bt.build());

  return {
    group,
    collision: col,
    anchors,
    setNight(k: number) {
      setWindowGlow(k);
      for (const f of night) f(k);
    },
  };
}
