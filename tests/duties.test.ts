import { describe, it, expect } from 'vitest';
import { T, R, KIND, JOB } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { rulerOf, mayorOf } from '../src/sim/ruler';
import { isRanked } from '../src/sim/duties';
import { isSoldier } from '../src/sim/war';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// a flat green map with trees and rocks around a clear middle, so there is work to do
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
    }
  }
  return emptyWorld(8, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('rulers and mayors at work', () => {
  it('never work or serve, and walk the village instead', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    const u = w.units;
    let prev = new Set<number>();
    let seen = 0;
    let walked = 0;
    for (let t = 0; t < 3000; t++) {
      step(w);
      const now = new Set<number>();
      for (const c of [rulerOf(w, 0), mayorOf(w, 0)]) {
        if (!c) continue;
        now.add(c.unit);
        // the first tick of a new ruler or mayor is the tick in which they may still be at work
        if (!prev.has(c.unit)) continue;
        seen++;
        const job = u.job[c.unit];
        expect(job >= JOB.WOOD && job <= JOB.BUILD).toBe(false);
        expect(job === JOB.WANDER && u.target[c.unit] <= -2).toBe(false);
        expect(isSoldier(c.unit)).toBe(false);
        expect(isRanked(w, c.unit)).toBe(true);
        if (u.moving[c.unit] === 1) walked++;
      }
      prev = now;
    }
    expect(seen).toBeGreaterThan(500);
    expect(walked).toBeGreaterThan(50);
  }, 120000);
});
