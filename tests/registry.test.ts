import { describe, it, expect } from 'vitest';
import { KIND, KIND_NAMES, KIND_PLURAL, KIND_SPEED, KIND_HP, KIND_DMG, KIND_HUNGER } from '../src/shared/constants';
import { CREATURES, isPerson, isAnimal, isBoat } from '../src/shared/creatures';

// The table of creatures and the numbers of KIND must always say the same.

describe('the creature registry', () => {
  it('has one entry for every kind, in the order of the numbers of KIND', () => {
    const keys = Object.keys(KIND);
    expect(CREATURES.length).toBe(keys.length);
    for (const key of keys) expect(CREATURES[(KIND as Record<string, number>)[key]].key).toBe(key);
    expect(new Set(CREATURES.map((c) => c.key)).size).toBe(CREATURES.length);
  });

  it('makes the arrays of names and stats from the table', () => {
    for (const a of [KIND_NAMES, KIND_PLURAL, KIND_SPEED, KIND_HP, KIND_DMG, KIND_HUNGER]) expect(a.length).toBe(CREATURES.length);
    expect(KIND_NAMES[KIND.DWARF]).toBe('Dwarf');
    expect(KIND_PLURAL[KIND.WOLF]).toBe('Wolves');
    expect(KIND_SPEED[KIND.WOLF]).toBe(2.6);
    expect(KIND_HP[KIND.BEAR]).toBe(70);
    expect(KIND_DMG[KIND.BEAR]).toBe(9);
    expect(KIND_HUNGER[KIND.HUMAN]).toBe(1.5);
  });

  it('says what every kind is, and every kind is exactly one thing', () => {
    for (const k of [KIND.HUMAN, KIND.ELF, KIND.ORC, KIND.DWARF]) expect([isPerson(k), isAnimal(k), isBoat(k)]).toEqual([true, false, false]);
    for (const k of [KIND.SHEEP, KIND.WOLF, KIND.BEAR]) expect([isPerson(k), isAnimal(k), isBoat(k)]).toEqual([false, true, false]);
    for (const k of [KIND.FISHBOAT, KIND.TRADESHIP, KIND.TRANSPORT]) expect([isPerson(k), isAnimal(k), isBoat(k)]).toEqual([false, false, true]);
    // the numbers below 4 are the people: some code of the game still counts them that way
    for (let k = 0; k < CREATURES.length; k++) expect(isPerson(k)).toBe(k < 4);
  });
});
