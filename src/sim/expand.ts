import { ADULT_AGE, KIND, KINGDOM_COLORS, T, R, ST } from '../shared/constants';
import { TRAIT } from '../shared/traits';
import { foundKingdom, findSettleSite } from './kingdom';
import { enemiesOf, isSoldier, occupationBonus } from './war';
import { findPath } from './pathfind';
import { kingdomOf, kingdomVillages, capitalOf } from './kingdoms';
import { layLinkRoads } from './linkroads';
import { isRanked } from './duties';
import { rulerOf } from './ruler';
import type { Trait } from './ruler';
import { releaseJob } from './units';
import { hasTrait } from './traits';
import { chanceOf, personName } from './culture';
import { record } from './chronicle';
import { pushEvent } from './world';
import { lawOn } from './laws';
import type { World, Village } from './world';

// How a kingdom grows from one village to several, and how it holds together. This follows how WorldBox does it:
// - Settlers: a village that has grown to more than 45 people sends settlers to found a new village on land of the same island that they can walk to. The kingdom needs a ruler (WorldBox: an adult king),
//   none of its villages may be at war, and none of its villages may have 30 people or fewer (the villages it already has must be grown up before it founds another).
//   The place is chosen by the land, not by a pattern: the settlers look at a dozen places at different distances and in different directions, and the best land wins (see pickSite).
//   A ruler or a mayor never goes as a settler (see duties.ts). Of the rest, wanderers go first, then the ambitious (who dream of founding a village), then everyone else, and the content last (see settlerRank).
// - The village limit: a kingdom has as many villages as its founding species allows (humans 5, orcs 4, elves 3, dwarves 3), and one more for having a ruler, and more for a wise,
//   industrious or kind ruler (WorldBox: +1 for the king and +1 for every six points of stewardship). It founds no village past the limit.
// - Loyalty: a village that is not the capital loses loyalty when the kingdom is over its village limit and when it lies far from the capital, and gains it by being content;
//   its loyal people hold it to the kingdom and its ambitious people pull it away (see spirit). A village whose loyalty stays below zero breaks away and becomes a kingdom of its own. The capital never leaves.
//   A village that was conquered lately is held down for a while and gets loyalty for it (see occupationBonus in war.ts), so it does not break away from its conquerors at once.
// - Roads: a daughter village is joined to the village that founded it by a road from gate to gate that winds over the land (see linkroads.ts).
// - Wanderers: a grown wanderer may leave the village and the kingdom for good, and live as a free person (see leaveWanderers).
// Three laws switch these off: expansion (no settlers), breakaway (no village leaves its kingdom) and wanderers (nobody leaves home).
const EXPAND_POP = 45;
// the villages that a kingdom has already must have more people than this before it founds another
const MIN_FELLOW_POP = 30;
// the settlers: this many men and this many women, so the new village can have children
const SETTLERS_EACH = 4;
// a new village is founded between these distances from its parent, so the lands of the two do not meet
const DAUGHTER_MIN = 34;
const DAUGHTER_MAX = 58;
// after founding a village, a village waits seven and a half minutes; after failing to find a place, one minute
const EXPAND_COOLDOWN = 4500;
const RETRY_COOLDOWN = 600;
// how many villages the founding species allows
const SPECIES_VILLAGES: Record<number, number> = { [KIND.HUMAN]: 5, [KIND.ORC]: 4, [KIND.ELF]: 3, [KIND.DWARF]: 3 };
// stewardship of a ruler by trait, in villages: 6 points of stewardship are one village
const STEWARDSHIP: Record<Trait, number> = { wise: 2, kind: 1, industrious: 1, greedy: 0 };
// loyalty: the number of checks in a row below zero before a village breaks away, and how far from the capital a village can lie before it minds
const UNREST_CHECKS = 3;
const NEAR_CAPITAL = 60;
// how many points of loyalty a village gains if all its grown-ups are loyal, or loses if all of them are ambitious
const SPIRIT_WEIGHT = 20;
// the chance, at every check (every ten seconds), that a grown wanderer leaves for good, and the size a village must have for anyone to leave it
export const WANDERER_LEAVES = 0.004;
const MIN_HOME_POP = 20;

// how many villages a kingdom (given by its number) may have
export function villageLimit(w: World, kingdom: number): number {
  const first = w.kingdoms[kingdom];
  const base = first ? SPECIES_VILLAGES[first.race] || 3 : 3;
  const ruler = rulerOf(w, kingdom);
  return base + (ruler ? 1 + STEWARDSHIP[ruler.trait] : 0);
}

// the loyal and the ambitious among the grown-ups of a village: the share of loyal ones less the share of ambitious ones, times the weight
function spirit(w: World, village: Village): number {
  const u = w.units;
  let adults = 0;
  let loyal = 0;
  let bold = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] >= 4 || u.kingdom[i] !== village.id || u.age[i] < ADULT_AGE) continue;
    adults++;
    if (hasTrait(w, i, TRAIT.LOYAL)) loyal++;
    if (hasTrait(w, i, TRAIT.AMBITIOUS)) bold++;
  }
  return adults === 0 ? 0 : (SPIRIT_WEIGHT * (loyal - bold)) / adults;
}

// how loyal a village is to its kingdom: from about 100 (content, near the capital) down below zero
export function loyaltyOf(w: World, village: Village): number {
  const kid = kingdomOf(w, village.id);
  const cap = w.kingdoms[capitalOf(w, kid)];
  const over = Math.max(0, kingdomVillages(w, village.id).length - villageLimit(w, kid));
  const far = cap ? Math.max(0, Math.hypot(village.cx - cap.cx, village.cy - cap.cy) - NEAR_CAPITAL) : 0;
  return 50 + (village.popularity - 50) * 0.4 - over * 25 - far * 0.7 + spirit(w, village) + occupationBonus(w, village.id);
}

// How good the land round a place is for a village, in the eyes of settlers: land to stand on and fields to sow (fertile ground most), a few trees, water close by (a coast or a river:
// fresh water and fish are worth a lot), no mountains or lava, and a distance from the parent that is not too far from forty-four tiles.
function siteQuality(w: World, site: number, kd: Village): number {
  const n = w.size;
  const sx = site % n;
  const sy = (site - sx) / n;
  let q = 0;
  let water = false;
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const x = sx + dx;
      const y = sy + dy;
      if (x < 0 || y < 0 || x >= n || y >= n) {
        q -= 0.3;
        continue;
      }
      const i = y * n + x;
      const t = w.type[i];
      if (t <= T.OCEAN) {
        water = true;
        continue;
      }
      if (t === T.LAVA || t === T.MOUNTAIN) {
        q -= 0.4;
        continue;
      }
      q += 0.25;
      if (w.res[i] === R.FERTILE) q += 0.5;
      else if (w.res[i] === R.TREE) q += 0.1;
    }
  }
  if (water) q += 4;
  return q - Math.abs(Math.hypot(sx - kd.cx, sy - kd.cy) - 44) * 0.15;
}

// The place for a new village: a dozen tries in any direction at any distance from the parent (a place must be at least 34 tiles from every village, see findSettleSite),
// the best land first (with a little luck in it), and the first that the settlers can walk to. -1 if there is none.
function pickSite(w: World, kd: Village): number {
  const n = w.size;
  const cands: number[][] = [];
  const seen = new Set<number>();
  for (let k = 0; k < 14; k++) {
    const a = w.rng.next() * Math.PI * 2;
    const d = DAUGHTER_MIN + w.rng.next() * (DAUGHTER_MAX - DAUGHTER_MIN);
    const site = findSettleSite(w, kd.cx + Math.cos(a) * d, kd.cy + Math.sin(a) * d, kd.race);
    if (site < 0 || seen.has(site)) continue;
    seen.add(site);
    cands.push([siteQuality(w, site, kd) + w.rng.next() * 3, site]);
  }
  cands.sort((p, q) => q[0] - p[0]);
  for (let k = 0; k < cands.length && k < 4; k++) {
    const site = cands[k][1];
    const sx = site % n;
    if (findPath(w, kd.cx, kd.cy + 1, sx, (site - sx) / n, false, 8000)) return site;
  }
  return -1;
}

// who goes as a settler first: a wanderer (2), then an ambitious person (1), then anyone (0), and a content person last (-2); of equal rank the order of the list of people, as before
function settlerRank(w: World, i: number): number {
  if (hasTrait(w, i, TRAIT.WANDERER)) return 2;
  if (hasTrait(w, i, TRAIT.AMBITIOUS)) return 1;
  if (hasTrait(w, i, TRAIT.CONTENT)) return -2;
  return 0;
}

// founds a village of the same kingdom for settlers from kd; true if one was founded
function settle(w: World, kd: Village): boolean {
  const n = w.size;
  const u = w.units;
  const men: number[] = [];
  const women: number[] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] !== kd.race || u.kingdom[i] !== kd.id || u.age[i] < ADULT_AGE || u.age[i] > u.maxAge[i] * 0.6 || isSoldier(i) || isRanked(w, i)) continue;
    (u.sex[i] === 0 ? men : women).push(i);
  }
  if (men.length < SETTLERS_EACH || women.length < SETTLERS_EACH) return false;
  const site = pickSite(w, kd);
  if (site < 0) return false;
  const sx = site % n;
  const sy = (site - sx) / n;
  men.sort((a, b) => settlerRank(w, b) - settlerRank(w, a));
  women.sort((a, b) => settlerRank(w, b) - settlerRank(w, a));
  const settlers = men.slice(0, SETTLERS_EACH).concat(women.slice(0, SETTLERS_EACH));
  for (const i of settlers) {
    releaseJob(w, i);
    u.x[i] = sx + 0.5 + w.rng.range(-1.5, 1.5);
    u.y[i] = sy + 0.5 + w.rng.range(-1.5, 1.5);
    u.path[i] = null;
    u.timer[i] = 0;
  }
  const daughter = foundKingdom(w, kd.race, site, settlers, kd);
  // the settlers take a quarter of the stores with them
  for (const r of ['food', 'wood', 'stone'] as const) {
    const gift = Math.floor(kd[r] * 0.25);
    kd[r] -= gift;
    daughter[r] += gift;
  }
  return true;
}

function expandVillages(w: World): void {
  if (!lawOn(w, 'expansion')) return;
  for (const kd of w.kingdoms) {
    if (!kd.alive || kd.pop <= EXPAND_POP || w.tick < (kd.expandAt || 0)) continue;
    const kid = kingdomOf(w, kd.id);
    if (!rulerOf(w, kid)) continue;
    const villages = kingdomVillages(w, kd.id);
    if (villages.length >= villageLimit(w, kid)) continue;
    if (villages.some((v) => enemiesOf(v.id).length > 0 || v.pop <= MIN_FELLOW_POP)) continue;
    kd.expandAt = w.tick + (settle(w, kd) ? EXPAND_COOLDOWN : RETRY_COOLDOWN);
  }
}

// the first color that no village of any kingdom flies, for a village that breaks away
function freeColor(w: World, current: number): number {
  for (let c = 0; c < KINGDOM_COLORS.length; c++) {
    if (!w.kingdoms.some((v) => v.alive && v.color === c)) return c;
  }
  return current;
}

function breakAway(w: World, village: Village, capital: Village): void {
  delete village.kingdomId;
  delete village.parent;
  village.unrest = 0;
  village.color = freeColor(w, village.color);
  pushEvent(w, 'fall', village.name + ' broke away from the kingdom of ' + capital.name, village.cx, village.cy, village.id);
}

// the loyalty of every village that is not a capital; the unhappiest village that has been unhappy for three checks in a row leaves its kingdom (one village at a time)
function checkLoyalty(w: World): void {
  if (!lawOn(w, 'breakaway')) return;
  const seen = new Set<number>();
  for (const v of w.kingdoms) {
    if (!v.alive) continue;
    const kid = kingdomOf(w, v.id);
    if (seen.has(kid)) continue;
    seen.add(kid);
    const villages = kingdomVillages(w, kid);
    if (villages.length < 2) continue;
    const cap = capitalOf(w, kid);
    let worst: Village | null = null;
    let worstLoyalty = 0;
    for (const m of villages) {
      if (m.id === cap) {
        m.unrest = 0;
        continue;
      }
      const l = loyaltyOf(w, m);
      if (l >= 0) {
        m.unrest = 0;
        continue;
      }
      m.unrest = (m.unrest || 0) + 1;
      if (m.unrest >= UNREST_CHECKS && l < worstLoyalty) {
        worst = m;
        worstLoyalty = l;
      }
    }
    if (worst) breakAway(w, worst, w.kingdoms[cap]);
  }
}

// A grown wanderer may leave the village for good: at every check each of them has this chance (WANDERER_LEAVES unless another is given). The one who goes leaves the kingdom and lives as a free person,
// and the chronicle says so. A ruler, a mayor and a soldier never go, and neither does anyone from a village of 20 people or fewer. Returns how many left.
export function leaveWanderers(w: World, chance: number = WANDERER_LEAVES): number {
  const u = w.units;
  let gone = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] >= 4 || u.kingdom[i] < 0 || u.age[i] < ADULT_AGE || !hasTrait(w, i, TRAIT.WANDERER)) continue;
    const kd = w.kingdoms[u.kingdom[i]];
    if (!kd || !kd.alive || kd.pop <= MIN_HOME_POP || isSoldier(i) || isRanked(w, i)) continue;
    const ruler = rulerOf(w, kingdomOf(w, kd.id));
    if (ruler && ruler.unit === i) continue;
    if (!chanceOf(w, i, 31, chance)) continue;
    record(w, 'life', personName(w, i) + ' left ' + kd.name + ' for good, to wander the world', kd.id, u.pid[i], 0, false);
    releaseJob(w, i);
    u.kingdom[i] = -1;
    u.state[i] = ST.IDLE;
    u.path[i] = null;
    u.timer[i] = 0;
    gone++;
  }
  return gone;
}

// once a second the roads between villages are laid; every ten seconds villages that are big enough found daughter villages, villages that are unhappy with their kingdom break away, and wanderers may leave
export function updateExpansion(w: World): void {
  layLinkRoads(w);
  const phase = w.tick % 100;
  if (phase === 20) expandVillages(w);
  else if (phase === 40) checkLoyalty(w);
  else if (phase === 60 && lawOn(w, 'wanderers')) leaveWanderers(w);
}
