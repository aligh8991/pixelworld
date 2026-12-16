import { B } from '../shared/constants';
import { BX } from '../shared/buildings';
import { touch } from './world';
import type { World, Kingdom } from './world';

// A destroyed wall, gate, keep, barracks or tower is queued for the builders again, at half price, after a wait.
// Every other building is given up and its kingdom plans a new one elsewhere when it needs one.
const WAIT_SEC = 60;
const WALL_WAIT_SEC = 30;
// hit again within five minutes and the wait doubles
const REPEAT_TICKS = 3000;
const UPGRADE_ITEM = 255;

const readyAt = new Map<number, number>();
const wrecked = new Map<number, number>();
let tracked: World | null = null;

function fresh(w: World): void {
  if (tracked !== w) {
    tracked = w;
    readyAt.clear();
    wrecked.clear();
  }
}

function planKey(kd: Kingdom, planIdx: number): number {
  return kd.id * 1000000 + planIdx;
}

export function rebuildReady(w: World, kd: Kingdom, planIdx: number): boolean {
  fresh(w);
  const t = readyAt.get(planKey(kd, planIdx));
  return t === undefined || w.tick >= t;
}

// the gate, walls, barracks and towers that were knocked down go to the front of the building queue
export function rebuildFirst(w: World, kd: Kingdom, planIdx: number): number {
  fresh(w);
  return wrecked.has(planKey(kd, planIdx)) ? -4000 : 0;
}

function isWallTile(b: number): boolean {
  return b === B.PALISADE || b === B.WALL || b === B.GATE;
}

// the buildings an army needs: a kingdom whose barracks or towers fall to a raid builds them again, or it could never raise soldiers or shoot arrows again
function isMilitary(b: number): boolean {
  return b === BX.BARRACKS || b === BX.WATCHTOWER || b === BX.ARCHERTOWER;
}

// walls, gates, the keep and the military buildings are rebuilt on the same spot; every other building is given up and the kingdom plans a new one elsewhere
function rebuiltInPlace(b: number): boolean {
  return isWallTile(b) || b === B.KEEP || isMilitary(b);
}

// Destroys the building on one tile (a whole 2x2 lot counts as one building). Returns how many tiles were cleared.
export function wreck(w: World, x: number, y: number): number {
  fresh(w);
  const n = w.size;
  if (x < 0 || y < 0 || x >= n || y >= n) return 0;
  const idx = y * n + x;
  const b = w.bld[idx];
  if (b === B.NONE || b === B.CENTER) return 0;
  const owner = w.owner[idx];
  let tiles: number[] = [idx];
  if (b === B.HOUSE || (b >= BX.WINDMILL && b <= BX.ARCHERTOWER)) {
    const piece = w.bvar[idx] & 3;
    const ox = x - (piece & 1);
    const oy = y - (piece >> 1);
    tiles = [];
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        if (ox + i < 0 || oy + j < 0 || ox + i >= n || oy + j >= n) continue;
        const ti = (oy + j) * n + ox + i;
        if (w.bld[ti] === b) tiles.push(ti);
      }
    }
  }
  const kd = owner >= 0 ? w.kingdoms[owner] : null;
  for (const ti of tiles) {
    const tx = ti % n;
    const ty = (ti - tx) / n;
    const old = w.bld[ti];
    w.bld[ti] = B.NONE;
    w.bvar[ti] = 0;
    touch(w, ti);
    if (!kd) continue;
    for (let p = 0; p < kd.plan.length; p++) {
      const it = kd.plan[p];
      if (it.x !== tx || it.y !== ty || it.st !== 2 || it.v === UPGRADE_ITEM || it.t !== old) continue;
      if (!rebuiltInPlace(old)) {
        it.st = 3;
        if (old === B.FARM) kd.farms = Math.max(0, kd.farms - 1);
        if (old === B.STOCKPILE) kd.hasStockpile = false;
        break;
      }
      it.st = 0;
      it.w = Math.max(1, Math.ceil(it.w / 2));
      it.s = Math.ceil(it.s / 2);
      const k = planKey(kd, p);
      const prev = wrecked.get(k);
      const again = prev !== undefined && w.tick - prev < REPEAT_TICKS ? 2 : 1;
      readyAt.set(k, w.tick + (isWallTile(old) ? WALL_WAIT_SEC : WAIT_SEC) * 10 * again);
      wrecked.set(k, w.tick);
      break;
    }
  }
  return tiles.length;
}
