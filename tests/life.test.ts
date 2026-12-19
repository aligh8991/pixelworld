import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAIT } from '../src/shared/traits';
import { pushEvent } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, killUnit } from '../src/sim/units';
import { hasTrait } from '../src/sim/traits';
import { updateCulture, gainTrait, chanceOf, personName, motherOf } from '../src/sim/culture';
import { record, chronicleOf, RECENT_MAX, MILESTONE_MAX } from '../src/sim/chronicle';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { flatWorld } from './helpers';

describe('the chronicle', () => {
  it('keeps the latest 400 entries and 100 milestones, and drops the oldest of each', () => {
    const w = flatWorld(64, 3);
    for (let k = 0; k < 450; k++) {
      w.tick = k;
      record(w, 'life', 'event ' + k, -1, 0, 0, false);
    }
    for (let k = 0; k < 120; k++) {
      w.tick = 1000 + k;
      record(w, 'ruler', 'milestone ' + k, -1, 0, 0, true);
    }
    const all = chronicleOf(w);
    expect(all.length).toBe(RECENT_MAX + MILESTONE_MAX);
    const life = all.filter((e) => e.kind === 'life');
    const big = all.filter((e) => e.kind === 'ruler');
    expect(life.length).toBe(RECENT_MAX);
    expect(life[0].tick).toBe(50);
    expect(big.length).toBe(MILESTONE_MAX);
    expect(big[0].tick).toBe(1020);
    for (let k = 1; k < all.length; k++) expect(all[k].tick).toBeGreaterThanOrEqual(all[k - 1].tick);
  });

  it('keeps the events of rulers where a flood of small events cannot push them out', () => {
    const w = flatWorld(64, 3);
    w.tick = 5;
    pushEvent(w, 'ruler', 'Queen Aelwen inherits the crown of Oakhold', 10, 10, 0);
    for (let k = 0; k < 600; k++) {
      w.tick = 10 + k;
      record(w, 'life', 'event ' + k, -1, 0, 0, false);
    }
    expect(chronicleOf(w).some((e) => e.text.indexOf('Queen Aelwen') >= 0)).toBe(true);
  });

  it('is saved with the world', () => {
    const w = flatWorld(64, 3);
    w.tick = 7;
    record(w, 'life', 'someone did something', 2, 5, 0, false);
    pushEvent(w, 'ruler', 'a crown', 1, 1, 0);
    const back = deserializeWorld(serializeWorld(w));
    expect(chronicleOf(back)).toEqual(chronicleOf(w));
  });
});

describe('life events', () => {
  it('have a chance that is the same every time for the same person and moment, and about as often as it says', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    let hits = 0;
    for (let k = 0; k < 1000; k++) {
      w.tick = k;
      const a = chanceOf(w, i, 11, 0.3);
      expect(chanceOf(w, i, 11, 0.3)).toBe(a);
      if (a) hits++;
      expect(chanceOf(w, i, 11, 0)).toBe(false);
      expect(chanceOf(w, i, 11, 1)).toBe(true);
    }
    expect(hits).toBeGreaterThan(240);
    expect(hits).toBeLessThan(360);
  });

  it('give a trait, take the opposite one away, and write it in the chronicle once', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.traits[i] = 0;
    gainTrait(w, i, TRAIT.COWARDLY, 'in a bad hour');
    expect(gainTrait(w, i, TRAIT.BRAVE, 'in battle')).toBe(true);
    expect(hasTrait(w, i, TRAIT.BRAVE)).toBe(true);
    expect(hasTrait(w, i, TRAIT.COWARDLY)).toBe(false);
    expect(gainTrait(w, i, TRAIT.BRAVE, 'in battle')).toBe(false);
    const lines = chronicleOf(w).filter((e) => e.text.indexOf('became brave') >= 0);
    expect(lines.length).toBe(1);
    expect(lines[0].text).toContain(personName(w, i));
    expect(lines[0].a).toBe(w.units.pid[i]);
  });

  it('turn some parents to faith when a child dies, and say so in the chronicle', () => {
    const w = flatWorld(100, 5);
    const a = createKingdom(w, KIND.HUMAN, 40, 50);
    const u = w.units;
    const parents: number[] = [];
    const kids: number[] = [];
    for (let k = 0; k < 40; k++) {
      const x = 10 + (k % 8) * 10;
      const y = 10 + Math.floor(k / 8) * 10;
      const dad = spawnUnit(w, KIND.HUMAN, x + 0.5, y + 0.5, a.id, 70);
      const mom = spawnUnit(w, KIND.HUMAN, x + 1.5, y + 0.5, a.id, 45);
      u.sex[dad] = 0;
      u.sex[mom] = 1;
      u.ty[mom] = 60;
      u.traits[dad] = 0;
      u.traits[mom] = 0;
      parents.push(dad, mom);
      kids.push(spawnUnit(w, KIND.HUMAN, x + 0.5, y + 0.5, a.id, 1.0));
    }
    updateCulture(w);
    for (let k = 0; k < 40; k++) expect(motherOf(w, kids[k])).toBe(parents[k * 2 + 1]);
    for (const kid of kids) killUnit(w, kid, 'wolf');
    updateCulture(w);
    let pious = 0;
    for (const p of parents) if (hasTrait(w, p, TRAIT.PIOUS)) pious++;
    expect(pious).toBeGreaterThan(6);
    expect(pious).toBeLessThan(40);
    expect(chronicleOf(w).filter((e) => e.text.indexOf('grief for a lost child') >= 0).length).toBe(pious);
  });

  it('harden some of the people who are starving, and write it in the chronicle', () => {
    const w = flatWorld(64, 3);
    const people: number[] = [];
    for (let k = 0; k < 200; k++) {
      const i = spawnUnit(w, KIND.HUMAN, 5.5 + (k % 50), 5.5 + Math.floor(k / 50) * 3, -1, 20);
      w.units.traits[i] = 0;
      w.units.hunger[i] = 90;
      people.push(i);
    }
    for (let c = 1; c <= 30; c++) {
      w.tick = c * 10;
      updateCulture(w);
    }
    let tough = 0;
    for (const i of people) if (hasTrait(w, i, TRAIT.TOUGH)) tough++;
    expect(tough).toBeGreaterThan(20);
    expect(tough).toBeLessThan(90);
    expect(chronicleOf(w).filter((e) => e.text.indexOf('surviving a famine') >= 0).length).toBe(tough);
  });
});
