/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { T, KIND, KIND_HP } from '../src/shared/constants';
import { TRAIT, GENE } from '../src/shared/traits';
import type { EditOp } from '../src/shared/protocol';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { applyEdit } from '../src/sim/edit';
import { updateWar, atWar, declareWar } from '../src/sim/war';
import { setAlliance, allied } from '../src/sim/relations';
import { knowledgeOf } from '../src/sim/knowledge';
import { taxLevel } from '../src/sim/court';
import { hasTrait, setGene, geneLevel } from '../src/sim/traits';
import { loadoutOf } from '../src/sim/loadout';
import { flatWorld } from './helpers';

// Every button of the windows that changes something sends one of the orders of EditOp (see protocol.ts), and the worker carries it out with applyEdit (see sim/edit.ts).
// An order that applyEdit does not know falls through to a change of a creature that does nothing, so a button could be dead and nothing would say so.
// This file has one check for every order: a small world, the order as the worker gets it, and the change it promises. The table is typed by EditOp,
// so an order that is added without a check here stops the typecheck, and the last test stops the tests when the table and the list in protocol.ts differ
// or when an order is named in no window at all. The sources are read as text through Vite (the project has no Node types, so no fs), as tests/uicolors.test.ts does.

function mockKingdom(id: number, x: number): any {
  return {
    id,
    name: 'Realm' + id,
    race: 0,
    color: id,
    alive: true,
    cx: x,
    cy: 48,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    stage: 0,
    stageDone: 0,
    popularity: 50,
    plan: [],
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0, 0, 0],
    pop: 12,
    housing: 12,
    houses: 0,
    farms: 0,
  };
}

// a green world with a kingdom at each of the given places along one line (as in tests/politics.test.ts)
function realms(xs: number[]): World {
  const size = 96;
  const n = size * size;
  const w = emptyWorld(3, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  updateWar(w);
  xs.forEach((x, i) => w.kingdoms.push(mockKingdom(i, x)));
  return w;
}

// one kingdom with land of its own around its middle and a crowd of grown-ups, so that a rebellion can start
function crowd(count: number): World {
  const w = realms([48]);
  const n = w.size;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 48, y - 48) <= 20) w.owner[y * n + x] = 0;
  for (let i = 0; i < count; i++) spawnUnit(w, KIND.HUMAN, 46 + (i % 4), 46 + Math.floor(i / 4), 0, 20);
  w.kingdoms[0].food = 100;
  return w;
}

// one grown person with no traits or genes, and a long life, in a world of their own
function person(): { w: World; i: number } {
  const w = flatWorld(64, 3);
  const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 30);
  w.units.traits[i] = 0;
  w.units.genes[i] = 0;
  w.units.maxAge[i] = 100;
  return { w, i };
}

// an order as the worker gets it: the creature or the kingdom it is about, and the name that some orders carry (a new name, or the number of a trait, gene, weapon or metal)
function order(w: World, op: EditOp, at: { unit?: number; kingdom?: number; name?: string }): void {
  applyEdit(w, { op, unit: at.unit === undefined ? -1 : at.unit, kingdom: at.kingdom === undefined ? -1 : at.kingdom, name: at.name });
}

const CHECKS: Record<EditOp, () => void> = {
  heal: () => {
    const { w, i } = person();
    w.units.hp[i] = 1;
    w.units.hunger[i] = 50;
    order(w, 'heal', { unit: i });
    expect(w.units.hp[i]).toBe(KIND_HP[KIND.HUMAN]);
    expect(w.units.hunger[i]).toBe(0);
  },
  feed: () => {
    const { w, i } = person();
    w.units.hunger[i] = 60;
    order(w, 'feed', { unit: i });
    expect(w.units.hunger[i]).toBe(0);
  },
  older: () => {
    const { w, i } = person();
    order(w, 'older', { unit: i });
    expect(w.units.age[i]).toBe(40);
  },
  younger: () => {
    const { w, i } = person();
    order(w, 'younger', { unit: i });
    expect(w.units.age[i]).toBe(20);
  },
  longer: () => {
    const { w, i } = person();
    order(w, 'longer', { unit: i });
    expect(w.units.maxAge[i]).toBe(120);
  },
  shorter: () => {
    const { w, i } = person();
    order(w, 'shorter', { unit: i });
    expect(w.units.maxAge[i]).toBe(80);
  },
  smite: () => {
    const { w, i } = person();
    order(w, 'smite', { unit: i });
    expect(w.units.alive[i]).toBe(0);
  },
  rename: () => {
    const w = realms([10, 20]);
    order(w, 'rename', { kingdom: 0, name: 'Zorbland' });
    expect(w.kingdoms[0].name).toBe('Zorbland');
  },
  gift: () => {
    const w = realms([10, 20]);
    order(w, 'gift', { kingdom: 0 });
    expect(w.kingdoms[0].food).toBe(50);
    expect(w.kingdoms[0].wood).toBe(50);
    expect(w.kingdoms[0].stone).toBe(30);
  },
  teach: () => {
    const w = realms([10, 20]);
    order(w, 'teach', { kingdom: 0 });
    expect(knowledgeOf(w, 0)).toBeCloseTo(30, 5);
  },
  tax: () => {
    const w = realms([10, 20]);
    const before = taxLevel(w, w.kingdoms[0]);
    order(w, 'tax', { kingdom: 0 });
    expect(taxLevel(w, w.kingdoms[0])).not.toBe(before);
  },
  war: () => {
    const w = realms([10, 20, 60]);
    order(w, 'war', { kingdom: 0 });
    expect(atWar(0, 1)).toBe(true);
  },
  peace: () => {
    const w = realms([10, 20, 60]);
    declareWar(w, 0, 1);
    expect(atWar(0, 1)).toBe(true);
    order(w, 'peace', { kingdom: 0 });
    expect(atWar(0, 1)).toBe(false);
  },
  ally: () => {
    const w = realms([10, 20, 60]);
    order(w, 'ally', { kingdom: 0 });
    expect(allied(w, 0, 1)).toBe(true);
  },
  unally: () => {
    const w = realms([10, 20, 60]);
    setAlliance(w, 0, 1, true);
    order(w, 'unally', { kingdom: 0 });
    expect(allied(w, 0, 1)).toBe(false);
  },
  rebel: () => {
    const w = crowd(12);
    order(w, 'rebel', { kingdom: 0 });
    expect(w.kingdoms.length).toBe(2);
  },
  givetrait: () => {
    const { w, i } = person();
    order(w, 'givetrait', { unit: i, name: String(TRAIT.STRONG) });
    expect(hasTrait(w, i, TRAIT.STRONG)).toBe(true);
  },
  taketrait: () => {
    const { w, i } = person();
    w.units.traits[i] = 1 << TRAIT.STRONG;
    order(w, 'taketrait', { unit: i, name: String(TRAIT.STRONG) });
    expect(hasTrait(w, i, TRAIT.STRONG)).toBe(false);
  },
  geneup: () => {
    const { w, i } = person();
    order(w, 'geneup', { unit: i, name: String(GENE.HEALTH) });
    expect(geneLevel(w, i, GENE.HEALTH)).toBe(1);
  },
  genedown: () => {
    const { w, i } = person();
    setGene(w, i, GENE.HEALTH, 2);
    order(w, 'genedown', { unit: i, name: String(GENE.HEALTH) });
    expect(geneLevel(w, i, GENE.HEALTH)).toBe(1);
  },
  setweapon: () => {
    const { w, i } = person();
    order(w, 'setweapon', { unit: i, name: '3' });
    const gear = loadoutOf(w, i);
    expect(gear && gear.weapon).toBe(3);
  },
  setmetal: () => {
    const { w, i } = person();
    order(w, 'setmetal', { unit: i, name: '2' });
    const gear = loadoutOf(w, i);
    expect(gear && gear.metal).toBe(2);
  },
  gearreset: () => {
    const { w, i } = person();
    order(w, 'setweapon', { unit: i, name: '3' });
    expect(loadoutOf(w, i)).not.toBeNull();
    order(w, 'gearreset', { unit: i });
    expect(loadoutOf(w, i)).toBeNull();
  },
};

const SOURCES = import.meta.glob('../src/ui/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PROTOCOL = import.meta.glob('../src/shared/protocol.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// the orders of EditOp, as they are written in protocol.ts
function listedOrders(): string[] {
  const text = PROTOCOL['../src/shared/protocol.ts'];
  expect(typeof text, 'protocol.ts was not found').toBe('string');
  const found = text.match(/export type EditOp =([^;]+);/);
  expect(found, 'the type EditOp was not found in protocol.ts').not.toBeNull();
  return ((found as RegExpMatchArray)[1].match(/'([a-z]+)'/g) || []).map((s) => s.slice(1, -1));
}

describe('the orders of the buttons', () => {
  for (const op of Object.keys(CHECKS) as EditOp[]) {
    it('the order ' + op + ' does what it says', () => {
      CHECKS[op]();
    });
  }

  it('are the same as the orders listed in protocol.ts', () => {
    const listed = listedOrders();
    expect(listed.length).toBeGreaterThan(0);
    expect(Object.keys(CHECKS).sort()).toEqual(listed.slice().sort());
  });

  it('are each named in some window, so none is left without a button', () => {
    const all = Object.keys(SOURCES).map((k) => SOURCES[k]).join('\n');
    for (const op of listedOrders()) {
      expect(all.indexOf("'" + op + "'") >= 0, 'no window sends the order ' + op).toBe(true);
    }
  });
});
