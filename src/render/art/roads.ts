import { TILE, CHUNK, B, T } from '../../shared/constants';
import type { TileArrays } from '../../shared/protocol';
import { hash2, hexc, mix } from './color';
import { PX } from './terrain';

// Roads are painted into the ground of a chunk, before the buildings and trees are drawn over it.
// A road tile is a path of half the width of the tile, running from the middle of the tile to every side where the next tile is a road
// (or a gate or the town hall), so the tiles join up. A tile with no neighbour is a small round patch.
const DIRT = hexc('#b48f5c');
const DIRT_LIGHT = hexc('#c9a874');
const DIRT_DARK = hexc('#a07e4e');
const DIRT_RIM = hexc('#8a6a41');
const STONE = hexc('#9b978f');
const STONE_LIGHT = hexc('#b7b2a8');
const STONE_GAP = hexc('#67645f');

const Q = Math.floor(TILE / 4);
const E = TILE - Q;

// bits of the mask of joined sides: 1 north, 2 east, 4 south, 8 west
function shape(i: number, j: number, m: number): boolean {
  if (i < 0) return (m & 8) !== 0 && j >= Q && j < E;
  if (i >= TILE) return (m & 2) !== 0 && j >= Q && j < E;
  if (j < 0) return (m & 1) !== 0 && i >= Q && i < E;
  if (j >= TILE) return (m & 4) !== 0 && i >= Q && i < E;
  const inX = i >= Q && i < E;
  const inY = j >= Q && j < E;
  if (inX && inY) {
    // the corners of the middle are round unless a road comes in on one of their two sides
    if ((i === Q || i === E - 1) && (j === Q || j === E - 1)) {
      const vertical = j === Q ? 1 : 4;
      const horizontal = i === Q ? 8 : 2;
      return (m & (vertical | horizontal)) !== 0;
    }
    return true;
  }
  if (inX) return j < Q ? (m & 1) !== 0 : (m & 4) !== 0;
  if (inY) return i < Q ? (m & 8) !== 0 : (m & 2) !== 0;
  return false;
}

function joins(tiles: TileArrays, tx: number, ty: number): boolean {
  const n = tiles.size;
  if (tx < 0 || ty < 0 || tx >= n || ty >= n) return false;
  const idx = ty * n + tx;
  const road = tiles.road;
  return (road !== undefined && road[idx] > 0) || tiles.bld[idx] === B.GATE || tiles.bld[idx] === B.CENTER;
}

export function roadMask(tiles: TileArrays, tx: number, ty: number): number {
  return (joins(tiles, tx, ty - 1) ? 1 : 0) | (joins(tiles, tx + 1, ty) ? 2 : 0) | (joins(tiles, tx, ty + 1) ? 4 : 0) | (joins(tiles, tx - 1, ty) ? 8 : 0);
}

// the color of one pixel of a road tile; stone roads are cobbles laid in rows, dirt roads are packed earth with a darker edge
function roadColor(kind: number, px: number, py: number, rim: boolean): number {
  if (kind >= 2) {
    const row = py >> 2;
    const col = (px + (row & 1) * 2) >> 2;
    const gap = (py & 3) === 3 || ((px + (row & 1) * 2) & 3) === 3;
    if (gap || rim) return STONE_GAP;
    return mix(STONE, STONE_LIGHT, (hash2(col, row) % 4) / 5);
  }
  if (rim) return DIRT_RIM;
  const h = hash2(px, py);
  if (h % 9 === 0) return DIRT_LIGHT;
  if (h % 5 === 0) return DIRT_DARK;
  return DIRT;
}

// Paints the roads of one chunk into out (the same buffer paintTerrain has just filled). A chunk of tiles without a road layer has no roads,
// and a tile that has since become water or lava shows none.
export function paintRoads(out: Uint32Array, tiles: TileArrays, cx: number, cy: number): void {
  const road = tiles.road;
  if (!road) return;
  const n = tiles.size;
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  for (let ty = y0; ty < Math.min(n, y0 + CHUNK); ty++) {
    for (let tx = x0; tx < Math.min(n, x0 + CHUNK); tx++) {
      const kind = road[ty * n + tx];
      if (kind === 0) continue;
      const ground = tiles.type[ty * n + tx];
      if (ground <= T.OCEAN || ground === T.LAVA) continue;
      const m = roadMask(tiles, tx, ty);
      for (let j = 0; j < TILE; j++) {
        for (let i = 0; i < TILE; i++) {
          if (!shape(i, j, m)) continue;
          const rim = !shape(i - 1, j, m) || !shape(i + 1, j, m) || !shape(i, j - 1, m) || !shape(i, j + 1, m);
          out[((ty - y0) * TILE + j) * PX + (tx - x0) * TILE + i] = roadColor(kind, tx * TILE + i, ty * TILE + j, rim);
        }
      }
    }
  }
}
