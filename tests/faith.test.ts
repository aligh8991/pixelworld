import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { kingdomFaith, kingdomCulture, kingdomTongue } from '../src/sim/culture';
import { flatWorld } from './helpers';

// Faith, culture and dialect belong to the kingdom: every village of a kingdom shares them.

describe('faith and culture of a kingdom', () => {
  it('are the same in every village of the kingdom, however many there are', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = flatWorld(64, seed);
      const capital = createKingdom(w, KIND.HUMAN, 10, 10);
      const kids: number[] = [];
      for (let i = 0; i < 4; i++) {
        const v = createKingdom(w, KIND.HUMAN, 20 + i * 8, 40);
        v.kingdomId = capital.id;
        v.parent = capital.id;
        kids.push(v.id);
      }
      const faith = kingdomFaith(w, capital.id);
      const culture = kingdomCulture(w, capital.id);
      const tongue = kingdomTongue(w, capital);
      for (const id of kids) {
        expect(kingdomFaith(w, id)).toBe(faith);
        expect(kingdomCulture(w, id)).toBe(culture);
        expect(kingdomTongue(w, w.kingdoms[id])).toBe(tongue);
      }
    }
  });

  it('still differ between kingdoms that are not one', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const w = flatWorld(64, seed);
      for (let i = 0; i < 4; i++) {
        const kd = createKingdom(w, KIND.HUMAN, 10 + i * 12, 20);
        seen.add(kingdomFaith(w, kd.id).name + '/' + kingdomCulture(w, kd.id));
      }
    }
    expect(seen.size).toBeGreaterThan(3);
  });
});
