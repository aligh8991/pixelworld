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
  const size = 110;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 55, y - 55) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 20) res[y * size + x] = R.ROCK;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(9, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('outer wall', () => {
  it('a big castle village builds a second wall with its own gate', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 55.5, 55.5, 4);
    for (let t = 0; t < 60000 && !(w.kingdoms[0] && w.kingdoms[0].stageDone >= 3); t++) step(w);
    const kd = w.kingdoms[0];
    let outer = 0;
    let built = 0;
    for (const p of kd.plan) {
      if (p.stage !== 3) continue;
      outer++;
      if (p.st === 2) built++;
    }
    expect(kd.stage).toBe(3);
    expect(outer).toBeGreaterThan(60);
    expect(built).toBeGreaterThan(outer * 0.8);
    expect(w.bld[kd.gate]).toBe(B.GATE);
  }, 120000);
});
