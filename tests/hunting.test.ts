import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { isRanked } from '../src/sim/duties';
import { startHunt, huntedCount, activityName } from '../src/sim/daily';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// Hunting: a villager on a stroll hunts the sheep of a herd near the village.

function country(sheep: number, hunting: boolean) {
  const w = flatWorld(64, 3);
  if (hunting) setLaws(w, { hunting: true });
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.food = 0;
  for (let k = 0; k < 6; k++) spawnUnit(w, KIND.HUMAN, 22.5 + k, 24.5, kd.id, 20);
  for (let k = 0; k < sheep; k++) spawnUnit(w, KIND.SHEEP, 30.5 + (k % 3), 30.5 + Math.floor(k / 3), -1, 3);
  return { w, kd };
}

// a villager who holds no office, after a short while for the offices to be given out
function commoner(w: World): number {
  for (let t = 0; t < 30; t++) step(w);
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] < 4 && !isRanked(w, i)) return i;
  return -1;
}

describe('hunting', () => {
  it('sends a villager after a sheep of a herd, who brings the meat home', () => {
    const { w } = country(6, true);
    const i = commoner(w);
    expect(i).toBeGreaterThanOrEqual(0);
    w.pathBudget = 14;
    expect(startHunt(w, i)).toBe(true);
    expect(activityName(w, i)).toBe('Tracking game');
    let hunted = false;
    for (let t = 0; t < 2500 && !hunted; t++) {
      step(w);
      hunted = huntedCount(w) >= 1;
    }
    expect(hunted).toBe(true);
  });

  it('leaves a small herd alone, and has nobody hunt with the law off', () => {
    const small = country(3, true);
    const i = commoner(small.w);
    small.w.pathBudget = 14;
    expect(startHunt(small.w, i)).toBe(false);
    const off = country(6, false);
    for (let t = 0; t < 3000; t++) step(off.w);
    expect(huntedCount(off.w)).toBe(0);
  });

  it('does not send a child, or someone without a village', () => {
    const { w } = country(6, true);
    const i = commoner(w);
    w.units.age[i] = 1;
    w.pathBudget = 14;
    expect(startHunt(w, i)).toBe(false);
    w.units.age[i] = 20;
    w.units.kingdom[i] = -1;
    expect(startHunt(w, i)).toBe(false);
  });
});
