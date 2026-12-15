// The sky clock: where the sun and the moon are, how bright each one shines on the water, and how much light there is
// on the land. A day lasts DAY_MS unless the settings say otherwise. The game starts a little after sunrise.
export const DAY_MS = 8 * 60 * 1000;
export const SKY_START = 0.3;

export interface Sky {
  // time of day, 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
  day: number;
  // how strongly the sun and the moon shine, 0 to 1
  sun: number;
  moon: number;
  // the color of the sunlight (orange when the sun is low) and of the moonlight, as 0xRRGGBB
  sunTint: number;
  moonTint: number;
  // the color every layer of the map is multiplied with: white by day, orange at dawn and dusk, dark blue at night
  ambient: number;
  // how dark it is, 0 (day) to 1 (deep night); lights glow in proportion
  night: number;
}

export function newSky(): Sky {
  return { day: SKY_START, sun: 0, moon: 0, sunTint: 0xffffff, moonTint: 0xcfe2ff, ambient: 0xffffff, night: 0 };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// mixes two 0xRRGGBB colors
export function mixRgb(a: number, b: number, t: number): number {
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return (r << 16) | (g << 8) | bl;
}

// multiplies two 0xRRGGBB colors, channel by channel (white changes nothing); this is how a tint on top of a tint combines
export function mulRgb(a: number, b: number): number {
  const r = Math.round((((a >> 16) & 255) * ((b >> 16) & 255)) / 255);
  const g = Math.round((((a >> 8) & 255) * ((b >> 8) & 255)) / 255);
  const bl = Math.round(((a & 255) * (b & 255)) / 255);
  return (r << 16) | (g << 8) | bl;
}

const NIGHT = 0x4a5ca0;
const HORIZON = 0xffbe82;

// the sky at a time of day (0-1)
export function skyAtDay(d: number, out: Sky): Sky {
  const e = Math.sin((d - 0.25) * Math.PI * 2);
  out.day = d;
  out.sun = clamp01(e * 2.5);
  out.moon = clamp01(-e * 2.5) * 0.85;
  // low sun: orange, high sun: pale yellow-white
  const k = clamp01(e * 2);
  const g = Math.round(184 + (246 - 184) * k);
  const b = Math.round(96 + (216 - 96) * k);
  out.sunTint = (255 << 16) | (g << 8) | b;
  // the light on the land: full by day, blue at night, and orange for a while around sunrise and sunset
  const light = clamp01((e + 0.25) / 0.5);
  const warm = clamp01(1 - Math.abs(e) / 0.28);
  out.ambient = mixRgb(mixRgb(NIGHT, 0xffffff, light), HORIZON, warm * 0.5);
  out.night = 1 - light;
  return out;
}

export function skyAt(ms: number, out: Sky): Sky {
  return skyAtDay((ms / DAY_MS + SKY_START) % 1, out);
}

// Each layer of the map gets its own tint: ambient light pulled toward white by `keep` (0 = fully lit by the sky,
// 1 = not affected). Things that should stay readable at night, like people and glints, keep some of their color.
export function layerTint(ambient: number, keep: number): number {
  return mixRgb(ambient, 0xffffff, keep);
}

// the part of the day, for the screen
export function periodOf(d: number): string {
  const e = Math.sin((d - 0.25) * Math.PI * 2);
  if (e > 0.3) return 'Day';
  if (e < -0.3) return 'Night';
  return d < 0.5 ? 'Dawn' : 'Dusk';
}

// Moves the shown time of day toward a target by the shortest way round, at a gentle speed,
// so switching between day and night sweeps through dusk or dawn instead of jumping.
export function easeDay(shown: number, target: number, ms: number): number {
  const diff = ((target - shown + 1.5) % 1) - 0.5;
  const maxStep = 0.0004 * ms;
  const step = Math.max(-maxStep, Math.min(maxStep, diff));
  return (shown + step + 1) % 1;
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
