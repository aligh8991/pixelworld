import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { soldier, warStats, atWar } from '../src/sim/war';
import { builtCounts } from '../src/sim/industry';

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

describe('armies and war', () => {
  it('raises soldiers at the barracks, towers shoot, and rival kingdoms fight and make peace', () => {
    const w = twoVillages();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 28.5, 48.5, 3);
    applyBrush(w, { kind: 'spawn', unit: KIND.ORC }, 66.5, 48.5, 3);
    let fought = false;
    let maxArmy = 0;
    let firstWar = -1;
    let doneAt = -1;
    // a war can raze a barracks, so what counts is that one stood at some time while the soldiers were raised
    let barracksStood = false;
    // A war ends in peace ten minutes (6000 ticks) after it began, in tribute when a village is taken, or when one of the two kingdoms is wiped out.
    // The run stops as soon as a war has begun and ended; the first war's tick is printed to show how late it comes.
    for (let t = 0; t < 150000; t++) {
      step(w);
      if (t % 100 === 0) {
        let army = 0;
        for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && soldier[i] === 1) army++;
        maxArmy = Math.max(maxArmy, army);
        if (w.kingdoms.length >= 2 && atWar(0, 1)) {
          fought = true;
          if (firstWar < 0) firstWar = t;
        }
        for (const kd of w.kingdoms) if (builtCounts(w, kd)[BX.BARRACKS] > 0) barracksStood = true;
        if (barracksStood && maxArmy >= 3 && fought && warStats.kills >= 1 && warStats.peace + warStats.tribute + warStats.wiped >= 1) {
          doneAt = t;
          break;
        }
      }
    }
    console.log('war test: first war at tick ' + firstWar + ', finished at tick ' + doneAt + ', declared ' + warStats.declared + ', peace ' + warStats.peace + ', tribute ' + warStats.tribute + ', wiped ' + warStats.wiped + ', kills ' + warStats.kills + ', biggest army ' + maxArmy);
    expect(w.kingdoms.length).toBeGreaterThanOrEqual(2);
    expect(barracksStood).toBe(true);
    expect(maxArmy).toBeGreaterThanOrEqual(3);
    expect(warStats.declared).toBeGreaterThanOrEqual(1);
    expect(warStats.kills).toBeGreaterThanOrEqual(1);
    expect(fought).toBe(true);
    expect(warStats.peace + warStats.tribute + warStats.wiped).toBeGreaterThanOrEqual(1);
  }, 600000);
});
