import { describe, it, expect } from 'vitest';
import { KIND, KIND_NAMES, KIND_PLURAL, KIND_SPEED, KIND_HP, KIND_DMG, KIND_HUNGER, T } from '../src/shared/constants';
import { CREATURES, isPerson, isAnimal, isBoat, isPredator, spawnableKinds, domainOf, DOMAIN } from '../src/shared/creatures';
import { livesOn, enters } from '../src/shared/habitat';

// The table of creatures and the numbers of KIND must always say the same.

const ANIMALS = [KIND.SHEEP, KIND.WOLF, KIND.BEAR, KIND.DEER, KIND.BOAR, KIND.HORSE, KIND.FISH, KIND.BIRD];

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
    for (const k of ANIMALS) expect([isPerson(k), isAnimal(k), isBoat(k)]).toEqual([false, true, false]);
    for (const k of [KIND.FISHBOAT, KIND.TRADESHIP, KIND.TRANSPORT]) expect([isPerson(k), isAnimal(k), isBoat(k)]).toEqual([false, false, true]);
    // the numbers below 4 are the people: some code of the game still counts them that way
    for (let k = 0; k < CREATURES.length; k++) expect(isPerson(k)).toBe(k < 4);
  });

  it('keeps the people first, then the animals together, and the ships last, which the game counts on', () => {
    const animals = CREATURES.map((c, k) => (isAnimal(k) ? k : -1)).filter((k) => k >= 0);
    expect(animals[0]).toBe(KIND.SHEEP);
    expect(animals.length).toBe(ANIMALS.length);
    for (let n = 1; n < animals.length; n++) expect(animals[n]).toBe(animals[n - 1] + 1);
    const boats = CREATURES.map((c, k) => (isBoat(k) ? k : -1)).filter((k) => k >= 0);
    expect(boats[0]).toBe(KIND.FISHBOAT);
    expect(boats[boats.length - 1]).toBe(CREATURES.length - 1);
    // the sheep, the wolf and the bear stay where they were: the brush spawns them by counting up from the sheep
    expect([KIND.SHEEP, KIND.WOLF, KIND.BEAR]).toEqual([4, 5, 6]);
  });

  it('gives every animal a list of names, and only the animals', () => {
    for (let k = 0; k < CREATURES.length; k++) {
      if (isAnimal(k)) expect(CREATURES[k].names.length).toBeGreaterThanOrEqual(8);
      else expect(CREATURES[k].names.length).toBe(0);
    }
  });

  it('knows the predators, and only animals breed by themselves', () => {
    expect(CREATURES.filter((c, k) => isPredator(k)).map((c) => c.key)).toEqual(['WOLF', 'BEAR']);
    for (let k = 0; k < CREATURES.length; k++) {
      if (!isAnimal(k)) expect(CREATURES[k].breed).toBe(0);
      else expect(CREATURES[k].crowd).toBeGreaterThan(0);
    }
  });

  it('has a habitat for every animal and none for the rest', () => {
    // every animal lives on at least one kind of ground, and people and ships on none
    for (let k = 0; k < CREATURES.length; k++) {
      let any = false;
      for (let t = 0; t < 16; t++) if (livesOn(k, t)) any = true;
      expect(any).toBe(isAnimal(k));
    }
  });

  it('lets the god place every person and every animal, and no ship', () => {
    const kinds = spawnableKinds();
    for (let k = 0; k < CREATURES.length; k++) expect(kinds.indexOf(k) >= 0).toBe(!isBoat(k));
    for (const k of ANIMALS) expect(kinds).toContain(k);
  });

  it('puts every creature in a domain: the people and the land animals on land, the fish and the ships in water, the bird in the air', () => {
    for (const k of [KIND.HUMAN, KIND.ELF, KIND.ORC, KIND.DWARF, KIND.SHEEP, KIND.WOLF, KIND.BEAR, KIND.DEER, KIND.BOAR, KIND.HORSE]) expect(domainOf(k)).toBe(DOMAIN.LAND);
    for (const k of [KIND.FISH, KIND.FISHBOAT, KIND.TRADESHIP, KIND.TRANSPORT]) expect(domainOf(k)).toBe(DOMAIN.WATER);
    expect(domainOf(KIND.BIRD)).toBe(DOMAIN.AIR);
  });

  it('says where each domain can go', () => {
    // the land: not the sea, lava or mountains; the water: only the sea; the air: anywhere
    for (const t of [T.DEEP, T.OCEAN, T.LAVA, T.MOUNTAIN]) expect(enters(KIND.DEER, t)).toBe(false);
    for (const t of [T.SAND, T.GRASS, T.FOREST, T.HILLS, T.SNOW, T.SWAMP, T.DESERT]) expect(enters(KIND.DEER, t)).toBe(true);
    for (const t of [T.DEEP, T.OCEAN]) expect(enters(KIND.FISH, t)).toBe(true);
    for (const t of [T.SAND, T.GRASS, T.LAVA, T.MOUNTAIN]) expect(enters(KIND.FISH, t)).toBe(false);
    for (let t = 0; t < 16; t++) expect(enters(KIND.BIRD, t)).toBe(true);
  });

  it('limits the animals that could fill the world, and leaves the old ones as they were', () => {
    for (const k of [KIND.DEER, KIND.BOAR, KIND.HORSE, KIND.FISH, KIND.BIRD]) expect(CREATURES[k].cap).toBeGreaterThan(0);
    for (const k of [KIND.SHEEP, KIND.WOLF, KIND.BEAR]) expect(CREATURES[k].cap).toBe(0);
  });
});
