import { describe, it, expect } from 'vitest';
import { snapFont, FONT_GRID } from '../src/ui/type';

describe('the type sizes of the interface', () => {
  it('come out as 12, 16, 20 and 24 CSS pixels on a phone with a ratio of 2.75', () => {
    expect(snapFont(12, 2.75)).toBeCloseTo(12, 5);
    expect(snapFont(16, 2.75)).toBeCloseTo(16, 5);
    expect(snapFont(20, 2.75)).toBeCloseTo(20, 5);
    expect(snapFont(24, 2.75)).toBeCloseTo(24, 5);
  });

  it('always cover a whole number of screen pixels per design pixel, whatever the ratio', () => {
    for (const dpr of [1, 1.5, 2, 2.625, 2.75, 3, 3.5]) {
      for (const want of [12, 16, 20, 24]) {
        const screen = snapFont(want, dpr) * dpr;
        expect(screen / FONT_GRID).toBeCloseTo(Math.round(screen / FONT_GRID), 6);
        expect(screen).toBeGreaterThanOrEqual(FONT_GRID - 1e-6);
      }
    }
  });

  it('grow with the wanted size', () => {
    const a = snapFont(12, 2.75);
    const b = snapFont(16, 2.75);
    const c = snapFont(24, 2.75);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
  });
});
