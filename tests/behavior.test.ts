import { describe, it, expect } from 'vitest';
import { TRAIT } from '../src/shared/traits';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { giveTrait } from '../src/sim/traits';
import { lawsOf } from '../src/sim/laws';
import { updateRulers, rulerOf } from '../src/sim/ruler';
import { loyaltyOf } from '../src/sim/expand';
import { summonMeteor, updateDisasters, resistance, BLESSED_RESIST, CURSED_RESIST } from '../src/sim/disaster';
import { flatWorld } from './helpers';

// a grown person with no traits and no genes, to give exactly the traits a test wants
function person(w: ReturnType<typeof flatWorld>, x: number, y: number, kingdom: number, age: number, trait: number | null) {
  const i = spawnUnit(w, 0, x, y, kingdom, age);
  w.units.traits[i] = 0;
  w.units.genes[i] = 0;
  if (trait !== null) giveTrait(w, i, trait);
  return i;
}

describe('the crown', () => {
  it('goes to an ambitious grown-up of the capital over an older one, when the ruler has no kin', () => {
    const w = flatWorld(48);
    const kd = createKingdom(w, 0, 24, 24);
    const older = person(w, 24, 24, kd.id, 50, null);
    const bold = person(w, 25, 24, kd.id, 30, TRAIT.AMBITIOUS);
    updateRulers(w);
    const ruler = rulerOf(w, kd.id);
    expect(ruler && ruler.unit).toBe(bold);
    expect(ruler && ruler.unit).not.toBe(older);
  });

  it('goes to the oldest when nobody is ambitious', () => {
    const w = flatWorld(48);
    const kd = createKingdom(w, 0, 24, 24);
    const older = person(w, 24, 24, kd.id, 50, null);
    person(w, 25, 24, kd.id, 30, null);
    updateRulers(w);
    const ruler = rulerOf(w, kd.id);
    expect(ruler && ruler.unit).toBe(older);
  });
});

describe('the loyalty of a village', () => {
  function village(trait: number | null) {
    const w = flatWorld(48);
    const kd = createKingdom(w, 0, 24, 24);
    for (let n = 0; n < 6; n++) person(w, 24 + n, 24, kd.id, 30, trait);
    return loyaltyOf(w, kd);
  }

  it('is higher with loyal people and lower with ambitious ones', () => {
    const plain = village(null);
    expect(village(TRAIT.LOYAL)).toBeGreaterThan(plain);
    expect(village(TRAIT.AMBITIOUS)).toBeLessThan(plain);
  });
});

describe('disasters and the blessed and the cursed', () => {
  it('counts the blessed above and the cursed below everyone else', () => {
    const w = flatWorld(48);
    const a = person(w, 10, 10, -1, 30, TRAIT.BLESSED);
    const b = person(w, 11, 10, -1, 30, TRAIT.CURSED);
    const c = person(w, 12, 10, -1, 30, null);
    expect(resistance(w, a)).toBe(BLESSED_RESIST);
    expect(resistance(w, b)).toBe(CURSED_RESIST);
    expect(resistance(w, c)).toBe(1);
  });

  // A meteor of radius 5 kills within 6 tiles and hurts (40 points) within 11. The person is given 1000 health, so being hurt can be told from being killed.
  const HEALTH = 1000;
  function strike(trait: number | null, distance: number) {
    const w = flatWorld(64);
    lawsOf(w).harm = true;
    const i = person(w, 32 + distance, 32, -1, 30, trait);
    w.units.hp[i] = HEALTH;
    summonMeteor(w, 32, 32, 2);
    for (let t = 0; t < 12; t++) {
      w.tick = t;
      updateDisasters(w);
    }
    return { alive: w.units.alive[i] === 1, hp: w.units.hp[i] };
  }

  it('a cursed person dies where an ordinary one is only hurt', () => {
    const plain = strike(null, 7);
    expect(plain.alive).toBe(true);
    expect(plain.hp).toBeLessThan(HEALTH);
    expect(strike(TRAIT.CURSED, 7).alive).toBe(false);
  });

  it('a blessed person is not hurt where an ordinary one is', () => {
    const plain = strike(null, 9);
    const blessed = strike(TRAIT.BLESSED, 9);
    expect(plain.hp).toBeLessThan(HEALTH);
    expect(blessed.hp).toBe(HEALTH);
  });

  it('a blessed person is only hurt where an ordinary one dies', () => {
    expect(strike(null, 5).alive).toBe(false);
    const blessed = strike(TRAIT.BLESSED, 5);
    expect(blessed.alive).toBe(true);
    expect(blessed.hp).toBeLessThan(HEALTH);
  });
});
