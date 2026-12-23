import { TIER } from '../shared/look';
import { BX } from '../shared/buildings';
import { builtCounts } from './industry';
import { loadoutOf } from './loadout';
import { hasDiscovery } from './knowledge';
import { lawsOf } from './laws';
import type { World } from './world';

// What the weapons and the metal of a soldier do in a fight (the pictures are in render/art/gear.ts, who carries what is in gear.ts).
// A soldier hits harder or softer by the weapon he carries, and harder by the metal of his kingdom; a soldier takes less damage by the metal of his armour.
// - The weapon: a mace hits hardest (1.2), then a sword (1.1), a spear (1), a crossbow (0.95) and a bow (0.85): the bows are made for a distance and are clumsy in a melee.
//   Every army has all five, so the differences even out across an army.
// - The metal of the kingdom: wood 1, copper 1.1, iron 1.25 times the damage. It is iron when the kingdom has a smithy and iron, copper when it has copper, wood otherwise.
// - The armour: a soldier takes 0.6 of the damage a villager would (wood, as before), 0.54 in copper and 0.46 in iron.
// - The grade, on top of the metal: a kingdom that has made the discovery, has a smithy and has what the better metal is made of arms its soldiers better still (see GRADES). The pictures show iron for all of them.
// - The lore, with the culture law on: a kingdom works copper only once it has found masonry, its soldiers hit harder for carpentry (better handles and shafts) and metallurgy (better blades),
//   and take less damage for masonry (better walls to stand behind and better shields). With the law off, none of it counts.
// The god can hand a person a weapon and a metal of their own (see loadout.ts), which win over the look, over the metal of the kingdom and over its grade.
export const BASE_TAKEN = 0.6;
const WEAPON_POWER = [1, 1.1, 1.0, 0.85, 1.2, 0.95];
const TIER_POWER = [1.0, 1.1, 1.25];
const TIER_TAKEN = [BASE_TAKEN, 0.54, 0.46];
// how much harder a soldier hits for each of these discoveries, and how much of the damage he takes for masonry (culture law on)
export const CARPENTRY_POWER = 1.04;
export const METALLURGY_POWER = 1.06;
export const MASONRY_TAKEN = 0.95;

// The better metals, from the worst to the best. A kingdom has the grade when it knows the discovery, has a smithy and has the materials:
// steel needs iron, mythril needs gems, adamantine needs both gems and gold. The soldier hits harder by power and takes taken times the damage that his metal lets through.
export interface Grade {
  name: string;
  discovery: string;
  power: number;
  taken: number;
}

export const GRADES: Grade[] = [
  { name: 'Steel', discovery: 'steelmaking', power: 1.12, taken: 0.92 },
  { name: 'Mythril', discovery: 'mythril', power: 1.25, taken: 0.85 },
  { name: 'Adamantine', discovery: 'adamantine', power: 1.4, taken: 0.78 },
];

const tierCache = new WeakMap<World, { tick: number; tier: number[] }>();
const gradeCache = new WeakMap<World, { tick: number; grade: number[] }>();

// the metal tier of every kingdom, worked out again every two seconds of game time (it is the same for every soldier of the kingdom)
export function tiersOf(w: World): number[] {
  const c = tierCache.get(w);
  if (c && w.tick >= c.tick && w.tick - c.tick < 20 && c.tier.length === w.kingdoms.length) return c.tier;
  const lore = lawsOf(w).culture;
  const tier = w.kingdoms.map((kd) => {
    if (!kd.alive) return TIER.WOOD;
    if (builtCounts(w, kd)[BX.SMITHY] > 0 && kd.iron >= 1) return TIER.IRON;
    if ((kd.copper || 0) >= 1 && (!lore || hasDiscovery(w, kd.id, 'masonry'))) return TIER.COPPER;
    return TIER.WOOD;
  });
  tierCache.set(w, { tick: w.tick, tier });
  return tier;
}

export function tierOf(w: World, kingdom: number): number {
  return kingdom >= 0 ? tiersOf(w)[kingdom] || TIER.WOOD : TIER.WOOD;
}

// the grade of every kingdom (the number in GRADES, or -1 for none), worked out again every two seconds like the metal
function gradesOf(w: World): number[] {
  const c = gradeCache.get(w);
  if (c && w.tick >= c.tick && w.tick - c.tick < 20 && c.grade.length === w.kingdoms.length) return c.grade;
  const grade = w.kingdoms.map((kd) => {
    if (!kd.alive || builtCounts(w, kd)[BX.SMITHY] === 0) return -1;
    const iron = kd.iron >= 1;
    const gems = (kd.gems || 0) >= 1;
    const gold = (kd.gold || 0) >= 1;
    if (gems && gold && hasDiscovery(w, kd.id, GRADES[2].discovery)) return 2;
    if (gems && hasDiscovery(w, kd.id, GRADES[1].discovery)) return 1;
    if (iron && hasDiscovery(w, kd.id, GRADES[0].discovery)) return 0;
    return -1;
  });
  gradeCache.set(w, { tick: w.tick, grade });
  return grade;
}

// the grade of the soldiers of a kingdom, the number in GRADES, or -1 when it has none
export function gradeOf(w: World, kingdom: number): number {
  return kingdom >= 0 ? gradesOf(w)[kingdom] : -1;
}

// the weapon of a soldier, one to five, from the look of the person
export function weaponOfLook(look: number): number {
  return ((look * 7 + (look >> 3)) % 5) + 1;
}

// the weapon this person carries: the one the god gave, or the one of their look
export function weaponOf(w: World, i: number): number {
  const given = loadoutOf(w, i);
  return given && given.weapon > 0 ? given.weapon : weaponOfLook(w.units.look[i]);
}

// the metal this person has: the one the god gave, or the metal of their kingdom
export function metalOf(w: World, i: number): number {
  const given = loadoutOf(w, i);
  return given && given.metal >= 0 ? given.metal : tierOf(w, w.units.kingdom[i]);
}

// how much the grade of the kingdom changes this person's power or the damage that gets through (1 when the god gave them a metal, or the kingdom has no grade)
function gradeFactor(w: World, i: number, field: 'power' | 'taken'): number {
  const given = loadoutOf(w, i);
  if (given && given.metal >= 0) return 1;
  const g = gradeOf(w, w.units.kingdom[i]);
  return g < 0 ? 1 : GRADES[g][field];
}

// what the lore of the kingdom of this person does to his blows (carpentry and metallurgy) or to the damage he takes (masonry); 1 with the culture law off or without a kingdom
function loreFactor(w: World, i: number, field: 'power' | 'taken'): number {
  const k = w.units.kingdom[i];
  if (k < 0 || !lawsOf(w).culture) return 1;
  if (field === 'taken') return hasDiscovery(w, k, 'masonry') ? MASONRY_TAKEN : 1;
  return (hasDiscovery(w, k, 'carpentry') ? CARPENTRY_POWER : 1) * (hasDiscovery(w, k, 'metallurgy') ? METALLURGY_POWER : 1);
}

// how much harder than a plain soldier this soldier hits, by his weapon, his metal, his grade and the lore of his kingdom; 1 for anyone who is not a living person
export function attackOf(w: World, i: number): number {
  const u = w.units;
  if (i < 0 || i >= u.count || u.alive[i] !== 1 || u.kind[i] >= 4) return 1;
  return WEAPON_POWER[weaponOf(w, i)] * TIER_POWER[metalOf(w, i)] * gradeFactor(w, i, 'power') * loreFactor(w, i, 'power');
}

// how much of the damage of a blow this soldier takes, by his metal, his grade and the lore of his kingdom
export function takenOf(w: World, i: number): number {
  return TIER_TAKEN[metalOf(w, i)] * gradeFactor(w, i, 'taken') * loreFactor(w, i, 'taken');
}
