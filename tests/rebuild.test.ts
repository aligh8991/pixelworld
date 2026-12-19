import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function village(): World {
  const size = 96;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = hash(x, y) % 100;
      if (Math.hypot(x - 48, y - 48) <= 7) continue;
      if (r < 16) res[y * size + x] = R.TREE;
      else if (r < 19) res[y * size + x] = R.ROCK;
      else if (r < 22) res[y * size + x] = R.IRON;
      else if (r < 40 && ((x >> 3) + (y >> 3)) % 2 === 0) res[y * size + x] = R.FERTILE;
    }
  }
  return emptyWorld(7, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function buildingTiles(w: World): number {
  let c = 0;
  for (let i = 0; i < w.bld.length; i++) if (w.bld[i] !== B.NONE) c++;
  return c;
}

describe('rebuilding', () => {
  it('walls fill their gap again and other buildings are given up', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 14000; t++) step(w);
    const had = Array.from(w.bld);
    expect(buildingTiles(w)).toBeGreaterThan(80);
    applyBrush(w, { kind: 'wreck' }, 52.5, 48.5, 7);
    const isWall = (b: number): boolean => b === B.PALISADE || b === B.WALL || b === B.GATE || b === B.KEEP;
    const lost: number[] = [];
    for (let i = 0; i < had.length; i++) if (had[i] !== B.NONE && w.bld[i] === B.NONE) lost.push(i);
    expect(lost.length).toBeGreaterThan(10);
    const lostWalls = lost.filter((i) => isWall(had[i]));
    const lostOther = lost.filter((i) => !isWall(had[i]));
    expect(lostWalls.length).toBeGreaterThan(0);
    expect(lostOther.length).toBeGreaterThan(0);
    const wallsBack = (): number => lostWalls.filter((i) => w.bld[i] === had[i]).length;
    // nothing is rebuilt during the wait
    for (let t = 0; t < 250; t++) step(w);
    expect(wallsBack()).toBeLessThanOrEqual(2);
    // This test is about rebuilding, not about mining: after 14000 ticks the rocks near the village may have run out, and then there is no stone for the walls however long we wait.
    // So the village is given the stone and wood the walls cost, and the builders have to put them up again.
    const kd = w.kingdoms[0];
    kd.stone += 400;
    kd.wood += 400;
    for (let t = 0; t < 6000; t++) step(w);
    const why = 'walls back ' + wallsBack() + ' of ' + lostWalls.length + ', people ' + kd.pop + ', wood ' + Math.floor(kd.wood) + ', stone ' + Math.floor(kd.stone) + ', iron ' + Math.floor(kd.iron) + ', workers ' + kd.workers.join(',') + ', plan items waiting ' + kd.plan.filter((p) => p.st === 0).length;
    expect(wallsBack(), why).toBeGreaterThan(lostWalls.length * 0.8);
    // other buildings were given up where they stood: the plan marks them abandoned instead of queueing them again
    const given = kd.plan.filter((p) => p.st === 3 && !isWall(p.t) && lostOther.indexOf(p.y * w.size + p.x) >= 0).length;
    expect(given).toBeGreaterThan(0);
  }, 180000);
});
