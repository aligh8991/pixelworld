import { describe, it, expect } from 'vitest';
import { KIND, T } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { isRanked } from '../src/sim/duties';
import { ACT, startRoutine, fishedCount, activityName } from '../src/sim/daily';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// Fishing: a villager on a stroll walks to a shore near the village, casts, and brings home a catch.

// a meadow with a sea to the east of it (from the column of water to the edge), or with no sea at all
function coast(sea: boolean, fishing: boolean) {
  const w = flatWorld(64, 3);
  if (fishing) setLaws(w, { fishing: true });
  if (sea) {
    for (let y = 0; y < 64; y++) for (let x = 38; x < 64; x++) w.type[y * 64 + x] = T.OCEAN;
  }
  const kd = createKingdom(w, KIND.HUMAN, 30, 30);
  kd.food = 500;
  for (let k = 0; k < 6; k++) spawnUnit(w, KIND.HUMAN, 26.5 + k, 32.5, kd.id, 20);
  return { w, kd };
}

// a villager who holds no office, after a short while for the offices to be given out
function commoner(w: World): number {
  for (let t = 0; t < 30; t++) step(w);
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] < 4 && !isRanked(w, i)) return i;
  return -1;
}

// sends him fishing (the shore is found by chance, so a few tries are allowed)
function setOff(w: World, i: number): boolean {
  for (let attempt = 0; attempt < 10; attempt++) {
    w.pathBudget = 14;
    if (startRoutine(w, i, ACT.FISH)) return true;
  }
  return false;
}

describe('fishing', () => {
  it('sends a villager to the shore, where he casts and brings home a catch', () => {
    const { w } = coast(true, true);
    const i = commoner(w);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(setOff(w, i)).toBe(true);
    expect(activityName(w, i)).toBe('Heading to the shore');
    let fishing = false;
    // three casts in four bring a catch, so he goes again until he has one
    for (let cast = 0; cast < 8 && fishedCount(w) < 1; cast++) {
      if (cast > 0) expect(setOff(w, i)).toBe(true);
      for (let t = 0; t < 1500 && (t === 0 || activityName(w, i) !== ''); t++) {
        step(w);
        if (activityName(w, i) === 'Fishing') fishing = true;
      }
    }
    expect(fishing).toBe(true);
    expect(fishedCount(w)).toBeGreaterThanOrEqual(1);
  });

  it('sends nobody where there is no shore, and nobody fishes with the law off', () => {
    const dry = coast(false, true);
    const i = commoner(dry.w);
    dry.w.pathBudget = 14;
    expect(startRoutine(dry.w, i, ACT.FISH)).toBe(false);
    const off = coast(true, false);
    for (let t = 0; t < 3000; t++) step(off.w);
    expect(fishedCount(off.w)).toBe(0);
  });
});
