import { JOB, ST } from '../shared/constants';
import { ROLE, WEAPON, TIER, GEAR_SCYTHE, roleOf, packGear, gearWeapon, gearTier } from '../shared/look';
import { BX } from '../shared/buildings';
import { isSoldier } from './war';
import { shopRole } from './units';
import { rulerOf } from './ruler';
import { builtCounts } from './industry';
import type { World } from './world';

// What every person carries and wears, in the packed form of the gear byte (see WEAPON in shared/look.ts).
// Every soldier has one of the five weapons, picked from the look of the person so every army has all of them and the pictures stay few; the metal of the weapon, helmet, armour and shield
// follows what the kingdom has: iron when it has a smithy and iron, copper when it has copper, wood otherwise. A ruler wears a crown (a man's or a woman's) and holds a scepter.
// Some farmers swing a scythe instead of a hoe.
export interface FrameGear {
  crowned: Set<number>;
  tier: number[];
}

const tierCache = new WeakMap<World, { tick: number; tier: number[] }>();

// the metal tier of every kingdom, worked out again every two seconds of game time (it is the same for every soldier of the kingdom)
function tiersOf(w: World): number[] {
  const c = tierCache.get(w);
  if (c && w.tick >= c.tick && w.tick - c.tick < 20 && c.tier.length === w.kingdoms.length) return c.tier;
  const tier = w.kingdoms.map((kd) => {
    if (!kd.alive) return TIER.WOOD;
    if (builtCounts(w, kd)[BX.SMITHY] > 0 && kd.iron >= 1) return TIER.IRON;
    if ((kd.copper || 0) >= 1) return TIER.COPPER;
    return TIER.WOOD;
  });
  tierCache.set(w, { tick: w.tick, tier });
  return tier;
}

// what is the same for every unit of one frame: who wears a crown, and the metal tier of every kingdom
export function frameGear(w: World): FrameGear {
  const crowned = new Set<number>();
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    const r = rulerOf(w, kd.id);
    if (r) crowned.add(r.unit);
  }
  return { crowned, tier: tiersOf(w) };
}

// the tool of a person's job: a soldier, a shop worker, or the tool of the job (see roleOf)
export function baseRole(w: World, i: number): number {
  const u = w.units;
  if (isSoldier(i)) return ROLE.SOLDIER;
  if (u.job[i] === JOB.WANDER && u.state[i] === ST.WORK && u.target[i] <= -2) return shopRole(w, i);
  return roleOf(u.job[i], u.state[i]);
}

// the weapon of a soldier, one to five, from the look of the person
export function weaponOfLook(look: number): number {
  return ((look * 7 + (look >> 3)) % 5) + 1;
}

export function gearBits(w: World, i: number, g: FrameGear, role: number): number {
  const u = w.units;
  if (u.kind[i] >= 4) return 0;
  if (g.crowned.has(i)) return packGear(u.sex[i] === 1 ? WEAPON.QUEEN : WEAPON.KING, TIER.WOOD);
  if (role === ROLE.SOLDIER) {
    const k = u.kingdom[i];
    return packGear(weaponOfLook(u.look[i]), k >= 0 ? g.tier[k] || TIER.WOOD : TIER.WOOD);
  }
  if (role === ROLE.FARM && (u.look[i] & 8) !== 0) return GEAR_SCYTHE;
  return 0;
}

const TIER_WORDS = ['Wooden', 'Copper', 'Iron'];
const WEAPON_WORDS = ['', 'sword', 'spear', 'bow', 'mace', 'crossbow'];

// what the creature window says a person carries
export function carriedText(w: World, i: number): string {
  const u = w.units;
  if (u.kind[i] >= 4) return '';
  const role = baseRole(w, i);
  const gear = gearBits(w, i, frameGear(w), role);
  const weapon = gearWeapon(gear);
  if (weapon === WEAPON.KING || weapon === WEAPON.QUEEN) return 'Crown and scepter';
  if (role === ROLE.SOLDIER) return TIER_WORDS[gearTier(gear)] + ' ' + WEAPON_WORDS[weapon] + ', helmet and shield';
  if (role === ROLE.WOOD) return 'Axe';
  if (role === ROLE.STONE) return 'Pickaxe';
  if (role === ROLE.FARM) return (gear & GEAR_SCYTHE) !== 0 ? 'Scythe' : 'Hoe';
  if (role === ROLE.BUILD) return 'Hammer';
  return '';
}
