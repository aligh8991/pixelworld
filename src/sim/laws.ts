import type { World } from './world';
import type { Laws } from '../shared/protocol';

// A bare world has the three natural laws on. The rulers, politics and culture laws are off here and are switched on by the game's interface (it sends the player's choices, with all of them on by default),
// so simulations run without the interface play out as they did before rulers, taxes, alliances, rebellions and culture existed.
// The laws that came later (wars, conquest, raids, expansion, breakaway, wanderers, aging, births, hunger, disasters, routines, hunting, fishing, crafting) are not in a bare world at all: a law that is not named counts as on (see lawOn),
// as these things always happened, except random disasters, daily routines, hunting, fishing and crafting, which count as off until the player switches them on.
export const DEFAULT_LAWS: Laws = { fire: true, weather: true, harm: true, rulers: false, politics: false, culture: false };

// the laws that are off when they are not named
const OFF_UNNAMED: (keyof Laws)[] = ['disasters', 'routines', 'hunting', 'fishing', 'crafting'];

const byWorld = new WeakMap<World, Laws>();

// The laws of this world.
export function lawsOf(w: World): Laws {
  let l = byWorld.get(w);
  if (!l) {
    l = { ...DEFAULT_LAWS };
    byWorld.set(w, l);
  }
  return l;
}

export function setLaws(w: World, laws: Partial<Laws>): void {
  Object.assign(lawsOf(w), laws);
}

// whether a law is on: a law that is not named at all (a bare world, an older order or save) counts as on, except random disasters, daily routines, hunting, fishing and crafting, which count as off
export function lawOn(w: World, key: keyof Laws): boolean {
  const v = lawsOf(w)[key];
  return OFF_UNNAMED.indexOf(key) >= 0 ? v === true : v !== false;
}
