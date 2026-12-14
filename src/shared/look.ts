import { ADULT_AGE, JOB, ST } from './constants';

// Appearance helpers shared by the simulation worker and the renderer.
export const STAGE = { CHILD: 0, ADULT: 1, ELDER: 2 };
export const ROLE = { NONE: 0, WOOD: 1, STONE: 2, FARM: 3, BUILD: 4 };
export const SEX = { MALE: 0, FEMALE: 1 };

// children are younger than ADULT_AGE, elders are in the last quarter of their life
export function stageOf(kind: number, age: number, maxAge: number): number {
  if (kind < 4) {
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

// numeric key for caching one unit sprite (frames 0-3 walk, 4-5 work)
export function unitKey(kind: number, sex: number, stage: number, role: number, look: number, color: number, frame: number): number {
  return ((((((kind * 2 + sex) * 3 + stage) * 5 + role) * 256 + look) * 9 + color) * 8 + frame) >>> 0;
}
