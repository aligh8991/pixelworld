import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { updateDisasters, randomDisaster, effectsOf } from '../src/sim/disaster';
import { flatWorld } from './helpers';

// The laws of life (aging, hunger, births) and the random disasters.

function oneAdult(laws: Record<string, boolean>) {
  const w = flatWorld(64, 3);
  setLaws(w, laws);
  const i = spawnUnit(w, KIND.HUMAN, 32.5, 32.5, -1, 30);
  w.units.maxAge[i] = 1000;
  return { w, i };
}

describe('laws of life', () => {
  it('let a grown person grow older, but not with the aging law off', () => {
    const on = oneAdult({});
    for (let t = 0; t < 4000; t++) step(on.w);
    expect(on.w.units.alive[on.i]).toBe(1);
    expect(on.w.units.age[on.i]).toBeGreaterThan(30);
    const off = oneAdult({ aging: false });
    for (let t = 0; t < 4000; t++) step(off.w);
    expect(off.w.units.alive[off.i]).toBe(1);
    expect(off.w.units.age[off.i]).toBe(30);
  });

  it('keep everyone fed with the hunger law off', () => {
    const off = oneAdult({ hunger: false });
    for (let t = 0; t < 4000; t++) step(off.w);
    expect(off.w.units.alive[off.i]).toBe(1);
    expect(off.w.units.hunger[off.i]).toBe(0);
  });
});

describe('random disasters', () => {
  it('strike by themselves only with the law on, and say so in the history', () => {
    const quiet = flatWorld(64, 3);
    for (let t = 1; t <= 3000; t++) {
      quiet.tick = t * 100;
      updateDisasters(quiet);
    }
    expect(quiet.events.filter((e) => e.text.indexOf('Disaster:') === 0).length).toBe(0);
    expect(effectsOf(quiet).length).toBe(0);
    const wild = flatWorld(64, 3);
    setLaws(wild, { disasters: true });
    for (let t = 1; t <= 3000; t++) {
      wild.tick = t * 100;
      updateDisasters(wild);
    }
    expect(wild.events.filter((e) => e.text.indexOf('Disaster:') === 0).length).toBeGreaterThan(10);
  });

  it('can be started by hand and strike dry land', () => {
    const w = flatWorld(64, 3);
    expect(randomDisaster(w)).toBe(true);
    expect(w.events.some((e) => e.text.indexOf('Disaster:') === 0)).toBe(true);
  });
});
