import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld, rebuildGrid } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { setLaws } from '../src/sim/laws';
import { opinionOf } from '../src/sim/relations';
import { inspectAt } from '../src/sim/step';
import { personName, personTraits, kingdomFaith, kingdomCulture, kingdomTongue, clanOf, motherOf, fatherOf, childrenOf, updateCulture, cultureEffects, moodWord, PIOUS_BONUS } from '../src/sim/culture';

function kingdom(id: number, x: number, race: number = 0): any {
  return {
    id,
    name: 'Realm' + id,
    race,
    color: 0,
    alive: true,
    cx: x,
    cy: 30,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    popularity: 60,
    plan: [],
    pop: 50,
    housing: 50,
  };
}

function world(): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(5, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('names, traits and kingdom culture', () => {
  it('are the same every time and follow the language of the race', () => {
    const w = world();
    w.kingdoms.push(kingdom(0, 20), kingdom(1, 40, KIND.ORC));
    const a = spawnUnit(w, KIND.HUMAN, 20.5, 30.5, 0, 20);
    const b = spawnUnit(w, KIND.ORC, 40.5, 30.5, 1, 20);
    expect(personName(w, a)).toBe(personName(w, a));
    expect(personName(w, a)).toMatch(/^[A-Z][a-z]+$/);
    expect(personName(w, b)).toMatch(/^[A-Z][a-z]+$/);
    const t = personTraits(w, a);
    expect(t.length).toBe(2);
    expect(t[0]).not.toBe(t[1]);
    expect(kingdomFaith(w, 0)).toBe(kingdomFaith(w, 0));
    expect(kingdomCulture(w, 1).length).toBeGreaterThan(3);
    expect(kingdomTongue(w, w.kingdoms[1])).toContain('Grakk');
    expect(kingdomTongue(w, w.kingdoms[0])).toContain('Valric');
  });
});

describe('families and clans', () => {
  it('give a newborn a mother, a father and the clan of the father', () => {
    const w = world();
    w.kingdoms.push(kingdom(0, 30));
    w.tick = 1000;
    const mom = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, 0, 25);
    const dad = spawnUnit(w, KIND.HUMAN, 34.5, 30.5, 0, 28);
    w.units.sex[mom] = 1;
    w.units.sex[dad] = 0;
    updateCulture(w);
    w.units.ty[mom] = 60;
    const kid = spawnUnit(w, KIND.HUMAN, 30.8, 30.5, 0, 0);
    updateCulture(w);
    expect(motherOf(w, kid)).toBe(mom);
    expect(fatherOf(w, kid)).toBe(dad);
    expect(childrenOf(w, mom)).toBe(1);
    expect(childrenOf(w, dad)).toBe(1);
    expect(clanOf(w, kid)).toBe(clanOf(w, dad));
    expect(motherOf(w, mom)).toBe(-1);
  });
});

describe('what the inspect window says', () => {
  it('names a person and lists their clan, traits, mood and faith', () => {
    const w = world();
    w.kingdoms.push(kingdom(0, 30));
    const p = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, 0, 20);
    updateCulture(w);
    rebuildGrid(w);
    const info = inspectAt(w, 30.5, 30.5);
    expect(info).not.toBeNull();
    const i = info as NonNullable<typeof info>;
    expect(i.title).toBe(personName(w, p) + ' (Human)');
    expect(i.lines.some((l) => l.indexOf('Clan ') === 0)).toBe(true);
    expect(i.lines.some((l) => l.indexOf('Mood: ') === 0)).toBe(true);
    expect(i.lines.some((l) => l.indexOf('Faith: ') === 0)).toBe(true);
    expect(['Joyful', 'Content', 'Uneasy', 'Miserable', 'Starving']).toContain(moodWord(w, p));
  });
});

describe('culture law', () => {
  it('gives each culture its bonus', () => {
    const w = world();
    const found: Record<string, number> = {};
    for (let id = 0; id < 400 && Object.keys(found).length < 4; id++) found[kingdomCulture(w, id)] = id;
    expect(Object.keys(found).length).toBe(4);
    const pious = kingdom(found.pious, 10);
    expect(cultureEffects(w, pious)).toBe(PIOUS_BONUS);
    const scholars = kingdom(found.scholarly, 10);
    expect(cultureEffects(w, scholars)).toBe(0);
    expect(scholars.food).toBeCloseTo(50 * 0.003, 5);
    const traders = kingdom(found.mercantile, 10);
    cultureEffects(w, traders);
    expect(traders.wood).toBeCloseTo(50 * 0.002, 5);
    const warriors = kingdom(found.martial, 10);
    cultureEffects(w, warriors);
    expect(warriors.stone).toBeCloseTo(50 * 0.0015, 5);
  });

  it('makes kingdoms of the same faith friends and others cooler, but only while it is on', () => {
    const w = world();
    for (let id = 0; id < 12; id++) w.kingdoms.push(kingdom(id, 10 + id));
    let same: number[] = [];
    let diff: number[] = [];
    for (let a = 0; a < 12; a++) {
      for (let b = a + 1; b < 12; b++) {
        if (same.length === 0 && kingdomFaith(w, a) === kingdomFaith(w, b)) same = [a, b];
        if (diff.length === 0 && kingdomFaith(w, a) !== kingdomFaith(w, b)) diff = [a, b];
      }
    }
    expect(same.length).toBe(2);
    expect(diff.length).toBe(2);
    w.tick = 100;
    updateCulture(w);
    expect(opinionOf(w, same[0], same[1])).toBe(0);
    setLaws(w, { culture: true });
    updateCulture(w);
    expect(opinionOf(w, same[0], same[1])).toBeCloseTo(0.5, 5);
    expect(opinionOf(w, diff[0], diff[1])).toBeCloseTo(-0.3, 5);
  });
});
