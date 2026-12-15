// The sky clock: where the sun and the moon are, and how bright each one shines on the water.
// A full day lasts DAY_MS. The game starts a little after sunrise.
export const DAY_MS = 8 * 60 * 1000;
const START = 0.3;

export interface Sky {
  // time of day, 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
  day: number;
  // how strongly the sun and the moon shine, 0 to 1
  sun: number;
  moon: number;
  // the color of the sunlight (orange when the sun is low) and of the moonlight, as 0xRRGGBB
  sunTint: number;
  moonTint: number;
}

export function newSky(): Sky {
  return { day: START, sun: 0, moon: 0, sunTint: 0xffffff, moonTint: 0xcfe2ff };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function skyAt(ms: number, out: Sky): Sky {
  const d = (ms / DAY_MS + START) % 1;
  const e = Math.sin((d - 0.25) * Math.PI * 2);
  out.day = d;
  out.sun = clamp01(e * 2.5);
  out.moon = clamp01(-e * 2.5) * 0.85;
  // low sun: orange, high sun: pale yellow-white
  const k = clamp01(e * 2);
  const g = Math.round(184 + (246 - 184) * k);
  const b = Math.round(96 + (216 - 96) * k);
  out.sunTint = (255 << 16) | (g << 8) | b;
  return out;
}

export const GLITTER_PERIOD = 56;
const GLITTER_SIGMA = 5;

// Glitter lies on the water in soft stripes that drift across the map with the sun. u is a place on the map
// (in tiles, along the stripes' normal) and c where the middle of a stripe is now; the result is 0 to 1.
export function glitterWeight(u: number, c: number): number {
  const w = (((u - c) % GLITTER_PERIOD) + GLITTER_PERIOD) % GLITTER_PERIOD;
  const dw = Math.min(w, GLITTER_PERIOD - w);
  return Math.exp(-(dw * dw) / (2 * GLITTER_SIGMA * GLITTER_SIGMA));
}

// where the sun's stripes are now; the moon's lie half a period away
export function sunStripe(day: number): number {
  return day * GLITTER_PERIOD * 2;
}
