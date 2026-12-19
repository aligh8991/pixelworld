import { describe, it, expect } from 'vitest';
import { T, KIND, YEAR_SEC, DT } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, killUnit } from '../src/sim/units';
import { updateCulture } from '../src/sim/culture';
import { updateRulers, rulerOf } from '../src/sim/ruler';

function world(): World {
  const size = 100;
  const n = size * size;
  return emptyWorld(5, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

// everyone is older by the years given, and the clock goes on with them (a person's family is kept by the time of their birth, see culture.ts)
function advance(w: World, years: number): void {
  w.tick += (years * YEAR_SEC) / DT;
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1) w.units.age[i] += years;
}

describe('the crown', () => {
  it('passes to the eldest grown child, then to a brother or a sister, and not to the oldest grown-up', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 40, 50);
    const u = w.units;
    const father = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 70);
    const other = spawnUnit(w, KIND.HUMAN, 46.5, 50.5, a.id, 60);
    const mother = spawnUnit(w, KIND.HUMAN, 41.5, 50.5, a.id, 45);
    u.sex[father] = 0;
    u.sex[other] = 0;
    u.sex[mother] = 1;
    // the mother has just given birth
    u.ty[mother] = 60;
    const elder = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 1.0);
    const younger = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 0.2);
    updateCulture(w);
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(father);
    // twenty-five years later both children are grown up, and the oldest grown-up is the father's friend
    advance(w, 25);
    updateRulers(w);
    expect(u.age[other]).toBeGreaterThan(u.age[elder]);
    killUnit(w, father, 'old age');
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(elder);
    // the eldest dies as well: the younger child is next, and the oldest grown-up is passed over again
    killUnit(w, elder, 'old age');
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(younger);
  });

  it('goes to the oldest grown-up of the capital when the ruler had no family', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 40, 50);
    const ids = [60, 50, 40].map((age, k) => spawnUnit(w, KIND.HUMAN, 40.5 + k * 0.3, 50.5, a.id, age));
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(ids[0]);
    killUnit(w, ids[0], 'old age');
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(ids[1]);
  });
});
