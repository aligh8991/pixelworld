import { ADULT_AGE, KIND, KINGDOM_COLORS } from '../shared/constants';
import { foundKingdom, findSettleSite } from './kingdom';
import { enemiesOf, isSoldier } from './war';
import { findPath } from './pathfind';
import { gatesOf } from './castle';
import { kingdomOf, kingdomVillages, capitalOf } from './kingdoms';
import { layLinkRoads } from './linkroads';
import { rulerOf } from './ruler';
import type { Trait } from './ruler';
import { releaseJob } from './units';
import { pushEvent } from './world';
import type { World, Village } from './world';

// How a kingdom grows from one village to several, and how it holds together. This follows how WorldBox does it:
// - Settlers: a village with more than 30 people sends settlers to found a new village on land of the same island that they can walk to. The kingdom needs a ruler (WorldBox: an adult king),
//   none of its villages may be at war, and none of its villages may have 30 people or fewer (the villages it already has must be grown up before it founds another).
//   The settlers look first along the avenues of the gates of the village, so the new village lies where the main road already leads, and then in the other directions.
// - The village limit: a kingdom has as many villages as its founding species allows (humans 5, orcs 4, elves 3, dwarves 3), and one more for having a ruler, and more for a wise,
//   industrious or kind ruler (WorldBox: +1 for the king and +1 for every six points of stewardship). It founds no village past the limit.
// - Loyalty: a village that is not the capital loses loyalty when the kingdom is over its village limit and when it lies far from the capital, and gains it by being content.
//   A village whose loyalty stays below zero breaks away and becomes a kingdom of its own. The capital never leaves.
// - Roads: a daughter village is joined to the village that founded it by a road from gate to gate (see linkroads.ts).
const EXPAND_POP = 30;
// the settlers: this many men and this many women, so the new village can have children
const SETTLERS_EACH = 4;
// a new village is founded this far from its parent, so the lands of the two do not meet
const DAUGHTER_DISTANCE = 42;
// after founding a village, a village waits five minutes; after failing to find a place, one minute
const EXPAND_COOLDOWN = 3000;
const RETRY_COOLDOWN = 600;
// how many villages the founding species allows
const SPECIES_VILLAGES: Record<number, number> = { [KIND.HUMAN]: 5, [KIND.ORC]: 4, [KIND.ELF]: 3, [KIND.DWARF]: 3 };
// stewardship of a ruler by trait, in villages: 6 points of stewardship are one village
const STEWARDSHIP: Record<Trait, number> = { wise: 2, kind: 1, industrious: 1, greedy: 0 };
// loyalty: the number of checks in a row below zero before a village breaks away, and how far from the capital a village can lie before it minds
const UNREST_CHECKS = 3;
const NEAR_CAPITAL = 60;

// how many villages a kingdom (given by its number) may have
export function villageLimit(w: World, kingdom: number): number {
  const first = w.kingdoms[kingdom];
  const base = first ? SPECIES_VILLAGES[first.race] || 3 : 3;
  const ruler = rulerOf(w, kingdom);
  return base + (ruler ? 1 + STEWARDSHIP[ruler.trait] : 0);
}

// how loyal a village is to its kingdom: from about 100 (content, near the capital) down below zero
export function loyaltyOf(w: World, village: Village): number {
  const kid = kingdomOf(w, village.id);
  const cap = w.kingdoms[capitalOf(w, kid)];
  const over = Math.max(0, kingdomVillages(w, village.id).length - villageLimit(w, kid));
  const far = cap ? Math.max(0, Math.hypot(village.cx - cap.cx, village.cy - cap.cy) - NEAR_CAPITAL) : 0;
  return 50 + (village.popularity - 50) * 0.4 - over * 25 - far * 0.7;
}

// founds a village of the same kingdom for settlers from kd; true if one was founded
function settle(w: World, kd: Village): boolean {
  const n = w.size;
  const u = w.units;
  const men: number[] = [];
  const women: number[] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] !== kd.race || u.kingdom[i] !== kd.id || u.age[i] < ADULT_AGE || u.age[i] > u.maxAge[i] * 0.6 || isSoldier(i)) continue;
    (u.sex[i] === 0 ? men : women).push(i);
  }
  if (men.length < SETTLERS_EACH || women.length < SETTLERS_EACH) return false;
  // first the directions of the gates of the village (the way its main roads run out), then eight directions round it
  const angles: number[] = [];
  for (const g of gatesOf(kd)) angles.push(Math.atan2(Math.floor(g / n) - kd.cy, (g % n) - kd.cx));
  for (let k = 0; k < 8; k++) angles.push((((k + kd.id) % 8) / 8) * Math.PI * 2);
  for (const a of angles) {
    const site = findSettleSite(w, kd.cx + Math.cos(a) * DAUGHTER_DISTANCE, kd.cy + Math.sin(a) * DAUGHTER_DISTANCE, kd.race);
    if (site < 0) continue;
    const sx = site % n;
    const sy = (site - sx) / n;
    if (!findPath(w, kd.cx, kd.cy + 1, sx, sy, false, 8000)) continue;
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
  return false;
}

function expandVillages(w: World): void {
  for (const kd of w.kingdoms) {
    if (!kd.alive || kd.pop <= EXPAND_POP || w.tick < (kd.expandAt || 0)) continue;
    const kid = kingdomOf(w, kd.id);
    if (!rulerOf(w, kid)) continue;
    const villages = kingdomVillages(w, kd.id);
    if (villages.length >= villageLimit(w, kid)) continue;
    if (villages.some((v) => enemiesOf(v.id).length > 0 || v.pop <= EXPAND_POP)) continue;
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

// once a second the roads between villages are laid; every ten seconds villages that are big enough found daughter villages, and villages that are unhappy with their kingdom break away
export function updateExpansion(w: World): void {
  layLinkRoads(w);
  const phase = w.tick % 100;
  if (phase === 20) expandVillages(w);
  else if (phase === 40) checkLoyalty(w);
}
