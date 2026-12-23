import { createNoise, fbm } from './noise';
import { createRng } from './rng';
import { T, R, KIND } from '../shared/constants';
import { livesOn } from '../shared/habitat';
import type { TerrainStyle } from '../shared/constants';
import type { TileArrays, GenOptions } from '../shared/protocol';

export interface AnimalSpawn {
  kind: number;
  x: number;
  y: number;
}

export interface GenResult {
  tiles: TileArrays;
  animals: AnimalSpawn[];
}

const LAND_FRAC = { continents: 0.42, islands: 0.3, pangaea: 0.45 };

// the share of the ground that carries a tree in the thick woods: not every tile, so there is a little room between the trees
const WOOD_DENSITY = { forest: 0.72, jungle: 0.74, taiga: 0.68, autumn: 0.64, grassClump: 0.32 };

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

// a fixed number from 0 to 1 for a tile, which does not use the world's random numbers
function tileLuck(x: number, y: number, seed: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(seed | 0, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// A box blur of a square map, once across and once down, with the edges held in place. It takes the roughness out of a field of heights,
// so that hills and mountains come in big blobs, with the hills round the mountains, and not as bumps scattered over the land.
function blur(src: Float32Array, n: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const w = 2 * r + 1;
  for (let y = 0; y < n; y++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[y * n + clamp(k, 0, n - 1)];
    for (let x = 0; x < n; x++) {
      tmp[y * n + x] = sum / w;
      sum += src[y * n + clamp(x + r + 1, 0, n - 1)] - src[y * n + clamp(x - r, 0, n - 1)];
    }
  }
  for (let x = 0; x < n; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[clamp(k, 0, n - 1) * n + x];
    for (let y = 0; y < n; y++) {
      out[y * n + x] = sum / w;
      sum += tmp[clamp(y + r + 1, 0, n - 1) * n + x] - tmp[clamp(y - r, 0, n - 1) * n + x];
    }
  }
  return out;
}

// Every land tile takes the kind of ground that most of the land tiles round it have (within r tiles), and keeps its own when another kind does not have more.
// A few rounds of this take out the specks and tiny patches and leave the biomes in big regions with clean borders.
function majority(types: Uint8Array, land: Uint8Array, n: number, r: number): Uint8Array {
  const out = Uint8Array.from(types);
  const counts = new Int32Array(32);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (land[i] === 0) continue;
      counts.fill(0);
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= n) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= n) continue;
          const j = yy * n + xx;
          if (land[j] === 1) counts[types[j]]++;
        }
      }
      let best = types[i];
      let bc = counts[best];
      for (let k = 0; k < 32; k++) {
        if (counts[k] > bc) {
          best = k;
          bc = counts[k];
        }
      }
      out[i] = best;
    }
  }
  return out;
}

// With no options the world is the usual one for the seed, size and style. A new world has no roads: the villages lay them as they grow.
export function generateWorld(seed: number, size: number, style: TerrainStyle, options: GenOptions = {}): GenResult {
  const n = size;
  const N = n * n;
  const landScale = options.land === undefined ? 1 : options.land;
  const oreLevel = options.ores === undefined ? 1 : options.ores;
  const animalScale = options.animals === undefined ? 1 : options.animals;
  const nE = createNoise(seed * 7 + 1);
  const nW = createNoise(seed * 7 + 2);
  const nM = createNoise(seed * 7 + 3);
  const nT = createNoise(seed * 7 + 4);
  const nF = createNoise(seed * 7 + 5);
  const nL = createNoise(seed * 7 + 6);
  const nS = createNoise(seed * 7 + 7);
  const nCopper = createNoise(seed * 7 + 8);
  const nGold = createNoise(seed * 7 + 9);
  const nGems = createNoise(seed * 7 + 10);
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  const scale = style === 'islands' ? 6.5 : style === 'pangaea' ? 3.2 : 3.0;

  const raw = new Float32Array(N);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      const ny = (y + 0.5) / n;
      const e = (fbm(nE, nx * scale + 10, ny * scale + 10, 5) + 1) / 2;
      const edge = Math.min(nx, ny, 1 - nx, 1 - ny);
      const mask = smooth(edge / 0.16);
      let v: number;
      if (style === 'pangaea') {
        const d = Math.hypot(nx - 0.5, ny - 0.5) * 2 + fbm(nW, nx * 3, ny * 3, 3) * 0.25;
        v = e * 0.5 + (1 - clamp(d, 0, 1.3)) * 0.7;
      } else if (style === 'islands') {
        v = e - (1 - mask) * 0.3;
      } else {
        v = e - (1 - mask) * 0.3;
      }
      raw[y * n + x] = v;
    }
  }

  // The heights are smoothed, and a quarter of the rough field is kept, so the coasts stay a little ragged but the hills and mountains come in blobs.
  const radius = clamp(Math.round(n / 80), 1, 6);
  const soft = blur(blur(raw, n, radius), n, radius);
  const val = new Float32Array(N);
  for (let i = 0; i < N; i++) val[i] = soft[i] * 0.75 + raw[i] * 0.25;

  const sorted = Float32Array.from(val).sort();
  const q = (p: number): number => sorted[Math.floor(clamp(p, 0, 1) * (N - 1))];
  const landFrac = clamp(LAND_FRAC[style] * landScale, 0.12, 0.75);
  const sea = q(1 - landFrac);
  const deepLine = q((1 - landFrac) * 0.55);
  const top = q(0.99);

  const type = new Uint8Array(N);
  const res = new Uint8Array(N);
  const bld = new Uint8Array(N);
  const bvar = new Uint8Array(N);
  const owner = new Int16Array(N).fill(-1);

  // First the ground of the lowlands: the climate (a warm middle and cold edges, with big slow waves of heat and of rain) says which biome a tile would have if it were flat.
  const low = new Uint8Array(N);
  const land = new Uint8Array(N);
  const heights = new Float32Array(N);
  const warmth = new Float32Array(N);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const v = val[i];
      const nx = (x + 0.5) / n;
      const ny = (y + 0.5) / n;
      if (v < sea) {
        type[i] = v < deepLine ? T.DEEP : T.OCEAN;
        continue;
      }
      land[i] = 1;
      const hn = clamp((v - sea) / (top - sea), 0, 1);
      heights[i] = hn;
      const m = (fbm(nM, nx * 2 + 3, ny * 2 + 3, 3) + 1) / 2;
      const temp = 0.9 - Math.abs(ny - 0.5) * 1.3 - hn * 0.4 + fbm(nT, nx * 1.4, ny * 1.4, 2) * 0.25;
      warmth[i] = temp;
      let t: number = T.GRASS;
      if (temp < 0.25) {
        t = T.SNOW;
      } else if (temp < 0.4) {
        // cold lands: dry tundra, wet taiga
        t = m < 0.45 ? T.TUNDRA : T.TAIGA;
      } else if (temp > 0.66) {
        // hot lands: desert, savanna and jungle follow the moisture
        t = m < 0.46 ? T.DESERT : m < 0.58 ? T.SAVANNA : T.JUNGLE;
      } else if (hn < 0.2 && m > 0.62) {
        t = T.SWAMP;
      } else if (m > 0.5) {
        t = fbm(nS, nx * 2 + 20, ny * 2 + 20, 2) > 0.0 ? T.AUTUMN : T.FOREST;
      }
      low[i] = t;
    }
  }
  // two rounds of the majority rule take the specks out of the biomes
  const calm = majority(majority(low, land, n, 2), land, n, 2);

  // Then the shape of the land is laid over it, from the shore up: sand on the beach, the lowland biome, hills, and mountains with snow or lava on top.
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (land[i] === 0) continue;
      const hn = heights[i];
      const nx = (x + 0.5) / n;
      const ny = (y + 0.5) / n;
      if (hn < 0.06) {
        type[i] = T.SAND;
      } else if (hn > 0.7) {
        let t: number = T.MOUNTAIN;
        if (hn > 0.88 && fbm(nL, nx * 5, ny * 5, 3) > 0.35) t = T.LAVA;
        else if (warmth[i] < 0.3) t = T.SNOW;
        // snow and lava on a mountain top sit up on the mountain: a 1 in bvar (which a bare tile does not use) tells the painter so (see levelOfTile in render/art/terrain.ts)
        if (t === T.SNOW || t === T.LAVA) bvar[i] = 1;
        type[i] = t;
      } else if (hn > 0.5) {
        type[i] = T.HILLS;
      } else {
        type[i] = calm[i];
      }
    }
  }

  // A land tile that none of its four neighbors matches takes the ground that most of its eight neighbors have (at least three of them).
  // Lava is left alone, and snow is never copied, since the snow and lava of a mountain top are marked in bvar.
  const near = new Int32Array(32);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (land[i] === 0) continue;
      const t = type[i];
      if (t === T.LAVA) continue;
      if ((x > 0 && type[i - 1] === t) || (x < n - 1 && type[i + 1] === t) || (y > 0 && type[i - n] === t) || (y < n - 1 && type[i + n] === t)) continue;
      near.fill(0);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const j = yy * n + xx;
          if (land[j] === 1) near[type[j]]++;
        }
      }
      let best = t;
      let bc = 0;
      for (let k = 0; k < 32; k++) {
        if (k === T.LAVA || k === T.SNOW) continue;
        if (near[k] > bc) {
          best = k;
          bc = near[k];
        }
      }
      if (best !== t && bc >= 3) {
        type[i] = best;
        bvar[i] = 0;
      }
    }
  }

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const t = type[i];
      const r = rng.next();
      if (t === T.FOREST) {
        if (r < WOOD_DENSITY.forest) res[i] = R.TREE;
      } else if (t === T.GRASS) {
        const clump = fbm(nF, x * 0.1, y * 0.1, 2);
        const fert = fbm(nF, x * 0.12 + 50, y * 0.12 + 50, 2);
        if (clump > 0.2 && r < WOOD_DENSITY.grassClump) res[i] = R.TREE;
        else if (r < 0.012) res[i] = R.TREE;
        else if (fert > 0.12 && r < 0.6) res[i] = rng.chance(0.06) ? R.HOPS : R.FERTILE;
      } else if (t === T.HILLS) {
        if (r < 0.14) res[i] = R.ROCK;
        else if (r < 0.2) res[i] = R.TREE;
      } else if (t === T.MOUNTAIN) {
        // nobody can walk on a mountain, so it has bare stone, snow and lava but no ore (the ores lie in the hills)
        if (r < 0.3) res[i] = R.ROCK;
      } else if (t === T.SNOW) {
        if (r < 0.06) res[i] = R.TREE;
        else if (r < 0.1) res[i] = R.ROCK;
      } else if (t === T.SWAMP) {
        if (r < 0.1) res[i] = R.TREE;
      } else if (t === T.DESERT) {
        if (r < 0.014) res[i] = R.TREE;
        else if (r < 0.03) res[i] = R.ROCK;
      } else if (t === T.SAVANNA) {
        const fert = fbm(nF, x * 0.12 + 50, y * 0.12 + 50, 2);
        if (r < 0.045) res[i] = R.TREE;
        else if (fert > 0.05 && r < 0.35) res[i] = R.FERTILE;
      } else if (t === T.JUNGLE) {
        if (r < WOOD_DENSITY.jungle) res[i] = R.TREE;
      } else if (t === T.TAIGA) {
        if (r < WOOD_DENSITY.taiga) res[i] = R.TREE;
        else if (r < 0.88) res[i] = R.ROCK;
      } else if (t === T.TUNDRA) {
        if (r < 0.035) res[i] = R.TREE;
        else if (r < 0.09) res[i] = R.ROCK;
      } else if (t === T.AUTUMN) {
        if (r < WOOD_DENSITY.autumn) res[i] = R.TREE;
      } else if (t === T.SAND) {
        // a few palms along the beaches
        if (r < 0.035) res[i] = R.TREE;
      }
    }
  }

  // Ores lie in veins in the hills, where people can walk and dig: gems, then gold, then copper, then iron. Nobody can reach the ground of a mountain, so it has none.
  // They only replace bare ground, never stone or trees, and they use their own noise and a fixed luck per tile, so the rest of the world is the same as it would be without them.
  // With rich ores the veins are wider and fuller; with no ores there are none.
  if (oreLevel > 0) {
    const wide = oreLevel >= 2 ? 0.12 : 0;
    const full = oreLevel >= 2 ? 1.5 : 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (type[i] !== T.HILLS || res[i] !== R.NONE) continue;
        const luck = tileLuck(x, y, seed);
        if (fbm(nGems, x * 0.2 + 9, y * 0.2 + 9, 2) > 0.35 - wide && luck < 0.12 * full) res[i] = R.GEMS;
        else if (fbm(nGold, x * 0.2 + 31, y * 0.2 + 31, 2) > 0.3 - wide && luck < 0.18 * full) res[i] = R.GOLD;
        else if (fbm(nCopper, x * 0.2 + 57, y * 0.2 + 57, 2) > 0.2 - wide && luck < 0.3 * full) res[i] = R.COPPER;
        else if (tileLuck(x + 7919, y + 104729, seed) < 0.1 * full) res[i] = R.IRON;
      }
    }
  }

  // The animals are put in flocks on the ground they live on (see livesOn in shared/habitat.ts). The animals that were here first are placed first and the new ones after them,
  // so a seed gives the same sheep, wolves and bears as before.
  const animals: AnimalSpawn[] = [];
  const tryPlace = (kind: number, count: number, flock: number): void => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 60) {
      guard++;
      const x = rng.int(n);
      const y = rng.int(n);
      const t = type[y * n + x];
      if (!livesOn(kind, t)) continue;
      const k = 1 + rng.int(flock);
      for (let j = 0; j < k; j++) {
        animals.push({ kind, x: x + rng.range(-2, 2), y: y + rng.range(-2, 2) });
      }
      placed++;
    }
  };
  tryPlace(KIND.SHEEP, Math.round((N / 4000) * animalScale), 4);
  tryPlace(KIND.WOLF, Math.round((N / 9000) * animalScale), 2);
  tryPlace(KIND.BEAR, Math.round((N / 14000) * animalScale), 1);
  tryPlace(KIND.DEER, Math.round((N / 5000) * animalScale), 3);
  tryPlace(KIND.BOAR, Math.round((N / 9000) * animalScale), 3);
  tryPlace(KIND.HORSE, Math.round((N / 8000) * animalScale), 3);
  // the schools of fish in the sea, and the birds over the land and the shores
  tryPlace(KIND.FISH, Math.round((N / 3000) * animalScale), 5);
  tryPlace(KIND.BIRD, Math.round((N / 4000) * animalScale), 4);

  // a blank map: everything is made as usual, then wiped, so the seed still means the same thing in every other option
  if (options.blank === 'ocean' || options.blank === 'grass') {
    type.fill(options.blank === 'ocean' ? T.OCEAN : T.GRASS);
    res.fill(R.NONE);
    bvar.fill(0);
    animals.length = 0;
  }

  return { tiles: { size: n, type, res, bld, bvar, owner, road: new Uint8Array(N) }, animals };
}
