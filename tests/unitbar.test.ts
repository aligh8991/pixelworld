import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { spawnUnit } from '../src/sim/units';
import { buildUnitView } from '../src/sim/unitView';
import { flatWorld } from './helpers';

describe('what the bar of a creature shows', () => {
  it('gives a person a task, a mood from 0 to 100 and a word for it', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    const v = buildUnitView(w, i);
    expect(typeof v.task).toBe('string');
    expect((v.task || '').length).toBeGreaterThan(0);
    expect(v.mood).toBeGreaterThanOrEqual(0);
    expect(v.mood).toBeLessThanOrEqual(100);
    expect(['Starving', 'Joyful', 'Content', 'Uneasy', 'Miserable']).toContain(v.moodWord);
  });

  it('gives an animal a task and no mood', () => {
    const w = flatWorld(64, 3);
    const sheep = spawnUnit(w, KIND.SHEEP, 10.5, 10.5, -1, 3);
    const v = buildUnitView(w, sheep);
    expect(['Hunting', 'Fleeing', 'Wandering', 'Resting']).toContain(v.task);
    expect(v.mood).toBeUndefined();
    expect(v.moodWord).toBeUndefined();
  });

  it('says the creature is hunger-starved in the mood when it is starving', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.hunger[i] = 90;
    expect(buildUnitView(w, i).moodWord).toBe('Starving');
  });
});
