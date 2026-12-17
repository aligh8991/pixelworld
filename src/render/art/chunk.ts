import { T, R, B, TILE, CHUNK, KINGDOM_COLORS } from '../../shared/constants';
import type { TileArrays } from '../../shared/protocol';
import { BUILDING_KEYS, BX, isKitBuilding } from '../../shared/buildings';
import { newImg, blit } from './img';
import type { Img, Sprite } from './img';
import { hash2, hexc, mix, dark, rgb } from './color';
import { paintTerrain, PX, terrainBaseColor } from './terrain';
import { treeSprite, pineSprite, boulderSprite, wheatSprite, hopsSprite, stockpileSprite, wallSprite, gateSprite, keepSprite, rubbleSprite } from './objects';
import { oreSprite } from './ores';
import { birchSprite, cactusSprite, palmSprite, acaciaSprite, baobabSprite, jungleTreeSprite, spruceSprite, tundraTreeSprite, frostShrubSprite, dryShrubSprite, deadTreeSprite, autumnTreeSprite } from './trees';
import { setSway } from './sway';
import { buildingSprite, HOUSE_TIER_COUNT } from './buildings';

const cache: Record<string, Sprite> = {};
function lib(key: string, make: () => Sprite): Sprite {
  let s = cache[key];
  if (!s) {
    s = make();
    cache[key] = s;
  }
  return s;
}

export function getSprite(key: string, make: () => Sprite): Sprite {
  return lib(key, make);
}

// Trees are not painted into the map chunks: the renderer draws each one as its own sprite so it can sway in the wind.
// Each ground grows its own kinds of tree; h is a hash of the tile, so a place always grows the same trees.
// The number after each tree is how far its top sways in a gust (0 = stiff); false means a bush that bends from the foot.
export function treeSpriteFor(t: number, h: number): Sprite {
  const kind = (h >>> 5) % 10;
  // beaches grow palms
  if (t === T.SAND) return setSway(lib('palm' + (h % 2), () => palmSprite(h % 2)), 3);
  if (t === T.SNOW || t === T.HILLS) {
    const snowy = t === T.SNOW;
    return setSway(lib('pine' + (h % 3) + snowy, () => pineSprite(h % 3, snowy)), 1);
  }
  if (t === T.DESERT) {
    if (kind < 4) return setSway(lib('cactus' + (h % 3), () => cactusSprite(h % 3)), 0);
    if (kind < 7) return setSway(lib('palm' + (h % 2), () => palmSprite(h % 2)), 3);
    return setSway(lib('shrub' + (h % 3), () => dryShrubSprite(h % 3)), 1, false);
  }
  if (t === T.SAVANNA) {
    if (kind < 6) return setSway(lib('acacia' + (h % 3), () => acaciaSprite(h % 3)), 1);
    if (kind < 7) return setSway(lib('baobab' + (h % 2), () => baobabSprite(h % 2)), 0);
    return setSway(lib('shrub' + (h % 3), () => dryShrubSprite(h % 3)), 1, false);
  }
  if (t === T.JUNGLE) {
    if (kind < 6) return setSway(lib('jungle' + (h % 2), () => jungleTreeSprite(h % 2)), 2);
    if (kind < 8) return setSway(lib('palm' + (h % 2), () => palmSprite(h % 2)), 3);
    return setSway(lib('tree' + (h % 6), () => treeSprite(h % 6)), 2);
  }
  if (t === T.TAIGA) {
    if (kind < 7) {
      const snowy = (h >>> 9) % 4 === 0;
      return setSway(lib('spruce' + (h % 3) + snowy, () => spruceSprite(h % 3, snowy)), 1);
    }
    return setSway(lib('pine' + (h % 3) + false, () => pineSprite(h % 3, false)), 1);
  }
  if (t === T.TUNDRA) {
    if (kind < 5) return setSway(lib('tundra' + (h % 2), () => tundraTreeSprite(h % 2)), 1);
    return setSway(lib('frost' + (h % 2), () => frostShrubSprite(h % 2)), 1, false);
  }
  if (t === T.AUTUMN) {
    const scheme = (h >>> 3) % 3;
    return setSway(lib('autumn' + (h % 3) + '_' + scheme, () => autumnTreeSprite(h % 3, scheme)), 2);
  }
  if (t === T.SWAMP && kind % 3 === 0) return setSway(lib('dead' + (h % 2), () => deadTreeSprite(h % 2)), 1);
  if (kind < 2) return setSway(lib('birch' + (h % 3), () => birchSprite(h % 3)), 2);
  return setSway(lib('tree' + (h % 6), () => treeSprite(h % 6)), 2);
}

interface Obj {
  sprite: Sprite;
  x: number;
  y: number;
  sort: number;
}

function wallLike(b: number): boolean {
  return b === B.PALISADE || b === B.WALL || b === B.GATE || b === B.KEEP;
}

// ---- flags: the poles are part of the building art, the waving cloth is drawn by the renderer ----

export interface FlagSpot {
  // which cloth (see art/flags.ts), the world position of its top-left pixel, and the kingdom it belongs to
  kind: number;
  x: number;
  y: number;
  owner: number;
}

export const FLAG_SPOT: FlagSpot = { kind: 0, x: 0, y: 0, owner: -1 };

// a 2x2 lot is drawn once, from its bottom-right tile, and only when all four tiles are built
function wholeLot(tiles: TileArrays, tx: number, ty: number, b: number): boolean {
  const n = tiles.size;
  const bld = tiles.bld;
  if ((tiles.bvar[ty * n + tx] & 3) !== 3) return false;
  const hx = tx - 1;
  const hy = ty - 1;
  return hx >= 0 && hy >= 0 && bld[hy * n + hx] === b && bld[hy * n + hx + 1] === b && bld[(hy + 1) * n + hx] === b && bld[(hy + 1) * n + hx + 1] === b;
}

// If the building on this tile flies a flag, fills FLAG_SPOT and returns true. The offsets match where each
// building sprite is drawn in paintChunk and where its pole stands in the sprite.
export function flagSpotAt(tiles: TileArrays, tx: number, ty: number): boolean {
  const n = tiles.size;
  const idx = ty * n + tx;
  const bld = tiles.bld;
  const b = bld[idx];
  if (b === B.NONE) return false;
  let kind = -1;
  let x = 0;
  let y = 0;
  if (b === B.CENTER) {
    kind = 1;
    x = tx * TILE - 9;
    y = ty * TILE - 15;
  } else if (b === BX.BARRACKS && wholeLot(tiles, tx, ty, b)) {
    kind = 1;
    x = tx * TILE - 18;
    y = ty * TILE - 5;
  } else if (b === BX.ARCHERTOWER && wholeLot(tiles, tx, ty, b)) {
    kind = 1;
    x = tx * TILE + 1;
    y = ty * TILE - 27;
  } else if (b === B.KEEP) {
    const complete = tiles.bvar[idx] === 3 && tx > 0 && ty > 0 && bld[idx - 1] === B.KEEP && bld[idx - n] === B.KEEP && bld[idx - n - 1] === B.KEEP;
    if (complete) {
      kind = 0;
      x = (tx - 1) * TILE + 17;
      y = (ty - 1) * TILE - 16;
    }
  } else if (b === B.GATE && tiles.bvar[idx] === 1) {
    const nb = (dx: number, dy: number): number => {
      const xx = tx + dx;
      const yy = ty + dy;
      return xx < 0 || yy < 0 || xx >= n || yy >= n ? 0 : bld[yy * n + xx];
    };
    const mask = (wallLike(nb(0, -1)) ? 1 : 0) | (wallLike(nb(1, 0)) ? 2 : 0) | (wallLike(nb(0, 1)) ? 4 : 0) | (wallLike(nb(-1, 0)) ? 8 : 0);
    const horizontal = (mask & 10) !== 0 && (mask & 5) === 0;
    kind = 2;
    x = tx * TILE + (horizontal ? 4 : 8);
    y = ty * TILE + (horizontal ? -12 : -15);
  }
  if (kind < 0) return false;
  FLAG_SPOT.kind = kind;
  FLAG_SPOT.x = x;
  FLAG_SPOT.y = y;
  FLAG_SPOT.owner = tiles.owner[idx];
  return true;
}

// ---- docks: the renderer reflects fish docks and harbors in the water ----

export interface DockSpot {
  // the dock's sprite and the world position of its anchor, exactly where paintChunk draws it
  art: Sprite | null;
  x: number;
  y: number;
}

export const DOCK_SPOT: DockSpot = { art: null, x: 0, y: 0 };

export function dockSpotAt(tiles: TileArrays, tx: number, ty: number, kmeta: Int8Array): boolean {
  const idx = ty * tiles.size + tx;
  const b = tiles.bld[idx];
  if (b !== B.FISHDOCK && b !== B.HARBOR) return false;
  const ow = tiles.owner[idx];
  const color = ow >= 0 ? (kmeta[ow * 2] || 0) % KINGDOM_COLORS.length : 0;
  const race = ow >= 0 ? kmeta[ow * 2 + 1] || 0 : 0;
  const key = BUILDING_KEYS[b];
  const v = tiles.bvar[idx];
  DOCK_SPOT.art = lib(key + race + '_' + color + '_' + v, () => buildingSprite(key, race, KINGDOM_COLORS[color], v));
  DOCK_SPOT.x = tx * TILE + 8;
  DOCK_SPOT.y = ty * TILE + 15;
  return true;
}

// ---- lights: buildings glow at night; paintChunk lists where, and the renderer draws the glows ----

// the kinds of light: lit windows, a forge, a torch or lantern, the temple's pale glow, and the yellow glow of lava
export const LIGHT = { WINDOW: 0, FORGE: 1, TORCH: 2, TEMPLE: 3, LAVA: 4 };
export const LIGHT_KINDS = 5;

function lightKindOf(b: number): number {
  if (b === BX.SMITHY) return LIGHT.FORGE;
  if (b === BX.TAVERN || b === BX.BREWERY || b === BX.BARRACKS) return LIGHT.WINDOW;
  if (b === BX.TEMPLE) return LIGHT.TEMPLE;
  if (b === BX.MARKET || b === BX.WATCHTOWER || b === BX.ARCHERTOWER) return LIGHT.TORCH;
  return -1;
}

export const CHUNK_PX = PX;
export const OV = 4;

// Paints one chunk of the map into out. If lights is given, it gets four numbers for every light in the chunk:
// x, y and radius in world pixels, and the kind. A building lists its light only in the chunk that holds its anchor tile;
// lava has one glow over every second tile in both directions.
// Hills and mountains have no sprites: they are part of the ground, with their own colours and cliff faces (see paintTerrain).
export function paintChunk(out: Uint32Array, tiles: TileArrays, cx: number, cy: number, kmeta: Int8Array, lights: number[] | null = null): void {
  paintTerrain(tiles, cx, cy, kmeta, out);
  const n = tiles.size;
  const { res, bld, bvar, owner } = tiles;
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const objs: Obj[] = [];
  const colorOf = (ow: number): number => (ow >= 0 ? (kmeta[ow * 2] || 0) % KINGDOM_COLORS.length : 0);
  const raceOf = (ow: number): number => (ow >= 0 ? kmeta[ow * 2 + 1] || 0 : 0);
  const add = (sprite: Sprite, x: number, y: number, sort: number): void => {
    objs.push({ sprite, x, y, sort });
  };
  // a light in the middle of the building's lower body; x and y are where the sprite is drawn (its anchor)
  const lit = (sprite: Sprite, x: number, y: number, kind: number, tx: number, ty: number): void => {
    if (!lights || tx < x0 || tx >= x0 + CHUNK || ty < y0 || ty >= y0 + CHUNK) return;
    const w = sprite.img.w;
    const h = sprite.img.h;
    lights.push(x - sprite.ax + w / 2, y - sprite.ay + h * 0.6, Math.max(9, Math.min(26, w * 0.6)), kind);
  };

  // the glow of lava: one soft light over every second tile of every second row
  if (lights) {
    for (let ty = y0; ty < Math.min(n, y0 + CHUNK); ty++) {
      if ((ty & 1) !== 0) continue;
      for (let tx = x0; tx < Math.min(n, x0 + CHUNK); tx++) {
        if ((tx & 1) === 0 && tiles.type[ty * n + tx] === T.LAVA) lights.push(tx * TILE + TILE, ty * TILE + TILE, 16, LIGHT.LAVA);
      }
    }
  }

  for (let ty = y0 - 1; ty < y0 + CHUNK + 4; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = x0 - 3; tx < x0 + CHUNK + 3; tx++) {
      if (tx < 0 || tx >= n) continue;
      const idx = ty * n + tx;
      const h = hash2(tx, ty);
      const bx = tx * TILE + 8;
      const by = ty * TILE + 14;
      const b = bld[idx];
      const ow = owner[idx];
      if (b === B.NONE) {
        const r = res[idx];
        const jx = (h % 9) - 4;
        const jy = ((h >> 4) % 7) - 3;
        if (r === R.ROCK) {
          add(lib('rock' + (h % 3), () => boulderSprite(h % 3, false)), bx + jx, by + jy, by + jy);
        } else if (r === R.IRON) {
          add(lib('iron' + (h % 3), () => boulderSprite(h % 3, true)), bx + jx, by + jy, by + jy);
        } else if (r === R.COPPER || r === R.GOLD || r === R.GEMS) {
          add(lib('ore' + r + '_' + (h % 3), () => oreSprite(r, h % 3)), bx + jx, by + jy, by + jy);
        } else if (r === R.FERTILE) {
          add(lib('wheat' + (h % 3), () => wheatSprite(h % 3)), bx - 3 + (h % 5), by - 3, by - 3);
          if (h % 3 === 0) add(lib('wheat' + ((h >> 3) % 3), () => wheatSprite((h >> 3) % 3)), bx + 3, by + 1, by + 1);
        } else if (r === R.HOPS) {
          add(lib('hops', hopsSprite), bx, by, by);
        }
        continue;
      }
      const color = colorOf(ow);
      const race = raceOf(ow);
      const colHex = KINGDOM_COLORS[color];
      if (b === B.HOUSE) {
        // a house is a 2x2 block; bvar holds the piece (bits 0-1) and the tier (above them)
        const piece = bvar[idx] & 3;
        const tier = Math.max(0, Math.min(HOUSE_TIER_COUNT - 1, bvar[idx] >> 2));
        const hx = tx - (piece & 1);
        const hy = ty - (piece >> 1);
        const whole = hx >= 0 && hy >= 0 && hx + 1 < n && hy + 1 < n && bld[hy * n + hx] === B.HOUSE && bld[hy * n + hx + 1] === B.HOUSE && bld[(hy + 1) * n + hx] === B.HOUSE && bld[(hy + 1) * n + hx + 1] === B.HOUSE;
        const east = tx + 1 < n && bld[idx + 1] === B.HOUSE;
        const south = ty + 1 < n && bld[idx + n] === B.HOUSE;
        if (whole) {
          // a finished house is drawn once, from its bottom-right tile; its other three tiles stay clear
          if (piece === 3) {
            const sp = lib('house' + race + '_' + color + '_' + tier, () => buildingSprite('house', race, colHex, tier));
            add(sp, tx * TILE, ty * TILE + TILE - 3, ty * TILE + TILE);
            // tents have a little fire; most houses have a lit window
            if (tier === 0) lit(sp, tx * TILE, ty * TILE + TILE - 3, LIGHT.TORCH, tx, ty);
            else if (h % 10 < 7) lit(sp, tx * TILE, ty * TILE + TILE - 3, LIGHT.WINDOW, tx, ty);
          }
        } else if (piece === 0 && !east && !south) {
          // a single-tile house from an older save
          const sp = lib('house' + race + '_' + color + '_' + tier, () => buildingSprite('house', race, colHex, tier));
          add(sp, bx, ty * TILE + 15, ty * TILE + 15);
          if (tier === 0) lit(sp, bx, ty * TILE + 15, LIGHT.TORCH, tx, ty);
          else if (h % 10 < 7) lit(sp, bx, ty * TILE + 15, LIGHT.WINDOW, tx, ty);
        } else {
          // part of a house that is still being built
          add(lib('rubble', rubbleSprite), tx * TILE, ty * TILE, ty * TILE + 8);
        }
      } else if (b === B.CENTER) {
        const sp = lib('townhall' + race + '_' + color, () => buildingSprite('townhall', race, colHex, 0));
        add(sp, bx, by + 1, by + 1);
        lit(sp, bx, by + 1, LIGHT.WINDOW, tx, ty);
      } else if (b === B.STOCKPILE) {
        add(lib('stock', stockpileSprite), bx, by, by);
      } else if (isKitBuilding(b)) {
        const key = BUILDING_KEYS[b];
        if (b === B.FISHDOCK || b === B.HARBOR) {
          const sp = lib(key + race + '_' + color + '_' + bvar[idx], () => buildingSprite(key, race, colHex, bvar[idx]));
          add(sp, bx, by + 1, by + 1);
          lit(sp, bx, by + 1, LIGHT.TORCH, tx, ty);
        } else {
          // shops are 2x2 lots like houses: drawn once from the bottom-right tile, rubble while unfinished
          const piece = bvar[idx] & 3;
          const hx = tx - (piece & 1);
          const hy = ty - (piece >> 1);
          const whole = hx >= 0 && hy >= 0 && hx + 1 < n && hy + 1 < n && bld[hy * n + hx] === b && bld[hy * n + hx + 1] === b && bld[(hy + 1) * n + hx] === b && bld[(hy + 1) * n + hx + 1] === b;
          if (whole) {
            if (piece === 3) {
              const sp = lib(key + race + '_' + color, () => buildingSprite(key, race, colHex, 0));
              add(sp, tx * TILE, ty * TILE + TILE - 3, ty * TILE + TILE);
              const kind = lightKindOf(b);
              if (kind >= 0) lit(sp, tx * TILE, ty * TILE + TILE - 3, kind, tx, ty);
            }
          } else {
            add(lib('rubble', rubbleSprite), tx * TILE, ty * TILE, ty * TILE + 8);
          }
        }
      } else if (b === B.PALISADE || b === B.WALL || b === B.GATE) {
        const nb = (dx: number, dy: number): number => {
          const xx = tx + dx;
          const yy = ty + dy;
          return xx < 0 || yy < 0 || xx >= n || yy >= n ? 0 : bld[yy * n + xx];
        };
        const mask = (wallLike(nb(0, -1)) ? 1 : 0) | (wallLike(nb(1, 0)) ? 2 : 0) | (wallLike(nb(0, 1)) ? 4 : 0) | (wallLike(nb(-1, 0)) ? 8 : 0);
        let s: Sprite;
        if (b === B.GATE) {
          const stone = bvar[idx] === 1;
          s = lib('gate' + stone + mask + color, () => gateSprite(stone, mask, colHex));
          // a torch burns at every stone gate
          if (stone) lit(s, tx * TILE, ty * TILE, LIGHT.TORCH, tx, ty);
        } else {
          const stone = b === B.WALL;
          s = lib('wall' + stone + mask, () => wallSprite(stone, mask));
        }
        add(s, tx * TILE, ty * TILE, ty * TILE + 16);
      } else if (b === B.KEEP) {
        const v = bvar[idx];
        const complete = v === 3 && tx > 0 && ty > 0 && bld[idx - 1] === B.KEEP && bld[idx - n] === B.KEEP && bld[idx - n - 1] === B.KEEP;
        if (complete) {
          const sp = lib('keep' + color, () => keepSprite(colHex));
          add(sp, (tx - 1) * TILE, (ty - 1) * TILE, ty * TILE + 16);
          lit(sp, (tx - 1) * TILE, (ty - 1) * TILE, LIGHT.WINDOW, tx, ty);
        } else {
          add(lib('rubble', rubbleSprite), tx * TILE, ty * TILE, ty * TILE + 8);
        }
      }
    }
  }
  objs.sort((a, b) => a.sort - b.sort || a.x - b.x);
  const view: Img = { w: PX, h: PX, px: out };
  const ox = cx * PX;
  const oy = cy * PX;
  for (const o of objs) blit(view, o.sprite.img, o.x - o.sprite.ax - ox, o.y - o.sprite.ay - oy);
}

export function renderSpriteSheet(sprites: Sprite[], cols: number, cell: number, bg: number): Img {
  const rows = Math.ceil(sprites.length / cols);
  const sheet = newImg(cols * cell, rows * cell);
  sheet.px.fill(bg);
  sprites.forEach((s, i) => {
    const x = (i % cols) * cell + Math.floor((cell - s.img.w) / 2);
    const y = Math.floor(i / cols) * cell + Math.floor((cell - s.img.h) / 2);
    blit(sheet, s.img, x, y);
  });
  return sheet;
}

// ---- far-zoom overview: OV x OV pixels per tile ----

export function kingdomColors(kmeta: Int8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < kmeta.length; i += 2) out.push(hexc(KINGDOM_COLORS[(kmeta[i] || 0) % KINGDOM_COLORS.length]));
  return out;
}

const TREE_DOT = hexc('#2f6a3a');
const LIGHT_RIM = rgb(255, 255, 255);

// 0 for low ground, 1 for hills and 2 for mountains
function heightStep(t: number): number {
  return t === T.MOUNTAIN ? 2 : t === T.HILLS ? 1 : 0;
}

export function paintOverviewTile(buf: Uint32Array, size: number, tiles: TileArrays, tx: number, ty: number, kcol: number[]): void {
  const n = tiles.size;
  const idx = ty * n + tx;
  const t = tiles.type[idx];
  let base = terrainBaseColor(t);
  const r = tiles.res[idx];
  const b = tiles.bld[idx];
  if (r === R.TREE && t > T.OCEAN) base = mix(base, TREE_DOT, 0.6);
  const ow = tiles.owner[idx];
  const kc = ow >= 0 && ow < kcol.length ? kcol[ow] : 0;
  if (kc && t > T.OCEAN) base = mix(base, kc, 0.3);
  // high ground has a lit top row and a dark foot row, like the cliffs of the close-up map
  const step = heightStep(t);
  const northLower = step > 0 && (ty === 0 || heightStep(tiles.type[idx - n]) < step);
  const southLower = step > 0 && (ty === n - 1 || heightStep(tiles.type[idx + n]) < step);
  for (let j = 0; j < OV; j++) {
    for (let i = 0; i < OV; i++) {
      let c = base;
      if (northLower && j === 0) c = mix(c, LIGHT_RIM, 0.25);
      else if (southLower && j === OV - 1) c = dark(c, step === 2 ? 0.5 : 0.65);
      if (kc && t > T.OCEAN) {
        const edgeX = (i === 0 && (tx === 0 || tiles.owner[idx - 1] !== ow)) || (i === OV - 1 && (tx === n - 1 || tiles.owner[idx + 1] !== ow));
        const edgeY = (j === 0 && (ty === 0 || tiles.owner[idx - n] !== ow)) || (j === OV - 1 && (ty === n - 1 || tiles.owner[idx + n] !== ow));
        if (edgeX || edgeY) c = mix(base, kc, 0.8);
      }
      if (b !== B.NONE && i > 0 && i < OV - 1 && j > 0 && j < OV - 1) c = b === B.PALISADE || b === B.WALL || b === B.GATE || b === B.KEEP ? dark(kc || rgb(120, 110, 130), 0.8) : kc || rgb(230, 210, 170);
      buf[(ty * OV + j) * size + tx * OV + i] = c;
    }
  }
}
