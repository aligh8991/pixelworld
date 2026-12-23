import { BX } from '../shared/buildings';
import { kingdomCulture } from './culture';
import { rulerOf } from './ruler';
import { alliesOf } from './relations';
import { lawsOf } from './laws';
import { pushEvent } from './world';
import type { World, Kingdom } from './world';

// Knowledge and books. A kingdom gathers knowledge every second of game time: from its people, a lot from a temple, some from a tavern and a market, half as much again
// in a scholarly kingdom or under a wise ruler. Eleven discoveries come in the same order for every kingdom, each at a number of knowledge points, and each gives a small bonus.
// A kingdom has one book for every discovery and another for every 60 points of knowledge, and its books make it learn faster: every book adds one in a hundred to what the kingdom gathers, up to half as much again (see libraryBonus).
// The last three discoveries are the secrets of better metal for the weapons and armour of the soldiers (see GRADES in arms.ts): steelmaking, mythril and adamantine. They only make a kingdom stronger when it has what the metal is made of.
// Masonry, carpentry and metallurgy also change the arms of a kingdom with the culture law on (see arms.ts).
// Trade ships and allies carry knowledge from kingdoms that know more to kingdoms that know less.
// All of it works with the culture law on. Knowledge is saved with the world (see exportKnowledge).
export interface Discovery {
  key: string;
  name: string;
  cost: number;
}

export const DISCOVERIES: Discovery[] = [
  { key: 'writing', name: 'Writing', cost: 10 },
  { key: 'irrigation', name: 'Irrigation', cost: 25 },
  { key: 'masonry', name: 'Masonry', cost: 45 },
  { key: 'carpentry', name: 'Carpentry', cost: 70 },
  { key: 'medicine', name: 'Medicine', cost: 100 },
  { key: 'metallurgy', name: 'Metallurgy', cost: 140 },
  { key: 'philosophy', name: 'Philosophy', cost: 190 },
  { key: 'astronomy', name: 'Astronomy', cost: 250 },
  { key: 'steelmaking', name: 'Steelmaking', cost: 320 },
  { key: 'mythril', name: 'Mythril lore', cost: 420 },
  { key: 'adamantine', name: 'Adamantine forging', cost: 560 },
];

export const BASE_GAIN = 0.002;
export const TEMPLE_GAIN = 0.3;
export const TAVERN_GAIN = 0.15;
export const MARKET_GAIN = 0.1;
export const BOOK_EVERY = 60;
export const TEACH_AMOUNT = 30;
// every book adds this much to what a kingdom gathers, and the books can add no more than the cap
export const BOOK_SPEED = 0.01;
export const BOOK_BONUS_CAP = 0.5;

const known = new WeakMap<World, Map<number, number>>();
const announced = new WeakMap<World, Map<number, number>>();

function mapOf(store: WeakMap<World, Map<number, number>>, w: World): Map<number, number> {
  let m = store.get(w);
  if (!m) {
    m = new Map<number, number>();
    store.set(w, m);
  }
  return m;
}

export function knowledgeOf(w: World, id: number): number {
  return mapOf(known, w).get(id) || 0;
}

export function addKnowledge(w: World, id: number, amount: number): void {
  mapOf(known, w).set(id, knowledgeOf(w, id) + amount);
}

export function discoveriesOf(w: World, id: number): Discovery[] {
  const k = knowledgeOf(w, id);
  return DISCOVERIES.filter((d) => d.cost <= k);
}

export function hasDiscovery(w: World, id: number, key: string): boolean {
  return discoveriesOf(w, id).some((d) => d.key === key);
}

export function booksOf(w: World, id: number): number {
  return discoveriesOf(w, id).length + Math.floor(knowledgeOf(w, id) / BOOK_EVERY);
}

// how much faster a kingdom with this many books learns: one in a hundred for every book, up to half as much again
export function libraryBonus(books: number): number {
  return Math.min(BOOK_BONUS_CAP, Math.max(0, books) * BOOK_SPEED);
}

// the lines the inspect window shows about what a kingdom knows
export function knowledgeLines(w: World, kd: Kingdom): string[] {
  const k = knowledgeOf(w, kd.id);
  const have = discoveriesOf(w, kd.id);
  const next = DISCOVERIES.filter((d) => d.cost > k)[0];
  const out: string[] = [];
  out.push('Knowledge: ' + Math.floor(k) + (next ? ' (' + next.name + ' at ' + next.cost + ')' : ' (all discoveries made)'));
  out.push(have.length > 0 ? 'Discoveries: ' + have.map((d) => d.name).join(', ') : 'No discoveries yet');
  out.push('Library: ' + booksOf(w, kd.id) + ' books');
  return out;
}

// a ship or an ally carries knowledge: the kingdom that knows less learns a fifth of the difference, but no more than 3 points at a time
export function shareKnowledge(w: World, a: Kingdom, b: Kingdom): void {
  if (!lawsOf(w).culture || a.id === b.id || !a.alive || !b.alive) return;
  const ka = knowledgeOf(w, a.id);
  const kb = knowledgeOf(w, b.id);
  if (ka > kb) addKnowledge(w, b.id, Math.min(3, (ka - kb) * 0.2));
  else if (kb > ka) addKnowledge(w, a.id, Math.min(3, (kb - ka) * 0.2));
}

// Gathers this second's knowledge for a kingdom, announces new discoveries, gives the discoveries' bonuses and returns the change in popularity.
// eff holds how well staffed each of the kingdom's buildings is, from 0 to 1, by building id.
export function knowledgeEffects(w: World, kd: Kingdom, eff: number[]): number {
  let gain = kd.pop * BASE_GAIN + TEMPLE_GAIN * eff[BX.TEMPLE] + TAVERN_GAIN * eff[BX.TAVERN] + MARKET_GAIN * eff[BX.MARKET];
  if (kingdomCulture(w, kd.id) === 'scholarly') gain *= 1.5;
  const ruler = rulerOf(w, kd.id);
  if (ruler && ruler.trait === 'wise') gain *= 1.5;
  if (hasDiscovery(w, kd.id, 'writing')) gain *= 1.2;
  // the books of the kingdom make it learn faster
  gain *= 1 + libraryBonus(booksOf(w, kd.id));
  addKnowledge(w, kd.id, gain);
  if (w.tick % 100 === 0) {
    for (const o of alliesOf(w, kd.id)) if (o > kd.id && w.kingdoms[o] && w.kingdoms[o].alive) shareKnowledge(w, kd, w.kingdoms[o]);
  }
  const have = discoveriesOf(w, kd.id);
  const seen = mapOf(announced, w);
  const before = seen.get(kd.id) || 0;
  for (let i = before; i < have.length; i++) pushEvent(w, 'discovery', kd.name + ' discovered ' + have[i].name.toLowerCase(), kd.cx, kd.cy, kd.id);
  seen.set(kd.id, have.length);
  let pop = 0;
  for (const d of have) {
    if (d.key === 'writing') pop += 2;
    else if (d.key === 'irrigation') kd.food += kd.pop * 0.003;
    else if (d.key === 'masonry') kd.stone += kd.pop * 0.003;
    else if (d.key === 'carpentry') kd.wood += kd.pop * 0.003;
    else if (d.key === 'medicine') pop += 3;
    else if (d.key === 'metallurgy') kd.iron += 0.05;
    else if (d.key === 'philosophy') pop += 3;
    else if (d.key === 'astronomy') {
      kd.food += kd.pop * 0.002;
      pop += 2;
    } else if (d.key === 'steelmaking') {
      kd.iron += 0.03;
      pop += 1;
    } else if (d.key === 'mythril') pop += 2;
    else if (d.key === 'adamantine') pop += 3;
  }
  return pop;
}

// the knowledge of every kingdom, and how many of its discoveries were already announced, as lists of [kingdom, number]
export function exportKnowledge(w: World): { known: number[][]; announced: number[][] } {
  const k: number[][] = [];
  mapOf(known, w).forEach((v: number, id: number) => k.push([id, v]));
  const a: number[][] = [];
  mapOf(announced, w).forEach((v: number, id: number) => a.push([id, v]));
  return { known: k, announced: a };
}

export function importKnowledge(w: World, d: { known: number[][]; announced: number[][] }): void {
  const k = mapOf(known, w);
  k.clear();
  for (const p of d.known) k.set(p[0], p[1]);
  const a = mapOf(announced, w);
  a.clear();
  for (const p of d.announced) a.set(p[0], p[1]);
}
