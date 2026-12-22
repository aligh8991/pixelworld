import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { updateCulture, spouseOf, clanOf, personName } from '../src/sim/culture';
import { personLines } from '../src/sim/portrait';
import { rebuildGrid } from '../src/sim/world';
import { flatWorld } from './helpers';

describe('the clan of a wife', () => {
  it('becomes the clan of her husband when they marry', () => {
    const w = flatWorld(48);
    const kd = createKingdom(w, KIND.HUMAN, 24, 24);
    const u = w.units;
    const man = spawnUnit(w, KIND.HUMAN, 24, 24, kd.id, 30);
    u.sex[man] = 0;
    // look for a woman whose clan differs from his, and keep the others far away so they cannot marry him
    let woman = -1;
    for (let k = 0; k < 20 && woman < 0; k++) {
      const c = spawnUnit(w, KIND.HUMAN, 45, 45, kd.id, 30);
      u.sex[c] = 1;
      if (clanOf(w, c) !== clanOf(w, man)) woman = c;
    }
    expect(woman).toBeGreaterThanOrEqual(0);
    u.x[woman] = 25;
    u.y[woman] = 24;
    for (let t = 1; t <= 200; t++) {
      w.tick = t * 100;
      rebuildGrid(w);
      updateCulture(w);
    }
    expect(spouseOf(w, woman)).toBe(man);
    expect(clanOf(w, woman)).toBe(clanOf(w, man));
  });
});

describe('the window of a parent', () => {
  it('names the living children, with their ages', () => {
    const w = flatWorld(100, 5);
    const kd = createKingdom(w, KIND.HUMAN, 40, 50);
    const u = w.units;
    const father = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, kd.id, 70);
    const mother = spawnUnit(w, KIND.HUMAN, 41.5, 50.5, kd.id, 45);
    u.sex[father] = 0;
    u.sex[mother] = 1;
    u.ty[mother] = 60;
    const baby = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, kd.id, 1.0);
    updateCulture(w);
    for (const parent of [mother, father]) {
      const lines = personLines(w, parent);
      expect(lines).toContain('Children: 1');
      const kid = lines.filter((l) => l.indexOf('Son ') === 0 || l.indexOf('Daughter ') === 0);
      expect(kid.length).toBe(1);
      expect(kid[0]).toContain(personName(w, baby));
      expect(kid[0]).toMatch(/, age 1$/);
    }
  });
});
