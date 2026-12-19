import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAIT, GENE } from '../src/shared/traits';
import { spawnUnit } from '../src/sim/units';
import { hasTrait, giveTrait, setGene, modsOf, inheritFrom, traitNames } from '../src/sim/traits';
import { flatWorld } from './helpers';

describe('traits and genes in the game', () => {
  it('give the same sums every time, also from the memory of them, for the same traits and genes', () => {
    const w = flatWorld(64, 3);
    const a = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    const b = spawnUnit(w, KIND.HUMAN, 12.5, 10.5, -1, 20);
    for (const i of [a, b]) {
      w.units.traits[i] = 0;
      w.units.genes[i] = 0;
      giveTrait(w, i, TRAIT.FAST);
      giveTrait(w, i, TRAIT.TOUGH);
      setGene(w, i, GENE.SPEED, 2);
    }
    const first = { ...modsOf(w, a) };
    expect(modsOf(w, b)).toEqual(first);
    expect(first.speed).toBeCloseTo(1.35);
    expect(first.health).toBeCloseTo(1.3);
    giveTrait(w, b, TRAIT.SLOW);
    expect(modsOf(w, b).speed).toBeCloseTo(0.85);
    expect(modsOf(w, a)).toEqual(first);
  });

  it('make the people of a crowd live shorter or longer, and long-lived ones live at least a quarter longer', () => {
    const w = flatWorld(64, 3);
    let long = 0;
    for (let k = 0; k < 300; k++) {
      const i = spawnUnit(w, KIND.HUMAN, 5.5 + (k % 50), 5.5 + Math.floor(k / 50) * 3, -1, 20);
      expect(w.units.maxAge[i]).toBeGreaterThan(60 * 0.6 - 0.01);
      expect(w.units.maxAge[i]).toBeLessThan(90 * 1.6 + 0.01);
      if (hasTrait(w, i, TRAIT.LONG_LIVED)) {
        long++;
        expect(w.units.maxAge[i]).toBeGreaterThanOrEqual(75 - 0.01);
      }
    }
    expect(long).toBeGreaterThan(0);
  });

  it('give a child a lifespan that follows the traits and genes it gets from its parents', () => {
    const w = flatWorld(64, 3);
    const mom = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 30);
    const dad = spawnUnit(w, KIND.HUMAN, 12.5, 10.5, -1, 30);
    for (const p of [mom, dad]) {
      w.units.traits[p] = 0;
      w.units.genes[p] = 0;
      giveTrait(w, p, TRAIT.LONG_LIVED);
      setGene(w, p, GENE.LIFESPAN, 3);
    }
    for (let k = 0; k < 40; k++) {
      const baby = spawnUnit(w, KIND.HUMAN, 20.5 + k * 0.3, 20.5, -1, 0);
      const base = w.units.maxAge[baby] / modsOf(w, baby).lifespan;
      inheritFrom(w, baby, mom, dad);
      expect(w.units.maxAge[baby]).toBeCloseTo(base * modsOf(w, baby).lifespan, 3);
    }
  });

  it('are named for the screen, in small letters and in the order of the catalog', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.traits[i] = 0;
    expect(traitNames(w, i)).toEqual([]);
    giveTrait(w, i, TRAIT.LAZY);
    giveTrait(w, i, TRAIT.STRONG);
    expect(traitNames(w, i)).toEqual(['strong', 'lazy']);
  });
});
