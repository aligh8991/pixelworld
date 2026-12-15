import { describe, it, expect } from 'vitest';
import { SEASON_TICKS, YEAR_TICKS, SEASON_NAMES, seasonOf, seasonProgress, seasonValue, seasonTint, snowAt, leavesAt, petalsAt, TREE_GROWTH, CROP_YIELD, BREEDING, BLOOM } from '../src/shared/calendar';

describe('calendar', () => {
  it('starts every world in spring and walks through the four seasons', () => {
    expect(seasonOf(0)).toBe(0);
    expect(seasonOf(SEASON_TICKS - 1)).toBe(0);
    expect(seasonOf(SEASON_TICKS)).toBe(1);
    expect(seasonOf(SEASON_TICKS * 2)).toBe(2);
    expect(seasonOf(SEASON_TICKS * 3)).toBe(3);
    expect(seasonOf(YEAR_TICKS)).toBe(0);
    expect(SEASON_NAMES.length).toBe(4);
    expect(seasonProgress(SEASON_TICKS / 2)).toBeCloseTo(0.5, 9);
  });

  it('gives the anchor values in the middle of each season and changes smoothly in between', () => {
    const a = [1, 2, 3, 4];
    for (let s = 0; s < 4; s++) expect(seasonValue(s * SEASON_TICKS + SEASON_TICKS / 2, a)).toBeCloseTo(a[s], 9);
    let last = seasonValue(0, a);
    for (let t = 1; t <= YEAR_TICKS * 2; t += 7) {
      const v = seasonValue(t, a);
      expect(Math.abs(v - last)).toBeLessThan(0.1);
      last = v;
    }
    // the end of winter flows into the start of spring without a jump
    expect(seasonValue(YEAR_TICKS - 1, a)).toBeCloseTo(seasonValue(YEAR_TICKS, a), 2);
  });

  it('averages trees and animals to exactly 1 over a year, and crops to a little more to make up for food that spoils', () => {
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    for (const effect of [BREEDING, TREE_GROWTH]) {
      expect(mean(effect)).toBeCloseTo(1, 9);
      let sum = 0;
      for (let t = 0; t < YEAR_TICKS; t++) sum += seasonValue(t, effect);
      expect(sum / YEAR_TICKS).toBeCloseTo(1, 2);
    }
    expect(mean(CROP_YIELD)).toBeGreaterThanOrEqual(1);
    expect(mean(CROP_YIELD)).toBeLessThan(1.2);
    expect(Math.min(...CROP_YIELD)).toBeGreaterThanOrEqual(0.75);
    expect(TREE_GROWTH[3]).toBeLessThan(TREE_GROWTH[0]);
    expect(CROP_YIELD[3]).toBeLessThan(CROP_YIELD[1]);
    expect(BLOOM[3]).toBe(0);
  });

  it('tints the land warm in autumn and cold in winter, and not at all in summer', () => {
    const mid = (s: number) => s * SEASON_TICKS + SEASON_TICKS / 2;
    expect(seasonTint(mid(1))).toBe(0xffffff);
    const autumn = seasonTint(mid(2));
    expect((autumn >> 16) & 255).toBeGreaterThan(autumn & 255);
    const winter = seasonTint(mid(3));
    expect(winter & 255).toBeGreaterThan((winter >> 16) & 255);
  });

  it('fills the air with snow in winter, leaves in autumn and petals in spring, and nothing in summer', () => {
    const mid = (s: number) => s * SEASON_TICKS + SEASON_TICKS / 2;
    expect(snowAt(mid(3))).toBeCloseTo(1, 9);
    expect(leavesAt(mid(2))).toBeCloseTo(1, 9);
    expect(petalsAt(mid(0))).toBeCloseTo(1, 9);
    expect(snowAt(mid(1)) + leavesAt(mid(1)) + petalsAt(mid(1))).toBeCloseTo(0, 9);
    expect(snowAt(mid(1))).toBe(0);
  });
});
