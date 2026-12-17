import { describe, it, expect } from 'vitest';
import { T, R, KIND, RES_NAMES } from '../src/shared/constants';
import { generateWorld } from '../src/sim/worldgen';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush, inspectAt, kingdomInfos } from '../src/sim/step';
import { oreSprite } from '../src/render/art/ores';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// a flat green map with trees and rocks around a clear middle, and a patch of gold ore a few steps from it
function goldVillage(): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 48, y - 48) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 20) res[y * size + x] = R.ROCK;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  for (let y = 44; y < 52; y++) for (let x = 56; x < 62; x++) res[y * size + x] = R.GOLD;
  return emptyWorld(7, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('ores', () => {
  // nobody can walk on a mountain, so every ore (iron too) lies in the hills and the mountains have none
  it('lie only in the hills, the same every time, and leave stone alone', () => {
    let ores = 0;
    let copper = 0;
    let gold = 0;
    let iron = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = generateWorld(seed, 128, 'continents').tiles;
      const b = generateWorld(seed, 128, 'continents').tiles;
      expect(Array.from(a.res)).toEqual(Array.from(b.res));
      for (let i = 0; i < a.res.length; i++) {
        const r = a.res[i];
        if (r !== R.COPPER && r !== R.GOLD && r !== R.GEMS && r !== R.IRON) continue;
        ores++;
        if (r === R.COPPER) copper++;
        if (r === R.GOLD) gold++;
        if (r === R.IRON) iron++;
        expect(a.type[i]).toBe(T.HILLS);
      }
    }
    expect(ores).toBeGreaterThan(0);
    expect(copper).toBeGreaterThan(0);
    expect(gold).toBeGreaterThan(0);
    expect(iron).toBeGreaterThan(0);
  });

  it('have names and sprites', () => {
    expect(RES_NAMES[R.COPPER]).toBe('Copper ore');
    expect(RES_NAMES[R.GOLD]).toBe('Gold ore');
    expect(RES_NAMES[R.GEMS]).toBe('Gems');
    for (const kind of [R.COPPER, R.GOLD, R.GEMS]) {
      for (let v = 0; v < 3; v++) {
        const s = oreSprite(kind, v);
        let filled = 0;
        for (const p of s.img.px) if (p !== 0) filled++;
        expect(filled).toBeGreaterThan(40);
      }
    }
  });

  // plain land opens no window, whatever lies on it: only creatures, buildings and ships do
  it('do not make a patch of plain land inspectable', () => {
    const w = goldVillage();
    expect(w.res[48 * w.size + 58]).toBe(R.GOLD);
    expect(inspectAt(w, 58.5, 48.5)).toBeNull();
  });

  it('are dug by miners and count in a kingdom wealth', () => {
    const w = goldVillage();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 9000; t++) step(w);
    const k = w.kingdoms[0];
    expect(k).toBeDefined();
    expect(k.gold || 0).toBeGreaterThan(0);
    const plain = Math.round(k.food + k.wood + k.stone * 2 + k.iron * 3 + (k.copper || 0) * 2 + (k.gems || 0) * 8);
    expect(kingdomInfos(w)[0].wealth).toBeGreaterThan(plain);
  }, 120000);
});
