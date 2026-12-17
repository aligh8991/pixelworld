import { T } from '../shared/constants';

// Settings and small helpers shared by the map renderer and the modules it is made of.

export const MAX_ZOOM = 6;
// Three zoom stages: far (flat overview map), middle (full map art and units) and near (work bubbles).
// Neighbouring stages fade into each other between FADE_START and FADE_END.
export const FADE_START = 0.4;
export const FADE_END = 0.58;

export const SWAY_ATLAS = 1536;
// every plant that sways also has this many extra frames each way, for the strong end of the wind slider
export const EXTRA_SWAY = 2;
// a flag cloth moves on to its next frame this often (ms of wind time)
export const FLAG_FRAME_MS = 190;

// How much of its own color each layer keeps at night (0 = fully darkened by the sky, 1 = not darkened).
// The ground and the sea must match, or a seam shows where the land layer meets the water.
export const KEEP_OVERVIEW = 0.3;
export const KEEP_WATER_FX = 0.45;
export const KEEP_FLAGS = 0.25;
export const KEEP_UNITS = 0.3;
export const KEEP_SMOKE = 0.2;
export const KEEP_WEATHER = 0.4;

// the glow of each kind of light: color, and how bright it gets at night (see LIGHT in art/chunk.ts); the last is lava, a glowing orange
export const LIGHT_COLORS = [[255, 200, 110], [255, 120, 45], [255, 170, 70], [225, 235, 255], [255, 140, 45]];
export const LIGHT_BRIGHT = [0.7, 0.9, 0.85, 0.55, 0.8];
// forges and torches flicker more than windows; lava breathes slowly
export const LIGHT_FLICKER = [0.08, 0.2, 0.25, 0.05, 0.1];

export interface PlantGround {
  chance: number;
  kinds: number[];
}

// what grows on the ground besides trees: chance per tile in thousandths, and the kinds to choose from (see art/plants.ts)
const GRASS_PLANTS: PlantGround = { chance: 130, kinds: [0, 1, 2, 3, 4, 4, 4] };
const FOREST_PLANTS: PlantGround = { chance: 60, kinds: [4, 4, 0] };
const SAVANNA_PLANTS: PlantGround = { chance: 150, kinds: [5, 5, 5, 3] };
const JUNGLE_PLANTS: PlantGround = { chance: 90, kinds: [7, 9, 7] };
const AUTUMN_PLANTS: PlantGround = { chance: 90, kinds: [6, 6, 3] };
const TUNDRA_PLANTS: PlantGround = { chance: 80, kinds: [8, 8, 6] };

export function plantsFor(t: number): PlantGround | null {
  if (t === T.GRASS) return GRASS_PLANTS;
  if (t === T.FOREST) return FOREST_PLANTS;
  if (t === T.SAVANNA) return SAVANNA_PLANTS;
  if (t === T.JUNGLE) return JUNGLE_PLANTS;
  if (t === T.AUTUMN) return AUTUMN_PLANTS;
  if (t === T.TUNDRA) return TUNDRA_PLANTS;
  return null;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
