import { JOB, ST } from '../shared/constants';
import { ROLE, WEAPON, TIER, GEAR_SCYTHE, roleOf, packGear, gearWeapon, gearTier } from '../shared/look';
import { isSoldier } from './war';
import { shopRole } from './units';
import { rulerOf } from './ruler';
import { tiersOf, weaponOfLook, gradeOf, GRADES } from './arms';
import { loadoutOf } from './loadout';
import type { World } from './world';

// What every person carries and wears, in the packed form of the gear byte (see WEAPON in shared/look.ts).
// Every soldier has one of the five weapons, picked from the look of the person so every army has all of them and the pictures stay few; the metal of the weapon, helmet, armour and shield
// follows what the kingdom has (see arms.ts, which also says what the weapons and the metal do in a fight). The god can hand a person a weapon and a metal of their own (see loadout.ts), which win over both.
// A ruler wears a crown (a man's or a woman's) and holds a scepter. Some farmers swing a scythe instead of a hoe.
// A kingdom that has the grade of a better metal (steel, mythril, adamantine) has its soldiers named so in the creature window; the picture of the gear is still the iron one.
export interface FrameGear {
  crowned: Set<number>;
  tier: number[];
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

export function gearBits(w: World, i: number, g: FrameGear, role: number): number {
  const u = w.units;
  if (u.kind[i] >= 4) return 0;
  if (g.crowned.has(i)) return packGear(u.sex[i] === 1 ? WEAPON.QUEEN : WEAPON.KING, TIER.WOOD);
  if (role === ROLE.SOLDIER) {
    const k = u.kingdom[i];
    const given = loadoutOf(w, i);
    const weapon = given && given.weapon > 0 ? given.weapon : weaponOfLook(u.look[i]);
    const tier = given && given.metal >= 0 ? given.metal : k >= 0 ? g.tier[k] || TIER.WOOD : TIER.WOOD;
    return packGear(weapon, tier);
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
  if (role === ROLE.SOLDIER) {
    // a soldier whose kingdom has a better metal than iron carries it (unless the god gave him a metal of his own)
    const given = loadoutOf(w, i);
    const grade = given && given.metal >= 0 ? -1 : gradeOf(w, u.kingdom[i]);
    const word = grade >= 0 ? GRADES[grade].name : TIER_WORDS[gearTier(gear)];
    return word + ' ' + WEAPON_WORDS[weapon] + ', helmet and shield';
  }
  if (role === ROLE.WOOD) return 'Axe';
  if (role === ROLE.STONE) return 'Pickaxe';
  if (role === ROLE.FARM) return (gear & GEAR_SCYTHE) !== 0 ? 'Scythe' : 'Hoe';
  if (role === ROLE.BUILD) return 'Hammer';
  return '';
}
