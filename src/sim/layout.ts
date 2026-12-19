import type { Kingdom } from './world';

// How a village is laid out. Every house and shop is a 2x2 lot, and the lots lie on a lattice that is anchored at the village center:
// two tiles for the lot and one for the alley, so the lots stand in tidy rows with a one-tile alley between every two of them.
// The alleys through the center (the row and the column of the village center) are the two main avenues; the other alleys are side streets.
// People walk along the alleys, which stay free of buildings; the avenues and two cross streets on each side are paved with roads (see roads.ts).
export const PITCH = 3;
// how far from the village center the streets are laid, in tiles, while the village has no wall; a village with a wall has streets out to its wall (see streetReach)
export const STREET_RADIUS = 12;
const MAX_STREET_REACH = 26;
// the cross streets lie this many tiles from the avenues, on each side (every second alley)
const CROSS = PITCH * 2;

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

// The four arms of the avenues, numbered as in streetPlan: 0 east, 1 west, 2 south, 3 north. ARM_DX and ARM_DY are the step along each arm.
export const ARM_DX = [1, -1, 0, 0];
export const ARM_DY = [0, 0, 1, -1];

// The arm of the avenues that a point lies along, seen from the village center: east or west when it lies further across than down (east on a tie), south or north when it lies further down.
// The walls use it to put their gates on the avenues that face the villages the village is joined to, and the roads between villages to leave a village by the right avenue.
export function armToward(kd: { cx: number; cy: number }, x: number, y: number): number {
  const dx = x - kd.cx;
  const dy = y - kd.cy;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 1;
  return dy >= 0 ? 2 : 3;
}

// How far from the center the streets go: out to three tiles beyond the outermost wall, so the avenues run through the gates of the inner and the outer wall and a little way out.
export function streetReach(kd: Kingdom): number {
  if (!kd.radii || kd.radii.length === 0) return STREET_RADIUS;
  let far = 0;
  for (const r of kd.radii) far = Math.max(far, r);
  return Math.min(MAX_STREET_REACH, Math.max(STREET_RADIUS, Math.ceil(far) + 3));
}

// is a 2x2 lot with its top-left tile at (x, y) on the lattice of the village?
export function onLot(kd: Kingdom, x: number, y: number): boolean {
  return mod(x - kd.cx, PITCH) === 1 && mod(y - kd.cy, PITCH) === 1;
}

// is the tile one of the alley tiles, the tiles that no lot ever covers?
export function isAlley(kd: Kingdom, x: number, y: number): boolean {
  return mod(x - kd.cx, PITCH) === 0 || mod(y - kd.cy, PITCH) === 0;
}

// a small fixed number (0 to 1) for a lot, so that lots at the same distance are taken in an order that is always the same and does not look like a pattern
export function lotNoise(x: number, y: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// is the tile on one of the village's streets: an avenue, or a cross street on either side of it, within the street reach?
export function isStreetTile(kd: Kingdom, x: number, y: number): boolean {
  const dx = x - kd.cx;
  const dy = y - kd.cy;
  if (Math.hypot(dx, dy) > streetReach(kd)) return false;
  return dx === 0 || dy === 0 || Math.abs(dx) === CROSS || Math.abs(dy) === CROSS;
}

// The tiles of the streets in the order they are laid, each as x, y and the arm it belongs to: first the two avenues, from the center outwards
// (arms 0 to 3: east, west, south, north; one tile of each arm in turn), then, when cross is true, the cross streets, nearest tiles first.
// Every cross street is two arms, one on each side of the avenue (arms 4 to 11). A wall stops an arm unless the arm has a gate (see layStreets in roads.ts).
export function streetPlan(kd: Kingdom, cross: boolean): number[][] {
  const reach = streetReach(kd);
  const out: number[][] = [];
  for (let d = 1; d <= reach; d++) out.push([kd.cx + d, kd.cy, 0], [kd.cx - d, kd.cy, 1], [kd.cx, kd.cy + d, 2], [kd.cx, kd.cy - d, 3]);
  if (!cross) return out;
  const extra: number[][] = [];
  const sides = [CROSS, -CROSS];
  for (let oi = 0; oi < 2; oi++) {
    const o = sides[oi];
    for (let t = -reach; t <= reach; t++) {
      // the cross streets meet the avenues at t = 0, which the avenues already hold
      if (t === 0 || Math.hypot(o, t) > reach) continue;
      const half = t > 0 ? 1 : 0;
      extra.push([kd.cx + o, kd.cy + t, 4 + oi * 4 + half]);
      extra.push([kd.cx + t, kd.cy + o, 6 + oi * 4 + half]);
    }
  }
  extra.sort((a, b) => Math.hypot(a[0] - kd.cx, a[1] - kd.cy) - Math.hypot(b[0] - kd.cx, b[1] - kd.cy));
  return out.concat(extra);
}
