import { describe, it, expect } from 'vitest';
import { DAY_MS, newSky, skyAt, skyAtDay, glitterWeight, GLITTER_PERIOD, sunStripe, layerTint, mixRgb, mulRgb, periodOf, easeDay } from '../src/render/sky';

function lum(c: number): number {
  return 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
}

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

describe('light on the land', () => {
  it('is white at noon, dark and blue at midnight, and orange around sunrise and sunset', () => {
    const noon = skyAtDay(0.5, newSky());
    expect(noon.ambient).toBe(0xffffff);
    expect(noon.night).toBe(0);
    const midnight = skyAtDay(0, newSky());
    expect(midnight.night).toBe(1);
    expect(lum(midnight.ambient)).toBeLessThan(lum(noon.ambient) * 0.55);
    expect(midnight.ambient & 255).toBeGreaterThan((midnight.ambient >> 16) & 255);
    const dawn = skyAtDay(0.25, newSky());
    expect((dawn.ambient >> 16) & 255).toBeGreaterThan(dawn.ambient & 255);
    expect(dawn.night).toBeGreaterThan(0.2);
    expect(dawn.night).toBeLessThan(0.8);
  });

  it('darkens and brightens smoothly through the day', () => {
    let last = skyAtDay(0, newSky()).night;
    for (let i = 1; i <= 100; i++) {
      const n = skyAtDay(i / 100, newSky()).night;
      expect(Math.abs(n - last)).toBeLessThan(0.15);
      last = n;
    }
  });

  it('lets a layer keep part of its own color at night', () => {
    const night = skyAtDay(0, newSky()).ambient;
    expect(layerTint(night, 0)).toBe(night);
    expect(layerTint(night, 1)).toBe(0xffffff);
    expect(lum(layerTint(night, 0.5))).toBeGreaterThan(lum(night));
    expect(lum(layerTint(night, 0.5))).toBeLessThan(255);
    expect(mixRgb(0x000000, 0xffffff, 0.5)).toBe(0x808080);
  });

  it('multiplies two tints, where white changes nothing and a darker one darkens', () => {
    expect(mulRgb(0xffffff, 0xd2e0f2)).toBe(0xd2e0f2);
    expect(mulRgb(0x808080, 0x808080)).toBe(0x404040);
    expect(mulRgb(0xff0000, 0x00ff00)).toBe(0);
  });
});

describe('time of day on the screen', () => {
  it('names the parts of the day', () => {
    expect(periodOf(0.5)).toBe('Day');
    expect(periodOf(0)).toBe('Night');
    expect(periodOf(0.25)).toBe('Dawn');
    expect(periodOf(0.75)).toBe('Dusk');
  });

  it('sweeps the shown time toward a target by the shortest way, and arrives', () => {
    expect(easeDay(0.5, 0.5, 1000)).toBeCloseTo(0.5, 9);
    // halfway round it can go either way; it must move, but only a little
    const one = easeDay(0, 0.5, 100);
    const moved = Math.min(one, 1 - one);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.1);
    let d = 0.95;
    for (let i = 0; i < 400; i++) d = easeDay(d, 0.05, 100);
    expect(d).toBeCloseTo(0.05, 6);
    // from 0.9 to 0.1 the short way goes up through midnight, not down through noon
    const up = easeDay(0.9, 0.1, 100);
    expect(up > 0.9 || up < 0.05).toBe(true);
  });
});
