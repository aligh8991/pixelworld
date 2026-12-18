import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { isWalkable } from '../src/sim/pathfind';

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
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(7, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('villagers keep moving', () => {
  it('leaves almost nobody standing around in a big town', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 24000; t++) step(w);
    const u = w.units;
    const before: number[][] = [];
    for (let i = 0; i < u.count; i++) before.push([u.x[i], u.y[i], u.alive[i]]);
    for (let t = 0; t < 900; t++) step(w);
    let people = 0;
    let still = 0;
    for (let i = 0; i < u.count; i++) {
      if (!u.alive[i] || u.kind[i] > KIND.DWARF || !before[i] || !before[i][2]) continue;
      people++;
      if (Math.hypot(u.x[i] - before[i][0], u.y[i] - before[i][1]) < 0.6) still++;
    }
    // a village holds at most a hundred people, so a big town is one that is close to that
    expect(people).toBeGreaterThan(80);
    // a person at work (a farmer, a woodcutter) stands still for a few seconds, so with a hundred people a few are always standing
    expect(still / people).toBeLessThan(0.05);
  }, 120000);

  it('moves someone out of a building that was built on top of them', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 300; t++) step(w);
    const u = w.units;
    let i = 0;
    while (i < u.count && !u.alive[i]) i++;
    const n = w.size;
    const tx = Math.floor(u.x[i]);
    const ty = Math.floor(u.y[i]);
    w.bld[ty * n + tx] = B.HOUSE;
    for (let t = 0; t < 1200; t++) step(w);
    expect(isWalkable(w, Math.floor(u.y[i]) * n + Math.floor(u.x[i]), false) || u.alive[i] === 0).toBe(true);
  }, 120000);
});
