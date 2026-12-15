import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function village(): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 48, y - 48) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 19) res[y * size + x] = R.ROCK;
      else if (r < 22) res[y * size + x] = R.IRON;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(7, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function buildingTiles(w: World): number {
  let c = 0;
  for (let i = 0; i < w.bld.length; i++) if (w.bld[i] !== B.NONE) c++;
  return c;
}

describe('rebuilding', () => {
  it('knocks buildings down, waits, then builds them again', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 14000; t++) step(w);
    const had = Array.from(w.bld);
    expect(buildingTiles(w)).toBeGreaterThan(80);
    applyBrush(w, { kind: 'erase' }, 52.5, 48.5, 7);
    const lost: number[] = [];
    for (let i = 0; i < had.length; i++) if (had[i] !== B.NONE && w.bld[i] === B.NONE) lost.push(i);
    expect(lost.length).toBeGreaterThan(10);
    const back = (): number => lost.filter((i) => w.bld[i] !== B.NONE).length;
    // nothing is rebuilt during the wait
    for (let t = 0; t < 250; t++) step(w);
    expect(back()).toBeLessThanOrEqual(2);
    // and most of it is back some minutes later
    for (let t = 0; t < 4500; t++) step(w);
    expect(back()).toBeGreaterThan(lost.length * 0.6);
  }, 120000);
});
