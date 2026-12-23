import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { TIER } from '../src/shared/look';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { isRanked } from '../src/sim/duties';
import { soldier } from '../src/sim/war';
import { loadoutOf } from '../src/sim/loadout';
import { ACT, startRoutine, forgeArmour, forgedCount, activityName } from '../src/sim/daily';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// Smithing: a villager works at the smithy and forges a kit of iron or copper for a soldier who has none of his own.

function forge(crafting: boolean, smithy: boolean) {
  const w = flatWorld(64, 3);
  if (crafting) setLaws(w, { crafting: true });
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.food = 500;
  kd.iron = 10;
  if (smithy) {
    // a finished 2x2 building, as the game makes one: four pieces in the plan, one for each tile (v is the piece), and the building on every tile
    for (let p = 0; p < 4; p++) {
      const px = 26 + (p & 1);
      const py = 24 + (p >> 1);
      kd.plan.push({ t: BX.SMITHY, v: p, x: px, y: py, w: 0, s: 0, work: 1, st: 2, stage: 0, gen: false });
      w.bld[py * 64 + px] = BX.SMITHY;
    }
  }
  for (let k = 0; k < 8; k++) spawnUnit(w, KIND.HUMAN, 30.5 + k, 30.5, kd.id, 20);
  return { w, kd };
}

// the villagers who hold no office, after a short while for the offices to be given out; the last two of them are made soldiers
function people(w: World): { smith: number; soldiers: number[] } {
  for (let t = 0; t < 30; t++) step(w);
  const free: number[] = [];
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] < 4 && !isRanked(w, i)) free.push(i);
  const soldiers = free.slice(-2);
  for (const j of soldiers) soldier[j] = 1;
  return { smith: free[0], soldiers };
}

describe('smithing', () => {
  it('forges iron for a soldier who has none of his own, and uses one ore', () => {
    const { w, kd } = forge(true, true);
    const { smith, soldiers } = people(w);
    // the smithy itself uses a little iron every tick, so the ore is compared with what it was just before
    const before = kd.iron;
    const j = forgeArmour(w, smith);
    expect(soldiers).toContain(j);
    expect(loadoutOf(w, j)!.metal).toBe(TIER.IRON);
    expect(kd.iron).toBeCloseTo(before - 1, 6);
    expect(forgedCount(w)).toBe(1);
    // the other soldier is next, and then there is nobody left to forge for
    const k = forgeArmour(w, smith);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(k).not.toBe(j);
    expect(forgeArmour(w, smith)).toBe(-1);
  });

  it('keeps three ore back, and forges nothing without ore beyond that', () => {
    const { w, kd } = forge(true, true);
    const { smith } = people(w);
    kd.iron = 2;
    kd.copper = 0;
    expect(forgeArmour(w, smith)).toBe(-1);
    // copper does for a village with no iron to spare
    kd.copper = 5;
    const j = forgeArmour(w, smith);
    expect(j).toBeGreaterThanOrEqual(0);
    expect(loadoutOf(w, j)!.metal).toBe(TIER.COPPER);
    expect(kd.copper).toBe(4);
  });

  it('sends a smith to the smithy and lets him forge there, and only a village that has a smithy', () => {
    const { w } = forge(true, true);
    const { smith, soldiers } = people(w);
    w.pathBudget = 14;
    expect(startRoutine(w, smith, ACT.CRAFT)).toBe(true);
    expect(activityName(w, smith)).toBe('Heading to the smithy');
    let done = false;
    for (let t = 0; t < 1500 && !done; t++) {
      step(w);
      // the soldiers stay soldiers for the test
      for (const j of soldiers) soldier[j] = 1;
      done = forgedCount(w) >= 1;
    }
    expect(done).toBe(true);
    const none = forge(true, false);
    const p = people(none.w);
    none.w.pathBudget = 14;
    expect(startRoutine(none.w, p.smith, ACT.CRAFT)).toBe(false);
  });

  it('does nothing with the law off', () => {
    const { w } = forge(false, true);
    people(w);
    for (let t = 0; t < 2500; t++) step(w);
    expect(forgedCount(w)).toBe(0);
  });
});
