import { ADULT_AGE, JOB, ST } from './constants';
import { isPerson } from './creatures';

// Appearance helpers shared by the simulation worker and the renderer.
export const STAGE = { CHILD: 0, ADULT: 1, ELDER: 2 };

// What a person is shown doing. The first five are the tool of a job (or a soldier's arms), drawn by the work swing; the rest are poses (see art/poses.ts):
// resting at home, praying, talking, fishing, hunting, forging, drowning, burning, frozen stiff and stunned. A pose wins over a tool, and sim/pose.ts says which one a person has.
export const ROLE = { NONE: 0, WOOD: 1, STONE: 2, FARM: 3, BUILD: 4, SOLDIER: 5, REST: 6, PRAY: 7, TALK: 8, FISH: 9, HUNT: 10, FORGE: 11, DROWN: 12, BURN: 13, FROZEN: 14, STUNNED: 15 };

// What a person carries besides the tool of the job, packed in one byte (the gear of a unit):
// bits 0-2 the weapon (see WEAPON; a king or a queen holds a scepter and wears a crown instead), bits 3-4 the tier of its metal (wood, copper, iron), bit 5 a scythe instead of a hoe.
export const WEAPON = { NONE: 0, SWORD: 1, SPEAR: 2, BOW: 3, MACE: 4, CROSSBOW: 5, KING: 6, QUEEN: 7 };
export const TIER = { WOOD: 0, COPPER: 1, IRON: 2 };
export const GEAR_SCYTHE = 32;

export function gearWeapon(gear: number): number {
  return gear & 7;
}

export function gearTier(gear: number): number {
  return (gear >> 3) & 3;
}

export function packGear(weapon: number, tier: number): number {
  return weapon | (tier << 3);
}

// children are younger than ADULT_AGE, elders are in the last quarter of their life
export function stageOf(kind: number, age: number, maxAge: number): number {
  if (isPerson(kind)) {
    if (age < ADULT_AGE) return STAGE.CHILD;
    if (age > maxAge * 0.75) return STAGE.ELDER;
    return STAGE.ADULT;
  }
  // animals are always drawn as adults
  return STAGE.ADULT;
}

export function roleOf(job: number, state: number): number {
  if (state === ST.FIGHT) return ROLE.NONE;
  if (job === JOB.WOOD) return ROLE.WOOD;
  if (job === JOB.STONE) return ROLE.STONE;
  if (job === JOB.FARM) return ROLE.FARM;
  if (job === JOB.BUILD) return ROLE.BUILD;
  return ROLE.NONE;
}

// Numeric key for caching one unit sprite (the gear is the last, optional part). The key is a plain number, never cut to 32 bits: there are far more kinds, roles and frames than fit in that.
export function unitKey(kind: number, sex: number, stage: number, role: number, look: number, color: number, frame: number, gear: number = 0): number {
  return (((((((kind * 2 + sex) * 3 + stage) * 32 + role) * 256 + look) * 9 + color) * 8 + frame) * 64) + gear;
}
