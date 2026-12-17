import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { soldier, generalOf, commandBonus, armyGathered } from '../src/sim/war';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function twoVillages(): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 28, y - 48) <= 7 || Math.hypot(x - 66, y - 48) <= 7) continue;
      if (r < 14) res[y * size + x] = R.TREE;
      else if (r < 17) res[y * size + x] = R.ROCK;
      else if (r < 21) res[y * size + x] = R.IRON;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(5, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('generals', () => {
  it('nobody commands where there is no army', () => {
    const w = twoVillages();
    expect(generalOf(0)).toBe(-1);
    expect(generalOf(-1)).toBe(-1);
    expect(armyGathered(0)).toBe(true);
    expect(commandBonus(w, 0)).toBe(1);
  });

  it('every army gets one general, a soldier of its own kingdom, who hits harder than the rest', () => {
    const w = twoVillages();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 28.5, 48.5, 3);
    applyBrush(w, { kind: 'spawn', unit: KIND.ORC }, 66.5, 48.5, 3);
    let seen = 0;
    for (let t = 0; t < 20000 && seen < 3; t++) {
      step(w);
      if (t % 100 !== 0) continue;
      for (const kd of w.kingdoms) {
        const g = generalOf(kd.id);
        if (g < 0) continue;
        expect(w.units.alive[g]).toBe(1);
        expect(soldier[g]).toBe(1);
        expect(w.units.kingdom[g]).toBe(kd.id);
        // the general's 30% is multiplied by his weapon (a bow is 0.85, a mace 1.2), so even a general with a bow in wood hits harder than a plain soldier
        expect(commandBonus(w, g)).toBeGreaterThan(1.05);
        seen++;
      }
    }
    expect(seen).toBeGreaterThanOrEqual(1);
  }, 300000);
});
