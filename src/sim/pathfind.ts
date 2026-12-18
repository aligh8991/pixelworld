import { T, SOLID } from '../shared/constants';
import type { World } from './world';

let gBuf = new Float32Array(0);
let fromBuf = new Int32Array(0);
let seenBuf = new Uint32Array(0);
let closedBuf = new Uint32Array(0);
let stamp = 0;
const HEAP_CAP = 60000;
const heapIdx = new Int32Array(HEAP_CAP);
const heapF = new Float32Array(HEAP_CAP);
let heapN = 0;

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

// boats sail on any ocean tile
export function isSea(w: World, idx: number): boolean {
  return w.type[idx] <= T.OCEAN;
}

export function isWalkable(w: World, idx: number, mount: boolean): boolean {
  const t = w.type[idx];
  if (t <= T.OCEAN || t === T.LAVA) return false;
  if (t === T.MOUNTAIN && !mount) return false;
  return SOLID[w.bld[idx]] === 0;
}

function tileCost(t: number): number {
  if (t === T.SWAMP) return 2;
  if (t === T.MOUNTAIN) return 2.2;
  if (t === T.HILLS) return 1.4;
  if (t === T.FOREST || t === T.SNOW) return 1.2;
  return 1;
}

// a road makes a tile cheaper to walk, so paths follow roads when the detour is small (people are faster on them, see roadwalk.ts)
function roadCost(road: number): number {
  return road === 2 ? 0.7 : road === 1 ? 0.8 : 1;
}

function push(idx: number, f: number): void {
  if (heapN >= HEAP_CAP) return;
  let i = heapN++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= f) break;
    heapIdx[i] = heapIdx[p];
    heapF[i] = heapF[p];
    i = p;
  }
  heapIdx[i] = idx;
  heapF[i] = f;
}

function pop(): number {
  const top = heapIdx[0];
  heapN--;
  if (heapN > 0) {
    const idx = heapIdx[heapN];
    const f = heapF[heapN];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heapN) break;
      if (c + 1 < heapN && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapIdx[i] = heapIdx[c];
      heapF[i] = heapF[c];
      i = c;
    }
    heapIdx[i] = idx;
    heapF[i] = f;
  }
  return top;
}

export function findPath(w: World, sx: number, sy: number, gx: number, gy: number, mount: boolean, maxNodes: number, sea: boolean = false): Int32Array | null {
  const n = w.size;
  const total = n * n;
  if (gBuf.length < total) {
    gBuf = new Float32Array(total);
    fromBuf = new Int32Array(total);
    seenBuf = new Uint32Array(total);
    closedBuf = new Uint32Array(total);
    stamp = 0;
  }
  const start = sy * n + sx;
  const goal = gy * n + gx;
  if (start === goal) return new Int32Array(0);
  const open = (idx: number): boolean => (sea ? isSea(w, idx) : isWalkable(w, idx, mount));
  if (!open(goal)) return null;
  stamp++;
  heapN = 0;
  gBuf[start] = 0;
  fromBuf[start] = -1;
  seenBuf[start] = stamp;
  push(start, 0);
  let nodes = 0;
  while (heapN > 0) {
    const cur = pop();
    if (closedBuf[cur] === stamp) continue;
    closedBuf[cur] = stamp;
    if (cur === goal) {
      let len = 0;
      for (let c = cur; c !== start; c = fromBuf[c]) len++;
      const out = new Int32Array(len);
      let k = len - 1;
      for (let c = cur; c !== start; c = fromBuf[c]) out[k--] = c;
      return out;
    }
    if (++nodes > maxNodes) return null;
    const cx = cur % n;
    const cy = (cur - cx) / n;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const ni = ny * n + nx;
      if (closedBuf[ni] === stamp) continue;
      if (!open(ni)) continue;
      let cost = sea ? 1 : tileCost(w.type[ni]) * roadCost(w.road[ni]);
      if (d >= 4) {
        if (!open(cy * n + nx) || !open(ny * n + cx)) continue;
        cost *= 1.414;
      }
      const ng = gBuf[cur] + cost;
      if (seenBuf[ni] !== stamp || ng < gBuf[ni]) {
        seenBuf[ni] = stamp;
        gBuf[ni] = ng;
        fromBuf[ni] = cur;
        const ddx = Math.abs(nx - gx);
        const ddy = Math.abs(ny - gy);
        push(ni, ng + (ddx + ddy) + (1.414 - 2) * Math.min(ddx, ddy));
      }
    }
  }
  return null;
}
