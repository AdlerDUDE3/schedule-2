/**
 * Blackwater Bay map data (Stage 1 slice): Pinecrest RV Park, the Corner Strip and the
 * west end of Southside. Original layout. X runs west→east, -Z is north.
 */
export type BuildingStyle = 'house' | 'apartment' | 'shop' | 'motel' | 'cabin' | 'gas' | 'carwash';

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  style: BuildingStyle;
  color: string;
  sign?: string;
  /** Front faces +Z at 0; 90 = +X, 180 = -Z, 270 = -X. */
  rotY?: 0 | 90 | 180 | 270;
}

export interface AreaDef {
  id: string;
  min: [number, number];
  max: [number, number];
}

export interface RoadDef {
  from: [number, number];
  to: [number, number];
  width: number;
  surface: 'asphalt' | 'gravel';
}

export interface Layout {
  bounds: { min: [number, number]; max: [number, number] };
  roads: RoadDef[];
  lots: { min: [number, number]; max: [number, number]; surface: 'asphalt' | 'gravel' | 'dirt' }[];
  buildings: BuildingDef[];
  trees: [number, number, number][];
  lamps: [number, number, number][];
  poles: [number, number][];
  areas: AreaDef[];
  pois: { id: string; name: string; x: number; z: number; icon: string }[];
  spawns: { rvInterior: [number, number, number]; rvDoorOutside: [number, number, number]; rvDoorInside: [number, number, number] };
  roadblocks: { x: number; z: number; rotY: number; text: string }[];
  water: { min: [number, number]; max: [number, number] };
  places: Record<string, [number, number, number]>;
  /** The RV park's east rail fence: a line at x from z=`from` to z=`to`, open across each gap. */
  parkFence: { x: number; from: number; to: number; gaps: [number, number][] };
}

/** The solid stretches of a fence (its length minus the gaps), as [zStart, zEnd] pairs. */
export function fenceSegments(f: Layout['parkFence']): [number, number][] {
  const gaps = [...f.gaps].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let z = f.from;
  for (const [a, b] of gaps) {
    if (a > z) out.push([z, Math.min(a, f.to)]);
    z = Math.max(z, b);
  }
  if (z < f.to) out.push([z, f.to]);
  return out;
}

export function buildingFootprint(b: BuildingDef): { min: [number, number]; max: [number, number] } {
  const turned = b.rotY === 90 || b.rotY === 270;
  const hw = (turned ? b.d : b.w) / 2;
  const hd = (turned ? b.w : b.d) / 2;
  return { min: [b.x - hw, b.z - hd], max: [b.x + hw, b.z + hd] };
}

const H = ['#7fbf6a', '#e7d9a8', '#9cc4d8', '#d9a38a', '#c9c2e0', '#f0f0e6', '#a6c99a', '#e8b96a'];

const buildings: BuildingDef[] = [
  { id: 'camp_office', x: -228, z: -26, w: 8, d: 6, floors: 1, style: 'cabin', color: '#8a5a3c', sign: 'PINECREST RV PARK' },
  { id: 'pumpngo', x: -118, z: -34, w: 22, d: 14, floors: 1, style: 'gas', color: '#e9e2d0', sign: "PUMP N' GO" },
  { id: 'carwash', x: -94, z: -32, w: 10, d: 14, floors: 1, style: 'carwash', color: '#9cc4d8', sign: 'SPLASH WASH' },
  { id: 'tires', x: -135, z: 26, w: 16, d: 12, floors: 1, style: 'shop', color: '#b5704e', sign: "LUCKY'S TIRES", rotY: 180 },
  { id: 'motel', x: -52, z: -34, w: 32, d: 12, floors: 2, style: 'motel', color: '#e2d2c0', sign: 'STARLITE MOTEL' },
  { id: 'corner_store', x: -25, z: -32, w: 12, d: 10, floors: 1, style: 'shop', color: '#a4553f', sign: "RICO'S CORNER STORE" },
  { id: 'apartments', x: 20, z: -40, w: 24, d: 16, floors: 3, style: 'apartment', color: '#8f4a3a' },
  { id: 'laundromat', x: 46, z: -34, w: 12, d: 10, floors: 1, style: 'shop', color: '#c9b79c', sign: 'SUDS LAUNDROMAT' },
  { id: 'pawn', x: 63, z: -34, w: 12, d: 10, floors: 1, style: 'shop', color: '#7d5246', sign: "GOLDIE'S PAWN" },
  { id: 'house_1', x: -64, z: 24, w: 10, d: 9, floors: 1, style: 'house', color: H[0]!, rotY: 180 },
  { id: 'house_2', x: -46, z: 24, w: 10, d: 9, floors: 2, style: 'house', color: H[1]!, rotY: 180 },
  { id: 'house_3', x: -28, z: 24, w: 10, d: 9, floors: 1, style: 'house', color: H[2]!, rotY: 180 },
  { id: 'house_4', x: 12, z: 26, w: 10, d: 9, floors: 2, style: 'house', color: H[3]!, rotY: 180 },
  { id: 'house_5', x: 30, z: 26, w: 10, d: 9, floors: 1, style: 'house', color: H[4]!, rotY: 180 },
  { id: 'house_6', x: 48, z: 26, w: 10, d: 9, floors: 2, style: 'house', color: H[5]!, rotY: 180 },
  { id: 'house_7', x: 66, z: 26, w: 10, d: 9, floors: 1, style: 'house', color: H[6]!, rotY: 180 },
  { id: 'house_8', x: -28, z: 50, w: 10, d: 9, floors: 1, style: 'house', color: H[7]!, rotY: 90 },
  { id: 'house_9', x: -28, z: 70, w: 10, d: 9, floors: 2, style: 'house', color: H[0]!, rotY: 90 },
  { id: 'house_10', x: 8, z: 50, w: 10, d: 9, floors: 1, style: 'house', color: H[2]!, rotY: 270 },
  { id: 'house_11', x: 8, z: 70, w: 10, d: 9, floors: 2, style: 'house', color: H[4]!, rotY: 270 },
  { id: 'house_12', x: -28, z: -62, w: 10, d: 9, floors: 2, style: 'house', color: H[5]!, rotY: 90 },
  { id: 'house_13', x: 12, z: -66, w: 10, d: 9, floors: 1, style: 'house', color: H[1]!, rotY: 270 },
];

const roads: RoadDef[] = [
  { from: [-215, 0], to: [80, 0], width: 10, surface: 'asphalt' },
  { from: [-10, -120], to: [-10, 120], width: 10, surface: 'asphalt' },
  { from: [-290, -38], to: [-215, -38], width: 6, surface: 'gravel' },
  { from: [-215, -38], to: [-215, 38], width: 6, surface: 'gravel' },
  { from: [-215, 38], to: [-290, 38], width: 6, surface: 'gravel' },
  { from: [-290, 38], to: [-290, -38], width: 6, surface: 'gravel' },
];

const lots: Layout['lots'] = [
  { min: [-135, -45], max: [-86, -6], surface: 'asphalt' },
  { min: [-70, -27], max: [-34, -6], surface: 'asphalt' },
  { min: [-268, 9], max: [-254, 19], surface: 'gravel' },
  { min: [-268, -19], max: [-254, -9], surface: 'gravel' },
  { min: [-246, 9], max: [-232, 19], surface: 'gravel' },
  { min: [-246, -19], max: [-232, -9], surface: 'gravel' },
  { min: [-254, -4], max: [-244, 4], surface: 'dirt' },
];

const water: Layout['water'] = { min: [-345, -125], max: [-302, 125] };

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** True where roads, buildings, lots, water or the kept-open clearings are (no scatter there). */
export function blocked(x: number, z: number, margin: number): boolean {
  for (const r of roads) {
    const minX = Math.min(r.from[0], r.to[0]) - r.width / 2 - margin;
    const maxX = Math.max(r.from[0], r.to[0]) + r.width / 2 + margin;
    const minZ = Math.min(r.from[1], r.to[1]) - r.width / 2 - margin;
    const maxZ = Math.max(r.from[1], r.to[1]) + r.width / 2 + margin;
    if (x > minX && x < maxX && z > minZ && z < maxZ) return true;
  }
  for (const b of buildings) {
    const f = buildingFootprint(b);
    if (x > f.min[0] - margin - 2 && x < f.max[0] + margin + 2 && z > f.min[1] - margin - 2 && z < f.max[1] + margin + 2) return true;
  }
  for (const l of lots) {
    if (x > l.min[0] - margin && x < l.max[0] + margin && z > l.min[1] - margin && z < l.max[1] + margin) return true;
  }
  if (x < water.max[0] + 2) return true;
  // keep the sidewalks along the main road and the RV park clearing open
  if (Math.abs(z) < 9 && x > -215) return true;
  if (x > -293 && x < -212 && z > -35 && z < 35 && !(x > -280 && x < -270)) return true;
  return false;
}

function makeTrees(): [number, number, number][] {
  const r = rng(1337);
  const out: [number, number, number][] = [];
  // dense pines around Pinecrest, sparse in town
  for (let i = 0; i < 1400 && out.length < 340; i++) {
    const x = -300 + r() * 380;
    const z = -118 + r() * 236;
    const town = x > -90;
    if (town && r() > 0.25) continue;
    if (blocked(x, z, 1.5)) continue;
    if (out.some(([tx, tz]) => (tx - x) ** 2 + (tz - z) ** 2 < 16)) continue;
    out.push([x, z, 0.75 + r() * 0.6]);
  }
  return out;
}

function makeLamps(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let x = -200; x <= 75; x += 28) out.push([x, x % 56 === 0 ? 6.6 : -6.6, x % 56 === 0 ? Math.PI : 0]);
  for (let z = -100; z <= 100; z += 28) if (Math.abs(z) > 12) out.push([-3.4, z, -Math.PI / 2]);
  out.push([-226, -32.5, 0], [-250, 6, 0]);
  return out;
}

function makePoles(): [number, number][] {
  const out: [number, number][] = [];
  for (let x = -205; x <= 75; x += 36) out.push([x, 8.2]);
  return out;
}

export const LAYOUT: Layout = {
  bounds: { min: [-340, -120], max: [80, 120] },
  roads,
  lots,
  buildings,
  trees: makeTrees(),
  lamps: makeLamps(),
  poles: makePoles(),
  areas: [
    { id: 'rv_interior', min: [994, -6], max: [1006, 6] },
    { id: 'payphone', min: [-228, -21], max: [-224, -17] },
    { id: 'pumpngo_lot', min: [-135, -45], max: [-100, -6] },
    { id: 'pinecrest', min: [-345, -125], max: [-195, 125] },
    { id: 'corner_strip', min: [-195, -125], max: [-85, 125] },
    { id: 'southside', min: [-85, -125], max: [85, 125] },
  ],
  pois: [
    { id: 'rv', name: 'Your RV', x: -262, z: 14, icon: '🚐' },
    { id: 'payphone', name: 'Payphone', x: -226, z: -19, icon: '☎️' },
    { id: 'pumpngo', name: "Pump N' Go", x: -118, z: -34, icon: '⛽' },
    { id: 'motel', name: 'Starlite Motel', x: -52, z: -34, icon: '🛏️' },
  ],
  spawns: {
    rvInterior: [1000.3, 0, 1.6],
    rvDoorInside: [1000.3, 0, 1.6],
    rvDoorOutside: [-260, 0, 17.4],
  },
  roadblocks: [
    { x: 77, z: 0, rotY: Math.PI / 2, text: 'ROAD CLOSED — Bridge work' },
    { x: -10, z: -112, rotY: 0, text: 'ROAD CLOSED — Sewer repair' },
    { x: -10, z: 112, rotY: Math.PI, text: 'ROAD CLOSED — Sewer repair' },
  ],
  water,
  places: {
    rv: [-262, 0, 14],
    payphone: [-226, 0, -19.2],
    crate: [-228, 0, -31.6],
    pumpngoDoor: [-109.2, 0, -26.4],
    firePit: [-249, 0, 0],
  },
  // main entrance by the sign, plus a side gate on the straight walk from the payphone to Pump N' Go
  parkFence: { x: -205, from: -60, to: 60, gaps: [[-6, 6], [-26, -14]] },
};

export function areaAt(layout: Layout, x: number, z: number): string | null {
  for (const a of layout.areas) {
    if (x >= a.min[0] && x <= a.max[0] && z >= a.min[1] && z <= a.max[1]) return a.id;
  }
  return null;
}
