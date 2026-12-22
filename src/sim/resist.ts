import { TRAIT } from '../shared/traits';
import { hasTrait } from './traits';
import type { World } from './world';

// How well a person stands up to harm that comes from the sky or the ground (disasters, fire and lightning): the blessed are spared more, the cursed less.
// Everyone else, and every animal, is 1. A blessed person takes a third less harm, a cursed one about 43% more.
export const BLESSED_RESIST = 1.5;
export const CURSED_RESIST = 0.7;

// how well a person stands up to a disaster: more than 1 for the blessed, less than 1 for the cursed, 1 for everyone else and for animals
export function resistance(w: World, i: number): number {
  if (w.units.kind[i] >= 4) return 1;
  if (hasTrait(w, i, TRAIT.BLESSED)) return BLESSED_RESIST;
  if (hasTrait(w, i, TRAIT.CURSED)) return CURSED_RESIST;
  return 1;
}

// how much of some damage a person takes: the damage, held off by the blessed and made worse for the cursed
export function harmTaken(w: World, i: number, damage: number): number {
  return damage / resistance(w, i);
}
