import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { CREATURES } from '../src/shared/creatures';
import { emptyWorld, rebuildGrid } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { inspectAt } from '../src/sim/step';
import { editUnit, MAX_LIFESPAN, MIN_LIFESPAN } from '../src/sim/edit';
import { personName, personTraits, motherOf, childrenOf, herdAround, updateCulture, ANIMAL_TRAITS } from '../src/sim/culture';

function world(): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(9, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('animal lives', () => {
  it('give every animal a name from the names of its kind and two traits from the list of animal traits', () => {
    const w = world();
    const kinds = [KIND.SHEEP, KIND.WOLF, KIND.BEAR, KIND.DEER, KIND.BOAR, KIND.HORSE];
    kinds.forEach((kind, k) => {
      const a = spawnUnit(w, kind, 10.5 + k * 5, 10.5, -1, 6);
      expect(CREATURES[kind].names).toContain(personName(w, a));
      const t = personTraits(w, a);
      expect(t.length).toBe(2);
      expect(t[0]).not.toBe(t[1]);
      expect(ANIMAL_TRAITS).toContain(t[0]);
      expect(ANIMAL_TRAITS).toContain(t[1]);
    });
  });

  it('give a lamb its nearest grown sheep as mother, and count herds', () => {
    const w = world();
    const ewe = spawnUnit(w, KIND.SHEEP, 30.5, 30.5, -1, 6);
    spawnUnit(w, KIND.SHEEP, 33.5, 30.5, -1, 6);
    spawnUnit(w, KIND.WOLF, 31.5, 30.5, -1, 6);
    updateCulture(w);
    const lamb = spawnUnit(w, KIND.SHEEP, 30.9, 30.5, -1, 0);
    updateCulture(w);
    expect(motherOf(w, lamb)).toBe(ewe);
    expect(childrenOf(w, ewe)).toBe(1);
    expect(motherOf(w, ewe)).toBe(-1);
    expect(herdAround(w, ewe, 6)).toBe(2);
  });

  it('show in the inspect window', () => {
    const w = world();
    const ewe = spawnUnit(w, KIND.SHEEP, 30.5, 30.5, -1, 6);
    updateCulture(w);
    rebuildGrid(w);
    const info = inspectAt(w, 30.5, 30.5);
    expect(info).not.toBeNull();
    const i = info as NonNullable<typeof info>;
    expect(i.title).toBe(personName(w, ewe) + ' (Sheep)');
    expect(i.lines.some((l) => l.indexOf('Traits: ') === 0)).toBe(true);
    expect(i.lines).toContain('Alone');
  });
});

describe('lifespan editor', () => {
  it('lengthens and shortens a life within limits', () => {
    const w = world();
    const p = spawnUnit(w, KIND.HUMAN, 20.5, 20.5, -1, 30);
    w.units.maxAge[p] = 70;
    editUnit(w, p, 'longer');
    expect(w.units.maxAge[p]).toBe(90);
    for (let i = 0; i < 20; i++) editUnit(w, p, 'longer');
    expect(w.units.maxAge[p]).toBe(MAX_LIFESPAN);
    editUnit(w, p, 'shorter');
    expect(w.units.maxAge[p]).toBe(MAX_LIFESPAN - 20);
    for (let i = 0; i < 20; i++) editUnit(w, p, 'shorter');
    expect(w.units.maxAge[p]).toBe(31);
    w.units.age[p] = 5;
    editUnit(w, p, 'shorter');
    expect(w.units.maxAge[p]).toBe(MIN_LIFESPAN);
  });
});
