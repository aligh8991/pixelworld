import { B, T, R, JOB, KIND, KINGDOM_COLORS, HOUSE_CAP, POP_BONUS, KIND_PLURAL, SOLID } from '../shared/constants';
import { calcPopularity, birthInterval } from './economy';
import { canBuildAt, insideRing, planHas, planPalisade, planStone, stageTrigger } from './castle';
import { kingdomName } from './names';
import { claimArea, spawnUnit, killUnit } from './units';
import { queryNear, touch, pushEvent, tileOf } from './world';
import type { World, Kingdom, PlanItem } from './world';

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
    housing: 4,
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
        if (k.alive && Math.hypot(k.cx - x, k.cy - y) < 18) far = false;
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

export function foundKingdom(w: World, race: number, site: number, members: number[]): Kingdom {
  const n = w.size;
  const cx = site % n;
  const cy = (site - cx) / n;
  const kd = createKingdom(w, race, cx, cy);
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
  pushEvent(w, 'found', 'The ' + KIND_PLURAL[race] + ' founded the kingdom of ' + kd.name, cx, cy, kd.id);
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

function pickSpot(w: World, kd: Kingdom, t: number): number {
  const n = w.size;
  const maxR = kd.radii ? 14 : 8;
  let best = -1;
  let bestScore = 1e9;
  for (let dy = -maxR; dy <= maxR; dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      const d = Math.hypot(dx, dy);
      if (d < 2 || d > maxR) continue;
      if (!canBuildAt(w, x, y, t, 0) || planHas(kd, x, y)) continue;
      if (kd.radii && !insideRing(kd.radii, kd.cx, kd.cy, x, y, 1.5) && t === B.HOUSE) continue;
      if (kd.radii && t === B.FARM && d > 11) continue;
      const idx = y * n + x;
      let score = d + w.rng.next() * 2;
      if (t === B.HOUSE) {
        if (dx % 2 !== 0 || dy % 2 !== 0) continue;
      } else if (t === B.FARM) {
        score = d * 0.5 + w.rng.next();
        if (w.res[idx] === R.FERTILE) score -= 2;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nb = w.bld[(y + oy) * n + (x + ox)];
            if (nb === B.FARM) score -= 1.2;
            if (nb === B.HOUSE) score -= 0.3;
          }
        }
        if (d < 3) score += 3;
      }
      if (score < bestScore) {
        bestScore = score;
        best = idx;
      }
    }
  }
  return best;
}

function addGeneral(w: World, kd: Kingdom, t: number, wood: number, work: number): boolean {
  const spot = pickSpot(w, kd, t);
  if (spot < 0) return false;
  const x = spot % w.size;
  const y = (spot - x) / w.size;
  const it: PlanItem = { t, v: 0, x, y, w: wood, s: 0, work, st: 0, stage: 0, gen: true };
  kd.plan.push(it);
  return true;
}

function govern(w: World, kd: Kingdom): void {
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
    const options: number[][] = [];
    const houseNeed = (kd.pop + 3 - kd.housing) / 4;
    if (houseNeed > 0) options.push([2 + houseNeed, B.HOUSE]);
    const farmTarget = Math.ceil(kd.pop / 5) + 1;
    if (kd.farms < farmTarget) options.push([1.5 + (farmTarget - kd.farms) * 0.3 + (kd.food < kd.pop * 4 ? 1 : 0), B.FARM]);
    if (!kd.hasStockpile && kd.houses >= 2 && kd.wood >= 10) options.push([0.6, B.STOCKPILE]);
    options.sort((a, b) => b[0] - a[0]);
    if (options.length > 0) {
      const t = options[0][1];
      if (t === B.HOUSE) addGeneral(w, kd, B.HOUSE, 6, 5);
      else if (t === B.FARM) addGeneral(w, kd, B.FARM, 1, 3);
      else if (addGeneral(w, kd, B.STOCKPILE, 5, 3)) kd.hasStockpile = true;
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

export function updateKingdoms(w: World): void {
  const u = w.units;
  const pops = new Array(w.kingdoms.length).fill(0);
  let totalPersons = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] < 4) {
      totalPersons++;
      if (u.kingdom[i] >= 0) pops[u.kingdom[i]]++;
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
    for (const p of kd.plan) {
      if (p.st !== 2) continue;
      const b = w.bld[p.y * w.size + p.x];
      if (p.t === B.HOUSE && b === B.HOUSE) houses++;
      if (p.t === B.FARM && b === B.FARM) farms++;
    }
    kd.houses = houses;
    kd.farms = farms;
    kd.housing = 4 + houses * HOUSE_CAP[kd.race];
    const starving = kd.food < 1;
    kd.popularity = calcPopularity({ foodPerPop: kd.food / kd.pop, housed: kd.pop <= kd.housing, racialBonus: POP_BONUS[kd.race], starving });
    if (starving && kd.pop > 3 && w.tick - kd.lastWarn > 600) {
      kd.lastWarn = w.tick;
      pushEvent(w, 'starve', kd.name + ' is starving', kd.cx, kd.cy, kd.id);
    }
    kd.birthTimer -= 1;
    if (kd.birthTimer <= 0 && totalPersons < 1500 && kd.pop < kd.housing && kd.food >= kd.pop * 1.5 && kd.popularity >= 35) {
      const a = w.rng.next() * Math.PI * 2;
      spawnUnit(w, kd.race, kd.cx + 0.5 + Math.cos(a) * 1.5, kd.cy + 0.5 + Math.sin(a) * 1.5, kd.id, 0);
      kd.birthTimer = birthInterval(kd.pop, kd.popularity);
    }
    govern(w, kd);
    if (kd.econTicks % 5 === 0) {
      const want = Math.min(16, 7 + kd.stage * 3 + Math.floor(kd.houses / 4));
      if (want > kd.claimR) kd.claimR = want;
      claimArea(w, kd, kd.cx, kd.cy, kd.claimR);
    }
  }
}

export function killAllIn(w: World, x: number, y: number, r: number): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0) continue;
    if (Math.hypot(u.x[i] - x, u.y[i] - y) <= r) killUnit(w, i, 'smitten');
  }
}

export function isSolidAt(w: World, idx: number): boolean {
  return SOLID[w.bld[idx]] === 1;
}
