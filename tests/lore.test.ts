import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TIER } from '../src/shared/look';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { setLaws } from '../src/sim/laws';
import { tiersOf, attackOf, takenOf, CARPENTRY_POWER, METALLURGY_POWER, MASONRY_TAKEN } from '../src/sim/arms';
import { addKnowledge, knowledgeOf, knowledgeEffects, booksOf, BASE_GAIN, BOOK_SPEED } from '../src/sim/knowledge';
import { kingdomCulture } from '../src/sim/culture';
import { flatWorld } from './helpers';

// With the culture law on, the arms of a kingdom follow what it knows, and the books of its library make it learn faster.

function village(copper: number) {
  const w = flatWorld(64, 3);
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.copper = copper;
  return { w, kd };
}

describe('lore and arms', () => {
  it('lets a kingdom work copper only when it has found masonry, with the culture law on', () => {
    const { w, kd } = village(5);
    expect(tiersOf(w)[kd.id]).toBe(TIER.COPPER);
    w.tick += 30;
    setLaws(w, { culture: true });
    expect(tiersOf(w)[kd.id]).toBe(TIER.WOOD);
    addKnowledge(w, kd.id, 50);
    w.tick += 30;
    expect(tiersOf(w)[kd.id]).toBe(TIER.COPPER);
  });

  it('makes soldiers hit harder with carpentry and metallurgy, and take less with masonry, only with the law on', () => {
    const { w, kd } = village(0);
    const i = spawnUnit(w, KIND.HUMAN, 20.5, 22.5, kd.id, 20);
    addKnowledge(w, kd.id, 150);
    const plainHit = attackOf(w, i);
    const plainTaken = takenOf(w, i);
    setLaws(w, { culture: true });
    const hit = attackOf(w, i) / plainHit;
    expect(hit).toBeGreaterThanOrEqual(METALLURGY_POWER - 1e-9);
    expect(hit).toBeLessThanOrEqual(METALLURGY_POWER * CARPENTRY_POWER + 1e-9);
    expect(takenOf(w, i) / plainTaken).toBeCloseTo(MASONRY_TAKEN, 9);
  });

  it('makes a kingdom learn faster for every book of its library', () => {
    const w = flatWorld(64, 3);
    let id = 0;
    for (let k = 0; k < 200; k++) {
      if (kingdomCulture(w, k) !== 'scholarly') {
        id = k;
        break;
      }
    }
    const kd: any = { id, name: 'Realm', cx: 20, cy: 20, pop: 50, food: 0, wood: 0, stone: 0, iron: 0 };
    const none = new Array(25).fill(0);
    addKnowledge(w, id, 120);
    const books = booksOf(w, id);
    expect(books).toBe(7);
    const before = knowledgeOf(w, id);
    knowledgeEffects(w, kd, none);
    // writing makes it learn a fifth faster, and seven books another seven hundredths
    expect(knowledgeOf(w, id) - before).toBeCloseTo(50 * BASE_GAIN * 1.2 * (1 + books * BOOK_SPEED), 6);
  });
});
