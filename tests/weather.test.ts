import { describe, it, expect } from 'vitest';
import { T, R } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { cloudsOf } from '../src/sim/weather';
import { qualityOf } from '../src/render/quality';

function ground(size: number, type: number = T.GRASS): World {
  const n = size * size;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(type), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function lavaPatch(size: number): World {
  const w = ground(size);
  for (let y = 24; y < 36; y++) for (let x = 24; x < 36; x++) w.type[y * size + x] = T.LAVA;
  return w;
}

function count(w: World, type: number): number {
  let c = 0;
  for (let i = 0; i < w.type.length; i++) if (w.type[i] === type) c++;
  return c;
}

describe('weather', () => {
  it('keeps one cloud over a spot, lets it fade away, and clears it on request', () => {
    const w = ground(64);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 30, 30, 2);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 31, 30, 2);
    expect(cloudsOf(w).length).toBe(1);
    for (let t = 0; t < 1200; t++) step(w);
    expect(cloudsOf(w).length).toBe(0);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 30, 30, 2);
    applyBrush(w, { kind: 'weather', what: 'clear' }, 30, 30, 2);
    expect(cloudsOf(w).length).toBe(0);
  });

  it('drifts across the map', () => {
    const w = ground(64);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 30, 30, 2);
    const startX = cloudsOf(w)[0].x;
    for (let t = 0; t < 200; t++) step(w);
    expect(cloudsOf(w)[0].x).toBeGreaterThan(startX + 1);
  });

  it('cools lava and makes grass fertile', () => {
    const rain = lavaPatch(64);
    const dry = lavaPatch(64);
    applyBrush(rain, { kind: 'weather', what: 'rain' }, 30, 30, 4);
    for (let t = 0; t < 900; t++) {
      step(rain);
      step(dry);
    }
    expect(count(rain, T.LAVA)).toBeLessThan(count(dry, T.LAVA));
    let fertile = 0;
    for (let i = 0; i < rain.res.length; i++) if (rain.res[i] === R.FERTILE) fertile++;
    expect(fertile).toBeGreaterThan(0);
  });

  it('lets different weather share a spot but not two clouds of one kind', () => {
    const w = ground(64);
    applyBrush(w, { kind: 'weather', what: 'rain' }, 30, 30, 2);
    applyBrush(w, { kind: 'weather', what: 'snow' }, 30, 30, 2);
    applyBrush(w, { kind: 'weather', what: 'snow' }, 31, 30, 2);
    expect(cloudsOf(w).length).toBe(2);
  });

  it('turns grass toward snow under a snow cloud', () => {
    const w = ground(64);
    applyBrush(w, { kind: 'weather', what: 'snow' }, 30, 30, 4);
    for (let t = 0; t < 900; t++) step(w);
    expect(count(w, T.TUNDRA) + count(w, T.SNOW)).toBeGreaterThan(0);
  });

  it('melts snow and dries grass under a heat wave', () => {
    const snowy = ground(64, T.SNOW);
    applyBrush(snowy, { kind: 'weather', what: 'heat' }, 30, 30, 4);
    for (let t = 0; t < 900; t++) step(snowy);
    expect(count(snowy, T.TUNDRA) + count(snowy, T.GRASS)).toBeGreaterThan(0);
    const green = ground(64);
    applyBrush(green, { kind: 'weather', what: 'heat' }, 30, 30, 4);
    for (let t = 0; t < 900; t++) step(green);
    expect(count(green, T.SAVANNA) + count(green, T.DESERT)).toBeGreaterThan(0);
  });

  it('draws fewer raindrops on weaker devices', () => {
    expect(qualityOf('low').raindrops).toBeLessThan(qualityOf('medium').raindrops);
    expect(qualityOf('medium').raindrops).toBeLessThan(qualityOf('high').raindrops);
  });
});
