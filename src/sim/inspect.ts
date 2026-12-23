import { B, KIND, ST, KIND_NAMES, BUILDING_NAMES, JOB_NAMES } from '../shared/constants';
import { isPerson, isAnimal } from '../shared/creatures';
import { isSoldier, armySize } from './war';
import { rulerLine, mayorLine, rulesKingdom } from './ruler';
import { taxLine } from './court';
import { politicsLines } from './politics';
import { personTitle, personLines, animalLines, kingdomLines } from './portrait';
import { yearOf, queryNear, tileOf } from './world';
import type { World } from './world';
import type { InspectInfo, Stats, KingdomInfo } from '../shared/protocol';

// What the screen is told about the world: the list of kingdoms, the stats, and the text of the window that opens when the player taps a person, a ship or a building.

export function kingdomInfos(w: World): KingdomInfo[] {
  return w.kingdoms.map((k) => ({
    id: k.id,
    name: k.name,
    race: k.race,
    color: k.color,
    alive: k.alive,
    pop: k.pop,
    housing: k.housing,
    // ore counts in a kingdom's wealth: copper twice as much as a stone, gold five times and gems eight times
    wealth: Math.round(k.food + k.wood + k.stone * 2 + k.iron * 3 + (k.copper || 0) * 2 + (k.gold || 0) * 5 + (k.gems || 0) * 8),
    popularity: k.popularity,
    stage: k.stage,
    stageDone: k.stageDone,
    food: Math.floor(k.food),
    wood: Math.floor(k.wood),
    stone: Math.floor(k.stone),
    x: k.cx,
    y: k.cy,
    army: k.alive ? armySize(w, k.id) : 0,
  }));
}

// The wars and the plots for the Wars page are put in by the worker (see buildWarView in warView.ts); here there are none.
export function buildStats(w: World): Stats {
  const u = w.units;
  let persons = 0;
  let animals = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1) continue;
    if (isPerson(u.kind[i])) persons++;
    else if (isAnimal(u.kind[i])) animals++;
  }
  return {
    year: yearOf(w),
    persons,
    animals,
    kingdoms: w.kingdoms.filter((k) => k.alive).length,
    list: kingdomInfos(w),
    wars: [],
    plots: [],
  };
}

// What a tap finds: a ship, a person or animal, or a building. Plain land (even inside a kingdom) is not inspected, so it returns null.
// prefer is for a window that refreshes itself after an edit: a creature's number asks for that creature (or nothing, never its neighbour),
// and -2 asks for the building on the tile only, so a kingdom window never turns into the window of someone standing next to it.
export function inspectAt(w: World, x: number, y: number, prefer: number = -1): InspectInfo | null {
  const u = w.units;
  if (prefer === -1) {
    for (let j = 0; j < u.count; j++) {
      if (u.alive[j] === 0 || u.kind[j] < KIND.FISHBOAT || Math.hypot(u.x[j] - x, u.y[j] - y) > 1.8) continue;
      const owner = u.kingdom[j] >= 0 ? w.kingdoms[u.kingdom[j]].name : 'none';
      const lines = ['Kingdom: ' + owner];
      if (u.kind[j] === KIND.TRANSPORT) lines.push(u.look[j] > 0 ? 'Carrying ' + u.look[j] + ' settlers' : 'Waiting in port');
      return { title: KIND_NAMES[u.kind[j]], lines, x: u.x[j], y: u.y[j], kingdom: u.kingdom[j], unit: -1 };
    }
  }
  let best = -1;
  if (prefer >= 0) {
    if (prefer < u.count && u.alive[prefer] === 1 && u.kind[prefer] < KIND.FISHBOAT) best = prefer;
    else return null;
  } else if (prefer === -1) {
    let bd = 1.6 * 1.6;
    queryNear(w, x, y, 1.6, (j: number) => {
      const d = (u.x[j] - x) * (u.x[j] - x) + (u.y[j] - y) * (u.y[j] - y);
      if (u.alive[j] === 1 && d < bd) {
        bd = d;
        best = j;
      }
    });
  }
  if (best >= 0) {
    const k = u.kingdom[best];
    const person = isPerson(u.kind[best]);
    const lines = ['Age ' + Math.floor(u.age[best]) + ', health ' + Math.ceil(u.hp[best]), 'Hunger ' + Math.floor(u.hunger[best]) + '%'];
    if (person) lines.push(u.state[best] === ST.FIGHT ? 'Fighting' : isSoldier(best) ? 'Soldier' : JOB_NAMES[u.job[best]]);
    if (k >= 0) lines.push('Kingdom: ' + w.kingdoms[k].name);
    else if (person) lines.push('No kingdom');
    const ruled = person ? rulesKingdom(w, best) : -1;
    if (ruled >= 0) lines.push('Rules ' + w.kingdoms[ruled].name);
    // people have names, clans, traits, moods and families; animals have names, traits, a mother and a herd
    if (person) {
      for (const l of personLines(w, best)) lines.push(l);
    } else {
      for (const l of animalLines(w, best)) lines.push(l);
    }
    return { title: personTitle(w, best), lines, x: u.x[best], y: u.y[best], kingdom: k, unit: best };
  }
  const idx = tileOf(w, x, y);
  const ow = w.owner[idx];
  const b = w.bld[idx];
  if (b !== B.NONE && ow >= 0) {
    const kd = w.kingdoms[ow];
    const lines = ['Kingdom: ' + kd.name, 'Population ' + kd.pop + ' / ' + kd.housing, 'Food ' + Math.floor(kd.food) + ', wood ' + Math.floor(kd.wood) + ', stone ' + Math.floor(kd.stone), 'Popularity ' + kd.popularity, 'Castle stage ' + kd.stageDone];
    const ore = (kd.copper || 0) + (kd.gold || 0) + (kd.gems || 0);
    if (ore > 0) lines.push('Ore: ' + Math.floor(kd.copper || 0) + ' copper, ' + Math.floor(kd.gold || 0) + ' gold, ' + Math.floor(kd.gems || 0) + ' gems');
    const ruler = rulerLine(w, ow);
    if (ruler) lines.push(ruler);
    const mayor = mayorLine(w, ow);
    if (mayor) lines.push(mayor);
    const tax = taxLine(w, kd);
    if (tax) lines.push(tax);
    for (const l of kingdomLines(w, kd)) lines.push(l);
    for (const l of politicsLines(w, kd)) lines.push(l);
    return { title: BUILDING_NAMES[b], lines, x, y, kingdom: ow, unit: -1, building: b };
  }
  // plain land: nothing to inspect
  return null;
}
