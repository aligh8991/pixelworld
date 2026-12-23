import { describe, it, expect } from 'vitest';
import { KIND, T } from '../src/shared/constants';
import { spawnUnit } from '../src/sim/units';
import { step, applyBrush } from '../src/sim/step';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// Where a creature moves: the land animals on land, the fish in the sea, the birds in the air (see creatures.ts and enters in shared/habitat.ts).

const N = 64;

// grass all over, with a lake from tile 10 to tile 50 in both directions
function lake(): World {
  const w = flatWorld(N, T.GRASS);
  for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) w.type[y * N + x] = T.OCEAN;
  return w;
}

function living(w: World, kind: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kind[i] === kind) out.push(i);
  return out;
}

function typeAt(w: World, i: number): number {
  return w.type[Math.floor(w.units.y[i]) * N + Math.floor(w.units.x[i])];
}

describe('movement in the water, on the land and in the air', () => {
  it('keeps a fish in the water for as long as it swims, and does not drown it', () => {
    const w = lake();
    for (let k = 0; k < 10; k++) spawnUnit(w, KIND.FISH, 20.5 + k * 2, 30.5, -1, 3);
    for (let t = 0; t < 600; t++) step(w);
    const fish = living(w, KIND.FISH);
    expect(fish.length).toBeGreaterThanOrEqual(10);
    for (const i of fish) expect(typeAt(w, i)).toBeLessThanOrEqual(T.OCEAN);
  });

  it('suffocates a fish on the land, and drowns a deer in the sea', () => {
    const w = lake();
    const fish = spawnUnit(w, KIND.FISH, 5.5, 5.5, -1, 3);
    const deer = spawnUnit(w, KIND.DEER, 30.5, 30.5, -1, 5);
    for (let t = 0; t < 60; t++) step(w);
    expect(w.units.alive[fish]).toBe(0);
    expect(w.units.alive[deer]).toBe(0);
  });

  it('lets a bird fly over the sea and over lava without harm', () => {
    const w = lake();
    for (let y = 52; y < 58; y++) for (let x = 52; x < 58; x++) w.type[y * N + x] = T.LAVA;
    const over = spawnUnit(w, KIND.BIRD, 30.5, 30.5, -1, 3);
    const lava = spawnUnit(w, KIND.BIRD, 54.5, 54.5, -1, 3);
    for (let t = 0; t < 300; t++) step(w);
    expect(w.units.alive[over]).toBe(1);
    expect(w.units.alive[lava]).toBe(1);
  });

  it('keeps a hungry wolf from hunting the fish it can see in the sea', () => {
    const w = lake();
    for (let k = 0; k < 5; k++) spawnUnit(w, KIND.FISH, 12.5 + k, 30.5, -1, 3);
    const wolf = spawnUnit(w, KIND.WOLF, 8.5, 30.5, -1, 5);
    w.units.hunger[wolf] = 100;
    for (let t = 0; t < 200; t++) step(w);
    expect(living(w, KIND.FISH).length).toBe(5);
  });

  it('stops the fish breeding when there are as many in the world as the table allows', () => {
    const w = lake();
    // 139 fish, 3 tiles apart, over the whole lake
    let n = 0;
    for (let y = 11; y < 49 && n < 139; y += 3) for (let x = 11; x < 49 && n < 139; x += 3) {
      spawnUnit(w, KIND.FISH, x + 0.5, y + 0.5, -1, 3);
      n++;
    }
    for (let t = 0; t < 600; t++) step(w);
    expect(living(w, KIND.FISH).length).toBeLessThanOrEqual(140);
  });

  it('places a fish with the brush only in the sea, and a deer only on the land', () => {
    const w = lake();
    applyBrush(w, { kind: 'spawn', unit: KIND.FISH }, 5, 5, 2);
    expect(living(w, KIND.FISH).length).toBe(0);
    applyBrush(w, { kind: 'spawn', unit: KIND.FISH }, 30, 30, 2);
    expect(living(w, KIND.FISH).length).toBeGreaterThan(0);
    applyBrush(w, { kind: 'spawn', unit: KIND.DEER }, 30, 30, 2);
    expect(living(w, KIND.DEER).length).toBe(0);
    applyBrush(w, { kind: 'spawn', unit: KIND.DEER }, 5, 5, 2);
    expect(living(w, KIND.DEER).length).toBeGreaterThan(0);
    applyBrush(w, { kind: 'spawn', unit: KIND.BIRD }, 30, 30, 2);
    expect(living(w, KIND.BIRD).length).toBeGreaterThan(0);
  });
});
