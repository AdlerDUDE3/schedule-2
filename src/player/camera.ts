type Vec3 = [number, number, number];
/** Distance along `dir` from `from` to the first collider, or `max` if nothing is hit. */
export type Cast = (from: Vec3, dir: Vec3, max: number) => number;

const SHOULDER = 0.5;
const BOOM = 3;
/** Closer than this and the body would fill the screen, so the camera drops to the eyes instead. */
const MIN_BOOM = 0.9;

/**
 * Over-the-shoulder camera placement. The shoulder offset and the boom both stop short of walls;
 * when there's no room behind the player (RV interior, under a porch) it falls back to first-person.
 */
export function thirdPersonRig(head: Vec3, yaw: number, pitch: number, cast: Cast): { pos: Vec3; showBody: boolean } {
  const side: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const cp = Math.cos(pitch);
  const back: Vec3 = [Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp];
  const s = Math.max(0, Math.min(SHOULDER, cast(head, side, SHOULDER) - 0.15));
  const pivot: Vec3 = [head[0] + side[0] * s, head[1], head[2] + side[2] * s];
  const d = cast(pivot, back, BOOM) - 0.2;
  if (d < MIN_BOOM) return { pos: [...head], showBody: false };
  return { pos: [pivot[0] + back[0] * d, pivot[1] + back[1] * d, pivot[2] + back[2] * d], showBody: true };
}
