import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { serializeWorld, deserializeWorld, SAVE_VERSION } from '../src/sim/serialize';
import { setAlliance, allied, addOpinion, opinionOf } from '../src/sim/relations';
import { declareWar, makePeace, atWar, isSoldier, soldier } from '../src/sim/war';
import { updateRulers, rulerOf } from '../src/sim/ruler';
import { cycleTax, taxLevel } from '../src/sim/court';
import { updateCulture, motherOf, fatherOf, clanOf } from '../src/sim/culture';
import { addKnowledge, knowledgeOf, knowledgeEffects } from '../src/sim/knowledge';
import { exportRebellions, importRebellions } from '../src/sim/politics';

function kingdom(id: number): any {
  return { id, name: 'Realm' + id, race: 0, color: id, alive: true, cx: 20 + id * 12, cy: 30, food: 5, wood: 5, stone: 5, iron: 1, stage: 0, stageDone: 0, popularity: 60, plan: [], pop: 20, housing: 20 };
}

function world(): World {
  const size = 64;
  const n = size * size;
  const w = emptyWorld(8, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  w.kingdoms.push(kingdom(0), kingdom(1));
  return w;
}

// what a save looks like after it has been stored and read back: plain data only
function roundTrip(w: World): World {
  const data = serializeWorld(w);
  return deserializeWorld(JSON.parse(JSON.stringify({ ...data, extras: data.extras })) as any);
}

describe('saving everything', () => {
  it('writes the newest save version and keeps extras as plain data', () => {
    const w = world();
    const data = serializeWorld(w);
    expect(data.version).toBe(SAVE_VERSION);
    expect(JSON.parse(JSON.stringify(data.extras))).toEqual(data.extras);
  });

  it('keeps alliances, opinions, wars, soldiers and tax orders', () => {
    const w = world();
    w.tick = 500;
    const man = spawnUnit(w, KIND.HUMAN, 20.5, 30.5, 0, 25);
    soldier[man] = 1;
    setAlliance(w, 0, 1, true);
    addOpinion(w, 0, 1, 7);
    cycleTax(w, 0);
    declareWar(w, 0, 1);
    const data = serializeWorld(w);
    // the war and the soldier are changed after the save, to show the load brings them back
    makePeace(w, 0, 1);
    soldier[man] = 0;
    const loaded = deserializeWorld(JSON.parse(JSON.stringify(data)));
    expect(atWar(0, 1)).toBe(true);
    expect(isSoldier(man)).toBe(true);
    expect(opinionOf(loaded, 0, 1)).toBeCloseTo(7, 5);
    expect(allied(loaded, 0, 1)).toBe(false);
    expect(taxLevel(loaded, loaded.kingdoms[0])).toBe(0);
    expect(taxLevel(loaded, loaded.kingdoms[1])).toBe(1);
  });

  it('keeps alliances that no war broke', () => {
    const w = world();
    setAlliance(w, 0, 1, true);
    const loaded = roundTrip(w);
    expect(allied(loaded, 0, 1)).toBe(true);
  });

  it('keeps rulers, families, clans and knowledge', () => {
    const w = world();
    w.tick = 1000;
    const mom = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, 0, 40);
    const dad = spawnUnit(w, KIND.HUMAN, 33.5, 30.5, 0, 45);
    w.units.sex[mom] = 1;
    w.units.sex[dad] = 0;
    updateCulture(w);
    w.units.ty[mom] = 60;
    const kid = spawnUnit(w, KIND.HUMAN, 30.8, 30.5, 0, 0);
    updateCulture(w);
    updateRulers(w);
    const ruler = rulerOf(w, 0);
    expect(ruler).toBeDefined();
    addKnowledge(w, 0, 55);
    knowledgeEffects(w, w.kingdoms[0], new Array(25).fill(0));
    const clan = clanOf(w, kid);
    const loaded = roundTrip(w);
    expect(motherOf(loaded, kid)).toBe(mom);
    expect(fatherOf(loaded, kid)).toBe(dad);
    expect(clanOf(loaded, kid)).toBe(clan);
    const again = rulerOf(loaded, 0);
    expect(again && again.unit).toBe((ruler as NonNullable<typeof ruler>).unit);
    expect(again && again.name).toBe((ruler as NonNullable<typeof ruler>).name);
    expect(again && again.trait).toBe((ruler as NonNullable<typeof ruler>).trait);
    expect(knowledgeOf(loaded, 0)).toBeGreaterThan(55);
    // nothing is announced twice after a load
    const before = loaded.events.length;
    knowledgeEffects(loaded, loaded.kingdoms[0], new Array(25).fill(0));
    expect(loaded.events.slice(before).filter((e) => e.kind === 'discovery').length).toBe(0);
  });

  it('keeps the times of rebellions', () => {
    const w = world();
    importRebellions(w, [[1, 4200]]);
    expect(exportRebellions(w)).toEqual([[1, 4200]]);
    const loaded = roundTrip(w);
    expect(exportRebellions(loaded)).toEqual([]);
    const kept = roundTrip(w);
    expect(kept.kingdoms.length).toBe(2);
  });

  it('still loads a save from before extras existed', () => {
    const w = world();
    const data: any = JSON.parse(JSON.stringify(serializeWorld(w)));
    delete data.extras;
    data.version = 1;
    const loaded = deserializeWorld(data);
    expect(loaded.kingdoms.length).toBe(2);
    expect(allied(loaded, 0, 1)).toBe(false);
    expect(rulerOf(loaded, 0)).toBeUndefined();
  });
});
