import { describe, it, expect } from 'vitest';
import { KIND, JOB } from '../src/shared/constants';
import { step, applyBrush } from '../src/sim/step';
import { rulerOf, mayorOf } from '../src/sim/ruler';
import { isRanked } from '../src/sim/duties';
import { isSoldier } from '../src/sim/war';
import { clearingWorld } from './helpers';

describe('rulers and mayors at work', () => {
  it('never work or serve, and walk the village instead', () => {
    // a flat green map with trees and rocks around a clear middle, so there is work to do
    const w = clearingWorld(8, false);
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    const u = w.units;
    let prev = new Set<number>();
    let seen = 0;
    let walked = 0;
    for (let t = 0; t < 3000; t++) {
      step(w);
      const now = new Set<number>();
      for (const c of [rulerOf(w, 0), mayorOf(w, 0)]) {
        if (!c) continue;
        now.add(c.unit);
        // the first tick of a new ruler or mayor is the tick in which they may still be at work
        if (!prev.has(c.unit)) continue;
        seen++;
        const job = u.job[c.unit];
        expect(job >= JOB.WOOD && job <= JOB.BUILD).toBe(false);
        expect(job === JOB.WANDER && u.target[c.unit] <= -2).toBe(false);
        expect(isSoldier(c.unit)).toBe(false);
        expect(isRanked(w, c.unit)).toBe(true);
        if (u.moving[c.unit] === 1) walked++;
      }
      prev = now;
    }
    expect(seen).toBeGreaterThan(500);
    expect(walked).toBeGreaterThan(50);
  }, 120000);
});
