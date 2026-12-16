import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { createWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { step, applyBrush, buildStats, inspectAt } from '../src/sim/step';
import { updateKingdoms } from '../src/sim/kingdom';
import { updateIndustry } from '../src/sim/industry';
import { updateWar } from '../src/sim/war';
import { updatePolitics } from '../src/sim/politics';
import { updateRulers } from '../src/sim/ruler';
import { updateCulture } from '../src/sim/culture';
import { serializeWorld } from '../src/sim/serialize';
import { setLaws } from '../src/sim/laws';

// How long the simulation takes on a large, busy world, with every law on. The numbers are printed as a table when the tests run.
// They come from the computer that runs the tests, which is much faster than a phone: a phone is often five to ten times slower, so read them as a comparison between systems, not as phone speeds.
// The limits below are very generous. They are only there to catch something that suddenly becomes many times slower.
function busyWorld(): World {
  const w = createWorld(5, 128, 'continents', { blank: 'grass' });
  setLaws(w, { fire: true, weather: true, harm: true, rulers: true, politics: true, culture: true });
  const races = [KIND.HUMAN, KIND.ELF, KIND.ORC, KIND.DWARF];
  let k = 0;
  for (const y of [20, 48, 76, 104]) {
    for (const x of [20, 48, 76, 104]) {
      for (let n = 0; n < 5; n++) applyBrush(w, { kind: 'spawn', unit: races[k % 4] }, x + 0.5, y + 0.5, 3);
      k++;
    }
  }
  for (let n = 0; n < 30; n++) applyBrush(w, { kind: 'spawn', unit: KIND.SHEEP + (n % 3) }, 10 + (n * 4) % 110, 60 + (n * 7) % 40, 2);
  return w;
}

function average(fn: () => void, times: number): number {
  const start = performance.now();
  for (let i = 0; i < times; i++) fn();
  return (performance.now() - start) / times;
}

describe('performance', () => {
  it('keeps a tick and the once-a-second systems fast on a large busy world', () => {
    const w = busyWorld();
    for (let t = 0; t < 800; t++) step(w);
    const people = buildStats(w).persons;
    let units = 0;
    for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1) units++;

    // a tick: the average and the slowest of two hundred
    let worst = 0;
    let total = 0;
    for (let t = 0; t < 200; t++) {
      const a = performance.now();
      step(w);
      const d = performance.now() - a;
      total += d;
      if (d > worst) worst = d;
    }
    const tick = total / 200;

    // each system of the second, called by itself
    const rows: Record<string, number> = {
      'kingdoms (updateKingdoms)': average(() => updateKingdoms(w), 20),
      'culture and families (updateCulture)': average(() => updateCulture(w), 20),
      'rulers (updateRulers)': average(() => updateRulers(w), 20),
      'economy, knowledge, culture bonus (updateIndustry)': average(() => updateIndustry(w), 20),
      'war (updateWar)': average(() => updateWar(w), 20),
      'politics (updatePolitics)': average(() => updatePolitics(w), 20),
      'stats for the screen (buildStats)': average(() => buildStats(w), 20),
      'inspect a kingdom building': average(() => {
        for (const kd of w.kingdoms) if (kd.alive) inspectAt(w, kd.cx + 0.5, kd.cy + 0.5);
      }, 5),
      'save (serializeWorld)': average(() => serializeWorld(w), 5),
    };
    const lines = ['', 'people ' + people + ', units ' + units + ', kingdoms ' + w.kingdoms.filter((k) => k.alive).length, 'one tick: average ' + tick.toFixed(2) + ' ms, slowest ' + worst.toFixed(2) + ' ms (a tick has 100 ms at normal speed and 10 ms at 10x)'];
    for (const name of Object.keys(rows)) lines.push(name + ': ' + rows[name].toFixed(3) + ' ms');
    console.log(lines.join('\n'));

    expect(people).toBeGreaterThan(0);
    expect(tick).toBeLessThan(100);
    expect(worst).toBeLessThan(1000);
    for (const name of Object.keys(rows)) expect(rows[name]).toBeLessThan(250);
  }, 120000);
});
