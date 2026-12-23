import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, killUnit } from '../src/sim/units';
import { updateRulers, rulerOf, rulerStyle, houseOf, houseYears, roman, exportRulers, importRulers } from '../src/sim/ruler';
import { flatWorld } from './helpers';

// A ruler belongs to a house, and the house, how long it has held the throne and the number of a ruler who shares a name are kept with the ruler.

function village() {
  const w = flatWorld(64, 3);
  const kd = createKingdom(w, KIND.HUMAN, 30, 30);
  for (let i = 0; i < 3; i++) spawnUnit(w, KIND.HUMAN, 30.5 + i, 31.5, kd.id, 20 + i * 2);
  return { w, kd };
}

describe('dynasties', () => {
  it('write numbers as Roman numerals', () => {
    expect(roman(1)).toBe('I');
    expect(roman(2)).toBe('II');
    expect(roman(4)).toBe('IV');
    expect(roman(9)).toBe('IX');
    expect(roman(14)).toBe('XIV');
  });

  it('give a crowned ruler a house, a number and the year the house took the throne', () => {
    const { w, kd } = village();
    updateRulers(w);
    const r = rulerOf(w, kd.id);
    expect(r).toBeDefined();
    expect(r && r.house).toBeGreaterThanOrEqual(0);
    expect(r && r.ordinal).toBe(1);
    expect(r && r.since).toBe(w.tick);
    expect(houseOf(w, kd.id)).toBeDefined();
    expect(rulerStyle(w, kd.id)).toContain(' of House ');
    expect(houseYears(w, kd.id)).toBe(0);
    w.tick += 240;
    expect(houseYears(w, kd.id)).toBe(2);
  });

  it('count the rulers who share a name, and go on from the ruler on the throne after a save', () => {
    const { w, kd } = village();
    updateRulers(w);
    const first = rulerOf(w, kd.id);
    expect(first).toBeDefined();
    const firstName = first ? first.name : '';
    killUnit(w, first ? first.unit : 0, 'old age');
    updateRulers(w);
    const second = rulerOf(w, kd.id);
    expect(second).toBeDefined();
    expect(second && second.unit).not.toBe(first && first.unit);
    expect(second && second.ordinal).toBe(second && second.name === firstName ? 2 : 1);
    const saved = exportRulers(w);
    expect(saved.length).toBe(1);
    expect(saved[0].house).toBe(second && second.house);
    expect(saved[0].since).toBe(second && second.since);
    importRulers(w, saved);
    const back = rulerOf(w, kd.id);
    expect(back && back.ordinal).toBe(second && second.ordinal);
    expect(back && back.house).toBe(second && second.house);
  });

  it('keep working for a ruler from an older save, who has no house', () => {
    const { w, kd } = village();
    updateRulers(w);
    const r = rulerOf(w, kd.id);
    const old = exportRulers(w).map((x) => ({ kingdom: x.kingdom, unit: x.unit, name: x.name, trait: x.trait, crowned: x.crowned }));
    importRulers(w, old);
    expect(rulerOf(w, kd.id)).toBeDefined();
    expect(houseOf(w, kd.id)).toBeUndefined();
    expect(houseYears(w, kd.id)).toBe(-1);
    expect(rulerStyle(w, kd.id)).toBe(r ? r.name : '');
  });
});
