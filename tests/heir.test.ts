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

function rulerUnit(w: World, kingdom: number): number {
  const r = rulerOf(w, kingdom);
  return r ? r.unit : -1;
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
    expect(rulerUnit(w, a.id)).toBe(father);
    // twenty-five years later both children are grown up, and the oldest grown-up is the father's friend
    advance(w, 25);
    updateRulers(w);
    expect(u.age[other]).toBeGreaterThan(u.age[elder]);
    killUnit(w, father, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(elder);
    // the eldest dies as well: the younger child, a sister or brother of the ruler, is next, and the oldest grown-up is passed over again
    killUnit(w, elder, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(younger);
  });

  it('goes to the nearest kin when the ruler has no child: brothers and sisters, then the parents, and last the oldest grown-up', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 40, 50);
    const u = w.units;
    const grandfather = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 40);
    const stranger = spawnUnit(w, KIND.HUMAN, 47.5, 50.5, a.id, 20);
    const grandmother = spawnUnit(w, KIND.HUMAN, 41.5, 50.5, a.id, 30);
    u.sex[grandfather] = 0;
    u.sex[stranger] = 0;
    u.sex[grandmother] = 1;
    u.ty[grandmother] = 60;
    const ruler = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 1.0);
    const sibling = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 0.5);
    updateCulture(w);
    advance(w, 25);
    updateRulers(w);
    // the oldest grown-up is the father, then the eldest child, who has no children
    expect(rulerUnit(w, a.id)).toBe(grandfather);
    killUnit(w, grandfather, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(ruler);
    // no child: the sister or brother, and not the mother, who is older, and not the stranger
    killUnit(w, ruler, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(sibling);
    // no brother or sister left: the mother, and not the stranger who is no kin
    killUnit(w, sibling, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(grandmother);
    // no kin at all: the oldest grown-up of the capital
    killUnit(w, grandmother, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(stranger);
  });

  it('brings an heir from another village of the kingdom to the capital', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 20, 50);
    const b = createKingdom(w, KIND.HUMAN, 80, 50);
    b.kingdomId = a.id;
    const u = w.units;
    const father = spawnUnit(w, KIND.HUMAN, 20.5, 50.5, a.id, 70);
    const mother = spawnUnit(w, KIND.HUMAN, 21.5, 50.5, a.id, 45);
    u.sex[father] = 0;
    u.sex[mother] = 1;
    u.ty[mother] = 60;
    const child = spawnUnit(w, KIND.HUMAN, 20.5, 50.5, a.id, 1.0);
    const stranger = spawnUnit(w, KIND.HUMAN, 22.5, 50.5, a.id, 20);
    updateCulture(w);
    advance(w, 25);
    // the child has grown up and moved to the other village
    u.kingdom[child] = b.id;
    u.x[child] = 80.5;
    u.y[child] = 50.5;
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(father);
    killUnit(w, father, 'old age');
    updateRulers(w);
    expect(rulerUnit(w, a.id)).toBe(child);
    expect(u.kingdom[child]).toBe(a.id);
    expect(Math.hypot(u.x[child] - 20, u.y[child] - 50)).toBeLessThan(4);
    expect(stranger).toBeGreaterThanOrEqual(0);
  });
});
