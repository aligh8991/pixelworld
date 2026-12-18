import { ADULT_AGE } from '../shared/constants';
import { foundKingdom, findSettleSite } from './kingdom';
import { enemiesOf, isSoldier } from './war';
import { findPath } from './pathfind';
import { realmMembers } from './realm';
import { releaseJob } from './units';
import { openGates } from './castle';
import { pushEvent } from './world';
import type { World, Kingdom } from './world';

// How a kingdom grows past the limit of a village. This follows how WorldBox does it: a kingdom is made of villages, and a village that has grown big enough sends settlers to found a new village,
// on land of the same island that it can walk to, when it is not at war and the villages the kingdom already has are not small and struggling.
// In WorldBox a village sends settlers when it has more than 30 people; a village here holds at most a hundred, so it sends them from 80, when its houses are nearly full.
const EXPAND_POP = 80;
const EXPAND_HOUSES = 8;
// the settlers: this many men and this many women, so the new village can have children
const SETTLERS_EACH = 4;
// a kingdom has at most this many villages and cities; a new village is founded this far from its parent, so the lands of the two do not meet
const REALM_LIMIT = 6;
const DAUGHTER_DISTANCE = 42;
// no new village while any village of the kingdom has fewer people than this (WorldBox waits while a village of the kingdom has 30 or fewer)
const MIN_FELLOW_POP = 30;
// after founding a village, a village waits five minutes; after failing to find a place, one minute
const EXPAND_COOLDOWN = 3000;
const RETRY_COOLDOWN = 600;
// Two villages of one kingdom that are both full and not far from each other join into a city.
const CITY_POP = 90;
const CITY_HOUSES = 9;
const CITY_DISTANCE = 80;

// founds a village of the same kingdom for settlers from kd; true if one was founded
function settle(w: World, kd: Kingdom): boolean {
  const n = w.size;
  const u = w.units;
  const men: number[] = [];
  const women: number[] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] !== kd.race || u.kingdom[i] !== kd.id || u.age[i] < ADULT_AGE || u.age[i] > u.maxAge[i] * 0.6 || isSoldier(i)) continue;
    (u.sex[i] === 0 ? men : women).push(i);
  }
  if (men.length < SETTLERS_EACH || women.length < SETTLERS_EACH) return false;
  for (let k = 0; k < 8; k++) {
    const a = (((k + kd.id) % 8) / 8) * Math.PI * 2;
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
    if (!kd.alive || kd.pop < EXPAND_POP || kd.houses < EXPAND_HOUSES) continue;
    if (w.tick < (kd.expandAt || 0) || enemiesOf(kd.id).length > 0) continue;
    const realm = realmMembers(w, kd.id);
    if (realm.length >= REALM_LIMIT || realm.some((m) => m.pop < MIN_FELLOW_POP)) continue;
    kd.expandAt = w.tick + (settle(w, kd) ? EXPAND_COOLDOWN : RETRY_COOLDOWN);
  }
}

// two villages become one city: both are called by the name of the bigger one, and both get the four gates of a city (see gatesFor in castle.ts)
function joinCity(w: World, a: Kingdom, b: Kingdom): void {
  const host = a.pop >= b.pop ? a : b;
  const name = host.cityName || host.name;
  for (const k of [a, b]) {
    k.city = true;
    k.cityName = name;
    openGates(w, k);
  }
  pushEvent(w, 'found', 'The villages of ' + a.name + ' and ' + b.name + ' joined into the city of ' + name, host.cx, host.cy, host.id);
}

function joinCities(w: World): void {
  for (const a of w.kingdoms) {
    if (!a.alive || a.city || a.pop < CITY_POP || a.houses < CITY_HOUSES) continue;
    for (const b of realmMembers(w, a.id)) {
      if (b.id <= a.id || b.city || b.pop < CITY_POP || b.houses < CITY_HOUSES) continue;
      if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > CITY_DISTANCE || enemiesOf(a.id).length > 0 || enemiesOf(b.id).length > 0) continue;
      joinCity(w, a, b);
      break;
    }
  }
}

// every ten seconds: villages that are full found daughter villages, and full villages of one kingdom join into cities
export function updateExpansion(w: World): void {
  const phase = w.tick % 100;
  if (phase === 20) expandVillages(w);
  else if (phase === 70) joinCities(w);
}
