import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { findPath } from '../src/sim/pathfind';
import { step, applyBrush } from '../src/sim/step';
import { portsOf, moorage } from '../src/sim/ports';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// two grassy shores with a strip of sea between them
function twoShores(): World {
  const size = 128;
  const n = size * size;
  const type = new Uint8Array(n);
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const land = (x >= 6 && x <= 60 && y >= 10 && y <= 118) || (x >= 78 && x <= 122 && y >= 10 && y <= 118);
      type[i] = land ? T.GRASS : x < 4 || x > 124 || y < 4 || y > 124 ? T.DEEP : T.OCEAN;
      if (!land) continue;
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 46, y - 64) <= 7) continue;
      if (r < 16) res[i] = R.TREE;
      else if (r < 19) res[i] = R.ROCK;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[i] = R.FERTILE;
    }
  }
  return emptyWorld(11, size, 'continents', type, res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function seaWorld(): World {
  const size = 32;
  const n = size * size;
  const type = new Uint8Array(n).fill(T.OCEAN);
  for (let y = 0; y < size; y++) type[y * size + 16] = T.GRASS;
  return emptyWorld(1, size, 'continents', type, new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('sea routes', () => {
  it('sails only on water and cannot cross land', () => {
    const w = seaWorld();
    expect(findPath(w, 4, 4, 28, 28, false, 5000, true)).toBeNull();
    for (let y = 8; y < 12; y++) w.type[y * 32 + 16] = T.OCEAN;
    const path = findPath(w, 4, 10, 28, 10, false, 5000, true) as Int32Array;
    expect(path).not.toBeNull();
    for (const idx of path) expect(w.type[idx]).toBeLessThanOrEqual(T.OCEAN);
    expect(findPath(w, 4, 4, 28, 4, false, 5000, false)).toBeNull();
  });
});

describe('ports and ships', () => {
  it('builds docks and a harbor, keeps boats, trades and settles a second shore', () => {
    const w = twoShores();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 46.5, 64.5, 3);
    for (let t = 0; t < 12000; t++) step(w);
    const ports = portsOf(w);
    expect(ports.filter((p) => p.kingdom === 0).length).toBeGreaterThanOrEqual(2);
    expect(ports.some((p) => p.harbor && p.kingdom === 0)).toBe(true);
    for (const p of ports) {
      expect(moorage(w, p.idx)).toBeGreaterThanOrEqual(0);
      expect(w.bld[p.idx] === B.FISHDOCK || w.bld[p.idx] === B.HARBOR).toBe(true);
    }
    const boats = [0, 0, 0];
    for (let i = 0; i < w.units.count; i++) {
      if (w.units.alive[i] === 1 && w.units.kind[i] >= KIND.FISHBOAT) {
        boats[w.units.kind[i] - KIND.FISHBOAT]++;
        expect(w.type[Math.floor(w.units.y[i]) * w.size + Math.floor(w.units.x[i])]).toBeLessThanOrEqual(T.OCEAN);
      }
    }
    expect(boats[0]).toBeGreaterThanOrEqual(2);
    expect(boats[1]).toBeGreaterThanOrEqual(1);
    expect(boats[2]).toBeGreaterThanOrEqual(1);
    // settlers landed and founded another kingdom
    expect(w.kingdoms.filter((k) => k.alive).length).toBeGreaterThanOrEqual(2);
  }, 120000);
});
