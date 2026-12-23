import { B, T, R, JOB, KIND, KINGDOM_COLORS, POP_BONUS, KIND_PLURAL, ADULT_AGE } from '../shared/constants';
import { calcPopularity } from './economy';
import { ensureGate, farmFits, houseFits, insideRing, planMap, planOuterWall, planPalisade, planStone, stageTrigger, UPGRADE } from './castle';
import { onLot, lotNoise, isStreetTile } from './layout';
import { layStreets } from './roads';
import { kingdomOf } from './kingdoms';
import { kingdomName } from './names';
import { claimArea, spawnUnit } from './units';
import { findPath, isWalkable } from './pathfind';
import { queryNear, touch, pushEvent, tileOf } from './world';
import { popularityBonus } from './bonus';
import { modsOf } from './traits';
import type { World, Kingdom, PlanItem } from './world';

// WHICH FILE IS WHICH: this file (kingdom.ts, without an s) is about ONE VILLAGE: founding it (createKingdom, foundKingdom, foundingScan), its houses, fields and upgrades,
// its walls and stages, its work scores, its people and their births, and the economy of every village once a second (updateKingdoms). The type of a village is Kingdom in world.ts
// (also called Village), the name it had when a kingdom was always one village.
// kingdoms.ts (with an s) is about a KINGDOM as a whole: which villages belong together under one ruler, and which village is the capital (kingdomOf, sameKingdom, kingdomVillages, capitalOf).

// Every house holds ten people from the start, and a village has at most ten houses, so at most a hundred people.
// The tier of a house (tent, hut, house, stone house, manor) only changes how it looks; every tier holds the same.
export const HOUSE_CAPACITY = 10;
export const MAX_HOUSES = 10;
export const VILLAGE_POP_CAP = HOUSE_CAPACITY * MAX_HOUSES;
// one field for every ten people (and one more, so a small village is never without)
const PEOPLE_PER_FARM = 10;
// until the first house is finished the founders sleep under the open sky, with room for a few more
const CAMP_CAPACITY = 4;
export const TIER_CAP = [HOUSE_CAPACITY, HOUSE_CAPACITY, HOUSE_CAPACITY, HOUSE_CAPACITY, HOUSE_CAPACITY];
const UP_WOOD = [4, 8, 4, 6];
const UP_STONE = [0, 0, 12, 20];

// pregnancy and birth pacing, in seconds of game time at 1x (one game year is 12 seconds)
export const PREGNANCY_SEC = [7, 10];
export const BIRTH_COOLDOWN_SEC = [55, 80];
export const CONCEIVE_CHANCE = 0.03;

// how many more people the village can take: births stop at the housing or at the village limit, and start again when someone dies
function roomOf(kd: Kingdom): number {
  return Math.min(kd.housing, VILLAGE_POP_CAP);
}

export function createKingdom(w: World, race: number, cx: number, cy: number): Kingdom {
  const used: Record<number, boolean> = {};
  for (const k of w.kingdoms) if (k.alive) used[k.color] = true;
  let color = w.kingdoms.length % KINGDOM_COLORS.length;
  for (let c = 0; c < KINGDOM_COLORS.length; c++) {
    if (!used[c]) {
      color = c;
      break;
    }
  }
  const kd: Kingdom = {
    id: w.kingdoms.length,
    name: kingdomName(race, w.rng),
    race,
    color,
    alive: true,
    cx,
    cy,
    food: 20,
    wood: 20,
    stone: 0,
    iron: 0,
    stage: 0,
    stageDone: 0,
    popularity: 60,
    birthTimer: 6,
    plan: [],
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0, 0, 0],
    pop: 0,
    housing: CAMP_CAPACITY,
    houses: 0,
    farms: 0,
    claimR: 7,
    noStoneUntil: 0,
    noWoodUntil: 0,
    attackedUntil: 0,
    lastWarn: -1000,
    lastPred: -1000,
    hasStockpile: false,
    founded: w.tick,
    econTicks: 0,
  };
  w.kingdoms.push(kd);
  return kd;
}

function siteScore(w: World, x: number, y: number, race: number): number {
  const n = w.size;
  let land = 0;
  let bonus = 0;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) return -1;
      const t = w.type[yy * n + xx];
      if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) continue;
      land++;
      if (race === KIND.ELF && t === T.FOREST) bonus += 0.5;
      if (race === KIND.DWARF && t === T.HILLS) bonus += 0.5;
    }
  }
  return land + bonus;
}

export function findSettleSite(w: World, cx: number, cy: number, race: number): number {
  const n = w.size;
  let best = -1;
  let bestScore = 33;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const x = Math.round(cx) + dx;
      const y = Math.round(cy) + dy;
      if (x < 3 || y < 3 || x >= n - 3 || y >= n - 3) continue;
      const idx = y * n + x;
      const t = w.type[idx];
      if (t === T.SAND || t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN || t === T.SWAMP) continue;
      if (w.owner[idx] >= 0 || w.bld[idx] !== B.NONE) continue;
      let far = true;
      for (const k of w.kingdoms) {
        if (k.alive && Math.hypot(k.cx - x, k.cy - y) < 34) far = false;
      }
      if (!far) continue;
      const s = siteScore(w, x, y, race) - Math.hypot(dx, dy) * 0.3;
      if (s > bestScore) {
        bestScore = s;
        best = idx;
      }
    }
  }
  return best;
}

// Founds a village at a site, for the people in members. A village founded with no parent is the first village of a kingdom of its own, and its capital.
// With a parent, the new village is a daughter village: it belongs to the kingdom of its parent and flies its colors.
export function foundKingdom(w: World, race: number, site: number, members: number[], parent?: Kingdom): Kingdom {
  const n = w.size;
  const cx = site % n;
  const cy = (site - cx) / n;
  const kd = createKingdom(w, race, cx, cy);
  if (parent) {
    kd.kingdomId = kingdomOf(w, parent.id);
    kd.parent = parent.id;
    kd.color = parent.color;
  }
  w.bld[site] = B.CENTER;
  w.res[site] = R.NONE;
  w.owner[site] = kd.id;
  touch(w, site);
  claimArea(w, kd, cx, cy, kd.claimR);
  const u = w.units;
  for (const m of members) {
    u.kingdom[m] = kd.id;
    u.state[m] = 0;
    u.path[m] = null;
  }
  if (parent) pushEvent(w, 'found', 'The kingdom of ' + w.kingdoms[kd.kingdomId as number].name + ' founded the village of ' + kd.name, cx, cy, kd.id);
  else pushEvent(w, 'found', 'The ' + KIND_PLURAL[race] + ' founded the kingdom of ' + kd.name, cx, cy, kd.id);
  return kd;
}

export function foundingScan(w: World): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] > KIND.DWARF || u.kingdom[i] >= 0) continue;
    const idx = tileOf(w, u.x[i], u.y[i]);
    const ow = w.owner[idx];
    const kind = u.kind[i];
    if (ow >= 0) {
      const kd = w.kingdoms[ow];
      if (kd.alive && kd.race === kind) u.kingdom[i] = kd.id;
      continue;
    }
    const group: number[] = [];
    queryNear(w, u.x[i], u.y[i], 7, (j: number) => {
      if (u.kind[j] === kind && u.kingdom[j] < 0 && u.alive[j] === 1 && w.owner[tileOf(w, u.x[j], u.y[j])] < 0) group.push(j);
    });
    if (group.length < 3) continue;
    let sx = 0;
    let sy = 0;
    for (const j of group) {
      sx += u.x[j];
      sy += u.y[j];
    }
    const site = findSettleSite(w, sx / group.length, sy / group.length, kind);
    if (site >= 0) foundKingdom(w, kind, site, group);
  }
}

function gateXY(w: World, kd: Kingdom): number[] {
  if (kd.gate < 0) return [kd.cx, kd.cy];
  const gx = kd.gate % w.size;
  return [gx, (kd.gate - gx) / w.size];
}

// Top-left tile of the best free 2x2 lot, or -1. Lots inside the wall come first; when the wall is full the
// village spills into a suburb just outside, closest to the gate first. A lot must lie on the kingdom's own land.
// With lattice on, only the lots of the village lattice (see layout.ts) are used, taken from the center outwards in an order that is always the same.
function pickHouseSpotOn(w: World, kd: Kingdom, pm: Record<number, number>, lattice: boolean): number {
  const n = w.size;
  const radii = kd.radii;
  let maxR = 8;
  if (radii) for (const r of radii) maxR = Math.max(maxR, r);
  const R2 = radii ? Math.ceil(maxR) + 10 : 9;
  const g = gateXY(w, kd);
  let best = -1;
  let bestScore = 1e9;
  for (let dy = -R2; dy <= R2; dy++) {
    for (let dx = -R2; dx <= R2; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      const d = Math.hypot(dx + 0.5, dy + 0.5);
      if (d < 2.5 || d > R2) continue;
      if (lattice && !onLot(kd, x, y)) continue;
      if (!houseFits(w, kd, x, y, pm)) continue;
      if (w.owner[y * n + x] !== kd.id || w.owner[(y + 1) * n + x + 1] !== kd.id) continue;
      let score = d + (lattice ? lotNoise(x, y) * 0.8 : w.rng.next() * 2);
      if (radii) {
        const inside = insideRing(radii, kd.cx, kd.cy, x, y, 1.5) && insideRing(radii, kd.cx, kd.cy, x + 1, y, 1.5) && insideRing(radii, kd.cx, kd.cy, x, y + 1, 1.5) && insideRing(radii, kd.cx, kd.cy, x + 1, y + 1, 1.5);
        if (!inside) score = 100 + Math.hypot(x - g[0], y - g[1]) + (lattice ? lotNoise(x, y) * 0.8 : w.rng.next() * 2);
      }
      if (score < bestScore) {
        bestScore = score;
        best = y * n + x;
      }
    }
  }
  return best;
}

// a lot on the lattice if there is one, otherwise any free lot, so that rough ground never stops a village from growing
function pickHouseSpot(w: World, kd: Kingdom, pm: Record<number, number>): number {
  const tidy = pickHouseSpotOn(w, kd, pm, true);
  return tidy >= 0 ? tidy : pickHouseSpotOn(w, kd, pm, false);
}

// the best free field tile on the kingdom's own land, or -1; fields keep off the streets of the village
function pickFarmSpot(w: World, kd: Kingdom, pm: Record<number, number>): number {
  const n = w.size;
  const radii = kd.radii;
  const R2 = radii ? 22 : 10;
  const g = gateXY(w, kd);
  let best = -1;
  let bestScore = 1e9;
  for (let dy = -R2; dy <= R2; dy++) {
    for (let dx = -R2; dx <= R2; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      const d = Math.hypot(dx, dy);
      if (d < 3 || d > R2) continue;
      if (isStreetTile(kd, x, y)) continue;
      if (!farmFits(w, kd, x, y, pm)) continue;
      const idx = y * n + x;
      if (w.owner[idx] !== kd.id) continue;
      let score = d * 0.5 + w.rng.next();
      if (w.res[idx] === R.FERTILE) score -= 2;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nidx = (y + oy) * n + (x + ox);
          if (w.bld[nidx] === B.FARM || pm[nidx] === B.FARM) score -= 1.2;
        }
      }
      if (radii) {
        const outside = !insideRing(radii, kd.cx, kd.cy, x, y, 0);
        score += outside ? Math.hypot(x - g[0], y - g[1]) * 0.3 - 2 : 5;
      }
      if (score < bestScore) {
        bestScore = score;
        best = idx;
      }
    }
  }
  return best;
}

// the house lots a village has: built, being built or queued (a lot that was given up does not count)
export function houseLots(kd: Kingdom): number {
  let n = 0;
  for (const p of kd.plan) if (p.t === B.HOUSE && p.v !== UPGRADE && (p.v & 3) === 0 && p.st < 3) n++;
  return n;
}

function addHouse(w: World, kd: Kingdom): boolean {
  if (houseLots(kd) >= MAX_HOUSES) return false;
  const pm = planMap(w, kd);
  const spot = pickHouseSpot(w, kd, pm);
  if (spot < 0) return false;
  const x = spot % w.size;
  const y = (spot - x) / w.size;
  const tier = kd.stageDone >= 1 ? 1 : 0;
  const wood = [2, 2, 1, 1];
  for (let p = 0; p < 4; p++) {
    kd.plan.push({ t: B.HOUSE, v: p + 4 * tier, x: x + (p & 1), y: y + (p >> 1), w: wood[p], s: 0, work: 2.5, st: 0, stage: 0, gen: p === 0 });
  }
  return true;
}

function addFarm(w: World, kd: Kingdom): boolean {
  const pm = planMap(w, kd);
  const spot = pickFarmSpot(w, kd, pm);
  if (spot < 0) return false;
  const x = spot % w.size;
  const y = (spot - x) / w.size;
  const it: PlanItem = { t: B.FARM, v: 0, x, y, w: 1, s: 0, work: 3, st: 0, stage: 0, gen: true };
  kd.plan.push(it);
  return true;
}

function addStockpile(w: World, kd: Kingdom): boolean {
  const pm = planMap(w, kd);
  const spot = pickHouseSpot(w, kd, pm);
  if (spot < 0) return false;
  const x = spot % w.size;
  const y = (spot - x) / w.size;
  kd.plan.push({ t: B.STOCKPILE, v: 0, x: x + 1, y: y + 1, w: 5, s: 0, work: 3, st: 0, stage: 0, gen: true });
  return true;
}

export function houseTierAt(w: World, p: PlanItem): number {
  return w.bvar[p.y * w.size + p.x] >> 2;
}

function maxTierFor(kd: Kingdom): number {
  return Math.min(4, 1 + kd.stageDone + (kd.pop >= 60 ? 1 : 0));
}

function addUpgrade(w: World, kd: Kingdom): boolean {
  const limit = maxTierFor(kd);
  let best: PlanItem | null = null;
  let bestTier = 9;
  for (const p of kd.plan) {
    if (p.t !== B.HOUSE || p.v === UPGRADE || (p.v & 3) !== 0 || p.st !== 2) continue;
    if (w.bld[p.y * w.size + p.x] !== B.HOUSE) continue;
    const tier = houseTierAt(w, p);
    if (tier >= limit || tier >= 4 || tier >= bestTier) continue;
    let queued = false;
    for (const q of kd.plan) if (q.st < 2 && q.v === UPGRADE && q.x === p.x && q.y === p.y) queued = true;
    if (queued) continue;
    bestTier = tier;
    best = p;
  }
  if (!best) return false;
  kd.plan.push({ t: B.HOUSE, v: UPGRADE, x: best.x, y: best.y, w: UP_WOOD[bestTier], s: UP_STONE[bestTier], work: 6, st: 0, stage: 0, gen: true });
  return true;
}

// Every little while a wall tile that has waited to be built is checked: if nobody could walk from the village center to any of the tiles round it, it is given up.
// Builders never give up on a wall, so a tile that nobody can reach would hold up the whole stage of the castle for ever.
function giveUpUnreachable(w: World, kd: Kingdom): void {
  const n = w.size;
  let checked = 0;
  for (const p of kd.plan) {
    if (p.st !== 0 || (p.t !== B.PALISADE && p.t !== B.WALL) || checked >= 3) continue;
    checked++;
    let ok = false;
    for (let dy = -1; dy <= 1 && !ok; dy++) {
      for (let dx = -1; dx <= 1 && !ok; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || !isWalkable(w, ny * n + nx, false)) continue;
        if (findPath(w, kd.cx, kd.cy, nx, ny, false, 3000) !== null) ok = true;
      }
    }
    if (!ok) p.st = 3;
  }
}

// the stage of the castle is done when nothing of it is left to build (an item that was given up does not count)
function settleStage(w: World, kd: Kingdom): void {
  if (kd.stage < 1 || kd.stageDone >= kd.stage) return;
  let any = false;
  let left = 0;
  for (const p of kd.plan) {
    if (p.stage !== kd.stage) continue;
    any = true;
    if (p.st < 2) left++;
  }
  if (!any || left > 0) return;
  kd.stageDone = kd.stage;
  pushEvent(w, 'stage', kd.stage === 1 ? kd.name + ' finished its wooden palisade' : kd.name + ' completed its stone castle', kd.cx, kd.cy, kd.id);
}

function govern(w: World, kd: Kingdom): void {
  ensureGate(w, kd);
  if (kd.stage >= 1 && w.tick % 1200 === 0) giveUpUnreachable(w, kd);
  settleStage(w, kd);
  let pending = 0;
  let pendingWood = 0;
  let pendingStone = 0;
  for (const p of kd.plan) {
    if (p.st < 2) {
      if (p.gen) pending++;
      if (p.st === 0) {
        pendingWood += p.w;
        pendingStone += p.s;
      }
    }
  }
  if (pending < 2) {
    const pressure = kd.pop + 3 - kd.housing;
    const farmTarget = Math.ceil(kd.pop / PEOPLE_PER_FARM) + 1;
    if (pressure > 0) {
      if (!addHouse(w, kd)) addUpgrade(w, kd);
    } else if (kd.farms < farmTarget && (kd.food < kd.pop * 4 || pressure < -2)) {
      addFarm(w, kd);
    } else if (!kd.hasStockpile && kd.houses >= 2 && kd.wood >= 10) {
      if (addStockpile(w, kd)) kd.hasStockpile = true;
    } else if (kd.houses >= 3 && kd.wood >= 30 && pressure > -4) {
      addUpgrade(w, kd);
    }
  }
  const next = stageTrigger(kd.stage, kd.stageDone, kd.pop, kd.houses, kd.wood, kd.stone, w.tick < kd.attackedUntil);
  if (next === 1) {
    kd.stage = 1;
    planPalisade(w, kd);
    pushEvent(w, 'stage', kd.name + ' began building a palisade', kd.cx, kd.cy, kd.id);
  } else if (next === 2) {
    kd.stage = 2;
    planStone(w, kd);
    pushEvent(w, 'stage', kd.name + ' began building a stone keep and walls', kd.cx, kd.cy, kd.id);
  } else if (next === 3) {
    kd.stage = 3;
    planOuterWall(w, kd);
    pushEvent(w, 'stage', kd.name + ' began building an outer wall', kd.cx, kd.cy, kd.id);
  }

  const farmCap = kd.farms * 2;
  const foodTarget = 10 + kd.pop * 6;
  const foodNeed = Math.max(0, Math.min(1.2, 1 - kd.food / foodTarget));
  kd.score[JOB.FARM] = kd.farms > 0 && kd.workers[JOB.FARM] < farmCap ? 0.4 + 3 * foodNeed : 0;
  const woodTarget = 25 + pendingWood;
  const woodNeed = Math.max(0, Math.min(1.2, 1 - kd.wood / woodTarget));
  kd.score[JOB.WOOD] = w.tick < kd.noWoodUntil || kd.workers[JOB.WOOD] >= Math.max(2, kd.pop / 2) ? 0 : 0.3 + 2.2 * woodNeed;
  const stoneWanted = kd.stage >= 1 || pendingStone > 0;
  const stoneTarget = 20 + pendingStone;
  const stoneNeed = Math.max(0, Math.min(1.2, 1 - kd.stone / stoneTarget));
  kd.score[JOB.STONE] = !stoneWanted || w.tick < kd.noStoneUntil || kd.workers[JOB.STONE] >= Math.max(1, kd.pop / 4) ? 0 : 0.3 + 2 * stoneNeed;
  let buildable = 0;
  for (const p of kd.plan) if (p.st === 0 && kd.wood >= p.w && kd.stone >= p.s) buildable++;
  kd.score[JOB.BUILD] = buildable > 0 && kd.workers[JOB.BUILD] < Math.min(6, 1 + kd.pop / 3) ? 3 : 0;
  // the streets are laid last, from what the village can spare
  layStreets(w, kd);
}

function fall(w: World, kd: Kingdom): void {
  kd.alive = false;
  for (let i = 0; i < w.owner.length; i++) {
    if (w.owner[i] === kd.id) {
      w.owner[i] = -1;
      touch(w, i);
    }
  }
  pushEvent(w, 'fall', 'The kingdom of ' + kd.name + ' has fallen', kd.cx, kd.cy, kd.id);
}

// Wall pieces that an older version left standing on land of a neighbour (they are mostly surrounded by that neighbour's land) are taken down.
export function healBorders(w: World): void {
  const n = w.size;
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    for (const idx of kd.ring) {
      const b = w.bld[idx];
      if ((b !== B.PALISADE && b !== B.WALL) || w.owner[idx] !== kd.id) continue;
      const x = idx % n;
      const y = (idx - x) / n;
      const count: Record<number, number> = {};
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n) continue;
          const o = w.owner[(y + dy) * n + (x + dx)];
          if (o >= 0 && o !== kd.id) count[o] = (count[o] || 0) + 1;
        }
      }
      let foe = -1;
      let best = 0;
      for (const k of Object.keys(count)) {
        if (count[+k] > best) {
          best = count[+k];
          foe = +k;
        }
      }
      if (foe < 0 || best < 5) continue;
      w.bld[idx] = B.NONE;
      w.bvar[idx] = 0;
      w.owner[idx] = foe;
      touch(w, idx);
      for (const p of kd.plan) if (p.x === x && p.y === y && p.st === 2 && (p.t === B.PALISADE || p.t === B.WALL)) p.st = 3;
    }
  }
}

// Plans on land that now belongs to another kingdom are dropped, so a kingdom never builds on its neighbour's ground.
function dropForeignPlans(w: World): void {
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    for (const it of kd.plan) {
      if (it.st > 1) continue;
      const o = w.owner[it.y * w.size + it.x];
      if (o < 0 || o === kd.id) continue;
      if (it.st === 1) {
        kd.wood += it.w;
        kd.stone += it.s;
      }
      it.st = 3;
    }
  }
}

export function updateKingdoms(w: World): void {
  const u = w.units;
  if (w.tick % 600 === 0) healBorders(w);
  dropForeignPlans(w);
  const pops: number[] = new Array(w.kingdoms.length).fill(0);
  const men: number[] = new Array(w.kingdoms.length).fill(0);
  let totalPersons = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] < 4) {
      totalPersons++;
      const k = u.kingdom[i];
      if (k >= 0) {
        pops[k]++;
        if (u.sex[i] === 0 && u.age[i] >= ADULT_AGE) men[k]++;
      }
    }
  }
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    kd.pop = pops[kd.id];
    if (kd.pop === 0) {
      fall(w, kd);
      continue;
    }
    kd.econTicks++;
    let houses = 0;
    let farms = 0;
    let cap = 0;
    for (const p of kd.plan) {
      if (p.st !== 2) continue;
      const idx = p.y * w.size + p.x;
      const b = w.bld[idx];
      if (p.t === B.HOUSE && p.v !== UPGRADE && (p.v & 3) === 0 && b === B.HOUSE) {
        houses++;
        cap += TIER_CAP[Math.min(4, w.bvar[idx] >> 2)];
      }
      if (p.t === B.FARM && b === B.FARM) farms++;
    }
    kd.houses = houses;
    kd.farms = farms;
    kd.housing = houses === 0 ? CAMP_CAPACITY : cap;
    const starving = kd.food < 1;
    kd.popularity = Math.min(100, calcPopularity({ foodPerPop: kd.food / kd.pop, housed: kd.pop <= kd.housing, racialBonus: POP_BONUS[kd.race], starving }) + (popularityBonus[kd.id] || 0));
    if (starving && kd.pop > 3 && w.tick - kd.lastWarn > 600) {
      kd.lastWarn = w.tick;
      pushEvent(w, 'starve', kd.name + ' is starving', kd.cx, kd.cy, kd.id);
    }
    govern(w, kd);
    if (kd.econTicks % 5 === 0) {
      const want = Math.min(16, 7 + kd.stage * 3 + Math.floor(kd.houses / 4));
      if (want > kd.claimR) kd.claimR = want;
      claimArea(w, kd, kd.cx, kd.cy, kd.claimR);
    }
  }

  // births: an adult woman and at least one adult man in the same kingdom, room in the houses, food and good spirits.
  // At the limit of the village nobody is born, and a woman who is already with child waits, until someone dies and makes room.
  // The traits and genes of the woman make the chance of a child greater or smaller (see modsOf in traits.ts).
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] > KIND.DWARF || u.sex[i] !== 1) continue;
    const k = u.kingdom[i];
    if (k < 0) continue;
    const kd = w.kingdoms[k];
    if (!kd.alive) continue;
    if (u.age[i] < ADULT_AGE || u.age[i] > u.maxAge[i] * 0.6) continue;
    if (u.tx[i] > 0) {
      u.tx[i] -= 1;
      if (u.tx[i] <= 0) {
        if (kd.pop < roomOf(kd) && totalPersons < 1500) {
          spawnUnit(w, kd.race, u.x[i], u.y[i], kd.id, 0);
          kd.pop++;
          totalPersons++;
          if (w.rng.chance(0.05) && kd.pop < roomOf(kd)) {
            spawnUnit(w, kd.race, u.x[i], u.y[i], kd.id, 0);
            kd.pop++;
            totalPersons++;
          }
          u.tx[i] = 0;
          u.ty[i] = w.rng.range(BIRTH_COOLDOWN_SEC[0], BIRTH_COOLDOWN_SEC[1]);
        } else {
          u.tx[i] = 0.5;
        }
      }
      continue;
    }
    if (u.ty[i] > 0) {
      u.ty[i] -= 1;
      continue;
    }
    if (men[k] > 0 && kd.pop < roomOf(kd) && kd.food >= kd.pop * 1.2 && kd.popularity >= 35 && w.rng.chance(CONCEIVE_CHANCE * (kd.popularity >= 70 ? 1.3 : 1) * modsOf(w, i).fertility)) {
      u.tx[i] = w.rng.range(PREGNANCY_SEC[0], PREGNANCY_SEC[1]);
    }
  }
}
