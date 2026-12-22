import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { updateIndustry } from '../src/sim/industry';
import { popularityBonus } from '../src/sim/bonus';

// a kingdom with four grown-ups and, if asked, a finished market and smithy; a pending well keeps it from planning more buildings.
// There are hills near it, so it is a village with rock (a village with no rock lives on its market, see rockpoor.test.ts).
function setup(shops: number[], ore: { gold?: number; gems?: number; copper?: number; iron?: number }): { w: World; kd: any } {
  const size = 64;
  const n = size * size;
  const w = emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  for (let k = 0; k < 9; k++) w.type[34 * size + 34 + k] = T.HILLS;
  const plan: any[] = [{ t: BX.WELL, v: 0, x: 50, y: 50, w: 1, s: 1, work: 3, st: 0, stage: 0, gen: true }];
  shops.forEach((id, k) => {
    const x = 10 + k * 6;
    const y = 10;
    plan.push({ t: id, v: 0, x, y, w: 1, s: 1, work: 3, st: 2, stage: 0, gen: true });
    w.bld[y * size + x] = id;
  });
  const kd: any = {
    id: 0,
    name: 'Test',
    race: 0,
    color: 0,
    alive: true,
    cx: 30,
    cy: 30,
    food: 0,
    wood: 0,
    stone: 0,
    iron: ore.iron || 0,
    copper: ore.copper,
    gold: ore.gold,
    gems: ore.gems,
    stage: 0,
    stageDone: 0,
    popularity: 50,
    plan,
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0],
    pop: 50,
    housing: 50,
    houses: 0,
    farms: 0,
  };
  w.kingdoms.push(kd);
  for (let i = 0; i < 4; i++) spawnUnit(w, KIND.HUMAN, 30.5 + i, 30.5, 0, 20);
  return { w, kd };
}

describe('economy with ore', () => {
  it('sells gold above the reserve at a market', () => {
    const { w, kd } = setup([BX.MARKET], { gold: 10 });
    updateIndustry(w);
    expect(kd.gold).toBeCloseTo(9, 5);
    expect(kd.food).toBeGreaterThanOrEqual(8);
    expect(kd.wood).toBeGreaterThanOrEqual(6);
    expect(kd.stone).toBeGreaterThanOrEqual(4);
  });

  it('keeps a small treasury and does not sell without a market', () => {
    const small = setup([BX.MARKET], { gold: 3 });
    updateIndustry(small.w);
    expect(small.kd.gold).toBe(3);
    const none = setup([], { gold: 40 });
    updateIndustry(none.w);
    expect(none.kd.gold).toBe(40);
  });

  it('makes people prouder with gold and gems, up to a cap', () => {
    const gems = setup([], { gems: 2 });
    updateIndustry(gems.w);
    expect(popularityBonus[0]).toBeCloseTo(3, 5);
    const rich = setup([], { gold: 100, gems: 50 });
    updateIndustry(rich.w);
    expect(popularityBonus[0]).toBeCloseTo(6, 5);
    const poor = setup([], {});
    updateIndustry(poor.w);
    expect(popularityBonus[0]).toBe(0);
  });

  it('lets a smithy without iron use copper', () => {
    const { w, kd } = setup([BX.MARKET, BX.SMITHY], { copper: 5 });
    updateIndustry(w);
    expect(kd.copper).toBeLessThan(5);
    expect(kd.iron).toBe(0);
    const withIron = setup([BX.MARKET, BX.SMITHY], { copper: 5, iron: 5 });
    updateIndustry(withIron.w);
    expect(withIron.kd.copper).toBe(5);
    expect(withIron.kd.iron).toBeLessThan(5);
  });
});
