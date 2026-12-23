import { KIND_NAMES } from '../shared/constants';
import { isBoat, isPerson } from '../shared/creatures';
import { knowledgeLines } from './knowledge';
import { carriedText } from './gear';
import { CLAN_NAMES, personName, personTraits, clanOf, motherOf, fatherOf, spouseOf, childrenOf, herdAround, kingdomFaith, kingdomCulture, kingdomTongue, moodWord } from './culture';
import { traitNames } from './traits';
import type { World, Kingdom } from './world';

// What the inspect window says about people, animals and kingdoms: names, clans, traits, moods, faith, family, what they carry and what a kingdom knows.
export function personTitle(w: World, i: number): string {
  return personName(w, i) + ' (' + KIND_NAMES[w.units.kind[i]] + ')';
}

// how many children a window names one by one before it says how many more there are
const KID_LINES = 6;

// the living children of a person, the eldest first
function kidsOf(w: World, i: number): number[] {
  const u = w.units;
  const out: number[] = [];
  for (let j = 0; j < u.count; j++) {
    if (j === i || u.alive[j] !== 1 || isBoat(u.kind[j])) continue;
    if (motherOf(w, j) === i || fatherOf(w, j) === i) out.push(j);
  }
  out.sort((a, b) => u.age[b] - u.age[a]);
  return out;
}

function familyLines(w: World, i: number): string[] {
  const out: string[] = [];
  const mom = motherOf(w, i);
  const dad = fatherOf(w, i);
  const parents: string[] = [];
  if (mom >= 0) parents.push('mother ' + personName(w, mom));
  if (dad >= 0) parents.push('father ' + personName(w, dad));
  if (parents.length > 0) out.push('Family: ' + parents.join(', '));
  // a husband or a wife (only people marry)
  const spouse = spouseOf(w, i);
  if (spouse >= 0) out.push((w.units.sex[spouse] === 0 ? 'Husband: ' : 'Wife: ') + personName(w, spouse));
  const kids = childrenOf(w, i);
  if (kids > 0) out.push('Children: ' + kids);
  // the children of a person are named one by one, with their ages (so the window of a couple tells of the same children twice, once from each parent)
  if (kids > 0 && isPerson(w.units.kind[i])) {
    const named = kidsOf(w, i);
    for (const c of named.slice(0, KID_LINES)) {
      out.push((w.units.sex[c] === 0 ? 'Son ' : 'Daughter ') + personName(w, c) + ', age ' + Math.floor(w.units.age[c]));
    }
    if (named.length > KID_LINES) out.push('and ' + (named.length - KID_LINES) + ' more children');
  }
  return out;
}

export function personLines(w: World, i: number): string[] {
  const u = w.units;
  const k = u.kingdom[i];
  const out: string[] = [];
  // a person has the traits that come from the catalog of traits (see shared/traits.ts)
  const traits = traitNames(w, i);
  out.push('Clan ' + CLAN_NAMES[clanOf(w, i)] + ', ' + (traits.length > 0 ? traits.join(', ') : 'no marked traits'));
  out.push('Mood: ' + moodWord(w, i));
  out.push('Lifespan: ' + Math.floor(u.maxAge[i]) + ' years');
  if (k >= 0 && w.kingdoms[k] && w.kingdoms[k].alive) out.push('Faith: ' + kingdomFaith(w, k).name);
  for (const l of familyLines(w, i)) out.push(l);
  const item = carriedText(w, i);
  if (item) out.push('Carries: ' + item);
  return out;
}

// an animal has a name, two traits, a mother, young of its own and a herd around it
export function animalLines(w: World, i: number): string[] {
  const out: string[] = [];
  out.push('Traits: ' + personTraits(w, i).join(' and '));
  for (const l of familyLines(w, i)) out.push(l);
  const herd = herdAround(w, i, 6);
  out.push(herd > 0 ? 'Herd: ' + herd + ' of its kind nearby' : 'Alone');
  return out;
}

// the lines about a kingdom's faith, culture, language, biggest clans, knowledge and books
export function kingdomLines(w: World, kd: Kingdom): string[] {
  const out: string[] = [];
  const faith = kingdomFaith(w, kd.id);
  out.push('Faith: ' + faith.name + ' (' + faith.god + ')');
  out.push('Culture: ' + kingdomCulture(w, kd.id) + ', language: ' + kingdomTongue(w, kd));
  const counts: Record<number, number> = {};
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && isPerson(u.kind[i]) && u.kingdom[i] === kd.id) {
      const c = clanOf(w, i);
      counts[c] = (counts[c] || 0) + 1;
    }
  }
  const top = Object.keys(counts).map((c) => [+c, counts[+c]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length > 0) out.push('Clans: ' + top.map((t) => CLAN_NAMES[t[0]] + ' ' + t[1]).join(', '));
  for (const l of knowledgeLines(w, kd)) out.push(l);
  return out;
}
