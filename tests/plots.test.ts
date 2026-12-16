import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { atWar, plotWar, cancelPlot, plotList, declareWar, makePeace, warList } from '../src/sim/war';
import { buildWarView } from '../src/sim/warView';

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

function withTwoKingdoms(): World {
  const w = twoVillages();
  applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 28.5, 48.5, 3);
  applyBrush(w, { kind: 'spawn', unit: KIND.ORC }, 66.5, 48.5, 3);
  for (let t = 0; t < 20000 && w.kingdoms.length < 2; t++) step(w);
  return w;
}

describe('war plots and the wars page', () => {
  it('shows nothing when nobody fights or plots', () => {
    const w = twoVillages();
    const view = buildWarView(w);
    expect(view.wars.length).toBe(0);
    expect(view.plots.length).toBe(0);
  }, 60000);

  it('plots a war, can stop the plot, and shows a war with its sides until peace', () => {
    const w = withTwoKingdoms();
    expect(w.kingdoms.length).toBeGreaterThanOrEqual(2);
    expect(plotWar(w, 0, 1)).toBe(true);
    // the same plot cannot be started twice
    expect(plotWar(w, 1, 0)).toBe(false);
    let view = buildWarView(w);
    expect(view.plots.length).toBe(1);
    expect(view.plots[0].from).toBe(0);
    expect(view.plots[0].to).toBe(1);
    expect(view.plots[0].progress).toBeGreaterThanOrEqual(0);
    expect(view.plots[0].progress).toBeLessThan(1);
    expect(plotList(w).length).toBe(1);
    expect(cancelPlot(w, 1, 0)).toBe(true);
    expect(plotList(w).length).toBe(0);
    expect(cancelPlot(w, 0, 1)).toBe(false);

    expect(declareWar(w, 0, 1)).toBe(true);
    expect(atWar(0, 1)).toBe(true);
    view = buildWarView(w);
    expect(view.wars.length).toBe(1);
    expect(view.wars[0].a).toBe(0);
    expect(view.wars[0].b).toBe(1);
    expect(view.wars[0].deadA).toBe(0);
    expect(warList(w).length).toBe(1);
    // there is no plot against someone you are already fighting
    expect(plotWar(w, 0, 1)).toBe(false);
    expect(makePeace(w, 0, 1)).toBe(true);
    expect(buildWarView(w).wars.length).toBe(0);
  }, 120000);

  it('declares the war when a plot has run its course', () => {
    const w = withTwoKingdoms();
    expect(plotWar(w, 0, 1)).toBe(true);
    let declared = false;
    for (let t = 0; t < 1500 && !declared; t++) {
      step(w);
      if (atWar(0, 1)) declared = true;
    }
    // the plot only turns into a war while the plotter still has an army of three; with fewer it is dropped
    expect(declared || plotList(w).length === 0).toBe(true);
  }, 120000);
});
