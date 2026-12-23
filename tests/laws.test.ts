import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { lawsOf, setLaws, lawOn, DEFAULT_LAWS } from '../src/sim/laws';
import { LAW_LIST, LAW_KEYS, LAW_GROUPS, loadLaws } from '../src/ui/lawList';
import { declareWar, conquer, atWar } from '../src/sim/war';
import { flatWorld } from './helpers';

// The laws of the world: the laws of war, growth and life, and the laws screen that lists them in sections.

const ALL_LAWS = ['aging', 'births', 'breakaway', 'conquest', 'crafting', 'culture', 'disasters', 'expansion', 'fire', 'fishing', 'harm', 'hunger', 'hunting', 'politics', 'raids', 'routines', 'rulers', 'wanderers', 'wars', 'weather'];

describe('world laws', () => {
  it('have a switch and a section in the laws screen for each law, and all of them are on at first but the random disasters', () => {
    const keys = LAW_LIST.map((l) => l.key).sort();
    expect(keys).toEqual(LAW_KEYS.slice().sort());
    for (const l of LAW_LIST) {
      expect(LAW_GROUPS).toContain(l.group);
      expect(l.label.length).toBeGreaterThan(0);
      expect(l.hint.length).toBeGreaterThan(0);
    }
    for (const g of LAW_GROUPS) expect(LAW_LIST.some((l) => l.group === g)).toBe(true);
    const laws = loadLaws();
    for (const k of LAW_KEYS) expect(laws[k]).toBe(k !== 'disasters');
  });

  it('have a value in a bare world for every law: on, except the rulers, politics, culture, random disasters, daily routines, hunting, fishing and crafting', () => {
    const w = flatWorld(64, 3);
    for (const k of ['fire', 'weather', 'harm', 'wars', 'conquest', 'raids', 'expansion', 'breakaway', 'wanderers', 'aging', 'births', 'hunger'] as const) expect(lawOn(w, k)).toBe(true);
    for (const k of ['rulers', 'politics', 'culture', 'disasters', 'routines', 'hunting', 'fishing', 'crafting'] as const) expect(lawOn(w, k)).toBe(false);
    // every law is named, with a value, and there are no others
    expect(Object.keys(DEFAULT_LAWS).sort()).toEqual(ALL_LAWS);
    expect(Object.keys(lawsOf(w)).sort()).toEqual(ALL_LAWS);
    for (const k of ALL_LAWS) expect(typeof lawsOf(w)[k as keyof typeof DEFAULT_LAWS]).toBe('boolean');
  });

  it('are changed by an order that names only the laws it changes, and the others stay as they were', () => {
    const w = flatWorld(64, 3);
    setLaws(w, { fire: false });
    expect(lawOn(w, 'fire')).toBe(false);
    expect(lawOn(w, 'weather')).toBe(true);
    setLaws(w, { wars: false });
    expect(lawOn(w, 'wars')).toBe(false);
    setLaws(w, { wars: true });
    expect(lawOn(w, 'wars')).toBe(true);
    setLaws(w, { disasters: true, routines: true, hunting: true, fishing: true, crafting: true });
    expect(lawOn(w, 'disasters')).toBe(true);
    expect(lawOn(w, 'routines')).toBe(true);
    expect(lawOn(w, 'hunting')).toBe(true);
    expect(lawOn(w, 'fishing')).toBe(true);
    expect(lawOn(w, 'crafting')).toBe(true);
    // the laws of one world do not leak into the next
    expect(lawOn(flatWorld(64, 3), 'disasters')).toBe(false);
    expect(lawOn(flatWorld(64, 3), 'fire')).toBe(true);
  });

  it('leave the war button working and conquest itself alone when they are off', () => {
    const w = flatWorld(64, 3);
    const a = createKingdom(w, KIND.HUMAN, 10, 10);
    const b = createKingdom(w, KIND.ORC, 50, 50);
    setLaws(w, { wars: false, conquest: false, raids: false });
    // the player's war and a village taken by hand are not the business of these laws
    expect(declareWar(w, a.id, b.id)).toBe(true);
    expect(atWar(a.id, b.id)).toBe(true);
    expect(conquer(w, a.id, b.id)).toBe(true);
  });
});
