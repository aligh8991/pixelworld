import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { FX, FX_STRIDE } from '../src/shared/fx';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit, killUnit } from '../src/sim/units';
import { pushFx, drainFx } from '../src/sim/fx';

function world(): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(3, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('things to draw', () => {
  it('report how and where someone died, once', () => {
    const w = world();
    const p = spawnUnit(w, KIND.HUMAN, 20.5, 21.5, -1, 25);
    killUnit(w, p, 'war');
    const q = drainFx(w);
    expect(q.length).toBe(FX_STRIDE);
    expect(q[0]).toBe(FX.DEATH);
    expect(q[1]).toBeCloseTo(20.5, 5);
    expect(q[2]).toBeCloseTo(21.5, 5);
    expect(q[4]).toBe(1);
    expect(drainFx(w).length).toBe(0);
    killUnit(w, p, 'war');
    expect(drainFx(w).length).toBe(0);
  });

  it('tell a quiet death from a violent one, and an animal from a person', () => {
    const w = world();
    const old = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 70);
    const sheep = spawnUnit(w, KIND.SHEEP, 12.5, 10.5, -1, 5);
    const wolf = spawnUnit(w, KIND.WOLF, 14.5, 10.5, -1, 5);
    killUnit(w, old, 'old age');
    killUnit(w, sheep, 'wolf');
    killUnit(w, wolf, 'starvation');
    const q = drainFx(w);
    expect(q.length).toBe(FX_STRIDE * 3);
    expect(q[4]).toBe(0);
    expect(q[FX_STRIDE + 4]).toBe(3);
    expect(q[FX_STRIDE * 2 + 4]).toBe(2);
  });

  it('never queue without end', () => {
    const w = world();
    for (let i = 0; i < 2000; i++) pushFx(w, FX.COLLAPSE, 1, 1, 0, 0);
    expect(drainFx(w).length).toBeLessThanOrEqual(600 * FX_STRIDE);
  });
});
