import type { Kingdom } from './world';

// How a village is laid out. Every house and shop is a 2x2 lot, and the lots lie on a lattice that is anchored at the village center:
// two tiles for the lot and one for the alley, so the lots stand in tidy rows with a one-tile alley between every two of them.
// The alleys through the center (the row and the column of the village center) are the two main avenues; the other alleys are side streets.
// People walk along the alleys, which stay free of buildings, and roads are laid on them later.
export const PITCH = 3;

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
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
