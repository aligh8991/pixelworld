import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { updateIndustry } from '../src/sim/industry';
import { popularityBonus } from '../src/sim/bonus';
import { setLaws } from '../src/sim/laws';
import { updateRulers, rulerOf, traitFor } from '../src/sim/ruler';
import type { Trait } from '../src/sim/ruler';
import { taxLevel, cycleTax, taxLine } from '../src/sim/court';
import { tradeOre, orePrice, ORE_TRADES } from '../src/sim/trade';

function kingdom(id: number, x: number, extra: Record<string, number> = {}): any {
  return {
    id,
    name: 'Realm' + id,
    race: 0,
    color: id,
    alive: true,
    cx: x,
    cy: 30,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    stage: 0,
    stageDone: 0,
    popularity: 50,
    plan: [{ t: 9, v: 0, x: 50, y: 50, w: 1, s: 1, work: 3, st: 0, stage: 0, gen: true }],
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0],
    pop: 50,
    housing: 50,
    houses: 0,
    farms: 0,
    ...extra,
  };
}

function setup(): { w: World; kd: any } {
  const size = 64;
  const n = size * size;
  const w = emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  const kd = kingdom(0, 30);
  w.kingdoms.push(kd);
  for (let i = 0; i < 4; i++) spawnUnit(w, KIND.HUMAN, 30.5 + i, 30.5, 0, 20);
  return { w, kd };
}

// gives the first person the wanted trait by changing how they look, which the trait is hashed from
function crownWithTrait(w: World, trait: Trait): void {
  for (let look = 0; look < 256; look++) {
    w.units.look[0] = look;
    if (traitFor(w, 0) === trait) break;
  }
  updateRulers(w);
}

describe('taxes and rulers', () => {
  it('change nothing while the rulers law is off', () => {
    const { w, kd } = setup();
    updateIndustry(w);
    expect(kd.food).toBe(0);
    expect(popularityBonus[0]).toBe(0);
    expect(taxLine(w, kd)).toBe('');
  });

  it('collect normal taxes with no ruler, and follow the order of the player', () => {
    const { w, kd } = setup();
    setLaws(w, { rulers: true });
    expect(taxLevel(w, kd)).toBe(1);
    updateIndustry(w);
    expect(kd.food).toBeCloseTo(50 * 0.003, 5);
    expect(popularityBonus[0]).toBe(0);
    cycleTax(w, 0);
    expect(taxLevel(w, kd)).toBe(0);
    expect(taxLine(w, kd)).toContain('your order');
    const before = kd.wood;
    updateIndustry(w);
    expect(kd.wood).toBe(before);
    expect(popularityBonus[0]).toBe(3);
    cycleTax(w, 0);
    cycleTax(w, 0);
    expect(taxLevel(w, kd)).toBe(2);
    updateIndustry(w);
    expect(popularityBonus[0]).toBe(-3);
    cycleTax(w, 0);
    expect(taxLevel(w, kd)).toBe(1);
    expect(taxLine(w, kd)).toContain('ruler');
  });

  it('depend on the trait of the ruler', () => {
    const greedy = setup();
    setLaws(greedy.w, { rulers: true });
    crownWithTrait(greedy.w, 'greedy');
    expect((rulerOf(greedy.w, 0) as NonNullable<ReturnType<typeof rulerOf>>).trait).toBe('greedy');
    expect(taxLevel(greedy.w, greedy.kd)).toBe(2);
    const kind = setup();
    setLaws(kind.w, { rulers: true });
    crownWithTrait(kind.w, 'kind');
    expect(taxLevel(kind.w, kind.kd)).toBe(0);
    const wise = setup();
    setLaws(wise.w, { rulers: true });
    crownWithTrait(wise.w, 'wise');
    updateIndustry(wise.w);
    expect(wise.kd.food).toBeCloseTo(50 * 0.003 + 50 * 0.004, 5);
    const builder = setup();
    setLaws(builder.w, { rulers: true });
    crownWithTrait(builder.w, 'industrious');
    updateIndustry(builder.w);
    expect(builder.kd.wood).toBeCloseTo(50 * 0.003 + 50 * 0.003, 5);
    expect(builder.kd.stone).toBeCloseTo(50 * 0.003 + 50 * 0.002, 5);
  });
});

describe('ore trade', () => {
  it('moves one piece of ore for a third of the price in each of food, wood and stone', () => {
    const w = setup().w;
    const seller = kingdom(1, 10, { gems: 3, food: 5, wood: 5, stone: 5 });
    const buyer = kingdom(2, 50, { food: 100, wood: 100, stone: 100 });
    expect(tradeOre(w, seller, buyer)).toBe(true);
    const each = (ORE_TRADES[0].value * 1.4) / 3;
    expect(seller.gems).toBe(2);
    expect(buyer.gems).toBe(1);
    expect(buyer.food).toBeCloseTo(100 - each, 5);
    expect(seller.stone).toBeCloseTo(5 + each, 5);
    expect(w.events.some((e) => e.kind === 'trade')).toBe(true);
  });

  it('sells cheaper to a buyer with plenty, and never sells the reserve or to a broke buyer', () => {
    const w = setup().w;
    expect(orePrice(kingdom(3, 5, { gold: 20 }), ORE_TRADES[1])).toBeCloseTo(15 * 0.7, 5);
    expect(orePrice(kingdom(3, 5, { gold: 4 }), ORE_TRADES[1])).toBe(15);
    const reserve = kingdom(1, 10, { gems: 1, gold: 5, copper: 3 });
    expect(tradeOre(w, reserve, kingdom(2, 50, { food: 100, wood: 100, stone: 100 }))).toBe(false);
    const rich = kingdom(1, 10, { gems: 4 });
    expect(tradeOre(w, rich, kingdom(2, 50, { food: 1, wood: 1, stone: 1 }))).toBe(false);
    expect(rich.gems).toBe(4);
    expect(tradeOre(w, rich, rich)).toBe(false);
  });
});
