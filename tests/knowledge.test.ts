import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { setLaws } from '../src/sim/laws';
import { setAlliance } from '../src/sim/relations';
import { kingdomCulture } from '../src/sim/culture';
import { updateIndustry } from '../src/sim/industry';
import { applyEdit } from '../src/sim/edit';
import { tradeOre } from '../src/sim/trade';
import { knowledgeOf, addKnowledge, discoveriesOf, booksOf, knowledgeLines, knowledgeEffects, shareKnowledge, hasDiscovery, TEACH_AMOUNT } from '../src/sim/knowledge';

function kingdom(id: number): any {
  return {
    id,
    name: 'Realm' + id,
    race: 0,
    color: id,
    alive: true,
    cx: 20 + id * 5,
    cy: 30,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    stage: 0,
    stageDone: 0,
    popularity: 60,
    plan: [{ t: 9, v: 0, x: 50, y: 50, w: 1, s: 1, work: 3, st: 0, stage: 0, gen: true }],
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0, 0, 0],
    pop: 50,
    housing: 50,
    houses: 0,
    farms: 0,
  };
}

function world(): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(4, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

// a kingdom id whose culture is not scholarly, so the plain gains can be checked
function plainId(w: World): number {
  for (let id = 0; id < 200; id++) if (kingdomCulture(w, id) !== 'scholarly') return id;
  return 0;
}

const none = (): number[] => new Array(25).fill(0);

describe('knowledge', () => {
  it('grows with the people, and faster with a temple, a tavern and a market', () => {
    const w = world();
    const id = plainId(w);
    const kd = kingdom(id);
    knowledgeEffects(w, kd, none());
    expect(knowledgeOf(w, id)).toBeCloseTo(0.1, 5);
    const eff = none();
    eff[BX.TEMPLE] = 1;
    eff[BX.TAVERN] = 1;
    eff[BX.MARKET] = 1;
    const k2 = kingdom(id + 1);
    const id2 = id + 1;
    knowledgeEffects(w, k2, eff);
    const expected = (50 * 0.002 + 0.3 + 0.15 + 0.1) * (kingdomCulture(w, id2) === 'scholarly' ? 1.5 : 1);
    expect(knowledgeOf(w, id2)).toBeCloseTo(expected, 5);
  });

  it('unlocks discoveries in order, announces them and writes books', () => {
    const w = world();
    const id = plainId(w);
    const kd = kingdom(id);
    addKnowledge(w, id, 10);
    expect(discoveriesOf(w, id).map((d) => d.key)).toEqual(['writing']);
    expect(knowledgeEffects(w, kd, none())).toBe(2);
    expect(w.events.filter((e) => e.kind === 'discovery').length).toBe(1);
    knowledgeEffects(w, kd, none());
    expect(w.events.filter((e) => e.kind === 'discovery').length).toBe(1);
    addKnowledge(w, id, 120);
    expect(hasDiscovery(w, id, 'medicine')).toBe(true);
    expect(hasDiscovery(w, id, 'metallurgy')).toBe(false);
    expect(booksOf(w, id)).toBe(5 + Math.floor(knowledgeOf(w, id) / 60));
    const lines = knowledgeLines(w, kd);
    expect(lines[0]).toContain('Metallurgy at 140');
    expect(lines[1]).toContain('Writing');
    expect(lines[2]).toContain('books');
  });

  it('gives each discovery its bonus', () => {
    const w = world();
    const id = plainId(w);
    const kd = kingdom(id);
    addKnowledge(w, id, 260);
    const pop = knowledgeEffects(w, kd, none());
    expect(pop).toBe(2 + 3 + 3 + 2);
    expect(kd.food).toBeCloseTo(50 * 0.003 + 50 * 0.002, 5);
    expect(kd.stone).toBeCloseTo(50 * 0.003, 5);
    expect(kd.wood).toBeCloseTo(50 * 0.003, 5);
    expect(kd.iron).toBeCloseTo(0.05, 5);
  });

  it('passes from the kingdom that knows more to the one that knows less, by ship or by alliance', () => {
    const w = world();
    setLaws(w, { culture: true });
    const a = kingdom(0);
    const b = kingdom(1);
    w.kingdoms.push(a, b);
    addKnowledge(w, 0, 100);
    shareKnowledge(w, a, b);
    expect(knowledgeOf(w, 1)).toBe(3);
    addKnowledge(w, 1, 200);
    shareKnowledge(w, a, b);
    expect(knowledgeOf(w, 0)).toBeCloseTo(103, 5);
    const c = kingdom(2);
    w.kingdoms.push(c);
    tradeOre(w, a, c);
    expect(knowledgeOf(w, 2)).toBeCloseTo(3, 5);
    const off = world();
    off.kingdoms.push(kingdom(0), kingdom(1));
    addKnowledge(off, 0, 100);
    shareKnowledge(off, off.kingdoms[0], off.kingdoms[1]);
    expect(knowledgeOf(off, 1)).toBe(0);
    setAlliance(w, 0, 2, true);
  });

  it('grows in the economy only with the culture law on, and can be taught', () => {
    const w = world();
    const id = plainId(w);
    const kd = kingdom(id);
    // the kingdom must sit at its own place in the list of kingdoms
    for (let i = 0; i < id; i++) w.kingdoms.push({ ...kingdom(i), alive: false });
    w.kingdoms.push(kd);
    for (let i = 0; i < 4; i++) spawnUnit(w, KIND.HUMAN, 30.5 + i, 30.5, id, 20);
    updateIndustry(w);
    expect(knowledgeOf(w, id)).toBe(0);
    setLaws(w, { culture: true });
    updateIndustry(w);
    expect(knowledgeOf(w, id)).toBeGreaterThan(0);
    const before = knowledgeOf(w, id);
    applyEdit(w, { op: 'teach', unit: -1, kingdom: id });
    expect(knowledgeOf(w, id)).toBeCloseTo(before + TEACH_AMOUNT, 5);
  });
});
