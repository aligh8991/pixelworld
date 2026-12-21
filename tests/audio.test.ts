import { describe, it, expect } from 'vitest';
import { FX, FX_STRIDE } from '../src/shared/fx';
import type { GameEvent } from '../src/shared/protocol';
import { place, planFx, planEffects, planBolts, planEvents, dayness, moodOf, rainOver, nextNote, freqOf, Limiter, SCALES, ROOTS } from '../src/audio/plan';

// a screen of 20 by 36 tiles, 10 tiles from the left and 20 from the top
const VIEW = { x0: 10, y0: 20, x1: 30, y1: 56 };

function fx(...rows: number[][]): number[] {
  const out: number[] = [];
  for (const r of rows) {
    expect(r.length).toBe(FX_STRIDE);
    out.push(...r);
  }
  return out;
}

// the same numbers every time, between 0 and 1
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('where a sound is heard', () => {
  it('is loudest in the middle of the screen, panned to the side it came from, and silent far away', () => {
    const mid = place(VIEW, 20, 38) as { gain: number; pan: number };
    const side = place(VIEW, 28, 38) as { gain: number; pan: number };
    expect(mid.gain).toBeGreaterThan(side.gain);
    expect(Math.abs(mid.pan)).toBeLessThan(0.01);
    expect(side.pan).toBeGreaterThan(0.3);
    expect((place(VIEW, 12, 38) as { pan: number }).pan).toBeLessThan(-0.3);
    expect(place(VIEW, 200, 200)).toBeNull();
  });

  it('is quieter when the map is zoomed far out', () => {
    const near = place(VIEW, 20, 38) as { gain: number };
    const far = place({ x0: -100, y0: -100, x1: 140, y1: 180 }, 20, 38) as { gain: number };
    expect(far.gain).toBeLessThan(near.gain);
  });
});

describe('the sounds of a frame', () => {
  it('gives each kind of death, an arrow, a collapse, a strike and a crown its own sound', () => {
    const cues = planFx(
      fx([FX.DEATH, 20, 38, 1, 1], [FX.DEATH, 21, 38, 1, 0], [FX.DEATH, 22, 38, 1, 2], [FX.ARROW, 20, 38, 24, 38], [FX.COLLAPSE, 19, 38, 0, 0], [FX.STRIKE, 18, 38, 0, 0], [FX.CROWN, 20, 40, 3, 0]),
      VIEW,
    );
    expect(cues.map((c) => c.sound)).toEqual(['death', 'deathSoft', 'animal', 'arrow', 'collapse', 'strike', 'crown']);
  });

  it('leaves out what is far from the screen, and caps a crowd of deaths', () => {
    expect(planFx(fx([FX.DEATH, 400, 400, 1, 1]), VIEW)).toEqual([]);
    const many: number[][] = [];
    for (let i = 0; i < 12; i++) many.push([FX.DEATH, 20, 38, 1, 1]);
    expect(planFx(fx(...many), VIEW).length).toBe(3);
  });

  it('lets a crown be heard even at the edge of the screen', () => {
    const cues = planFx(fx([FX.CROWN, 40, 38, 3, 0]), VIEW);
    expect(cues.length).toBe(1);
    expect(cues[0].gain).toBeGreaterThanOrEqual(0.3);
  });

  it('plays a meteor falling once, then its hit once, and a quake once', () => {
    const seen = new Map<string, number>();
    const falling = [0, 20, 38, 5, 1, 30];
    expect(planEffects(falling, seen, VIEW).map((c) => c.sound)).toEqual(['meteorFall']);
    expect(planEffects(falling, seen, VIEW)).toEqual([]);
    const landed = [0, 20, 38, 5, 8, 30];
    expect(planEffects(landed, seen, VIEW).map((c) => c.sound)).toEqual(['meteorHit']);
    expect(planEffects(landed, seen, VIEW)).toEqual([]);
    const quake = [1, 22, 40, 10, 0, 50];
    expect(planEffects(quake, seen, VIEW).map((c) => c.sound)).toEqual(['quake']);
    expect(planEffects(quake, seen, VIEW)).toEqual([]);
    // when they are gone and another comes at the same place, it is heard again
    expect(planEffects([], seen, VIEW)).toEqual([]);
    expect(planEffects(quake, seen, VIEW).map((c) => c.sound)).toEqual(['quake']);
  });

  it('plays thunder once for each bolt, later when it is far', () => {
    const seen = new Set<string>();
    const near = planBolts([20, 38, 0], seen, VIEW);
    expect(near.map((c) => c.sound)).toEqual(['thunder']);
    expect(planBolts([20, 38, 1], seen, VIEW)).toEqual([]);
    const far = planBolts([20, 38, 1, 40, 38, 0], seen, VIEW);
    expect(far.length).toBe(1);
    expect(far[0].delay).toBeGreaterThan(near[0].delay);
  });

  it('has a sound for war, peace and the other events of the realms, one of each kind', () => {
    const ev = (kind: string, text: string): GameEvent => ({ tick: 0, year: 0, kind, text, x: 0, y: 0, kingdom: 0 });
    const cues = planEvents([ev('war', 'Aldor declared war on Brest'), ev('war', 'Aldor went to war with Cael'), ev('peace', 'Aldor and Brest made peace'), ev('found', 'A kingdom was founded'), ev('war', 'Aldor is plotting war against Brest'), ev('info', 'something')]);
    expect(cues.map((c) => c.sound)).toEqual(['horn', 'peace', 'found']);
  });
});

describe('the world and the music', () => {
  it('has daylight at noon and none at midnight', () => {
    expect(dayness(0.5)).toBeCloseTo(1, 5);
    expect(dayness(0)).toBeCloseTo(0, 5);
    expect(dayness(0.25)).toBeCloseTo(0.5, 5);
  });

  it('picks the tune: war first, then night, else calm', () => {
    expect(moodOf(0.5, false)).toBe('calm');
    expect(moodOf(0.02, false)).toBe('night');
    expect(moodOf(0.5, true)).toBe('war');
    expect(moodOf(0.02, true)).toBe('war');
  });

  it('hears the rain only when a rain cloud is over the screen', () => {
    expect(rainOver([20, 38, 6, 0.8, 1, 0], VIEW)).toBeGreaterThan(0.5);
    expect(rainOver([20, 38, 6, 0.8, 1, 1], VIEW)).toBe(0);
    expect(rainOver([300, 300, 6, 0.8, 1, 0], VIEW)).toBe(0);
    expect(rainOver([20, 38, 6, 0.9, 1, 0, 22, 38, 6, 0.9, 2, 0], VIEW)).toBe(1);
  });

  it('plays only notes of the scale, inside two octaves, with the same tune for the same random numbers', () => {
    for (const mood of ['calm', 'night', 'war'] as const) {
      const rng = seeded(7);
      let step = 5;
      for (let i = 0; i < 200; i++) {
        const next = nextNote(mood, rng, step);
        step = next.step;
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThan(SCALES[mood].length * 2);
        const inScale = SCALES[mood].indexOf(((next.note.note - ROOTS[mood]) % 12 + 12) % 12) >= 0;
        expect(inScale).toBe(true);
        expect(next.note.dur).toBeGreaterThan(0);
        expect(next.note.wait).toBeGreaterThan(0);
      }
    }
    const a = nextNote('calm', seeded(3), 4);
    const b = nextNote('calm', seeded(3), 4);
    expect(a).toEqual(b);
  });

  it('knows the pitch of the A above middle C', () => {
    expect(freqOf(69)).toBeCloseTo(440, 5);
    expect(freqOf(81)).toBeCloseTo(880, 5);
  });
});

describe('keeping the sounds from piling up', () => {
  it('lets a kind of sound start again only after its gap', () => {
    const l = new Limiter();
    expect(l.allow('death', 1000)).toBe(true);
    expect(l.allow('death', 1030)).toBe(false);
    expect(l.allow('arrow', 1030)).toBe(true);
    expect(l.allow('death', 1100)).toBe(true);
  });
});
