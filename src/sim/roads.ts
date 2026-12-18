import { T, R, B } from '../shared/constants';
import { touch } from './world';
import { streetPlan } from './layout';
import { gatesOf } from './castle';
import type { World, Kingdom } from './world';

// Roads lie on their own layer, w.road, with one number for every tile: 0 no road, 1 a dirt road, 2 a stone road.
// A road is on open ground: never on water or lava, and never under a building (a building that is raised on a road tile simply covers it).
export const ROAD = { NONE: 0, DIRT: 1, STONE: 2 };

// What the streets cost a village, a little for every tile, and the stock it keeps back for building houses and walls before it spends on roads
const ROAD_WOOD = 0.5;
const ROAD_STONE = 1;
export const STREET_WOOD_RESERVE = 30;
const STREET_STONE_RESERVE = 25;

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

// The streets of a village, once a second: one more tile of road if the village can spare the wood. A village with two houses starts with its two avenues;
// with four houses it goes on with the cross streets. Roads are laid only on the village's own land. A wall (built, or planned) stops the street that meets it:
// nothing is laid beyond it, and a road that was laid there before the wall was planned is taken up. Only the streets that run through a gate go on.
// When the castle is of stone, the dirt roads are paved with cobblestones, one tile at a time, if the village can spare the stone.
export function layStreets(w: World, kd: Kingdom): void {
  if (kd.houses < 2) return;
  const n = w.size;
  const plan = streetPlan(kd, kd.houses >= 4);
  const ring = new Set(kd.ring);
  const gates = new Set(gatesOf(kd));
  const blocked = new Set<number>();
  const tiles: number[] = [];
  for (const p of plan) {
    if (p[0] < 0 || p[1] < 0 || p[0] >= n || p[1] >= n) continue;
    const idx = p[1] * n + p[0];
    const own = w.owner[idx] === kd.id;
    if (blocked.has(p[2])) {
      if (own) removeRoad(w, idx);
      continue;
    }
    const b = w.bld[idx];
    if (!gates.has(idx) && (b === B.PALISADE || b === B.WALL || ring.has(idx))) {
      blocked.add(p[2]);
      continue;
    }
    if (own) tiles.push(idx);
  }
  if (kd.wood >= STREET_WOOD_RESERVE) {
    for (const idx of tiles) {
      if (w.road[idx] === ROAD.NONE && layRoad(w, idx, ROAD.DIRT)) {
        kd.wood -= ROAD_WOOD;
        return;
      }
    }
  }
  if (kd.stageDone >= 2 && kd.stone >= STREET_STONE_RESERVE) {
    for (const idx of tiles) {
      if (w.road[idx] === ROAD.DIRT && layRoad(w, idx, ROAD.STONE)) {
        kd.stone -= ROAD_STONE;
        return;
      }
    }
  }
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
