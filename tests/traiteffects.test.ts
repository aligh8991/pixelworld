import { describe, it, expect } from 'vitest';
import { TRAIT } from '../src/shared/traits';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { giveTrait } from '../src/sim/traits';
import { updateIndustry } from '../src/sim/industry';
import { popularityBonus } from '../src/sim/bonus';
import { flatWorld } from './helpers';

// A village of six grown-ups who all have the given trait (or none), on a flat world with nothing else on it.
function village(trait: number | null, turns: number) {
  const w = flatWorld(64);
  const kd = createKingdom(w, 0, 32, 32);
  kd.food = 1000;
  for (let n = 0; n < 6; n++) {
    const i = spawnUnit(w, 0, 32 + n, 32, kd.id, 30);
    w.units.traits[i] = 0;
    w.units.genes[i] = 0;
    if (trait !== null) giveTrait(w, i, trait);
  }
  // the economy runs once a second, which is every tenth tick
  for (let t = 0; t < turns; t++) {
    w.tick = t * 10;
    updateIndustry(w);
  }
  return { kd, bonus: popularityBonus[kd.id] };
}

describe('what traits do to a village', () => {
  it('blessed people lift the popularity bonus and cursed people lower it', () => {
    const plain = village(null, 1).bonus;
    expect(village(TRAIT.BLESSED, 1).bonus).toBeGreaterThan(plain);
    expect(village(TRAIT.CURSED, 1).bonus).toBeLessThan(plain);
  });

  it('kind people lift it and cruel people lower it, through their aura', () => {
    const plain = village(null, 1).bonus;
    expect(village(TRAIT.KIND, 1).bonus).toBeGreaterThan(plain);
    expect(village(TRAIT.CRUEL, 1).bonus).toBeLessThan(plain);
  });

  it('lucky people find gold, and unlucky people spill grain', () => {
    const plain = village(null, 3000);
    const lucky = village(TRAIT.LUCKY, 3000);
    const unlucky = village(TRAIT.UNLUCKY, 3000);
    expect(plain.kd.gold || 0).toBe(0);
    expect(lucky.kd.gold || 0).toBeGreaterThan(0);
    expect(unlucky.kd.food).toBeLessThan(plain.kd.food);
  });
});
