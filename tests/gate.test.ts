import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { findPath } from '../src/sim/pathfind';
import { gateAxis } from '../src/sim/castle';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function village(seed: number): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x + seed * 31, y) % 100;
      if (Math.hypot(x - 48, y - 48) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 19) res[y * size + x] = R.ROCK;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(seed, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function canLeave(w: World): boolean {
  const k = w.kingdoms[0];
  const n = w.size;
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    const tx = Math.round(k.cx + Math.cos(ang) * 30);
    const ty = Math.round(k.cy + Math.sin(ang) * 30);
    if (tx < 1 || ty < 1 || tx >= n - 1 || ty >= n - 1) continue;
    if (findPath(w, k.cx, k.cy + 1, tx, ty, false, 20000)) return true;
  }
  return false;
}

describe('castle gates', () => {
  it('puts the gates on straight stretches of wall so people can leave the village', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = village(seed);
      applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
      for (let t = 0; t < 7000; t++) step(w);
      const k = w.kingdoms[0];
      expect(k.gate).toBeGreaterThanOrEqual(0);
      expect(gateAxis(w, new Set(k.ring), k.gate)).toBeGreaterThan(0);
      expect((k.gates as number[]).length).toBeGreaterThanOrEqual(2);
      expect(canLeave(w)).toBe(true);
    }
  }, 120000);

  it('moves a gate that sits on a corner, as in older saves', () => {
    const w = village(1);
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 7000 && !(w.kingdoms[0] && w.kingdoms[0].stageDone >= 2); t++) step(w);
    const k = w.kingdoms[0];
    const set = new Set(k.ring);
    const corner = k.ring.find((i) => gateAxis(w, set, i) === 0 && w.bld[i] === B.WALL);
    expect(corner !== undefined).toBe(true);
    // an older save has one gate and no list of gates: every gate of the wall is turned back into wall, and the one gate is put on the corner
    const olds = (k.gates && k.gates.length > 0 ? k.gates : [k.gate]).slice();
    for (const p of k.plan) {
      const at = p.y * w.size + p.x;
      if (olds.indexOf(at) >= 0) {
        p.t = B.WALL;
        p.v = 0;
      }
      if (at === (corner as number)) {
        p.t = B.GATE;
        p.v = 1;
      }
    }
    for (const g of olds) {
      w.bld[g] = B.WALL;
      w.bvar[g] = 0;
    }
    w.bld[corner as number] = B.GATE;
    w.bvar[corner as number] = 1;
    k.gate = corner as number;
    delete k.gates;
    expect(canLeave(w)).toBe(false);
    for (let t = 0; t < 30; t++) step(w);
    expect(gateAxis(w, new Set(k.ring), k.gate)).toBeGreaterThan(0);
    expect(w.bld[k.gate]).toBe(B.GATE);
    expect(canLeave(w)).toBe(true);
  }, 120000);
});
