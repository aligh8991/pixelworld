import { T, R } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';

// The worlds that many tests start from. This file is not a test (its name does not end in .test.ts), so it is not run on its own.

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// a flat green world of the given size (in tiles), with nothing on it
export function flatWorld(size: number, seed: number = 1): World {
  const n = size * size;
  return emptyWorld(seed, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

// A flat green map of 96 by 96 tiles with trees and rocks (and, with fertile on, patches of fertile ground) around a clear middle at (48, 48), so a village founded there finds work to do.
export function clearingWorld(seed: number, fertile: boolean): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 48, y - 48) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 19) res[y * size + x] = R.ROCK;
      else if (fertile && r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(seed, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}
