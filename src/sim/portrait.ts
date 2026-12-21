import { KIND_NAMES } from '../shared/constants';
import { knowledgeLines } from './knowledge';
import { carriedText } from './gear';
import { CLAN_NAMES, personName, personTraits, clanOf, motherOf, fatherOf, spouseOf, childrenOf, herdAround, kingdomFaith, kingdomCulture, kingdomTongue, moodWord } from './culture';
import { traitNames } from './traits';
import type { World, Kingdom } from './world';

// What the inspect window says about people, animals and kingdoms: names, clans, traits, moods, faith, family, what they carry and what a kingdom knows.
export function personTitle(w: World, i: number): string {
  return personName(w, i) + ' (' + KIND_NAMES[w.units.kind[i]] + ')';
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
    if (u.alive[i] === 1 && u.kind[i] < 4 && u.kingdom[i] === kd.id) {
      const c = clanOf(w, i);
      counts[c] = (counts[c] || 0) + 1;
    }
  }
  const top = Object.keys(counts).map((c) => [+c, counts[+c]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length > 0) out.push('Clans: ' + top.map((t) => CLAN_NAMES[t[0]] + ' ' + t[1]).join(', '));
  for (const l of knowledgeLines(w, kd)) out.push(l);
  return out;
}
