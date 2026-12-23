import { describe, it, expect } from 'vitest';
import { T, R, KIND, KIND_HP } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { step, applyBrush } from '../src/sim/step';
import { editUnit, renameKingdom, giftKingdom, cleanName } from '../src/sim/edit';
import { setLaws, lawsOf, DEFAULT_LAWS } from '../src/sim/laws';
import { cloudsOf } from '../src/sim/weather';
import { fireTiles } from '../src/sim/fire';

function grass(trees: boolean = false): World {
  const size = 64;
  const n = size * size;
  const res = new Uint8Array(n);
  if (trees) for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) res[y * size + x] = R.TREE;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function count(w: World, type: number): number {
  let c = 0;
  for (let i = 0; i < w.type.length; i++) if (w.type[i] === type) c++;
  return c;
}

describe('magnet', () => {
  it('carries the animals it picks up and leaves the rest', () => {
    const w = grass();
    const a = spawnUnit(w, KIND.SHEEP, 30.5, 30.5, -1, 5);
    const b = spawnUnit(w, KIND.SHEEP, 31, 30.5, -1, 5);
    const far = spawnUnit(w, KIND.SHEEP, 55.5, 55.5, -1, 5);
    applyBrush(w, { kind: 'magnet', phase: 'grab' }, 30.5, 30.5, 2);
    applyBrush(w, { kind: 'magnet', phase: 'move' }, 40.5, 40.5, 2);
    for (let t = 0; t < 5; t++) step(w);
    expect(Math.abs(w.units.x[a] - 40.5)).toBeLessThan(1);
    expect(Math.abs(w.units.y[b] - 40.5)).toBeLessThan(1);
    expect(Math.abs(w.units.x[far] - 55.5)).toBeLessThan(3);
    applyBrush(w, { kind: 'magnet', phase: 'drop' }, 0, 0, 2);
    const dropped = w.units.x[a];
    applyBrush(w, { kind: 'magnet', phase: 'move' }, 10.5, 10.5, 2);
    for (let t = 0; t < 3; t++) step(w);
    expect(Math.abs(w.units.x[a] - dropped)).toBeLessThan(3);
  });
});

describe('editing', () => {
  it('heals, feeds, ages and smites', () => {
    const w = grass();
    const s = spawnUnit(w, KIND.SHEEP, 20.5, 20.5, -1, 20);
    w.units.hp[s] = 1;
    w.units.hunger[s] = 90;
    w.units.maxAge[s] = 50;
    editUnit(w, s, 'heal');
    expect(w.units.hp[s]).toBe(KIND_HP[KIND.SHEEP]);
    expect(w.units.hunger[s]).toBe(0);
    editUnit(w, s, 'older');
    expect(w.units.age[s]).toBe(30);
    editUnit(w, s, 'older');
    editUnit(w, s, 'older');
    expect(w.units.age[s]).toBe(49);
    editUnit(w, s, 'younger');
    expect(w.units.age[s]).toBe(39);
    editUnit(w, s, 'smite');
    expect(w.units.alive[s]).toBe(0);
    editUnit(w, s, 'heal');
    expect(w.units.alive[s]).toBe(0);
  });

  it('renames a kingdom and gives it supplies', () => {
    const w = grass();
    w.kingdoms.push({ id: 0, name: 'Old', alive: true, cx: 5, cy: 5, food: 1, wood: 2, stone: 3 } as any);
    renameKingdom(w, 0, '  New   Name  ');
    expect(w.kingdoms[0].name).toBe('New Name');
    expect(w.events[w.events.length - 1].text).toBe('Old is now called New Name');
    renameKingdom(w, 0, '   ');
    expect(w.kingdoms[0].name).toBe('New Name');
    expect(cleanName('x'.repeat(40)).length).toBe(24);
    giftKingdom(w, 0);
    expect(w.kingdoms[0].food).toBe(51);
    expect(w.kingdoms[0].wood).toBe(52);
    expect(w.kingdoms[0].stone).toBe(33);
  });
});

describe('world laws', () => {
  it('start with the natural laws on and the rulers, politics and culture laws off', () => {
    const laws = lawsOf(grass());
    expect(laws).toEqual(DEFAULT_LAWS);
    expect([laws.fire, laws.weather, laws.harm]).toEqual([true, true, true]);
    expect([laws.rulers, laws.politics, laws.culture]).toEqual([false, false, false]);
  });

  it('stop fire from starting when the fire law is off', () => {
    const w = grass(true);
    setLaws(w, { fire: false });
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    applyBrush(w, { kind: 'disaster', what: 'fire' }, 30.5, 30.5, 3);
    for (let t = 0; t < 200; t++) step(w);
    expect(fireTiles(w).length).toBe(0);
    let trees = 0;
    for (let i = 0; i < w.res.length; i++) if (w.res[i] === R.TREE) trees++;
    expect(trees).toBe(256);
  });

  it('put out a fire that is already burning when the fire law is switched off', () => {
    const w = grass(true);
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    expect(fireTiles(w).length).toBeGreaterThan(0);
    setLaws(w, { fire: false });
    for (let t = 0; t < 10; t++) step(w);
    expect(fireTiles(w).length).toBe(0);
  });

  it('keep the land as it is under weather when the weather law is off', () => {
    const w = grass();
    setLaws(w, { weather: false });
    applyBrush(w, { kind: 'weather', what: 'snow' }, 30, 30, 4);
    for (let t = 0; t < 600; t++) step(w);
    expect(count(w, T.TUNDRA) + count(w, T.SNOW)).toBe(0);
    applyBrush(w, { kind: 'weather', what: 'snow' }, 30, 30, 4);
    expect(cloudsOf(w).length).toBeGreaterThan(0);
  });

  it('spare people and animals from disasters when the harm law is off', () => {
    const w = grass();
    setLaws(w, { harm: false });
    // inside the reach of the meteor but outside the lava in its middle
    const s = spawnUnit(w, KIND.SHEEP, 34, 30.5, -1, 5);
    applyBrush(w, { kind: 'disaster', what: 'meteor' }, 30.5, 30.5, 2);
    for (let t = 0; t < 15; t++) step(w);
    expect(count(w, T.LAVA)).toBeGreaterThan(0);
    expect(w.units.alive[s]).toBe(1);
  });

  it('let disasters hurt them again when the harm law is on', () => {
    const w = grass();
    const s = spawnUnit(w, KIND.SHEEP, 34, 30.5, -1, 5);
    applyBrush(w, { kind: 'disaster', what: 'meteor' }, 30.5, 30.5, 2);
    for (let t = 0; t < 15; t++) step(w);
    expect(w.units.alive[s]).toBe(0);
  });
});
