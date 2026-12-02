export type Vec3 = [number, number, number];

export interface Box {
  min: Vec3;
  max: Vec3;
}

export const STEP_HEIGHT = 0.4;
const EPS = 1e-4;
const CELL = 16;

/**
 * Axis-aligned box world. The player is treated as an upright box of half-width
 * `radius` and the given height, which keeps sliding along walls stable.
 */
export class CollisionWorld {
  readonly boxes: Box[] = [];
  private grid = new Map<string, Box[]>();

  addBox(b: Box): void {
    this.boxes.push(b);
    const x0 = Math.floor(b.min[0] / CELL);
    const x1 = Math.floor(b.max[0] / CELL);
    const z0 = Math.floor(b.min[2] / CELL);
    const z1 = Math.floor(b.max[2] / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const k = `${x},${z}`;
        const list = this.grid.get(k);
        if (list) list.push(b);
        else this.grid.set(k, [b]);
      }
    }
  }

  /** Boxes whose cells touch the XZ rectangle. */
  private near(minX: number, minZ: number, maxX: number, maxZ: number): Box[] {
    const out = new Set<Box>();
    for (let x = Math.floor(minX / CELL); x <= Math.floor(maxX / CELL); x++) {
      for (let z = Math.floor(minZ / CELL); z <= Math.floor(maxZ / CELL); z++) {
        for (const b of this.grid.get(`${x},${z}`) ?? []) out.add(b);
      }
    }
    return [...out];
  }

  private groundAt(boxes: Box[], x: number, z: number, y: number, r: number): number {
    let g = 0;
    for (const b of boxes) {
      if (x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2]) {
        const top = b.max[1];
        if (top <= y + STEP_HEIGHT + EPS && top > g) g = top;
      }
    }
    return g;
  }

  moveAndCollide(pos: Vec3, delta: Vec3, radius: number, height: number): { pos: Vec3; grounded: boolean } {
    const p: Vec3 = [pos[0], pos[1], pos[2]];
    const reach = Math.abs(delta[0]) + Math.abs(delta[2]) + radius + 1;
    const boxes = this.near(p[0] - reach, p[2] - reach, p[0] + reach, p[2] + reach);
    const maxLen = Math.max(Math.abs(delta[0]), Math.abs(delta[1]), Math.abs(delta[2]));
    const steps = Math.max(1, Math.ceil(maxLen / (radius / 2)));
    const d: Vec3 = [delta[0] / steps, delta[1] / steps, delta[2] / steps];
    let grounded = false;

    const blocks = (b: Box, x: number, z: number): boolean =>
      x + radius > b.min[0] + EPS &&
      x - radius < b.max[0] - EPS &&
      z + radius > b.min[2] + EPS &&
      z - radius < b.max[2] - EPS &&
      b.min[1] < p[1] + height &&
      b.max[1] > p[1] + STEP_HEIGHT + EPS;

    for (let i = 0; i < steps; i++) {
      // X axis
      if (d[0] !== 0) {
        p[0] += d[0];
        for (const b of boxes) {
          if (blocks(b, p[0], p[2])) p[0] = d[0] > 0 ? b.min[0] - radius : b.max[0] + radius;
        }
      }
      // Z axis
      if (d[2] !== 0) {
        p[2] += d[2];
        for (const b of boxes) {
          if (blocks(b, p[0], p[2])) p[2] = d[2] > 0 ? b.min[2] - radius : b.max[2] + radius;
        }
      }
      // Y axis
      const ground = this.groundAt(boxes, p[0], p[2], p[1], radius - EPS);
      if (ground > p[1] && ground - p[1] <= STEP_HEIGHT + EPS) p[1] = ground; // step up
      if (d[1] > 0) {
        const top = p[1] + height;
        let ny = p[1] + d[1];
        for (const b of boxes) {
          const over = p[0] + radius > b.min[0] && p[0] - radius < b.max[0] && p[2] + radius > b.min[2] && p[2] - radius < b.max[2];
          if (over && b.min[1] >= top - EPS && b.min[1] < ny + height) ny = b.min[1] - height;
        }
        p[1] = ny;
      } else {
        const ny = p[1] + d[1];
        if (ny <= ground + EPS) {
          p[1] = ground;
          grounded = true;
        } else {
          p[1] = ny;
        }
      }
    }
    if (delta[1] === 0) {
      const ground = this.groundAt(boxes, p[0], p[2], p[1], radius - EPS);
      grounded = Math.abs(p[1] - ground) < 1e-3;
    }
    return { pos: p, grounded };
  }

  /** Returns distance along `dir` (unit vector) to the first box, or maxDist. */
  raycast(from: Vec3, dir: Vec3, maxDist: number): number {
    const to: Vec3 = [from[0] + dir[0] * maxDist, from[1] + dir[1] * maxDist, from[2] + dir[2] * maxDist];
    const boxes = this.near(Math.min(from[0], to[0]), Math.min(from[2], to[2]), Math.max(from[0], to[0]), Math.max(from[2], to[2]));
    let best = maxDist;
    for (const b of boxes) {
      let tmin = 0;
      let tmax = best;
      let hit = true;
      for (let a = 0; a < 3; a++) {
        const o = from[a]!;
        const dd = dir[a]!;
        if (Math.abs(dd) < 1e-9) {
          if (o < b.min[a]! || o > b.max[a]!) {
            hit = false;
            break;
          }
        } else {
          let t1 = (b.min[a]! - o) / dd;
          let t2 = (b.max[a]! - o) / dd;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            hit = false;
            break;
          }
        }
      }
      if (hit && tmin < best) best = tmin;
    }
    return best;
  }
}
