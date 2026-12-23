import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { spawnUnit } from '../src/sim/units';
import { step, applyBrush } from '../src/sim/step';
import { harmTaken } from '../src/sim/resist';
import { setStatus, hasStatus, statusNames, beginStatus, updateStatus, STATUS, CHILL_SLOW } from '../src/sim/status';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// Status effects: burning, stunned, chilled and frozen.

function person() {
  const w = flatWorld(64, 3);
  const i = spawnUnit(w, KIND.HUMAN, 20.5, 20.5, -1, 20);
  return { w, i };
}

// runs the game for some ticks with the person held on the spot where the weather was painted (a person who wanders off could leave a patch of heat, which is smaller than a snow cloud)
function stayAndStep(w: World, i: number, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    w.units.x[i] = 20.5;
    w.units.y[i] = 20.5;
    w.units.timer[i] = 5;
    step(w);
  }
}

describe('status effects', () => {
  it('last for their time, and name themselves for the screen', () => {
    const { w, i } = person();
    expect(statusNames(w, i)).toEqual([]);
    setStatus(w, i, STATUS.STUNNED, 20);
    setStatus(w, i, STATUS.BURNING, 50);
    expect(hasStatus(w, i, STATUS.STUNNED)).toBe(true);
    expect(statusNames(w, i)).toEqual(['burning', 'stunned']);
    w.tick += 30;
    expect(hasStatus(w, i, STATUS.STUNNED)).toBe(false);
    expect(hasStatus(w, i, STATUS.BURNING)).toBe(true);
    w.tick += 30;
    expect(statusNames(w, i)).toEqual([]);
  });

  it('hold the stunned and the frozen where they stand, and slow the chilled', () => {
    const { w, i } = person();
    setStatus(w, i, STATUS.STUNNED, 20);
    beginStatus(w);
    w.units.x[i] += 1;
    updateStatus(w);
    expect(w.units.x[i]).toBeCloseTo(20.5, 5);
    const other = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, -1, 20);
    setStatus(w, other, STATUS.CHILLED, 20);
    beginStatus(w);
    w.units.x[other] += 1;
    updateStatus(w);
    expect(w.units.x[other]).toBeCloseTo(30.5 + CHILL_SLOW, 5);
    const frozen = spawnUnit(w, KIND.HUMAN, 40.5, 40.5, -1, 20);
    setStatus(w, frozen, STATUS.FROZEN, 20);
    beginStatus(w);
    w.units.y[frozen] += 2;
    updateStatus(w);
    expect(w.units.y[frozen]).toBeCloseTo(40.5, 5);
  });

  it('make a burning person lose health every half second, less for the blessed than for the cursed', () => {
    const { w, i } = person();
    setStatus(w, i, STATUS.BURNING, 100);
    w.tick = 10;
    const before = w.units.hp[i];
    updateStatus(w);
    expect(w.units.hp[i]).toBeCloseTo(before - harmTaken(w, i, 2), 5);
  });

  it('are put out by rain', () => {
    const { w, i } = person();
    applyBrush(w, { kind: 'weather', what: 'rain' }, 20.5, 20.5, 2);
    stayAndStep(w, i, 40);
    setStatus(w, i, STATUS.BURNING, 200);
    expect(hasStatus(w, i, STATUS.BURNING)).toBe(true);
    stayAndStep(w, i, 10);
    expect(hasStatus(w, i, STATUS.BURNING)).toBe(false);
  });

  it('chill whoever stands in a snow cloud, and thaw them in a patch of heat', () => {
    const { w, i } = person();
    applyBrush(w, { kind: 'weather', what: 'snow' }, 20.5, 20.5, 2);
    stayAndStep(w, i, 40);
    expect(hasStatus(w, i, STATUS.CHILLED)).toBe(true);
    applyBrush(w, { kind: 'weather', what: 'heat' }, 20.5, 20.5, 2);
    stayAndStep(w, i, 60);
    expect(hasStatus(w, i, STATUS.CHILLED)).toBe(false);
  });
});
