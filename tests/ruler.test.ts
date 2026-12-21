import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { TRAIT } from '../src/shared/traits';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush, inspectAt } from '../src/sim/step';
import { killUnit } from '../src/sim/units';
import { hasTrait } from '../src/sim/traits';
import { rulerOf, rulerTitle, rulerLine } from '../src/sim/ruler';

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
      else if (r < 20) res[y * size + x] = R.ROCK;
    }
  }
  return emptyWorld(7, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function grass(): World {
  const n = 64 * 64;
  return emptyWorld(1, 64, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('rulers', () => {
  it('crowns an ambitious grown-up or else the oldest, and names a successor when the ruler dies', () => {
    const w = village();
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 48.5, 48.5, 3);
    for (let t = 0; t < 2500 && w.kingdoms.length === 0; t++) step(w);
    expect(w.kingdoms.length).toBeGreaterThan(0);
    for (let t = 0; t < 30; t++) step(w);
    const first = rulerOf(w, 0);
    expect(first).toBeDefined();
    const ruler = first as NonNullable<typeof first>;
    expect(ruler.name.length).toBeGreaterThan(2);
    // an ambitious person seeks the crown (see updateRulers in ruler.ts); when the ruler is not ambitious, no grown-up of the kingdom is older than the ruler
    if (!hasTrait(w, ruler.unit, TRAIT.AMBITIOUS)) {
      for (let i = 0; i < w.units.count; i++) {
        if (w.units.alive[i] === 1 && w.units.kind[i] < 4 && w.units.kingdom[i] === 0) expect(w.units.age[i]).toBeLessThanOrEqual(w.units.age[ruler.unit] + 1e-6);
      }
    }
    expect(rulerLine(w, 0)).toContain(ruler.name);
    const info = inspectAt(w, w.units.x[ruler.unit], w.units.y[ruler.unit]);
    expect(info).not.toBeNull();
    expect(w.events.some((e) => e.kind === 'ruler' && e.text.indexOf(ruler.name) >= 0)).toBe(true);
    killUnit(w, ruler.unit, 'old age');
    for (let t = 0; t < 30; t++) step(w);
    const heir = rulerOf(w, 0);
    expect(heir).toBeDefined();
    expect((heir as NonNullable<typeof heir>).unit).not.toBe(ruler.unit);
    expect(w.events.some((e) => e.kind === 'ruler' && e.text.indexOf('has died') >= 0)).toBe(true);
  }, 120000);

  it('has titles for every race', () => {
    expect(rulerTitle(KIND.HUMAN, false)).toBe('King');
    expect(rulerTitle(KIND.HUMAN, true)).toBe('Queen');
    expect(rulerTitle(KIND.ELF, true)).toBe('High Lady');
    expect(rulerTitle(KIND.ORC, false)).toBe('Warchief');
    expect(rulerTitle(KIND.DWARF, true)).toBe('Thane');
  });
});

describe('painting resources', () => {
  it('paints ores on land, leaves water alone and clears the ground again', () => {
    const w = grass();
    w.type[30 * 64 + 31] = T.OCEAN;
    applyBrush(w, { kind: 'resource', res: R.GOLD }, 30.5, 30.5, 2);
    expect(w.res[30 * 64 + 30]).toBe(R.GOLD);
    expect(w.res[30 * 64 + 31]).toBe(R.NONE);
    expect(w.res[34 * 64 + 34]).toBe(R.NONE);
    applyBrush(w, { kind: 'resource', res: R.GEMS }, 30.5, 30.5, 1);
    expect(w.res[30 * 64 + 30]).toBe(R.GEMS);
    applyBrush(w, { kind: 'resource', res: R.COPPER }, 40.5, 40.5, 1);
    expect(w.res[40 * 64 + 40]).toBe(R.COPPER);
    applyBrush(w, { kind: 'resource', res: R.NONE }, 30.5, 30.5, 3);
    expect(w.res[30 * 64 + 30]).toBe(R.NONE);
    expect(w.res[40 * 64 + 40]).toBe(R.COPPER);
  });
});
