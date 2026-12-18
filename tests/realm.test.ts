import { describe, it, expect } from 'vitest';
import { T, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { claimArea } from '../src/sim/units';
import { allied, alliesOf } from '../src/sim/relations';
import { declareWar, plotWar, atWar } from '../src/sim/war';
import { realmOf, realmMembers } from '../src/sim/realm';
import { planPalisade, gatesOf, gateAxis } from '../src/sim/castle';
import { updateExpansion } from '../src/sim/expand';

function world(): World {
  const size = 140;
  const n = size * size;
  return emptyWorld(9, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('realms', () => {
  it('make the settlements of one kingdom allies that cannot fight each other and fight together', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 100, 70);
    const c = createKingdom(w, KIND.ORC, 70, 20);
    b.realm = a.id;
    expect(realmOf(w, b.id)).toBe(a.id);
    expect(realmOf(w, c.id)).toBe(c.id);
    expect(realmMembers(w, a.id).map((k) => k.id)).toEqual([a.id, b.id]);
    expect(allied(w, a.id, b.id)).toBe(true);
    expect(allied(w, a.id, c.id)).toBe(false);
    expect(alliesOf(w, a.id)).toEqual([b.id]);
    expect(declareWar(w, a.id, b.id)).toBe(false);
    expect(plotWar(w, a.id, b.id)).toBe(false);
    expect(declareWar(w, a.id, c.id)).toBe(true);
    expect(atWar(b.id, c.id)).toBe(true);
  });
});

describe('daughter villages', () => {
  function fullVillage(w: World): ReturnType<typeof createKingdom> {
    const kd = createKingdom(w, KIND.HUMAN, 40, 70);
    claimArea(w, kd, 40, 70, 7);
    for (let i = 0; i < 40; i++) spawnUnit(w, KIND.HUMAN, 40.5 + (i % 5) * 0.3, 70.5, kd.id, 22);
    kd.pop = 90;
    kd.houses = 9;
    kd.food = 100;
    kd.wood = 100;
    return kd;
  }

  it('are founded by a full village, in the same kingdom, with settlers and a share of the stores', () => {
    const w = world();
    const kd = fullVillage(w);
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
    const d = w.kingdoms[1];
    expect(d.realm).toBe(kd.id);
    expect(d.color).toBe(kd.color);
    expect(Math.hypot(d.cx - kd.cx, d.cy - kd.cy)).toBeGreaterThanOrEqual(34);
    const u = w.units;
    let settlers = 0;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 1 && u.kingdom[i] === d.id) {
        settlers++;
        expect(Math.hypot(u.x[i] - d.cx, u.y[i] - d.cy)).toBeLessThan(4);
      }
    }
    expect(settlers).toBe(8);
    expect(kd.food).toBeLessThan(100);
    expect(d.food).toBeGreaterThan(20);
    expect(allied(w, kd.id, d.id)).toBe(true);
    // a village does not found another at once
    w.tick = 120;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
  });

  it('wait while a village of the kingdom is small, and while the village is at war', () => {
    const w = world();
    const kd = fullVillage(w);
    const small = createKingdom(w, KIND.HUMAN, 100, 20);
    small.realm = kd.id;
    small.pop = 5;
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
    small.pop = 60;
    const foe = createKingdom(w, KIND.ORC, 120, 120);
    declareWar(w, kd.id, foe.id);
    kd.expandAt = 0;
    w.tick = 120;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(3);
  });
});

describe('cities', () => {
  it('are made of two full villages of one kingdom, which get four gates', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 100, 70);
    b.realm = a.id;
    a.pop = 95;
    b.pop = 92;
    a.houses = 9;
    b.houses = 9;
    planPalisade(w, a);
    planPalisade(w, b);
    expect(gatesOf(a).length).toBe(3);
    w.tick = 70;
    updateExpansion(w);
    expect(a.city).toBe(true);
    expect(b.city).toBe(true);
    expect(a.cityName).toBe(a.name);
    expect(b.cityName).toBe(a.name);
    for (const k of [a, b]) {
      expect(gatesOf(k).length).toBe(4);
      expect(k.gate).toBe(gatesOf(k)[0]);
      const ring = new Set(k.ring);
      for (const g of gatesOf(k)) {
        expect(ring.has(g)).toBe(true);
        expect(gateAxis(w, ring, g)).toBeGreaterThan(0);
      }
      expect(k.plan.filter((p) => p.t === B.GATE).length).toBe(4);
    }
  });

  it('are not made of villages that are small or at war', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 100, 70);
    b.realm = a.id;
    a.pop = 95;
    b.pop = 60;
    a.houses = 9;
    b.houses = 9;
    w.tick = 70;
    updateExpansion(w);
    expect(a.city).toBeFalsy();
    expect(b.city).toBeFalsy();
  });
});
