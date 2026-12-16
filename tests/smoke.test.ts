import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { createWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush, buildStats, inspectAt } from '../src/sim/step';
import { applyEdit } from '../src/sim/edit';
import { setLaws } from '../src/sim/laws';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import type { Brush, EditOp } from '../src/shared/protocol';

// A world is played for a while with every law on, then every tool of the dock and every button of the inspect window is used on it,
// and it is saved and loaded. Nothing may throw, and nobody may end up at a number that is not a number or outside the map.
const STYLES = ['continents', 'islands', 'pangaea'] as const;

function meadow(): World {
  const w = createWorld(21, 64, 'continents', { blank: 'grass' });
  setLaws(w, { fire: true, weather: true, harm: true, rulers: true, politics: true, culture: true });
  // four small groups, one of each race, far enough apart to found four kingdoms
  const spots: number[][] = [[18, 18, KIND.HUMAN], [46, 18, KIND.ELF], [18, 46, KIND.ORC], [46, 46, KIND.DWARF]];
  for (const s of spots) for (let k = 0; k < 3; k++) applyBrush(w, { kind: 'spawn', unit: s[2] }, s[0] + 0.5, s[1] + 0.5, 2);
  return w;
}

function run(w: World, ticks: number): void {
  for (let t = 0; t < ticks; t++) step(w);
}

function sane(w: World): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1) continue;
    expect(Number.isFinite(u.x[i]) && Number.isFinite(u.y[i])).toBe(true);
    expect(u.x[i] >= -2 && u.y[i] >= -2 && u.x[i] <= w.size + 2 && u.y[i] <= w.size + 2).toBe(true);
    expect(Number.isFinite(u.hp[i]) && Number.isFinite(u.hunger[i]) && Number.isFinite(u.age[i])).toBe(true);
  }
  for (const kd of w.kingdoms) {
    expect(Number.isFinite(kd.food) && Number.isFinite(kd.wood) && Number.isFinite(kd.stone) && Number.isFinite(kd.iron)).toBe(true);
    expect(Number.isFinite(kd.popularity)).toBe(true);
  }
}

function allBrushes(): Brush[] {
  const list: Brush[] = [];
  for (const t of [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.FOREST, T.HILLS, T.MOUNTAIN, T.SNOW, T.SWAMP, T.LAVA, T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN]) list.push({ kind: 'terrain', terrain: t });
  list.push({ kind: 'tree' });
  for (const r of [R.ROCK, R.IRON, R.COPPER, R.GOLD, R.GEMS, R.NONE]) list.push({ kind: 'resource', res: r });
  for (const op of ['raise', 'lower', 'smooth', 'island'] as const) list.push({ kind: 'map', op });
  for (const k of [0, 1, 2, 3, 4, 5, 6]) list.push({ kind: 'spawn', unit: k });
  list.push({ kind: 'erase' }, { kind: 'wreck' });
  list.push({ kind: 'magnet', phase: 'grab' }, { kind: 'magnet', phase: 'move' }, { kind: 'magnet', phase: 'drop' });
  for (const what of ['rain', 'snow', 'heat', 'clear'] as const) list.push({ kind: 'weather', what });
  for (const what of ['lightning', 'fire', 'extinguish', 'meteor', 'quake'] as const) list.push({ kind: 'disaster', what });
  return list;
}

describe('smoke test', () => {
  it('plays a world with every law on, then uses every tool, button and a save', () => {
    const w = meadow();
    run(w, 1500);
    sane(w);
    expect(w.kingdoms.length).toBeGreaterThan(0);
    expect(buildStats(w).persons).toBeGreaterThan(0);

    // every tool of the dock, at a size from small to large, in the middle of the map and near an edge
    const spots = [[32.5, 32.5], [1.5, 1.5], [62.5, 62.5]];
    for (const brush of allBrushes()) {
      for (const s of spots) {
        for (const radius of [1, 2, 4]) applyBrush(w, brush, s[0], s[1], radius);
      }
      run(w, 10);
    }
    run(w, 300);
    sane(w);

    // inspecting every part of the map
    let found = 0;
    for (let y = 0; y < w.size; y += 3) {
      for (let x = 0; x < w.size; x += 3) {
        const info = inspectAt(w, x + 0.5, y + 0.5);
        if (info) found++;
      }
    }
    expect(found).toBeGreaterThan(0);

    // every button of the inspect window, on every kingdom and on a person
    const ops: EditOp[] = ['heal', 'feed', 'older', 'younger', 'longer', 'shorter', 'rename', 'gift', 'teach', 'tax', 'war', 'peace', 'ally', 'unally', 'rebel'];
    let person = -1;
    for (let i = 0; i < w.units.count; i++) {
      if (w.units.alive[i] === 1 && w.units.kind[i] < 4) {
        person = i;
        break;
      }
    }
    for (const kd of w.kingdoms) {
      for (const op of ops) applyEdit(w, { op, unit: person, kingdom: kd.id, name: 'Testland' });
      run(w, 20);
    }
    if (person >= 0) applyEdit(w, { op: 'smite', unit: person, kingdom: -1 });
    run(w, 100);
    sane(w);

    // save, load and play on
    const loaded = deserializeWorld(structuredClone(serializeWorld(w)));
    expect(loaded.kingdoms.length).toBe(w.kingdoms.length);
    expect(buildStats(loaded).persons).toBe(buildStats(w).persons);
    run(loaded, 200);
    sane(loaded);
  }, 120000);

  it('makes and plays a world of every terrain style', () => {
    for (const style of STYLES) {
      const w = createWorld(7, 64, style);
      run(w, 200);
      sane(w);
      expect(buildStats(w).animals).toBeGreaterThanOrEqual(0);
    }
  }, 60000);
});
