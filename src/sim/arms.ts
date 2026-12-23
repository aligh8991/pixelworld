import { TIER } from '../shared/look';
import { BX } from '../shared/buildings';
import { builtCounts } from './industry';
import { loadoutOf } from './loadout';
import { lawsOf } from './laws';
import { hasDiscovery } from './knowledge';
import type { World } from './world';

// What the weapons and the metal of a soldier do in a fight (the pictures are in render/art/gear.ts, who carries what is in gear.ts).
// A soldier hits harder or softer by the weapon he carries, and harder by the metal of his kingdom; a soldier takes less damage by the metal of his armour.
// - The weapon: a mace hits hardest (1.2), then a sword (1.1), a spear (1), a crossbow (0.95) and a bow (0.85): the bows are made for a distance and are clumsy in a melee.
//   Every army has all five, so the differences even out across an army.
// - The metal of the kingdom: wood 1, copper 1.1, iron 1.25 times the damage. It is iron when the kingdom has a smithy and iron, copper when it has copper, wood otherwise.
// - The armour: a soldier takes 0.6 of the damage a villager would (wood, as before), 0.54 in copper and 0.46 in iron.
// The god can hand a person a weapon and a metal of their own (see loadout.ts), which win over the look and over the metal of the kingdom.
// With the culture law on, the arms of a kingdom follow what it knows (see knowledge.ts): it cannot work copper before it has found masonry, nor iron before it has found metallurgy;
// carpentry makes spears, bows and crossbows hit 8% harder, metallurgy makes every blow 5% harder, and masonry makes the armour of its soldiers take 5% less damage.
// With the law off none of this counts, and the arms are as they always were.
export const BASE_TAKEN = 0.6;
const WEAPON_POWER = [1, 1.1, 1.0, 0.85, 1.2, 0.95];
const TIER_POWER = [1.0, 1.1, 1.25];
const TIER_TAKEN = [BASE_TAKEN, 0.54, 0.46];
// the weapons whose shafts and limbs are made of wood: the spear (2), the bow (3) and the crossbow (5)
const WOODEN_WEAPONS = [2, 3, 5];
export const CARPENTRY_POWER = 1.08;
export const METALLURGY_POWER = 1.05;
export const MASONRY_TAKEN = 0.95;

const tierCache = new WeakMap<World, { tick: number; tier: number[] }>();

// the metal tier of every kingdom, worked out again every two seconds of game time (it is the same for every soldier of the kingdom)
export function tiersOf(w: World): number[] {
  const c = tierCache.get(w);
  if (c && w.tick >= c.tick && w.tick - c.tick < 20 && c.tier.length === w.kingdoms.length) return c.tier;
  const lore = lawsOf(w).culture;
  const tier = w.kingdoms.map((kd) => {
    if (!kd.alive) return TIER.WOOD;
    if (builtCounts(w, kd)[BX.SMITHY] > 0 && kd.iron >= 1 && (!lore || hasDiscovery(w, kd.id, 'metallurgy'))) return TIER.IRON;
    if ((kd.copper || 0) >= 1 && (!lore || hasDiscovery(w, kd.id, 'masonry'))) return TIER.COPPER;
    return TIER.WOOD;
  });
  tierCache.set(w, { tick: w.tick, tier });
  return tier;
}

export function tierOf(w: World, kingdom: number): number {
  return kingdom >= 0 ? tiersOf(w)[kingdom] || TIER.WOOD : TIER.WOOD;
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

// how much harder than a plain soldier this soldier hits, by his weapon and his metal (and, with the culture law on, by what his kingdom knows); 1 for anyone who is not a living person
export function attackOf(w: World, i: number): number {
  const u = w.units;
  if (i < 0 || i >= u.count || u.alive[i] !== 1 || u.kind[i] >= 4) return 1;
  const weapon = weaponOf(w, i);
  let power = WEAPON_POWER[weapon] * TIER_POWER[metalOf(w, i)];
  const k = u.kingdom[i];
  if (k >= 0 && lawsOf(w).culture) {
    if (WOODEN_WEAPONS.indexOf(weapon) >= 0 && hasDiscovery(w, k, 'carpentry')) power *= CARPENTRY_POWER;
    if (hasDiscovery(w, k, 'metallurgy')) power *= METALLURGY_POWER;
  }
  return power;
}

// how much of the damage of a blow this soldier takes, by his metal (and, with the culture law on, by what his kingdom knows)
export function takenOf(w: World, i: number): number {
  const k = w.units.kingdom[i];
  const taken = TIER_TAKEN[metalOf(w, i)];
  return k >= 0 && lawsOf(w).culture && hasDiscovery(w, k, 'masonry') ? taken * MASONRY_TAKEN : taken;
}
