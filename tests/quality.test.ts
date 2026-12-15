import { describe, it, expect } from 'vitest';
import { QUALITY, qualityOf } from '../src/render/quality';
import type { QualityProfile } from '../src/render/quality';
import { resolutionCap } from '../src/save/settings';

const KEYS = Object.keys(QUALITY.high) as (keyof QualityProfile)[];

describe('quality presets', () => {
  it('draw less on low than on medium, and less on medium than on high', () => {
    for (const k of KEYS) {
      expect(QUALITY.low[k], k).toBeLessThanOrEqual(QUALITY.medium[k]);
      expect(QUALITY.medium[k], k).toBeLessThanOrEqual(QUALITY.high[k]);
    }
    expect(QUALITY.low.plants).toBeLessThan(QUALITY.high.plants);
  });

  it('keep everything the game shows on high, and the share drawn between 0 and 1', () => {
    expect(QUALITY.high.plantDensity).toBe(1);
    expect(QUALITY.high.glintDensity).toBe(1);
    for (const name of ['low', 'medium', 'high'] as const) {
      expect(QUALITY[name].plantDensity).toBeGreaterThan(0);
      expect(QUALITY[name].glintDensity).toBeGreaterThan(0);
      expect(QUALITY[name].plantDensity).toBeLessThanOrEqual(1);
    }
  });

  it('agree with the resolution the game starts with, and fall back to medium', () => {
    for (const name of ['low', 'medium', 'high'] as const) expect(QUALITY[name].resolution).toBe(resolutionCap(name));
    expect(qualityOf('nonsense')).toBe(QUALITY.medium);
    expect(qualityOf('low')).toBe(QUALITY.low);
  });
});
