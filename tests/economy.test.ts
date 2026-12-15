import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { popularityBonus } from '../src/sim/bonus';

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

describe('economy buildings', () => {
  it('builds the shops as whole lots, staffs them, and lets surplus food rot', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 18000; t++) step(w);
    const k = w.kingdoms[0];
    const n = w.size;
    const kinds = new Set<number>();
    let granaries = 0;
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const i = y * n + x;
        const b = w.bld[i];
        if (b < BX.WINDMILL || b > BX.TAVERN) continue;
        kinds.add(b);
        const piece = w.bvar[i] & 3;
        const x0 = x - (piece & 1);
        const y0 = y - (piece >> 1);
        // a lot is whole, unless its last pieces are still queued or being built
        for (let j = 0; j < 2; j++) {
          for (let a = 0; a < 2; a++) {
            const ti = (y0 + j) * n + x0 + a;
            const queued = k.plan.some((p) => p.x === x0 + a && p.y === y0 + j && p.t === b && p.st < 2);
            if (!queued) expect(w.bld[ti]).toBe(b);
          }
        }
        if (piece === 0 && b === BX.GRANARY) granaries++;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nb = (y + dy) * n + x + dx;
            expect(w.bld[nb]).not.toBe(B.FARM);
            if (w.bld[nb] >= BX.WINDMILL && w.bld[nb] <= BX.TAVERN) expect(w.bld[nb]).toBe(b);
          }
        }
      }
    }
    // villagers also take shifts at the shops
    const u = w.units;
    let onShift = 0;
    for (let t = 0; t < 600; t++) {
      step(w);
      if (t % 20 === 0) {
        let now = 0;
        for (let i = 0; i < u.count; i++) if (u.alive[i] === 1 && u.state[i] === 2 && u.job[i] === 5 && u.target[i] <= -2) now++;
        onShift = Math.max(onShift, now);
      }
    }
    expect(onShift).toBeGreaterThan(0);
    for (const id of [BX.WELL, BX.SAWMILL, BX.GRANARY, BX.WINDMILL, BX.TAVERN]) expect(kinds.has(id)).toBe(true);
    expect(kinds.size).toBeGreaterThanOrEqual(8);
    expect(k.food).toBeLessThan(150 + 250 * granaries + 500);
    expect(popularityBonus[0]).toBeGreaterThan(0);
    expect(k.pop).toBeGreaterThan(60);
  }, 120000);
});
