import { describe, it, expect } from 'vitest';
import { tracksFor, nextTrack, TRACK_FILES } from '../src/audio/songs';
import type { Track } from '../src/audio/songs';

// the same numbers every time, between 0 and 1
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('which song suits the moment', () => {
  it('plays the war song in a war, by day, by night and in the rain', () => {
    expect(tracksFor(0.5, true, 0, null)).toEqual(['iron_banners']);
    expect(tracksFor(0.02, true, 0, null)).toEqual(['iron_banners']);
    expect(tracksFor(0.5, true, 0.9, null)).toEqual(['iron_banners']);
  });

  it('plays the rain song in a heavy rain, and keeps it until the rain has nearly gone', () => {
    expect(tracksFor(0.5, false, 0.8, null)).toEqual(['hearth_and_rain']);
    expect(tracksFor(0.02, false, 0.8, null)).toEqual(['hearth_and_rain']);
    expect(tracksFor(0.5, false, 0.3, null)).toEqual(['lantern_road', 'harvest_fair']);
    expect(tracksFor(0.5, false, 0.3, 'hearth_and_rain')).toEqual(['hearth_and_rain']);
    expect(tracksFor(0.5, false, 0.05, 'hearth_and_rain')).toEqual(['lantern_road', 'harvest_fair']);
  });

  it('plays the night song at night and the two day songs by day', () => {
    expect(tracksFor(0.02, false, 0, null)).toEqual(['moonlit_cloister']);
    expect(tracksFor(0.5, false, 0, null)).toEqual(['lantern_road', 'harvest_fair']);
  });

  it('has a file for every song', () => {
    const all: Track[] = ['lantern_road', 'harvest_fair', 'moonlit_cloister', 'iron_banners', 'hearth_and_rain'];
    for (const t of all) expect(TRACK_FILES[t]).toBe('music/' + t + '.ogg');
  });
});

describe('the next song', () => {
  it('is never the one that just played when there is another to choose', () => {
    const rng = seeded(11);
    let last: Track | null = null;
    for (let i = 0; i < 50; i++) {
      const next = nextTrack(['lantern_road', 'harvest_fair'], last, rng);
      expect(next).not.toBe(last);
      last = next;
    }
  });

  it('is the only song when there is just one, and the same for the same numbers', () => {
    expect(nextTrack(['iron_banners'], 'iron_banners', seeded(1))).toBe('iron_banners');
    expect(nextTrack(['lantern_road', 'harvest_fair'], null, seeded(5))).toBe(nextTrack(['lantern_road', 'harvest_fair'], null, seeded(5)));
  });
});
