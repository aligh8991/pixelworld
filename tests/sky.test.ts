import { describe, it, expect } from 'vitest';
import { DAY_MS, newSky, skyAt, glitterWeight, GLITTER_PERIOD, sunStripe } from '../src/render/sky';

describe('sky', () => {
  it('shines the sun by day and the moon by night, and cycles once a day', () => {
    const s = newSky();
    // the game starts at 0.3 of a day: just after sunrise
    skyAt(0, s);
    expect(s.sun).toBeGreaterThan(0.3);
    expect(s.moon).toBe(0);
    skyAt(DAY_MS * 0.2, s);
    expect(s.sun).toBe(1);
    skyAt(DAY_MS * 0.7, s);
    expect(Math.min(s.day, 1 - s.day)).toBeCloseTo(0, 5);
    expect(s.sun).toBe(0);
    expect(s.moon).toBeGreaterThan(0.8);
    const a = skyAt(1234567, newSky());
    const b = skyAt(1234567 + DAY_MS, newSky());
    expect(a.sun).toBeCloseTo(b.sun, 6);
  });

  it('turns the sunlight orange when the sun is low', () => {
    const low = skyAt(0, newSky());
    const high = skyAt(DAY_MS * 0.2, newSky());
    expect(low.sunTint & 255).toBeLessThan(high.sunTint & 255);
    expect((high.sunTint >> 16) & 255).toBe(255);
  });

  it('puts glitter in repeating stripes that drift', () => {
    expect(glitterWeight(10, 10)).toBeCloseTo(1, 6);
    expect(glitterWeight(10 + GLITTER_PERIOD, 10)).toBeCloseTo(1, 6);
    expect(glitterWeight(10 + GLITTER_PERIOD / 2, 10)).toBeLessThan(0.01);
    expect(glitterWeight(12, 10)).toBeCloseTo(glitterWeight(8, 10), 6);
    expect(sunStripe(0.5)).toBeGreaterThan(sunStripe(0.25));
  });
});
