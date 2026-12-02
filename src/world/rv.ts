import * as THREE from 'three';
import type { CollisionWorld } from '../physics/collision';
import { PALETTE, shade } from '../render/style';
import { addLocalCollider, type Batcher, unitBox } from './builders';
import type { Layout } from './layout';

/** Interior room bounds (off-map). Long axis along Z; the door is on the +X wall. */
export const RV_INTERIOR = { cx: 1000, cz: 0, w: 2.4, d: 7, h: 2.3 } as const;

export interface BuiltRV {
  group: THREE.Group;
  anchors: Record<string, THREE.Object3D>;
  setNight(k: number): void;
}

const BODY = '#efe3c8';
const STRIPE_BROWN = '#7b4a2a';
const STRIPE_ORANGE = '#d9782f';
const STRIPE_YELLOW = '#e8b23a';
const RUST = PALETTE.rust;

/** Dimensions of the camper body (local X = length, cab at -X; door side +Z). */
export const RV_SIZE = { L: 7.4, W: 2.4 } as const;

/** The camper's body, wheels and trim, placed by `m` (no colliders, no camp props). */
export function buildRvBody(bt: Batcher, m: THREE.Matrix4): void {
  const { L, W } = RV_SIZE;
  const hl = L / 2;
  const hw = W / 2;
  // chassis + skirt
  bt.box(L - 0.4, 0.3, W - 0.3, 0, 0.55, 0, 'paint', '#3a3a3e', m);
  // main box (living area) and cab section at -X
  bt.box(L - 1.4, 2.35, W, 0.7, 1.85, 0, 'paint', BODY, m);
  bt.box(1.4, 1.35, W - 0.1, -hl + 0.7, 1.35, 0, 'paint', BODY, m);
  // cab-over bunk overhang
  bt.box(1.2, 0.8, W, -hl + 0.8, 2.6, 0, 'paint', BODY, m);
  bt.add(new THREE.CylinderGeometry(0.4, 0.4, W, 14), 'paint', BODY, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-hl + 0.2, 2.6, 0).premultiply(m));
  // rounded roof edge + roof cap
  bt.box(L - 1.3, 0.14, W - 0.2, 0.65, 3.08, 0, 'paint', shade(BODY, 0.92), m);
  bt.box(1.0, 0.35, 0.9, 1.5, 3.25, 0, 'paint', '#d8d2c4', m); // roof AC
  bt.box(0.7, 0.12, 0.7, -0.8, 3.18, 0.2, 'paint', '#c9c3b4', m); // vent
  // windshield + hood
  bt.box(0.06, 0.7, W - 0.4, -hl - 0.02, 1.65, 0, 'glassDark', PALETTE.glass, m);
  bt.box(0.5, 0.25, W - 0.1, -hl + 0.15, 1.05, 0, 'paint', shade(BODY, 0.95), m);
  bt.box(0.1, 0.24, W - 0.6, -hl - 0.05, 0.82, 0, 'paint', '#b8b8bc', m); // bumper
  for (const s of [-1, 1]) bt.box(0.06, 0.18, 0.3, -hl - 0.04, 1.02, s * 0.8, 'glow', '#fff1c4', m); // headlights
  // the 80s triple stripe along both sides + rear
  const stripes: [string, number][] = [
    [STRIPE_BROWN, 1.42],
    [STRIPE_ORANGE, 1.28],
    [STRIPE_YELLOW, 1.14],
  ];
  for (const [c, y] of stripes) {
    for (const s of [-1, 1]) bt.box(L - 0.2, 0.12, 0.03, 0.05, y, s * (hw + 0.015), 'paint', c, m);
    bt.box(0.03, 0.12, W, hl + 0.015, y, 0, 'paint', c, m);
  }
  // side windows (both sides) with trim
  for (const s of [-1, 1] as const) {
    for (const [x, w] of [
      [-1.6, 0.9],
      [0.2, 1.3],
      [3.0, 0.7],
    ] as const) {
      if (s === 1 && x > 2.5) continue; // door side, rear window replaced by door
      bt.box(w + 0.14, 0.74, 0.04, x, 2.15, s * (hw + 0.02), 'paint', '#b9b2a2', m);
      bt.box(w, 0.6, 0.04, x, 2.15, s * (hw + 0.04), 'glassDark', '#3d4c5e', m);
    }
    // cab door window
    bt.box(0.7, 0.55, 0.04, -hl + 0.7, 1.7, s * (hw - 0.03), 'glassDark', PALETTE.glass, m);
  }
  // entry door (+Z side, local x = +2)
  const doorX = 2;
  bt.box(0.8, 1.9, 0.05, doorX, 1.6, hw + 0.03, 'paint', shade(BODY, 0.94), m);
  bt.box(0.42, 0.4, 0.04, doorX, 2.15, hw + 0.06, 'glassDark', '#3d4c5e', m);
  bt.box(0.06, 0.06, 0.12, doorX + 0.3, 1.5, hw + 0.08, 'paint', PALETTE.metal, m);
  bt.box(0.7, 0.18, 0.5, doorX, 0.34, hw + 0.25, 'paint', PALETTE.metalDark, m); // step
  bt.box(0.3, 0.3, 0.3, doorX + 0.7, 2.75, hw + 0.08, 'glow', '#ffe6b0', m); // porch light
  // rolled awning along the door side
  bt.add(new THREE.CylinderGeometry(0.13, 0.13, L - 1.8, 10), 'paint', '#e6dccb', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.6, 2.86, hw + 0.15).premultiply(m));
  bt.box(L - 1.8, 0.06, 0.02, 0.6, 2.8, hw + 0.29, 'paint', STRIPE_ORANGE, m);
  // rust: patches at the lower edges and wheel arches, streaks under windows
  const rust: [number, number, number, number, number][] = [
    [-2.9, 0.8, 0.5, 0.22, 1],
    [-1.1, 0.75, 0.35, 0.18, 1],
    [1.3, 0.78, 0.6, 0.2, 1],
    [3.3, 0.85, 0.4, 0.3, 1],
    [-2.2, 0.8, 0.7, 0.25, -1],
    [2.4, 0.78, 0.5, 0.2, -1],
    [0.2, 1.75, 0.06, 0.28, 1],
    [-1.6, 1.75, 0.05, 0.22, -1],
    [3.0, 1.75, 0.05, 0.3, -1],
  ];
  for (const [x, y, w, h, s] of rust) bt.box(w, h, 0.02, x, y, s * (hw + 0.035), 'paint', RUST, m);
  bt.box(0.03, 0.26, 0.6, hl + 0.03, 0.85, 0.5, 'paint', RUST, m);
  // wheels + arches
  for (const wx of [-2.4, 2.1]) {
    for (const s of [-1, 1]) {
      bt.add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14), 'paint', '#1d1d20', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(wx, 0.42, s * (hw - 0.12)).premultiply(m));
      bt.add(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 10), 'paint', '#c9c9cc', new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(wx, 0.42, s * (hw - 0.1)).premultiply(m));
      bt.box(1.15, 0.12, 0.05, wx, 0.92, s * (hw + 0.02), 'paint', '#2a2a2d', m);
    }
  }
  // rear: spare tire, ladder, tail lights, propane tanks
  bt.add(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 14), 'paint', '#1d1d20', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(hl + 0.15, 1.35, -0.45).premultiply(m));
  for (const s of [-1, 1]) bt.box(0.05, 2.3, 0.05, hl + 0.08, 1.85, 0.4 + s * 0.2, 'paint', PALETTE.metal, m);
  for (let i = 0; i < 6; i++) bt.box(0.05, 0.04, 0.44, hl + 0.08, 0.9 + i * 0.38, 0.4, 'paint', PALETTE.metal, m);
  for (const s of [-1, 1]) bt.box(0.05, 0.3, 0.16, hl + 0.03, 1.0, s * (hw - 0.15), 'glow', '#ff4a3a', m);
  for (const s of [-0.75, -0.35]) bt.add(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 10), 'paint', '#e9e6df', new THREE.Matrix4().makeTranslation(hl + 0.45, 0.3, s).premultiply(m));
}

/** The player's retro camper: exterior at the pad, interior room at (1000, 0, 0). */
export function buildRV(bt: Batcher, col: CollisionWorld, layout: Layout): BuiltRV {
  const group = new THREE.Group();
  group.name = 'rv';
  const anchors: Record<string, THREE.Object3D> = {};
  const anchor = (name: string, x: number, y: number, z: number): void => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(x, y, z);
    group.add(o);
    anchors[name] = o;
  };

  // ------------------------------------------------------------ exterior
  const [rx, , rz] = layout.places.rv!;
  const m = new THREE.Matrix4().makeTranslation(rx, 0, rz);
  const L = 7.4;
  const W = 2.4;
  const hl = L / 2;
  const hw = W / 2;
  buildRvBody(bt, m);
  const doorX = 2;
  addLocalCollider(col, m, 0.4, 0.6, 0.8, hl + 0.45, 0.3, -0.55);
  addLocalCollider(col, m, L + 0.4, 3.3, W + 0.1, 0, 1.65, 0);
  // camp chairs, cooler, doormat outside the door
  for (const [cx, cz, rot] of [
    [0.4, 3.1, 0.3],
    [-0.9, 3.3, -0.2],
  ] as const) {
    const cm = new THREE.Matrix4().makeRotationY(rot).setPosition(cx, 0, cz).premultiply(m);
    bt.add(unitBox(0.55, 0.06, 0.5), 'paint', '#2f6fb8', new THREE.Matrix4().makeTranslation(0, 0.45, 0).premultiply(cm));
    bt.add(unitBox(0.55, 0.55, 0.06), 'paint', '#2f6fb8', new THREE.Matrix4().makeTranslation(0, 0.75, -0.25).multiply(new THREE.Matrix4().makeRotationX(-0.2)).premultiply(cm));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bt.add(unitBox(0.04, 0.45, 0.04), 'paint', PALETTE.metal, new THREE.Matrix4().makeTranslation(sx * 0.25, 0.22, sz * 0.22).premultiply(cm));
    addLocalCollider(col, cm, 0.6, 0.9, 0.6, 0, 0.45, 0);
  }
  bt.box(0.7, 0.45, 0.45, 1.3, 0.23, 3.4, 'paint', '#c8433a', m);
  bt.box(0.72, 0.1, 0.47, 1.3, 0.5, 3.4, 'paint', '#f1ede4', m);
  addLocalCollider(col, m, 0.72, 0.55, 0.47, 1.3, 0.28, 3.4);
  bt.box(0.9, 0.02, 0.55, doorX, 0.02, hw + 0.9, 'paint', '#8a6a3a', m);
  anchor('rv_door_out', rx + doorX, 1.0, rz + hw + 0.1);

  // ------------------------------------------------------------ interior
  const { cx, cz, w: iw, d: id, h: ih } = RV_INTERIOR;
  const im = new THREE.Matrix4().makeTranslation(cx, 0, cz);
  const ihw = iw / 2;
  const ihd = id / 2;
  const PANEL = '#b98a5c';
  const PANEL_DARK = '#8f6542';
  const CREAM = '#efe6cf';
  const LINO = '#d8c9a2';
  const PLAID = '#c0623a';
  // floor (checker linoleum), ceiling, walls
  bt.box(iw + 0.4, 0.1, id + 0.4, 0, -0.05, 0, 'paint', LINO, im);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 17; k++) if ((i + k) % 2 === 0) bt.box(0.4, 0.004, 0.4, -ihw + 0.2 + i * 0.4, 0.002, -ihd + 0.2 + k * 0.4, 'paint', shade(LINO, 0.86), im);
  bt.box(iw + 0.4, 0.1, id + 0.4, 0, ih + 0.05, 0, 'paint', CREAM, im);
  for (const s of [-1, 1]) {
    bt.box(0.1, ih, id + 0.2, s * (ihw + 0.05), ih / 2, 0, 'wood', PANEL, im);
    bt.box(iw + 0.2, ih, 0.1, 0, ih / 2, s * (ihd + 0.05), 'wood', PANEL, im);
    bt.box(0.02, 0.08, id, s * (ihw - 0.01), 0.04, 0, 'paint', PANEL_DARK, im); // baseboard
    bt.box(0.02, 0.06, id, s * (ihw - 0.01), ih - 0.03, 0, 'paint', CREAM, im); // crown
  }
  // walls as colliders (thick so nothing tunnels)
  col.addBox({ min: [cx - ihw - 0.5, 0, cz - ihd - 0.5], max: [cx - ihw, ih + 0.5, cz + ihd + 0.5] });
  col.addBox({ min: [cx + ihw, 0, cz - ihd - 0.5], max: [cx + ihw + 0.5, ih + 0.5, cz + ihd + 0.5] });
  col.addBox({ min: [cx - ihw - 0.5, 0, cz - ihd - 0.5], max: [cx + ihw + 0.5, ih + 0.5, cz - ihd] });
  col.addBox({ min: [cx - ihw - 0.5, 0, cz + ihd], max: [cx + ihw + 0.5, ih + 0.5, cz + ihd + 0.5] });
  col.addBox({ min: [cx - ihw - 0.5, ih, cz - ihd - 0.5], max: [cx + ihw + 0.5, ih + 0.5, cz + ihd + 0.5] });

  // windows (a window per side; tinted by time of day via setNight)
  const winMat = new THREE.MeshBasicMaterial({ color: '#9fd0f0' });
  const winGeo = new THREE.PlaneGeometry(1, 0.55);
  /** A window on the wall plane at (x, z); (nx, nz) points into the room. */
  const addWin = (x: number, z: number, nx: number, nz: number, w: number): void => {
    const mesh = new THREE.Mesh(winGeo, winMat);
    mesh.scale.x = w;
    mesh.position.set(cx + x + nx * 0.015, 1.55, cz + z + nz * 0.015);
    mesh.rotation.y = Math.atan2(nx, nz);
    group.add(mesh);
    bt.box(w + 0.16, 0.7, 0.02, x, 1.55, z, 'paint', CREAM, im, Math.atan2(nx, nz));
  };
  addWin(-ihw, 1.6, 1, 0, 0.9); // over the counter
  addWin(ihw, -0.5, -1, 0, 1.0); // dinette
  addWin(-ihw, -2.6, 1, 0, 0.8); // bed
  addWin(0, ihd, 0, -1, 1.2); // front (cab end)
  // curtains
  for (const [x, z, ry] of [
    [-ihw + 0.04, 1.6, Math.PI / 2],
    [ihw - 0.04, -0.5, -Math.PI / 2],
    [-ihw + 0.04, -2.6, Math.PI / 2],
  ] as const) {
    for (const s of [-1, 1]) bt.box(0.22, 0.8, 0.03, x + (ry === 0 ? s * 0.6 : 0), 1.5, z + (ry !== 0 ? s * 0.6 : 0), 'paint', PLAID, im, ry);
  }

  // bed at the back (z -3.5 .. -1.6), full width
  bt.box(iw, 0.45, 1.9, 0, 0.225, -ihd + 0.95, 'wood', PANEL_DARK, im);
  bt.box(iw - 0.1, 0.2, 1.85, 0, 0.55, -ihd + 0.95, 'paint', '#f0ece2', im);
  bt.box(iw - 0.1, 0.08, 1.2, 0, 0.68, -ihd + 1.25, 'paint', PLAID, im); // blanket
  bt.box(0.7, 0.14, 0.4, -0.5, 0.72, -ihd + 0.3, 'paint', '#fbf7ee', im); // pillow
  col.addBox({ min: [cx - ihw, 0, cz - ihd], max: [cx + ihw, 0.62, cz - ihd + 1.9] });
  anchor('rv_bed', cx, 0.7, cz - ihd + 1.4);

  // -X wall run: shelf, fridge, counter with cupboards; production corner at the front
  // storage shelf (z -1.5 .. -0.6)
  const shelfZ = -1.05;
  bt.box(0.5, 1.9, 0.9, -ihw + 0.25, 0.95, shelfZ, 'wood', PANEL_DARK, im);
  for (let i = 0; i < 4; i++) bt.box(0.46, 0.04, 0.86, -ihw + 0.27, 0.25 + i * 0.5, shelfZ, 'wood', PANEL, im);
  bt.box(0.3, 0.25, 0.3, -ihw + 0.25, 0.43, shelfZ - 0.2, 'paint', '#c9a46a', im); // box
  bt.box(0.2, 0.3, 0.2, -ihw + 0.25, 0.94, shelfZ + 0.2, 'paint', '#3f6b4a', im); // jar
  col.addBox({ min: [cx - ihw, 0, cz + shelfZ - 0.45], max: [cx - ihw + 0.5, 1.9, cz + shelfZ + 0.45] });
  anchor('rv_shelf', cx - ihw + 0.45, 1.1, cz + shelfZ);
  // fridge (z -0.5 .. 0.2)
  const fridgeZ = -0.15;
  bt.box(0.6, 1.3, 0.68, -ihw + 0.3, 0.65, fridgeZ, 'paint', '#e8e2d2', im);
  bt.box(0.02, 0.03, 0.5, -ihw + 0.61, 1.22, fridgeZ, 'paint', '#d7cfbb', im);
  bt.box(0.04, 0.3, 0.04, -ihw + 0.63, 0.95, fridgeZ + 0.25, 'paint', PALETTE.metal, im);
  col.addBox({ min: [cx - ihw, 0, cz + fridgeZ - 0.34], max: [cx - ihw + 0.6, 1.3, cz + fridgeZ + 0.34] });
  anchor('rv_fridge', cx - ihw + 0.6, 0.9, cz + fridgeZ);
  // counter + cupboards (z 0.25 .. 1.35), sink, upper cabinet
  const cupZ = 0.8;
  bt.box(0.55, 0.88, 1.1, -ihw + 0.275, 0.44, cupZ, 'wood', PANEL_DARK, im);
  bt.box(0.6, 0.05, 1.12, -ihw + 0.3, 0.9, cupZ, 'paint', '#e3d6b0', im);
  for (const s of [-1, 1]) bt.box(0.02, 0.6, 0.5, -ihw + 0.56, 0.42, cupZ + s * 0.27, 'wood', PANEL, im);
  bt.box(0.3, 0.04, 0.4, -ihw + 0.3, 0.93, cupZ + 0.2, 'paint', PALETTE.metal, im); // sink
  bt.box(0.4, 0.5, 1.1, -ihw + 0.2, 1.95, cupZ, 'wood', PANEL_DARK, im); // upper cabinet
  bt.box(0.03, 0.08, 0.06, -ihw + 0.58, 0.72, cupZ - 0.1, 'paint', PALETTE.metal, im);
  col.addBox({ min: [cx - ihw, 0, cz + cupZ - 0.55], max: [cx - ihw + 0.58, 0.92, cz + cupZ + 0.55] });
  anchor('rv_cupboard', cx - ihw + 0.55, 0.7, cz + cupZ);
  // production corner (decorative until Stage 2): small grow tent + empty planter spot
  const prodZ = 2.75;
  bt.box(0.8, 1.6, 1.1, -ihw + 0.42, 0.8, prodZ, 'paint', '#2b2b2f', im);
  bt.box(0.02, 1.4, 0.9, -ihw + 0.83, 0.8, prodZ, 'paint', '#3a3a40', im);
  bt.box(0.04, 1.3, 0.03, -ihw + 0.84, 0.8, prodZ, 'paint', '#c9c9cc', im); // zipper
  bt.box(0.5, 0.06, 0.4, -ihw + 0.42, 1.55, prodZ, 'glow', '#f6e7ff', im); // grow light glow line
  col.addBox({ min: [cx - ihw, 0, cz + prodZ - 0.55], max: [cx - ihw + 0.84, 1.6, cz + prodZ + 0.55] });
  anchor('rv_production', cx - ihw + 0.9, 0.9, cz + prodZ);

  // +X wall run: dinette (table + benches) with the phone, door, packaging bench
  const dinZ = -0.5;
  bt.box(0.6, 0.05, 0.75, ihw - 0.3, 0.74, dinZ, 'paint', '#e3d6b0', im);
  bt.box(0.08, 0.72, 0.08, ihw - 0.35, 0.36, dinZ, 'paint', PALETTE.metal, im);
  for (const s of [-1, 1]) {
    bt.box(0.6, 0.42, 0.4, ihw - 0.3, 0.21, dinZ + s * 0.62, 'wood', PANEL_DARK, im);
    bt.box(0.6, 0.1, 0.42, ihw - 0.3, 0.46, dinZ + s * 0.62, 'paint', PLAID, im);
    bt.box(0.6, 0.55, 0.12, ihw - 0.3, 0.78, dinZ + s * 0.8, 'paint', PLAID, im);
  }
  col.addBox({ min: [cx + ihw - 0.62, 0, cz + dinZ - 0.85], max: [cx + ihw, 0.76, cz + dinZ + 0.85] });
  // the phone (a separate mesh so it can be hidden once picked up)
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.15), new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.4 }));
  phone.position.set(cx + ihw - 0.3, 0.772, cz + dinZ - 0.05);
  phone.rotation.y = 0.4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.12), new THREE.MeshBasicMaterial({ color: '#6fd3ff', toneMapped: false }));
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = 0.007;
  phone.add(screen);
  phone.name = 'rv_phone';
  group.add(phone);
  anchors.rv_phone = phone;
  // Detective Voss's business card, left on the table (shown once the story flag is set)
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 256;
  cardCanvas.height = 144;
  const cg = cardCanvas.getContext('2d');
  if (cg) {
    cg.fillStyle = '#f4f1e8';
    cg.fillRect(0, 0, 256, 144);
    cg.fillStyle = '#1f3f6b';
    cg.fillRect(0, 0, 256, 18);
    cg.beginPath();
    cg.arc(40, 74, 22, 0, Math.PI * 2);
    cg.fill();
    cg.fillStyle = '#d9b44a';
    cg.font = 'bold 20px serif';
    cg.textAlign = 'center';
    cg.fillText('★', 40, 81);
    cg.textAlign = 'left';
    cg.fillStyle = '#1b1b1b';
    cg.font = 'bold 22px Georgia, serif';
    cg.fillText('Det. Harlan Voss', 74, 64);
    cg.font = '15px Georgia, serif';
    cg.fillText('Blackwater Bay P.D.', 74, 86);
    cg.font = '13px Georgia, serif';
    cg.fillStyle = '#555';
    cg.fillText('Narcotics Division', 74, 106);
  }
  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.05), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.8 }));
  card.rotation.x = -Math.PI / 2;
  card.rotation.z = -0.35;
  card.position.set(cx + ihw - 0.46, 0.768, cz + dinZ - 0.24);
  card.name = 'voss_card';
  card.visible = false;
  group.add(card);
  anchors.voss_card = card;
  // mug and a magazine
  bt.add(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 10), 'paint', '#c8433a', new THREE.Matrix4().makeTranslation(ihw - 0.2, 0.81, dinZ + 0.2).premultiply(im));
  bt.box(0.22, 0.01, 0.28, ihw - 0.38, 0.77, dinZ + 0.15, 'paint', '#e3c94b', im, 0.3);
  // door (+X wall at z 1.6)
  const doorZ = 1.6;
  bt.box(0.04, 1.95, 0.75, ihw - 0.02, 0.98, doorZ, 'paint', shade(CREAM, 0.94), im);
  bt.box(0.03, 0.4, 0.4, ihw - 0.05, 1.5, doorZ, 'glassDark', '#9fd0f0', im);
  bt.box(0.08, 0.05, 0.12, ihw - 0.08, 1.0, doorZ - 0.28, 'paint', PALETTE.metal, im);
  anchor('rv_door_in', cx + ihw - 0.1, 1.0, cz + doorZ);
  // packaging bench (z 2.4 .. 3.4) — scale, baggie box, tape
  const packZ = 2.85;
  bt.box(0.5, 0.88, 1.0, ihw - 0.25, 0.44, packZ, 'wood', PANEL_DARK, im);
  bt.box(0.55, 0.05, 1.02, ihw - 0.27, 0.9, packZ, 'paint', '#d9d9d4', im);
  bt.box(0.2, 0.05, 0.2, ihw - 0.3, 0.95, packZ - 0.25, 'paint', '#3a3a40', im); // scale
  bt.box(0.16, 0.01, 0.16, ihw - 0.3, 0.98, packZ - 0.25, 'paint', PALETTE.metal, im);
  bt.box(0.18, 0.1, 0.25, ihw - 0.25, 0.97, packZ + 0.2, 'paint', '#e9e2cf', im); // box of baggies
  col.addBox({ min: [cx + ihw - 0.52, 0, cz + packZ - 0.5], max: [cx + ihw, 0.92, cz + packZ + 0.5] });
  anchor('rv_packaging', cx + ihw - 0.5, 0.9, cz + packZ);
  // rug + ceiling light fixtures
  bt.box(0.9, 0.01, 1.6, -0.1, 0.006, 0.6, 'paint', '#4f7a8a', im);
  for (const z of [-1.8, 1.0]) bt.box(0.5, 0.05, 0.3, 0, ih - 0.03, z, 'glow', '#fff1cf', im);
  // own lights (short range so the town doesn't see them)
  for (const z of [-1.8, 1.0]) {
    const l = new THREE.PointLight('#ffd9a0', 4, 6, 1.6);
    l.position.set(cx, ih - 0.15, cz + z);
    group.add(l);
  }
  const fill = new THREE.PointLight('#ffe7c4', 1.5, 5, 2);
  fill.position.set(cx, 1.2, cz + 2.8);
  group.add(fill);

  const day = new THREE.Color('#9fd0f0');
  const dusk = new THREE.Color('#2a3858');
  return {
    group,
    anchors,
    setNight(k: number) {
      winMat.color.copy(day).lerp(dusk, k);
    },
  };
}
