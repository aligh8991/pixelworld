import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import type { World } from '../src/sim/world';
import { spawnUnit, killUnit } from '../src/sim/units';
import { personName } from '../src/sim/culture';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { flatWorld } from './helpers';

function spawn(w: World, x: number): number {
  return spawnUnit(w, KIND.HUMAN, x, 10.5, -1, 20);
}

describe('person numbers', () => {
  it('are never given to anyone else, even when the place in the list is used again', () => {
    const w = flatWorld(64, 3);
    const a = spawn(w, 10.5);
    const b = spawn(w, 12.5);
    const oldPid = w.units.pid[a];
    const oldSeed = w.units.nameSeed[a];
    expect(oldPid).toBeGreaterThan(0);
    expect(w.units.pid[b]).not.toBe(oldPid);
    killUnit(w, a, 'old age');
    const c = spawn(w, 14.5);
    expect(c).toBe(a);
    expect(w.units.pid[c]).toBeGreaterThan(w.units.pid[b]);
    expect(w.units.pid[c]).not.toBe(oldPid);
    expect(w.units.nameSeed[c]).not.toBe(oldSeed);
  });

  it('keep their names and numbers through a save and load, and the next number goes on from where it was', () => {
    const w = flatWorld(64, 3);
    for (let i = 0; i < 5; i++) spawn(w, 10.5 + i);
    killUnit(w, 1, 'old age');
    spawn(w, 20.5);
    const back = deserializeWorld(serializeWorld(w));
    expect(back.nextPid).toBe(w.nextPid);
    for (let i = 0; i < w.units.count; i++) {
      expect(back.units.pid[i]).toBe(w.units.pid[i]);
      expect(back.units.nameSeed[i]).toBe(w.units.nameSeed[i]);
      if (w.units.alive[i] === 1) expect(personName(back, i)).toBe(personName(w, i));
    }
    const n = spawn(back, 30.5);
    expect(back.units.pid[n]).toBe(w.nextPid);
  });
});
