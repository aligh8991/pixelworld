import { createRng } from './rng';
import type { Rng } from './rng';
import { generateWorld } from './worldgen';
import { rollFounder, modsOf } from './traits';
import { record } from './chronicle';
import { MAX_UNITS, DT, YEAR_SEC, T, KIND_HP } from '../shared/constants';
import type { TerrainStyle } from '../shared/constants';
import type { GameEvent, GenOptions } from '../shared/protocol';

export interface PlanItem {
  t: number;
  v: number;
  x: number;
  y: number;
  w: number;
  s: number;
  work: number;
  st: number;
  stage: number;
  gen: boolean;
}

// A Kingdom in the code is one village, with its own wall, streets, army and people; the name is from the time when a kingdom was always one village. Village is the same type
// under the name that new code uses. A kingdom of several villages is described in kingdoms.ts.
export interface Kingdom {
  id: number;
  name: string;
  race: number;
  color: number;
  alive: boolean;
  cx: number;
  cy: number;
  food: number;
  wood: number;
  stone: number;
  iron: number;
  // ore the miners dug up; a kingdom that never found any has none of these set
  copper?: number;
  gold?: number;
  gems?: number;
  stage: number;
  stageDone: number;
  popularity: number;
  birthTimer: number;
  plan: PlanItem[];
  radii: number[] | null;
  ring: number[];
  // the main gate of the wall; every wall has two or three gates, all of them listed in gates (the main one first). A save from before gates were listed has no gates list.
  gate: number;
  gates?: number[];
  // the number of the kingdom this village belongs to, which is the number of the village the kingdom began with; none means the village is a kingdom of its own (see kingdoms.ts)
  kingdomId?: number;
  // the village that sent the settlers who founded this one, if it is a daughter village
  parent?: number;
  // how many checks in a row this village has been so unhappy with its kingdom that it wants to break away (see expand.ts)
  unrest?: number;
  // the tick before which a village that is big enough does not send out settlers again
  expandAt?: number;
  workers: number[];
  score: number[];
  pop: number;
  housing: number;
  houses: number;
  farms: number;
  claimR: number;
  noStoneUntil: number;
  noWoodUntil: number;
  attackedUntil: number;
  lastWarn: number;
  lastPred: number;
  hasStockpile: boolean;
  founded: number;
  econTicks: number;
}

export type Village = Kingdom;

export interface Units {
  cap: number;
  count: number;
  free: number[];
  alive: Uint8Array;
  kind: Uint8Array;
  sex: Uint8Array;
  look: Uint8Array;
  // The person number: given once when the person is born or placed, and never given to anyone else, even when their place in these lists is used again. See World.nextPid.
  pid: Int32Array;
  // what the name of the person is worked out from (see personName in culture.ts); it stays with the person, and not with the place in these lists
  nameSeed: Int32Array;
  // the traits of a person, one bit each, and the genes, two bits each (see shared/traits.ts and traits.ts); animals have none
  traits: Int32Array;
  genes: Uint16Array;
  x: Float32Array;
  y: Float32Array;
  hp: Float32Array;
  hunger: Float32Array;
  age: Float32Array;
  maxAge: Float32Array;
  state: Uint8Array;
  job: Uint8Array;
  kingdom: Int16Array;
  timer: Float32Array;
  target: Int32Array;
  tx: Float32Array;
  ty: Float32Array;
  bubble: Uint8Array;
  face: Uint8Array;
  moving: Uint8Array;
  pathI: Int32Array;
  path: (Int32Array | null)[];
}

export interface Grid {
  cell: number;
  cols: number;
  head: Int32Array;
  next: Int32Array;
}

export interface World {
  size: number;
  seed: number;
  style: TerrainStyle;
  tick: number;
  type: Uint8Array;
  res: Uint8Array;
  bld: Uint8Array;
  bvar: Uint8Array;
  owner: Int16Array;
  // roads: 0 none, 1 dirt, 2 stone (see roads.ts)
  road: Uint8Array;
  reserved: Uint8Array;
  units: Units;
  kingdoms: Kingdom[];
  rng: Rng;
  events: GameEvent[];
  dirty: number[];
  dirtyMark: Uint8Array;
  grid: Grid;
  pathBudget: number;
  // the next person number to give out; it only ever goes up, and it is saved with the world
  nextPid: number;
}

export function createUnits(cap: number): Units {
  return {
    cap,
    count: 0,
    free: [],
    alive: new Uint8Array(cap),
    kind: new Uint8Array(cap),
    sex: new Uint8Array(cap),
    look: new Uint8Array(cap),
    pid: new Int32Array(cap),
    nameSeed: new Int32Array(cap),
    traits: new Int32Array(cap),
    genes: new Uint16Array(cap),
    x: new Float32Array(cap),
    y: new Float32Array(cap),
    hp: new Float32Array(cap),
    hunger: new Float32Array(cap),
    age: new Float32Array(cap),
    maxAge: new Float32Array(cap),
    state: new Uint8Array(cap),
    job: new Uint8Array(cap),
    kingdom: new Int16Array(cap).fill(-1),
    timer: new Float32Array(cap),
    target: new Int32Array(cap).fill(-1),
    tx: new Float32Array(cap),
    ty: new Float32Array(cap),
    bubble: new Uint8Array(cap),
    face: new Uint8Array(cap),
    moving: new Uint8Array(cap),
    pathI: new Int32Array(cap),
    path: new Array(cap).fill(null),
  };
}

export function createGrid(size: number, cap: number): Grid {
  const cell = 8;
  const cols = Math.ceil(size / cell);
  return { cell, cols, head: new Int32Array(cols * cols).fill(-1), next: new Int32Array(cap).fill(-1) };
}

export function emptyWorld(seed: number, size: number, style: TerrainStyle, type: Uint8Array, res: Uint8Array, bld: Uint8Array, bvar: Uint8Array, owner: Int16Array): World {
  return {
    size,
    seed,
    style,
    tick: 0,
    type,
    res,
    bld,
    bvar,
    owner,
    road: new Uint8Array(size * size),
    reserved: new Uint8Array(size * size),
    units: createUnits(MAX_UNITS),
    kingdoms: [],
    rng: createRng((seed ^ 0x9e3779b9) >>> 0),
    events: [],
    dirty: [],
    dirtyMark: new Uint8Array(size * size),
    grid: createGrid(size, MAX_UNITS),
    pathBudget: 0,
    nextPid: 1,
  };
}

export function createWorld(seed: number, size: number, style: TerrainStyle, options?: GenOptions): World {
  const gen = generateWorld(seed, size, style, options);
  const t = gen.tiles;
  const w = emptyWorld(seed, size, style, t.type, t.res, t.bld, t.bvar, t.owner);
  for (const a of gen.animals) {
    spawnRaw(w, a.kind, a.x, a.y);
  }
  w.dirty = [];
  w.dirtyMark.fill(0);
  return w;
}

function spawnRaw(w: World, kind: number, x: number, y: number): void {
  const n = w.size;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= n || ty >= n) return;
  const t = w.type[ty * n + tx];
  if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) return;
  const u = w.units;
  if (u.count >= u.cap) return;
  const i = u.count++;
  initUnit(w, i, kind, x, y, -1, w.rng.range(6, 40));
}

export function initUnit(w: World, i: number, kind: number, x: number, y: number, kingdom: number, age: number): void {
  const u = w.units;
  u.alive[i] = 1;
  u.kind[i] = kind;
  // a new person, a new number: the name is worked out from it, so a place that is used again does not bring back the name of the one who died there
  u.pid[i] = w.nextPid++;
  u.nameSeed[i] = u.pid[i];
  // people get traits and genes rolled from their number (a child is given its parents' later, see culture.ts); animals have none
  u.traits[i] = 0;
  u.genes[i] = 0;
  if (kind < 4) rollFounder(w, i);
  // sex and look come from a hash, not from the simulation rng, so adding them does not change how a world plays out
  let hsh = Math.imul(i + 1, 2654435761) ^ Math.imul(w.tick + 7, 40503) ^ Math.imul(w.seed | 0, 2246822519) ^ Math.imul(kind + 3, 374761393);
  hsh = Math.imul(hsh ^ (hsh >>> 15), 2246822519);
  hsh = Math.imul(hsh ^ (hsh >>> 13), 3266489917);
  hsh ^= hsh >>> 16;
  u.sex[i] = hsh & 1;
  u.look[i] = (hsh >>> 8) & 255;
  u.x[i] = x;
  u.y[i] = y;
  u.hp[i] = KIND_HP[kind];
  u.hunger[i] = w.rng.range(0, 30);
  u.age[i] = age;
  u.maxAge[i] = kind < 4 ? w.rng.range(60, 90) : w.rng.range(40, 70);
  // the traits and genes of a person make their life shorter or longer
  if (kind < 4) u.maxAge[i] *= modsOf(w, i).lifespan;
  u.state[i] = 0;
  u.job[i] = 0;
  u.kingdom[i] = kingdom;
  u.timer[i] = w.rng.range(0, 2);
  u.target[i] = -1;
  u.bubble[i] = 0;
  u.face[i] = 0;
  u.moving[i] = 0;
  u.pathI[i] = 0;
  u.path[i] = null;
}

export function touch(w: World, idx: number): void {
  if (w.dirtyMark[idx] === 0) {
    w.dirtyMark[idx] = 1;
    w.dirty.push(idx);
  }
}

export function yearOf(w: World): number {
  return Math.floor((w.tick * DT) / YEAR_SEC);
}

// an event is shown to the player, and is also written in the chronicle (see chronicle.ts)
export function pushEvent(w: World, kind: string, text: string, x: number, y: number, kingdom: number): void {
  w.events.push({ tick: w.tick, year: yearOf(w), kind, text, x, y, kingdom });
  record(w, kind, text, kingdom, 0, 0);
}

export function tileOf(w: World, x: number, y: number): number {
  const n = w.size;
  const tx = Math.min(n - 1, Math.max(0, Math.floor(x)));
  const ty = Math.min(n - 1, Math.max(0, Math.floor(y)));
  return ty * n + tx;
}

export function rebuildGrid(w: World): void {
  const g = w.grid;
  const u = w.units;
  g.head.fill(-1);
  for (let i = 0; i < u.count; i++) {
    // boats stay out of the grid so wolves and villagers never target them
    if (u.alive[i] === 0 || u.kind[i] >= 7) continue;
    const cx = Math.min(g.cols - 1, Math.max(0, Math.floor(u.x[i] / g.cell)));
    const cy = Math.min(g.cols - 1, Math.max(0, Math.floor(u.y[i] / g.cell)));
    const c = cy * g.cols + cx;
    g.next[i] = g.head[c];
    g.head[c] = i;
  }
}

export function queryNear(w: World, x: number, y: number, r: number, cb: (j: number) => void): void {
  const g = w.grid;
  const x0 = Math.max(0, Math.floor((x - r) / g.cell));
  const x1 = Math.min(g.cols - 1, Math.floor((x + r) / g.cell));
  const y0 = Math.max(0, Math.floor((y - r) / g.cell));
  const y1 = Math.min(g.cols - 1, Math.floor((y + r) / g.cell));
  const u = w.units;
  const r2 = r * r;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      let j = g.head[cy * g.cols + cx];
      while (j !== -1) {
        const dx = u.x[j] - x;
        const dy = u.y[j] - y;
        if (dx * dx + dy * dy <= r2) cb(j);
        j = g.next[j];
      }
    }
  }
}

export function countKind(w: World): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  const u = w.units;
  for (let i = 0; i < u.count; i++) if (u.alive[i] === 1) out[u.kind[i]]++;
  return out;
}
