/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { T, R, B, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { applyBrush } from '../src/sim/brush';

// Every tool of the dock (see ui/tools.ts) is a brush that the worker applies with applyBrush (see sim/brush.ts). A brush that does nothing would be a dead button.
// This file has one check for every kind of brush, every weather and disaster and every map tool: a small world, the brush used in the middle of it, and the change it promises.
// Weather and disasters are judged by a snapshot of the world (its arrays of numbers and its lists) before and after. The last test reads ui/tools.ts as text,
// as tests/uicolors.test.ts does (the project has no Node types, and tools.ts cannot be imported here since it makes pictures), and stops the tests when a tool is there that has no check here.

const SIZE = 64;
const MID = 32.5;
const IDX = 32 * SIZE + 32;

function land(ground: number, res = 0): World {
  const n = SIZE * SIZE;
  return emptyWorld(3, SIZE, 'continents', new Uint8Array(n).fill(ground), new Uint8Array(n).fill(res), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function alive(w: World): number {
  let c = 0;
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1) c++;
  return c;
}

function snapshot(w: World): string {
  const parts: string[] = [];
  const any = w as any;
  for (const key of Object.keys(any).sort()) {
    if (key === 'rng' || key === 'events') continue;
    const v = any[key];
    if (ArrayBuffer.isView(v)) {
      const a = v as any;
      let s = 0;
      for (let i = 0; i < a.length; i++) s = (s * 31 + a[i]) | 0;
      parts.push(key + ':' + s);
    } else if (Array.isArray(v)) {
      let text = '';
      try {
        text = JSON.stringify(v);
      } catch (e) {
        text = String(v.length);
      }
      parts.push(key + ':' + text);
    } else if (typeof v === 'number') {
      parts.push(key + ':' + v);
    }
  }
  return parts.join('|');
}

const TERRAINS = [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.FOREST, T.HILLS, T.MOUNTAIN, T.SNOW, T.SWAMP, T.LAVA, T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN];
const ORES = [R.ROCK, R.IRON, R.COPPER, R.GOLD, R.GEMS];

function weather(what: 'rain' | 'snow' | 'heat'): void {
  const w = land(T.GRASS);
  const before = snapshot(w);
  applyBrush(w, { kind: 'weather', what }, MID, MID, 2);
  expect(snapshot(w)).not.toBe(before);
}

function disaster(what: 'lightning' | 'meteor' | 'quake' | 'fire'): void {
  const w = land(T.FOREST, R.TREE);
  const before = snapshot(w);
  applyBrush(w, { kind: 'disaster', what }, MID, MID, 2);
  expect(snapshot(w)).not.toBe(before);
}

// the keys are the names that ui/tools.ts gives its brushes: kind:..., what:... and op:...
const CHECKS: Record<string, () => void> = {
  'kind:terrain': () => {
    for (const t of TERRAINS) {
      const w = land(t === T.GRASS ? T.SAND : T.GRASS);
      applyBrush(w, { kind: 'terrain', terrain: t }, MID, MID, 1);
      expect(w.type[IDX], 'terrain ' + t).toBe(t);
    }
  },
  'kind:tree': () => {
    const w = land(T.GRASS);
    applyBrush(w, { kind: 'tree' }, MID, MID, 1);
    expect(w.res[IDX]).toBe(R.TREE);
  },
  'kind:resource': () => {
    for (const res of ORES) {
      const w = land(T.GRASS);
      applyBrush(w, { kind: 'resource', res }, MID, MID, 1);
      expect(w.res[IDX], 'ore ' + res).toBe(res);
    }
    const w = land(T.GRASS, R.IRON);
    applyBrush(w, { kind: 'resource', res: R.NONE }, MID, MID, 1);
    expect(w.res[IDX]).toBe(R.NONE);
  },
  'op:raise': () => {
    const w = land(T.GRASS);
    applyBrush(w, { kind: 'map', op: 'raise' }, MID, MID, 1);
    expect(w.type[IDX]).toBe(T.HILLS);
  },
  'op:lower': () => {
    const w = land(T.GRASS);
    applyBrush(w, { kind: 'map', op: 'lower' }, MID, MID, 1);
    expect(w.type[IDX]).toBe(T.SAND);
  },
  'op:smooth': () => {
    const w = land(T.GRASS);
    w.type[IDX] = T.HILLS;
    applyBrush(w, { kind: 'map', op: 'smooth' }, MID, MID, 1);
    expect(w.type[IDX]).toBe(T.GRASS);
  },
  'op:island': () => {
    const w = land(T.OCEAN);
    applyBrush(w, { kind: 'map', op: 'island' }, MID, MID, 1);
    expect(w.type[IDX]).toBe(T.GRASS);
  },
  'kind:spawn': () => {
    for (let k = 0; k <= 6; k++) {
      const w = land(T.GRASS);
      applyBrush(w, { kind: 'spawn', unit: k }, MID, MID, 4);
      expect(alive(w), 'creature ' + k).toBeGreaterThan(0);
    }
  },
  'kind:erase': () => {
    const w = land(T.GRASS);
    const i = spawnUnit(w, KIND.HUMAN, MID, MID, -1, 30);
    expect(w.units.alive[i]).toBe(1);
    applyBrush(w, { kind: 'erase' }, MID, MID, 1);
    expect(w.units.alive[i]).toBe(0);
  },
  'kind:wreck': () => {
    const w = land(T.GRASS);
    w.bld[IDX] = B.WALL;
    applyBrush(w, { kind: 'wreck' }, MID, MID, 1);
    expect(w.bld[IDX]).toBe(B.NONE);
  },
  'kind:magnet': () => {
    const w = land(T.GRASS);
    const i = spawnUnit(w, KIND.HUMAN, MID, MID, -1, 30);
    applyBrush(w, { kind: 'magnet', phase: 'grab' }, MID, MID, 2);
    applyBrush(w, { kind: 'magnet', phase: 'move' }, MID + 8, MID, 2);
    applyBrush(w, { kind: 'magnet', phase: 'drop' }, 0, 0, 2);
    expect(Math.abs(w.units.x[i] - MID)).toBeGreaterThan(1);
  },
  'what:rain': () => weather('rain'),
  'what:snow': () => weather('snow'),
  'what:heat': () => weather('heat'),
  'what:clear': () => {
    const w = land(T.GRASS);
    applyBrush(w, { kind: 'weather', what: 'rain' }, MID, MID, 2);
    const before = snapshot(w);
    applyBrush(w, { kind: 'weather', what: 'clear' }, MID, MID, 2);
    expect(snapshot(w)).not.toBe(before);
  },
  'what:lightning': () => disaster('lightning'),
  'what:meteor': () => disaster('meteor'),
  'what:quake': () => disaster('quake'),
  'what:fire': () => disaster('fire'),
  'what:extinguish': () => {
    const w = land(T.FOREST, R.TREE);
    applyBrush(w, { kind: 'disaster', what: 'fire' }, MID, MID, 2);
    const before = snapshot(w);
    applyBrush(w, { kind: 'disaster', what: 'extinguish' }, MID, MID, 3);
    expect(snapshot(w)).not.toBe(before);
  },
};

const TOOLS = import.meta.glob('../src/ui/tools.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// the brushes that ui/tools.ts gives to its tools, as the same names
function toolNames(): string[] {
  const text = TOOLS['../src/ui/tools.ts'];
  expect(typeof text, 'tools.ts was not found').toBe('string');
  const found: string[] = [];
  for (const part of ['kind', 'what', 'op']) {
    const re = new RegExp(part + ": '([a-z]+)'", 'g');
    let m = re.exec(text);
    while (m) {
      const name = part + ':' + m[1];
      if (found.indexOf(name) < 0) found.push(name);
      m = re.exec(text);
    }
  }
  return found;
}

describe('the brushes of the dock', () => {
  for (const name of Object.keys(CHECKS)) {
    it('the tool ' + name + ' changes the world', () => {
      CHECKS[name]();
    });
  }

  it('are the same as the brushes that tools.ts gives to its tools', () => {
    const used = toolNames();
    expect(used.length).toBeGreaterThan(0);
    expect(Object.keys(CHECKS).sort()).toEqual(used.slice().sort());
  });
});
