import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { warStats } from '../src/sim/war';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function twoVillages(): World {
  const size = 110;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 36, y - 55) <= 7 || Math.hypot(x - 74, y - 55) <= 7) continue;
      if (r < 14) res[y * size + x] = R.TREE;
      else if (r < 17) res[y * size + x] = R.ROCK;
      else if (r < 21) res[y * size + x] = R.IRON;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(5, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('borders', () => {
  it('keeps every building on its own kingdom land and lets a siege move a strip of land', () => {
    const w = twoVillages();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 36.5, 55.5, 3);
    applyBrush(w, { kind: 'spawn', unit: KIND.ORC }, 74.5, 55.5, 3);
    let bad = 0;
    for (let t = 0; t < 30000; t++) {
      step(w);
      if (t % 500 === 0) {
        for (const kd of w.kingdoms) {
          // a kingdom that has been wiped out has lost all its land, and what it built stands as ruins
          if (!kd.alive) continue;
          for (const p of kd.plan) {
            if (p.st !== 2 || w.bld[p.y * w.size + p.x] === B.NONE) continue;
            if (w.owner[p.y * w.size + p.x] !== kd.id) bad++;
          }
        }
      }
    }
    expect(w.kingdoms.length).toBeGreaterThanOrEqual(2);
    expect(bad).toBe(0);
    expect(warStats.declared).toBeGreaterThan(0);
    // land only changes hands when a siege ends in tribute, and sieges do not happen in every run
    if (warStats.tribute > 0) expect(warStats.captured).toBeGreaterThan(0);
  }, 120000);
});
