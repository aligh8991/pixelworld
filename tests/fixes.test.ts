import { describe, it, expect } from 'vitest';
import { T, R, B, KIND, SOLID } from '../src/shared/constants';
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
  return emptyWorld(3, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('bug fixes', () => {
  it('knows every building id: fields and gates are open, everything else blocks', () => {
    expect(SOLID.length).toBeGreaterThanOrEqual(25);
    for (let id = 1; id <= 24; id++) expect(SOLID[id]).toBe(id === B.FARM || id === B.GATE ? 0 : 1);
    const w = village();
    w.bld[100] = 12;
    expect(isWalkable(w, 100, false)).toBe(false);
  });

  it('the terrain brush keeps buildings on land and destroys them on water', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 9000; t++) step(w);
    const kd = w.kingdoms[0];
    const house = kd.plan.find((p) => p.t === B.HOUSE && p.st === 2 && (p.v & 3) === 0 && w.bld[p.y * w.size + p.x] === B.HOUSE);
    expect(house !== undefined).toBe(true);
    const hx = house ? house.x : 0;
    const hy = house ? house.y : 0;
    const idx = hy * w.size + hx;
    applyBrush(w, { kind: 'terrain', terrain: T.FOREST }, hx + 0.5, hy + 0.5, 1);
    expect(w.bld[idx]).toBe(B.HOUSE);
    expect(w.res[idx]).toBe(R.NONE);
    applyBrush(w, { kind: 'terrain', terrain: T.OCEAN }, hx + 0.5, hy + 0.5, 1);
    expect(w.bld[idx]).toBe(B.NONE);
    const given = kd.plan.filter((p) => p.t === B.HOUSE && p.x === hx && p.y === hy && p.st === 3).length;
    expect(given).toBeGreaterThan(0);
    // the village center keeps its ground
    applyBrush(w, { kind: 'terrain', terrain: T.OCEAN }, kd.cx + 0.5, kd.cy + 0.5, 1);
    expect(w.bld[kd.cy * w.size + kd.cx]).toBe(B.CENTER);
    expect(w.type[kd.cy * w.size + kd.cx]).toBe(T.GRASS);
  }, 120000);
});
