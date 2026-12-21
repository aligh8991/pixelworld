import { B, T, R, JOB, ADULT_AGE } from '../shared/constants';
import { BX } from '../shared/buildings';
import { TRAIT } from '../shared/traits';
import { houseFits, insideRing, planMap } from './castle';
import { onLot } from './layout';
import { popularityBonus } from './bonus';
import { lawsOf } from './laws';
import { courtEffects } from './court';
import { cultureEffects, chanceOf, personName } from './culture';
import { knowledgeEffects } from './knowledge';
import { rulerOf } from './ruler';
import { modsOf, hasTrait } from './traits';
import { record } from './chronicle';
import type { World, Kingdom } from './world';

// Economy buildings are 2x2 lots with a clear ring, like houses. Ids 9 to 19 (windmill to tavern).
const FIRST = BX.WINDMILL;
const LAST = BX.ARCHERTOWER;

// people each building needs before it works at full strength
const NEED: Record<number, number> = {
  [BX.WELL]: 1,
  [BX.GRANARY]: 1,
  [BX.SAWMILL]: 2,
  [BX.WINDMILL]: 2,
  [BX.QUARRY]: 2,
  [BX.MINE]: 3,
  [BX.TAVERN]: 2,
  [BX.MARKET]: 2,
  [BX.SMITHY]: 2,
  [BX.BREWERY]: 2,
  [BX.TEMPLE]: 1,
};

// wood and stone to build each one
const COST: Record<number, number[]> = {
  [BX.WELL]: [10, 4],
  [BX.GRANARY]: [24, 0],
  [BX.SAWMILL]: [20, 0],
  [BX.WINDMILL]: [28, 4],
  [BX.QUARRY]: [20, 0],
  [BX.TAVERN]: [30, 6],
  [BX.MINE]: [24, 8],
  [BX.MARKET]: [30, 10],
  [BX.SMITHY]: [20, 12],
  [BX.BREWERY]: [24, 6],
  [BX.TEMPLE]: [20, 24],
  [BX.BARRACKS]: [30, 12],
  [BX.WATCHTOWER]: [20, 10],
  [BX.ARCHERTOWER]: [24, 24],
};

// food above this rots by 1% of the excess every second; each granary adds room
const FOOD_ROOM = 150;
const GRANARY_ROOM = 250;

// Each farmer has to feed more mouths than before: a village has one field for every ten people (see kingdom.ts).
// On top of what a harvest gives (3 food for a field, 5 for fertile ground, in units.ts) every farmer at work brings in this much food a second.
export const FARM_FOOD_PER_SECOND = 0.55;

// Ore in the treasury. A market sells gold above a reserve of 5 pieces, one piece a second at most, and each piece buys food, wood and stone.
// Gold and gems in the treasury make people prouder of their kingdom, up to 6 points of popularity. A smithy without iron makes tools from copper, a bit less well.
export const GOLD_RESERVE = 5;
export const GOLD_SALE = { food: 8, wood: 6, stone: 4 };
export const TREASURE_CAP = 6;

// What the traits of the people add to a village (see traits.ts), worked out every second for the grown-ups of each village:
// the happiness points of the people count as an average (0.7 points of popularity for each point), up to 8 either way, and a pious person in a village with a temple counts 4 points more;
// the aura of kind and cruel people counts for the whole village (0.15 points for each point), up to 4 either way;
// a ruler's rule stat shapes the court (8 points of popularity for a full 1.0 above or below the plain value), when the rulers law is on;
// and luck: every second a person with luck points has a small chance (this much for each point) to find a nugget of gold, or, with bad luck, to spill a sack of grain.
const HAPPY_WEIGHT = 0.7;
const HAPPY_LIMIT = 8;
const HOLY_HAPPY = 4;
const AURA_WEIGHT = 0.15;
const AURA_LIMIT = 4;
const RULE_WEIGHT = 8;
const LUCK_CHANCE = 0.0004;
const GRAIN_SPILLED = 8;

// in the order a kingdom wants them
const ORDER = [BX.WELL, BX.SAWMILL, BX.GRANARY, BX.WINDMILL, BX.QUARRY, BX.TAVERN, BX.MINE, BX.MARKET, BX.SMITHY, BX.BREWERY, BX.TEMPLE];
// the army buildings are built after the shops and need no staff
const PLAN_ORDER = ORDER.concat([BX.BARRACKS, BX.WATCHTOWER, BX.ARCHERTOWER]);

function wanted(id: number, kd: Kingdom, n: number[], harbor: boolean): boolean {
  const have = n[id];
  switch (id) {
    case BX.WELL:
      return have < (kd.pop >= 80 ? 2 : 1) && kd.pop >= 20;
    case BX.SAWMILL:
      return have < (kd.pop >= 120 ? 2 : 1) && kd.pop >= 16 && kd.houses >= 2;
    case BX.GRANARY:
      return have < Math.min(4, 1 + Math.floor(kd.pop / 80)) && kd.pop >= 36 && kd.food > FOOD_ROOM * 0.6 + GRANARY_ROOM * have;
    case BX.WINDMILL:
      return have < (kd.farms >= 16 && kd.pop >= 150 ? 2 : 1) && kd.farms >= 6 && kd.pop >= 30;
    case BX.QUARRY:
      return have < 1 && kd.stageDone >= 1 && kd.pop >= 25;
    case BX.TAVERN:
      return have < 1 && kd.pop >= 40;
    case BX.MINE:
      return have < 1 && kd.stageDone >= 1 && kd.pop >= 35;
    case BX.MARKET:
      return have < 1 && (kd.pop >= 60 || harbor);
    case BX.SMITHY:
      return have < 1 && kd.stageDone >= 1 && kd.pop >= 50 && (n[BX.MINE] > 0 || kd.iron >= 5);
    case BX.BREWERY:
      return have < 1 && n[BX.TAVERN] > 0 && kd.farms >= 10 && kd.pop >= 70;
    case BX.TEMPLE:
      return have < 1 && kd.stageDone >= 2 && kd.pop >= 80;
    case BX.BARRACKS:
      return have < 1 && kd.stageDone >= 1 && kd.pop >= 40 && (n[BX.MINE] > 0 || kd.iron >= 3);
    case BX.WATCHTOWER:
      return have < 2 && n[BX.BARRACKS] > 0 && kd.pop >= 60;
    case BX.ARCHERTOWER:
      return have < 2 && n[BX.BARRACKS] > 0 && kd.stageDone >= 2 && kd.pop >= 100;
    default:
      return false;
  }
}

function countAround(w: World, cx: number, cy: number, r: number, id: number): number {
  const n = w.size;
  let c = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(n - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(n - 1, cx + r); x++) {
      const i = y * n + x;
      if (id === BX.SAWMILL) {
        if (w.res[i] === R.TREE) c++;
      } else if (id === BX.QUARRY) {
        if (w.res[i] === R.ROCK || w.type[i] === T.HILLS || w.type[i] === T.MOUNTAIN) c++;
      } else if (id === BX.MINE) {
        // iron and the other ores count three times as much as bare mountain
        if (w.res[i] === R.IRON || w.res[i] === R.COPPER || w.res[i] === R.GOLD || w.res[i] === R.GEMS) c += 3;
        else if (w.type[i] === T.MOUNTAIN) c++;
      }
    }
  }
  return c;
}

// the middle of the kingdom's finished fields, or its center when it has none
function farmCenter(kd: Kingdom): number[] {
  let sx = 0;
  let sy = 0;
  let c = 0;
  for (const p of kd.plan) {
    if (p.t === B.FARM && p.st === 2) {
      sx += p.x;
      sy += p.y;
      c++;
    }
  }
  return c > 0 ? [sx / c, sy / c] : [kd.cx, kd.cy];
}

// the best free lot for this building, or -1; with lattice on, only the lots of the village lattice are used (see layout.ts)
function pickLotOn(w: World, kd: Kingdom, id: number, pm: Record<number, number>, lattice: boolean): number {
  const n = w.size;
  const radii = kd.radii;
  let maxR = 8;
  if (radii) for (const r of radii) maxR = Math.max(maxR, r);
  const resource = id === BX.SAWMILL || id === BX.QUARRY || id === BX.MINE;
  const R2 = resource ? 24 : radii ? Math.ceil(maxR) + 8 : 10;
  const tower = id === BX.WATCHTOWER || id === BX.ARCHERTOWER;
  const gate = kd.gate >= 0 ? [kd.gate % n, Math.floor(kd.gate / n)] : [kd.cx, kd.cy];
  const anchor = id === BX.WINDMILL || id === BX.GRANARY ? farmCenter(kd) : tower ? gate : [kd.cx, kd.cy];
  let best = -1;
  let bestScore = 1e9;
  for (let dy = -R2; dy <= R2; dy++) {
    for (let dx = -R2; dx <= R2; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      if (Math.hypot(dx + 0.5, dy + 0.5) < 3 || (lattice && !onLot(kd, x, y)) || !houseFits(w, kd, x, y, pm)) continue;
      let score = Math.hypot(x - anchor[0], y - anchor[1]) * 0.5 + w.rng.next() * 2;
      if (resource) {
        const found = countAround(w, x + 1, y + 1, id === BX.MINE ? 7 : 6, id);
        if (found < 6) continue;
        score = Math.hypot(dx, dy) * 0.3 - Math.min(found, 60) * 0.3 + w.rng.next();
      }
      if (radii) {
        const inside = insideRing(radii, kd.cx, kd.cy, x, y, 1.5) && insideRing(radii, kd.cx, kd.cy, x + 1, y + 1, 1.5);
        if (!inside && !resource) score += 40;
      }
      if (score < bestScore) {
        bestScore = score;
        best = y * n + x;
      }
    }
  }
  return best;
}

// a lot on the lattice if there is one, otherwise any free lot, so that rough ground never stops a building
function pickLot(w: World, kd: Kingdom, id: number, pm: Record<number, number>): number {
  const tidy = pickLotOn(w, kd, id, pm, true);
  return tidy >= 0 ? tidy : pickLotOn(w, kd, id, pm, false);
}

export function builtCounts(w: World, kd: Kingdom): number[] {
  const out = new Array(25).fill(0);
  for (const p of kd.plan) {
    if (p.st === 2 && p.t >= FIRST && p.t <= LAST && (p.v & 3) === 0 && w.bld[p.y * w.size + p.x] === p.t) out[p.t]++;
  }
  return out;
}

function planEconomy(w: World, kd: Kingdom, built: number[], harbor: boolean): void {
  for (const p of kd.plan) if (p.st < 2 && p.t >= FIRST && p.t <= LAST) return;
  const pm = planMap(w, kd);
  for (const id of PLAN_ORDER) {
    if (!wanted(id, kd, built, harbor)) continue;
    const cost = COST[id];
    if (kd.wood < cost[0] || kd.stone < cost[1]) continue;
    const spot = pickLot(w, kd, id, pm);
    if (spot < 0) continue;
    const x = spot % w.size;
    const y = (spot - x) / w.size;
    const wood = Math.ceil(cost[0] / 4);
    const stone = Math.ceil(cost[1] / 4);
    for (let p = 0; p < 4; p++) kd.plan.push({ t: id, v: p, x: x + (p & 1), y: y + (p >> 1), w: wood, s: stone, work: 3, st: 0, stage: 0, gen: p === 0 });
    return;
  }
}

// effect of n buildings of one kind: the first counts fully, the second half
function copies(n: number): number {
  return n >= 2 ? 1.5 : n;
}

// a person with luck points finds a nugget of gold for the treasury, or spills a sack of grain (the chronicle says so)
function luckHappens(w: World, i: number, luck: number): void {
  const kd = w.kingdoms[w.units.kingdom[i]];
  const name = personName(w, i);
  if (luck > 0) {
    kd.gold = (kd.gold || 0) + 1;
    record(w, 'life', name + ' found a nugget of gold', kd.id, w.units.pid[i], 0, false);
  } else {
    kd.food = Math.max(0, kd.food - GRAIN_SPILLED);
    record(w, 'life', name + ' spilled a sack of grain', kd.id, w.units.pid[i], 0, false);
  }
}

export function updateIndustry(w: World): void {
  popularityBonus.length = 0;
  const u = w.units;
  // what each village has built, worked out once for the people (the pious are happier where there is a temple) and for the village itself
  const builtBy: number[][] = w.kingdoms.map((kd) => (kd.alive ? builtCounts(w, kd) : []));
  const adults: number[] = new Array(w.kingdoms.length).fill(0);
  const happy: number[] = new Array(w.kingdoms.length).fill(0);
  const aura: number[] = new Array(w.kingdoms.length).fill(0);
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] < 4 && u.kingdom[i] >= 0 && u.age[i] >= ADULT_AGE) {
      const k = u.kingdom[i];
      adults[k]++;
      // what the traits and genes of this person add to the spirit of the village, and the chance of luck (worked out from a hash, so it never touches the random numbers)
      const m = modsOf(w, i);
      const holy = builtBy[k] && builtBy[k][BX.TEMPLE] > 0 && hasTrait(w, i, TRAIT.PIOUS) ? HOLY_HAPPY : 0;
      happy[k] += m.happy + holy;
      aura[k] += m.aura;
      if (m.luck !== 0 && chanceOf(w, i, 23, LUCK_CHANCE * Math.abs(m.luck))) luckHappens(w, i, m.luck);
    }
  }
  const relief: number[] = new Array(w.kingdoms.length).fill(0);
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    let harbor = false;
    for (const p of kd.plan) if (p.t === B.HARBOR && p.st === 2) harbor = true;
    const built = builtBy[kd.id];
    planEconomy(w, kd, built, harbor);

    // food spoils above what the kingdom can store
    const room = FOOD_ROOM + GRANARY_ROOM * built[BX.GRANARY];
    if (kd.food > room) kd.food -= (kd.food - room) * 0.01;

    // staffing: the people who are not busy with wood, stone, farms or building run the shops
    let pool = Math.max(0, adults[kd.id] - kd.workers[JOB.WOOD] - kd.workers[JOB.STONE] - kd.workers[JOB.FARM] - kd.workers[JOB.BUILD]);
    const eff: number[] = new Array(25).fill(0);
    for (const id of ORDER) {
      if (built[id] === 0) continue;
      const need = NEED[id] * built[id];
      const got = Math.min(need, pool);
      pool -= got;
      eff[id] = got / need;
    }
    // iron makes the best tools; a smithy that has none uses copper instead
    const smith = built[BX.SMITHY] > 0 && eff[BX.SMITHY] > 0;
    const tools = smith && kd.iron >= 1 ? 1.3 : smith && (kd.copper || 0) >= 1 ? 1.15 : 1;
    if (tools === 1.3) kd.iron -= 0.04 * eff[BX.SMITHY];
    else if (tools > 1) kd.copper = (kd.copper || 0) - 0.03 * eff[BX.SMITHY];
    kd.wood += 0.2 * kd.workers[JOB.WOOD] * copies(built[BX.SAWMILL]) * eff[BX.SAWMILL] * tools;
    kd.stone += 0.15 * kd.workers[JOB.STONE] * copies(built[BX.QUARRY]) * eff[BX.QUARRY] * tools;
    kd.iron += 0.1 * copies(built[BX.MINE]) * eff[BX.MINE];
    kd.food += FARM_FOOD_PER_SECOND * kd.workers[JOB.FARM];
    kd.food += 0.15 * kd.workers[JOB.FARM] * copies(built[BX.WINDMILL]) * eff[BX.WINDMILL];
    if (built[BX.MARKET] > 0 && kd.pop >= 40) {
      kd.wood += 0.4 * eff[BX.MARKET];
      kd.stone += 0.2 * eff[BX.MARKET];
      kd.food += 0.3 * eff[BX.MARKET];
    }
    // the market sells the gold above the reserve
    const gold = kd.gold || 0;
    if (built[BX.MARKET] > 0 && eff[BX.MARKET] > 0 && gold > GOLD_RESERVE) {
      const sold = Math.min(gold - GOLD_RESERVE, eff[BX.MARKET]);
      kd.gold = gold - sold;
      kd.food += GOLD_SALE.food * sold;
      kd.wood += GOLD_SALE.wood * sold;
      kd.stone += GOLD_SALE.stone * sold;
    }
    let bonus = 8 * eff[BX.TAVERN] + 8 * eff[BX.TEMPLE] + 2 * Math.min(2, built[BX.WELL]) * eff[BX.WELL];
    if (built[BX.BREWERY] > 0 && built[BX.TAVERN] > 0 && kd.food > 10) {
      bonus += 4 * eff[BX.BREWERY];
      kd.food -= 0.1 * eff[BX.BREWERY];
    }
    // gold and gems in the treasury
    bonus += Math.min(TREASURE_CAP, (kd.gold || 0) * 0.25 + (kd.gems || 0) * 1.5);
    // the spirit of the people: the happiness of their traits, as an average, and the aura of the kind and the cruel
    const folk = Math.max(1, adults[kd.id]);
    bonus += Math.max(-HAPPY_LIMIT, Math.min(HAPPY_LIMIT, (happy[kd.id] / folk) * HAPPY_WEIGHT));
    bonus += Math.max(-AURA_LIMIT, Math.min(AURA_LIMIT, aura[kd.id] * AURA_WEIGHT));
    // taxes and the ruler's mark, when the rulers law is on; a wise ruler rules better and a dull one worse (the rule stat of the ruler)
    if (lawsOf(w).rulers) {
      bonus += courtEffects(w, kd);
      const ruler = rulerOf(w, kd.id);
      if (ruler) bonus += (modsOf(w, ruler.unit).rule - 1) * RULE_WEIGHT;
    }
    // the kingdom's culture and what it knows, when the culture law is on
    if (lawsOf(w).culture) {
      bonus += cultureEffects(w, kd);
      bonus += knowledgeEffects(w, kd, eff);
    }
    popularityBonus[kd.id] = Math.min(25, bonus);
    relief[kd.id] = 0.075 * Math.min(2, built[BX.WELL]) * eff[BX.WELL];
  }
  // wells: villagers get hungry a little more slowly
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] < 4 && u.kingdom[i] >= 0 && relief[u.kingdom[i]] > 0) u.hunger[i] = Math.max(0, u.hunger[i] - relief[u.kingdom[i]]);
  }
}
