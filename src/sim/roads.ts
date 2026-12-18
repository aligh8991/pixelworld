import { T, R, B } from '../shared/constants';
import { touch } from './world';
import type { World } from './world';

// Roads lie on their own layer, w.road, with one number for every tile: 0 no road, 1 a dirt road, 2 a stone road.
// A road is on open ground: never on water or lava, and never under a building (a building that is raised on a road tile simply covers it).
export const ROAD = { NONE: 0, DIRT: 1, STONE: 2 };

function roadGround(w: World, idx: number): boolean {
  const t = w.type[idx];
  return t > T.OCEAN && t !== T.LAVA && t !== T.MOUNTAIN;
}

// Lays a road of this kind on a tile; a dirt road can be made a stone road, but a stone road is never made worse. Returns true when the tile changed.
export function layRoad(w: World, idx: number, kind: number): boolean {
  if (idx < 0 || idx >= w.road.length || kind < ROAD.DIRT || kind > ROAD.STONE) return false;
  if (!roadGround(w, idx) || w.bld[idx] !== B.NONE || w.road[idx] >= kind) return false;
  w.road[idx] = kind;
  // trees and rocks make way for the road
  if (w.res[idx] === R.TREE || w.res[idx] === R.ROCK) w.res[idx] = R.NONE;
  touch(w, idx);
  return true;
}

export function removeRoad(w: World, idx: number): void {
  if (idx < 0 || idx >= w.road.length || w.road[idx] === ROAD.NONE) return;
  w.road[idx] = ROAD.NONE;
  touch(w, idx);
}

// the roads as a flat list of pairs: tile number, kind
export function exportRoads(w: World): number[] {
  const out: number[] = [];
  for (let i = 0; i < w.road.length; i++) if (w.road[i] !== ROAD.NONE) out.push(i, w.road[i]);
  return out;
}

export function importRoads(w: World, d: number[]): void {
  w.road.fill(ROAD.NONE);
  for (let i = 0; i + 1 < d.length; i += 2) {
    const idx = d[i];
    const kind = d[i + 1];
    if (idx >= 0 && idx < w.road.length && kind >= ROAD.DIRT && kind <= ROAD.STONE) w.road[idx] = kind;
  }
}
