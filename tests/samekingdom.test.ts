import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { lawsOf } from '../src/sim/laws';
import { updatePolitics, playerUnally, politicsLines } from '../src/sim/politics';
import { opinionOf } from '../src/sim/relations';

function world(): World {
  const size = 140;
  const n = size * size;
  return emptyWorld(11, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('villages of one kingdom', () => {
  it('have no opinions of each other and no alliance to end, however long the game runs', () => {
    const w = world();
    lawsOf(w).politics = true;
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 55, 70);
    b.kingdomId = a.id;
    b.parent = a.id;
    const before = opinionOf(w, a.id, b.id);
    for (let i = 1; i <= 40; i++) {
      w.tick = i * 100;
      updatePolitics(w);
    }
    expect(opinionOf(w, a.id, b.id)).toBe(before);
  });

  it('are not ended as allies by the player, and are not listed as allies', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 55, 70);
    b.kingdomId = a.id;
    expect(playerUnally(w, a.id)).toBe(0);
    expect(politicsLines(w, a).some((l) => l.indexOf('Allies') === 0)).toBe(false);
  });
});
