import { describe, it, expect } from 'vitest';
import { T, R } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { cloudsOf } from '../src/sim/weather';
import { fireTiles } from '../src/sim/fire';

// Clouds that move faster, heat as a brush, fire on grass, lightning that melts the ground and the crust round a crater.

function ground(type: number, res: number = R.NONE): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(type), new Uint8Array(n).fill(res), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function count(w: World, type: number): number {
  let c = 0;
  for (let i = 0; i < w.type.length; i++) if (w.type[i] === type) c++;
  return c;
}

function fertile(w: World): number {
  let c = 0;
  for (let i = 0; i < w.res.length; i++) if (w.res[i] === R.FERTILE) c++;
  return c;
}

describe('clouds and heat', () => {
  it('drift three times faster than they did', () => {
    const w = ground(T.GRASS);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 10, 10, 2);
    const start = cloudsOf(w)[0].x;
    for (let t = 0; t < 100; t++) step(w);
    expect(cloudsOf(w)[0].x - start).toBeGreaterThan(7);
  });

  it('paints a patch of heat that stays where it was painted', () => {
    const w = ground(T.GRASS);
    applyBrush(w, { kind: 'weather', what: 'heat' }, 30, 30, 2);
    expect(cloudsOf(w).length).toBe(1);
    const c = cloudsOf(w)[0];
    expect(c.r).toBe(6);
    for (let t = 0; t < 100; t++) step(w);
    expect(cloudsOf(w)[0].x).toBe(30);
    expect(cloudsOf(w)[0].y).toBe(30);
  });

  it('melts mountains into lava when the brush has gone over the same spot again and again', () => {
    const w = ground(T.MOUNTAIN);
    for (let s = 0; s < 40; s++) applyBrush(w, { kind: 'weather', what: 'heat' }, 30, 30, 2);
    expect(cloudsOf(w).length).toBe(1);
    for (let t = 0; t < 500; t++) step(w);
    expect(count(w, T.LAVA)).toBeGreaterThan(0);
    const calm = ground(T.MOUNTAIN);
    applyBrush(calm, { kind: 'weather', what: 'heat' }, 30, 30, 2);
    for (let t = 0; t < 500; t++) step(calm);
    expect(count(calm, T.LAVA)).toBe(0);
  });
});

describe('fire on grass', () => {
  it('spreads over a meadow, leaves fertile ground and goes out', () => {
    const w = ground(T.GRASS);
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    expect(fireTiles(w).length).toBeGreaterThan(0);
    for (let t = 0; t < 400; t++) step(w);
    expect(fertile(w)).toBeGreaterThan(9);
    for (let t = 0; t < 3000; t++) step(w);
    expect(fireTiles(w).length).toBe(0);
  });

  it('does not burn sand, or ground that is already fertile', () => {
    const sand = ground(T.SAND);
    applyBrush(sand, { kind: 'disaster', what: 'fire' }, 30.5, 30.5, 3);
    expect(fireTiles(sand).length).toBe(0);
    const burnt = ground(T.GRASS, R.FERTILE);
    applyBrush(burnt, { kind: 'disaster', what: 'fire' }, 30.5, 30.5, 3);
    applyBrush(burnt, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 3);
    expect(fireTiles(burnt).length).toBe(0);
  });
});

describe('lightning and craters', () => {
  it('melts the ground into lava when it strikes the same spot again and again', () => {
    const w = ground(T.SAND);
    const at = 30 * 64 + 30;
    for (let s = 0; s < 3; s++) applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    expect(w.type[at]).toBe(T.SAND);
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    expect(w.type[at]).toBe(T.LAVA);
  });

  it('leaves a crust of hills round the lava of a meteor crater', () => {
    const w = ground(T.GRASS);
    applyBrush(w, { kind: 'disaster', what: 'meteor' }, 32, 32, 2);
    for (let t = 0; t < 14; t++) step(w);
    expect(w.type[32 * 64 + 32]).toBe(T.LAVA);
    // the crater is 5 tiles wide: lava to 2.25 tiles from the middle, hills to 3.6
    expect(w.type[32 * 64 + 34]).toBe(T.HILLS);
    expect(w.type[32 * 64 + 44]).toBe(T.GRASS);
  });
});
