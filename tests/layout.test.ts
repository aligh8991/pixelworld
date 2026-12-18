import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import type { Kingdom } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { onLot, isAlley, PITCH } from '../src/sim/layout';
import { UPGRADE } from '../src/sim/castle';

function fakeKingdom(cx: number, cy: number): Kingdom {
  return { cx, cy } as Kingdom;
}

function village(): World {
  const size = 80;
  const n = size * size;
  return emptyWorld(3, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n).fill(R.NONE), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('village layout', () => {
  it('puts lots on a lattice with a one-tile alley between them', () => {
    const kd = fakeKingdom(40, 40);
    expect(PITCH).toBe(3);
    expect(onLot(kd, 41, 41)).toBe(true);
    expect(onLot(kd, 44, 41)).toBe(true);
    expect(onLot(kd, 38, 38)).toBe(true);
    expect(onLot(kd, 42, 41)).toBe(false);
    // the row and the column of the center are avenues, and a lot never covers an alley tile
    expect(isAlley(kd, 40, 55)).toBe(true);
    expect(isAlley(kd, 55, 40)).toBe(true);
    for (let x = 30; x < 50; x++) {
      for (let y = 30; y < 50; y++) {
        if (!onLot(kd, x, y)) continue;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) expect(isAlley(kd, x + i, y + j)).toBe(false);
      }
    }
  });

  it('builds the houses of a new village on the lattice, away from the avenues', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 40.5, 40.5, 3);
    for (let t = 0; t < 7000; t++) step(w);
    const kd = w.kingdoms[0];
    let lots = 0;
    let tidy = 0;
    for (const p of kd.plan) {
      if (p.t !== B.HOUSE || p.v === UPGRADE || (p.v & 3) !== 0 || p.st >= 3) continue;
      lots++;
      if (onLot(kd, p.x, p.y)) tidy++;
    }
    expect(lots).toBeGreaterThanOrEqual(2);
    expect(tidy).toBe(lots);
  }, 120000);
});
