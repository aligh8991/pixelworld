import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { lawsOf, setLaws, lawOn, DEFAULT_LAWS } from '../src/sim/laws';
import { LAW_LIST, LAW_KEYS, LAW_GROUPS, loadLaws } from '../src/ui/lawList';
import { declareWar, conquer, atWar } from '../src/sim/war';
import { flatWorld } from './helpers';

// The laws of the world: the laws of war, growth and life, and the laws screen that lists them in sections.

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

  it('are on in a bare world except the three that came later and the random disasters, and a law that is not named counts as on', () => {
    const w = flatWorld(64, 3);
    for (const k of ['fire', 'weather', 'harm', 'wars', 'conquest', 'raids', 'expansion', 'breakaway', 'wanderers', 'aging', 'births', 'hunger'] as const) expect(lawOn(w, k)).toBe(true);
    for (const k of ['rulers', 'politics', 'culture', 'disasters'] as const) expect(lawOn(w, k)).toBe(false);
    expect(DEFAULT_LAWS.wars).toBe(true);
    // an older order or save names only some laws
    setLaws(w, { fire: false });
    expect(lawOn(w, 'fire')).toBe(false);
    delete lawsOf(w).wars;
    expect(lawOn(w, 'wars')).toBe(true);
    setLaws(w, { wars: false });
    expect(lawOn(w, 'wars')).toBe(false);
    // random disasters are the one law that counts as off when it is not named
    delete lawsOf(w).disasters;
    expect(lawOn(w, 'disasters')).toBe(false);
    setLaws(w, { disasters: true });
    expect(lawOn(w, 'disasters')).toBe(true);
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
