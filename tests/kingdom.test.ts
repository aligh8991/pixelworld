import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { insideRing } from '../src/sim/castle';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// a flat green map with trees, rocks and fertile patches around a clear middle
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

function founders(w: World): void {
  applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
}

function people(w: World): number {
  let c = 0;
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] < 4) c++;
  return c;
}

interface Run {
  w: World;
  popAt10: number;
  maxOver: number;
}

// one long run shared by the tests below, because simulating half an hour is slow;
// it covers several full years of seasons, so a village has lived through winters before it is judged
let shared: Run | null = null;
function grownVillage(): Run {
  if (shared) return shared;
  const w = village();
  founders(w);
  let maxOver = -99;
  let popAt10 = 0;
  for (let t = 1; t <= 16000; t++) {
    step(w);
    const k = w.kingdoms[0];
    if (k && k.pop - k.housing > maxOver) maxOver = k.pop - k.housing;
    if (t === 6000) popAt10 = k.pop;
  }
  shared = { w, popAt10, maxOver };
  return shared;
}

describe('families', () => {
  it('gives a spawned group both men and women', () => {
    const w = village();
    founders(w);
    let women = 0;
    for (let i = 0; i < w.units.count; i++) women += w.units.sex[i];
    expect(w.units.count).toBe(6);
    expect(women).toBe(3);
  });

  it('cannot grow without women', () => {
    const w = village();
    founders(w);
    for (let i = 0; i < w.units.count; i++) w.units.sex[i] = 0;
    for (let t = 0; t < 4000; t++) step(w);
    expect(w.kingdoms.length).toBe(1);
    expect(people(w)).toBeLessThanOrEqual(6);
  });
});

describe('a growing village', () => {
  it('grows at a natural pace, never past its housing', () => {
    const r = grownVillage();
    const k = r.w.kingdoms[0];
    expect(k.alive).toBe(true);
    // after ten minutes a village of six has grown, but is still small
    expect(r.popAt10).toBeGreaterThanOrEqual(7);
    expect(r.popAt10).toBeLessThanOrEqual(120);
    // after about 23 minutes it is a town, not an explosion
    expect(k.pop).toBeGreaterThan(40);
    expect(k.pop).toBeLessThan(600);
    expect(r.maxOver).toBeLessThanOrEqual(2);
    expect(k.stageDone).toBeGreaterThanOrEqual(1);
  }, 120000);

  it('builds 2x2 houses with clear ground around them and keeps fields away from them', () => {
    const w = grownVillage().w;
    const k = w.kingdoms[0];
    const n = w.size;
    let houseTiles = 0;
    let problems = 0;
    const queued = (x: number, y: number): boolean => k.plan.some((p) => p.t === B.HOUSE && p.st < 2 && p.x === x && p.y === y);
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const i = y * n + x;
        if (w.bld[i] !== B.HOUSE) continue;
        houseTiles++;
        const piece = w.bvar[i] & 3;
        const x0 = x - (piece & 1);
        const y0 = y - (piece >> 1);
        // a house that is still being built may miss a piece, but then that piece must be queued
        for (let j = 0; j < 2; j++) {
          for (let a = 0; a < 2; a++) {
            const bi = (y0 + j) * n + x0 + a;
            if (w.bld[bi] !== B.HOUSE && !queued(x0 + a, y0 + j)) problems++;
          }
        }
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nb = (y + dy) * n + x + dx;
            if (w.bld[nb] === B.FARM) problems++;
            if (w.bld[nb] === B.HOUSE) {
              const q = w.bvar[nb] & 3;
              if (x + dx - (q & 1) !== x0 || y + dy - (q >> 1) !== y0) problems++;
            }
          }
        }
      }
    }
    expect(houseTiles).toBeGreaterThan(8);
    expect(problems).toBe(0);
  }, 120000);

  it('spills into a suburb outside the wall and upgrades houses when the wall is full', () => {
    const w = grownVillage().w;
    const k = w.kingdoms[0];
    expect(k.radii).not.toBeNull();
    const radii = k.radii as number[];
    let outside = 0;
    let upgraded = 0;
    for (const p of k.plan) {
      if (p.t !== B.HOUSE || p.v === 255 || (p.v & 3) !== 0 || p.st !== 2) continue;
      if (!insideRing(radii, k.cx, k.cy, p.x + 1, p.y + 1, 0)) outside++;
      if (w.bvar[p.y * w.size + p.x] >> 2 >= 2) upgraded++;
    }
    expect(outside).toBeGreaterThan(0);
    expect(upgraded).toBeGreaterThan(0);
  }, 120000);
});
