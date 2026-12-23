import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { gateAxis, gateClear, gateApron, houseFits, farmFits } from '../src/sim/castle';
import { flatWorld } from './helpers';

// A gate stands only on a straight stretch of wall with a clear way through, and nothing is built in front of it.

const N = 64;

function straightRing(): Set<number> {
  const ring = new Set<number>();
  for (let x = 5; x <= 15; x++) ring.add(10 * N + x);
  return ring;
}

describe('gates with a clear way through', () => {
  it('are on a straight stretch, not where the wall steps close in on the gate', () => {
    const w = flatWorld(N);
    const ring = straightRing();
    const gate = 10 * N + 10;
    expect(gateAxis(w, ring, gate)).toBe(1);
    expect(gateClear(w, ring, gate)).toBe(true);
    // a step of the wall one tile to the side and one tile in front of the gate closes the way
    ring.add(11 * N + 11);
    expect(gateAxis(w, ring, gate)).toBe(1);
    expect(gateClear(w, ring, gate)).toBe(false);
  });

  it('keep houses and fields away from the tiles in front of a gate', () => {
    const w = flatWorld(N);
    const kd = createKingdom(w, KIND.HUMAN, 10, 20);
    const ring = straightRing();
    kd.ring = Array.from(ring);
    kd.gate = 10 * N + 10;
    kd.gates = [10 * N + 10];
    const apron = gateApron(w, kd);
    expect(apron.has(12 * N + 10)).toBe(true);
    expect(apron.has(7 * N + 11)).toBe(true);
    expect(apron.has(20 * N + 10)).toBe(false);
    expect(farmFits(w, kd, 10, 12, {})).toBe(false);
    expect(houseFits(w, kd, 10, 12, {})).toBe(false);
    expect(houseFits(w, kd, 30, 30, {})).toBe(true);
  });
});
