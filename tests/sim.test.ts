import { describe, it, expect } from 'vitest';
import { T, B, KIND } from '../src/shared/constants';
import { createRng } from '../src/sim/rng';
import { generateWorld } from '../src/sim/worldgen';
import { createWorld, countKind } from '../src/sim/world';
import { findPath, isWalkable } from '../src/sim/pathfind';
import { computeRingRadii, ringTiles, insideRing, pickGate, stageTrigger, RAYS } from '../src/sim/castle';
import { calcPopularity } from '../src/sim/economy';
import { spawnUnit } from '../src/sim/units';
import { step, applyBrush } from '../src/sim/step';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { allRowSets } from '../src/render/spriteData';
import { flatWorld } from './helpers';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });
});

describe('world generation', () => {
  it('is deterministic and has a sensible land share', () => {
    const a = generateWorld(321, 128, 'continents').tiles;
    const b = generateWorld(321, 128, 'continents').tiles;
    expect(Array.from(a.type)).toEqual(Array.from(b.type));
    let land = 0;
    for (const t of a.type) if (t > T.OCEAN) land++;
    const share = land / a.type.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.6);
  });

  it('keeps the map border as water for every style', () => {
    for (const style of ['continents', 'islands', 'pangaea'] as const) {
      const g = generateWorld(9, 96, style).tiles;
      for (let i = 0; i < 96; i++) {
        expect(g.type[i]).toBeLessThanOrEqual(T.OCEAN);
        expect(g.type[95 * 96 + i]).toBeLessThanOrEqual(T.OCEAN);
      }
    }
  });

  it('starts with animals but no kingdoms', () => {
    const w = createWorld(5, 128, 'continents');
    expect(w.kingdoms.length).toBe(0);
    const c = countKind(w);
    expect(c[0] + c[1] + c[2] + c[3]).toBe(0);
    expect(c[KIND.SHEEP]).toBeGreaterThan(0);
  });
});

describe('pathfinding', () => {
  it('finds a straight path on open ground', () => {
    const w = flatWorld(32);
    const p = findPath(w, 2, 2, 10, 2, false, 2000);
    expect(p).not.toBeNull();
    expect((p as Int32Array).length).toBe(8);
  });

  it('goes around walls and fails when fully enclosed', () => {
    const w = flatWorld(32);
    for (let y = 0; y < 31; y++) w.bld[y * 32 + 8] = B.WALL;
    const p = findPath(w, 2, 2, 14, 2, false, 5000) as Int32Array;
    expect(p).not.toBeNull();
    expect(p.length).toBeGreaterThan(12);
    w.bld[31 * 32 + 8] = B.WALL;
    expect(findPath(w, 2, 2, 14, 2, false, 5000)).toBeNull();
  });
});

describe('castle planning', () => {
  it('builds a closed ring with a gate that follows the radii', () => {
    const w = flatWorld(64);
    const rng = createRng(3);
    const radii = computeRingRadii(w, 32, 32, 10, rng);
    expect(radii.length).toBe(RAYS);
    const tiles = ringTiles(w, radii, 32, 32);
    const set = new Set(tiles);
    for (const idx of tiles) {
      let nb = 0;
      for (const d of [1, -1, 64, -64]) if (set.has(idx + d)) nb++;
      expect(nb).toBeGreaterThanOrEqual(2);
    }
    const gate = pickGate(w, radii, 32, 32, tiles, rng);
    expect(set.has(gate)).toBe(true);
    expect(insideRing(radii, 32, 32, 32, 32, 1)).toBe(true);
    expect(insideRing(radii, 32, 32, 60, 60, 0)).toBe(false);
  });

  it('pulls the ring in when water is in the way', () => {
    const w = flatWorld(64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 36; x++) if (x >= 30 && x < 36) w.type[y * 64 + x] = T.OCEAN;
    const radii = computeRingRadii(w, 24, 32, 10, createRng(1));
    expect(Math.min(...radii)).toBeLessThan(8);
    for (const idx of ringTiles(w, radii, 24, 32)) expect(w.type[idx]).toBeGreaterThan(T.OCEAN);
  });

  it('triggers castle stages from population and wealth', () => {
    expect(stageTrigger(0, 0, 3, 1, 50, 0, false)).toBe(0);
    expect(stageTrigger(0, 0, 6, 1, 12, 0, false)).toBe(1);
    expect(stageTrigger(1, 0, 20, 5, 50, 50, false)).toBe(0);
    expect(stageTrigger(1, 1, 14, 3, 0, 15, false)).toBe(2);
    expect(stageTrigger(1, 1, 3, 0, 0, 10, true)).toBe(2);
  });
});

describe('popularity', () => {
  it('rewards food and punishes hunger and crowding', () => {
    const base = { foodPerPop: 4, housed: true, racialBonus: 0, starving: false };
    expect(calcPopularity(base)).toBe(65);
    expect(calcPopularity({ ...base, foodPerPop: 0, starving: true })).toBeLessThan(10);
    expect(calcPopularity({ ...base, housed: false })).toBe(55);
    expect(calcPopularity({ ...base, racialBonus: 10 })).toBe(75);
    expect(calcPopularity({ ...base, racialBonus: 80 })).toBe(100);
  });
});

describe('kingdom simulation', () => {
  it('founds a kingdom from spawned people and grows a castle', () => {
    const w = createWorld(12345, 192, 'continents');
    expect(w.kingdoms.length).toBe(0);
    // the start is the flat meadow with the most trees round it, so builders find wood on any map (the ruler and the mayor do not cut it, see duties.ts)
    let sx = -1;
    let sy = -1;
    let best = 0;
    for (let y = 40; y < 150; y++) {
      for (let x = 40; x < 150; x++) {
        let ok = true;
        for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) ok = w.type[(y + dy) * 192 + x + dx] === T.GRASS;
        if (!ok) continue;
        let trees = 0;
        for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) if (w.res[(y + dy) * 192 + x + dx] === 1) trees++;
        if (trees > best) {
          best = trees;
          sx = x;
          sy = y;
        }
      }
    }
    expect(best).toBeGreaterThanOrEqual(25);
    // eight founders: the ruler and the mayor do not work, so six do the work
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, sx + 0.5, sy + 0.5, 4);
    for (let t = 0; t < 16000; t++) step(w);
    expect(w.kingdoms.length).toBeGreaterThan(0);
    const k = w.kingdoms[0];
    expect(k.alive).toBe(true);
    expect(k.pop).toBeGreaterThan(6);
    // every plan item that is not built yet, with where it stands, what is on that tile and round it, and whether a path from the center of the village reaches each neighbouring tile
    const stuck = k.plan
      .filter((p) => p.st < 2)
      .map((p) => {
        const at = p.y * 192 + p.x;
        let near = '';
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const ni = (p.y + dy) * 192 + p.x + dx;
            const walk = isWalkable(w, ni, false);
            const path = walk ? findPath(w, k.cx, k.cy, p.x + dx, p.y + dy, false, 3000) : null;
            near += ' [' + dx + ',' + dy + ' ground ' + w.type[ni] + ' bld ' + w.bld[ni] + (walk ? ' walkable, path ' + (path ? path.length : 'none') : ' blocked') + ']';
          }
        }
        return 'item ' + p.t + ' (v ' + p.v + ', state ' + p.st + ', stage ' + p.stage + ') at ' + p.x + ',' + p.y + ' ground ' + w.type[at] + ' res ' + w.res[at] + ' building ' + w.bld[at] + ' owner ' + w.owner[at] + near;
      })
      .join('; ');
    const why = 'pop ' + k.pop + ', houses ' + k.houses + ', stage ' + k.stage + ', done ' + k.stageDone + ', wood ' + Math.floor(k.wood) + ', stone ' + Math.floor(k.stone) + ', plan left ' + k.plan.filter((p) => p.st < 2).length + ' [' + stuck + '], center ' + k.cx + ',' + k.cy;
    expect(k.stageDone, why).toBeGreaterThanOrEqual(1);
    expect(k.houses).toBeGreaterThan(0);
  }, 120000);

  it('survives a save and load round trip', () => {
    const w = createWorld(7, 128, 'pangaea');
    for (let i = 0; i < 6; i++) spawnUnit(w, KIND.ELF, 64.5 + i * 0.3, 64.5, -1, 20);
    for (let t = 0; t < 300; t++) step(w);
    const d = serializeWorld(w);
    const w2 = deserializeWorld(d);
    expect(w2.tick).toBe(w.tick);
    expect(w2.kingdoms.length).toBe(w.kingdoms.length);
    expect(countKind(w2)).toEqual(countKind(w));
    for (let t = 0; t < 100; t++) step(w2);
  });
});

describe('combat', () => {
  it('lets a wolf damage and kill a sheep', () => {
    const w = flatWorld(32);
    const wolf = spawnUnit(w, KIND.WOLF, 10.5, 10.5, -1, 5);
    const sheep = spawnUnit(w, KIND.SHEEP, 11.2, 10.5, -1, 5);
    w.units.hunger[wolf] = 60;
    w.units.timer[wolf] = 0;
    const hp0 = w.units.hp[sheep];
    for (let t = 0; t < 60; t++) step(w);
    expect(w.units.alive[sheep] === 0 || w.units.hp[sheep] < hp0).toBe(true);
  });
});

describe('sprite data', () => {
  it('has rectangular pixel grids', () => {
    for (const rows of allRowSets()) {
      for (const r of rows) expect(r.length).toBe(rows[0].length);
    }
  });
});
