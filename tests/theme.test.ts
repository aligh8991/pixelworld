import { describe, it, expect } from 'vitest';
import { THEMES } from '../src/ui/theme';
import { PALETTE } from './palette';

function lum(hex: string): number {
  const v = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function ratio(a: string, b: string): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('the oak theme', () => {
  it('uses only colors of the palette of the art bible', () => {
    const oak = THEMES.oak;
    for (const k of Object.keys(oak) as (keyof typeof oak)[]) expect(PALETTE.has(oak[k].toLowerCase()), k + ' ' + oak[k]).toBe(true);
  });

  it('keeps text readable: at least 4.5 to 1 for the text on the page and the numbers, and for the title on the title bar', () => {
    const o = THEMES.oak;
    expect(ratio(o.ink, o.paper)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(o.ink, o.paperDark)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(o.num, o.paper)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(o.num, o.paperDark)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(o.title, o.wood)).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', o.woodDark)).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', o.accent)).toBeGreaterThanOrEqual(4.5);
  });
});
