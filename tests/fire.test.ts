import { describe, it, expect } from 'vitest';
import { T, R } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { fireTiles, boltList } from '../src/sim/fire';

// bare grass with a solid block of trees from tile 20 to 39
function woods(): World {
  const size = 64;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) res[y * size + x] = R.TREE;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function trees(w: World): number {
  let c = 0;
  for (let i = 0; i < w.res.length; i++) if (w.res[i] === R.TREE) c++;
  return c;
}

describe('fire', () => {
  it('does nothing on bare sand', () => {
    const w = woods();
    // grass burns too (see tests/nature.test.ts), so the ground round the trees is sand here
    for (let i = 0; i < w.type.length; i++) if (w.res[i] !== R.TREE) w.type[i] = T.SAND;
    applyBrush(w, { kind: 'disaster', what: 'fire' }, 5, 5, 3);
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 5, 5, 3);
    for (let t = 0; t < 100; t++) step(w);
    expect(fireTiles(w).length).toBe(0);
  });

  it('burns a forest after a lightning strike and leaves a bolt to draw for a moment', () => {
    const w = woods();
    const before = trees(w);
    applyBrush(w, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    expect(boltList(w).length).toBe(3);
    expect(fireTiles(w).length).toBeGreaterThan(0);
    for (let t = 0; t < 12; t++) step(w);
    expect(boltList(w).length).toBe(0);
    for (let t = 0; t < 2500; t++) step(w);
    expect(trees(w)).toBeLessThan(before / 2);
    expect(fireTiles(w).length).toBe(0);
  });

  it('is put out by rain and by the extinguish tool', () => {
    const dry = woods();
    const wet = woods();
    const calm = woods();
    applyBrush(wet, { kind: 'weather', what: 'rain' }, 30, 30, 4);
    for (let t = 0; t < 100; t++) {
      step(dry);
      step(wet);
    }
    applyBrush(dry, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    applyBrush(wet, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    applyBrush(calm, { kind: 'disaster', what: 'lightning' }, 30.5, 30.5, 2);
    applyBrush(calm, { kind: 'disaster', what: 'extinguish' }, 30.5, 30.5, 4);
    for (let t = 0; t < 700; t++) {
      step(dry);
      step(wet);
      step(calm);
    }
    expect(trees(wet)).toBeGreaterThan(trees(dry) + 50);
    expect(trees(calm)).toBeGreaterThan(trees(dry) + 50);
  });
});
