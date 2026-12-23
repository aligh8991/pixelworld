import { describe, it, expect } from 'vitest';
import { KIND, B } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { isRanked } from '../src/sim/duties';
import { ACT, startRoutine, activityName } from '../src/sim/daily';
import { flatWorld } from './helpers';
import type { World, Kingdom } from '../src/sim/world';

// The daily routines: a villager on a stroll may go home to rest, drink and talk at the tavern or pray at the temple.

// a finished 2x2 building, as the game makes one: four pieces in the plan, one for each tile (v is the piece), and the building on every tile
function build(w: World, kd: Kingdom, t: number, x: number, y: number): void {
  for (let p = 0; p < 4; p++) {
    const px = x + (p & 1);
    const py = y + (p >> 1);
    kd.plan.push({ t, v: p, x: px, y: py, w: 0, s: 0, work: 1, st: 2, stage: 0, gen: false });
    w.bld[py * 64 + px] = t;
  }
}

function village(routines: boolean) {
  const w = flatWorld(64, 3);
  if (routines) setLaws(w, { routines: true });
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.food = 500;
  build(w, kd, B.HOUSE, 24, 24);
  build(w, kd, BX.TAVERN, 36, 28);
  for (let k = 0; k < 6; k++) spawnUnit(w, KIND.HUMAN, 30.5 + k, 30.5, kd.id, 20);
  return { w, kd };
}

// a villager who holds no office, after a short while for the offices to be given out
function commoner(w: World): number {
  for (let t = 0; t < 30; t++) step(w);
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] < 4 && !isRanked(w, i)) return i;
  return -1;
}

// runs the game until the person's task has this text, for at most this many ticks; true if it came
function until(w: World, i: number, text: string, ticks: number): boolean {
  for (let t = 0; t < ticks; t++) {
    step(w);
    if (activityName(w, i).indexOf(text) >= 0) return true;
  }
  return false;
}

describe('daily routines', () => {
  it('send a villager home to rest, where he heals a little, and then let him go', () => {
    const { w } = village(true);
    const i = commoner(w);
    expect(i).toBeGreaterThanOrEqual(0);
    w.units.hp[i] = 5;
    w.pathBudget = 14;
    expect(startRoutine(w, i, ACT.REST)).toBe(true);
    expect(activityName(w, i)).toBe('Heading home to rest');
    expect(until(w, i, 'Resting at home', 800)).toBe(true);
    const hpAtArrival = w.units.hp[i];
    for (let t = 0; t < 400 && activityName(w, i) !== ''; t++) step(w);
    expect(activityName(w, i)).toBe('');
    expect(w.units.hp[i]).toBeGreaterThan(hpAtArrival);
  });

  it('send a villager to the tavern when the village has one, and nowhere when it has no place for it', () => {
    const { w } = village(true);
    const i = commoner(w);
    w.pathBudget = 14;
    expect(startRoutine(w, i, ACT.SOCIAL)).toBe(true);
    expect(activityName(w, i)).toBe('Heading to the tavern');
    expect(until(w, i, 'Socializing at the tavern', 800)).toBe(true);
    // there is no temple in this village, so there is nowhere to pray
    w.pathBudget = 14;
    expect(startRoutine(w, i, ACT.PRAY)).toBe(false);
  });

  it('start by themselves with the law on, and never with it off', () => {
    const off = village(false);
    let seenOff = false;
    for (let t = 0; t < 3000; t++) {
      step(off.w);
      if (t % 5 === 0) for (let i = 0; i < off.w.units.count; i++) if (activityName(off.w, i) !== '') seenOff = true;
    }
    expect(seenOff).toBe(false);
    const on = village(true);
    let seenOn = false;
    for (let t = 0; t < 3000 && !seenOn; t++) {
      step(on.w);
      if (t % 5 === 0) for (let i = 0; i < on.w.units.count; i++) if (activityName(on.w, i) !== '') seenOn = true;
    }
    expect(seenOn).toBe(true);
  });
});
