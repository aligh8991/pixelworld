import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { playerWar } from '../src/sim/politics';
import { atWar } from '../src/sim/war';
import { flatWorld } from './helpers';

describe('the War button of a kingdom', () => {
  it('sends the kingdom to war with the nearest other kingdom, not with a village of its own kingdom', () => {
    const w = flatWorld(140, 11);
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const village = createKingdom(w, KIND.HUMAN, 40, 70);
    village.kingdomId = a.id;
    const foe = createKingdom(w, KIND.HUMAN, 100, 70);
    expect(playerWar(w, a.id)).toBe(true);
    expect(atWar(a.id, foe.id)).toBe(true);
    expect(atWar(a.id, village.id)).toBe(false);
  });

  it('finds no one to fight when the only other village is of its own kingdom', () => {
    const w = flatWorld(140, 11);
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const village = createKingdom(w, KIND.HUMAN, 40, 70);
    village.kingdomId = a.id;
    expect(playerWar(w, a.id)).toBe(false);
    expect(atWar(a.id, village.id)).toBe(false);
  });
});
