import type { World } from './world';
import type { Laws } from '../shared/protocol';

// Every world has a value for every law. A bare world (a test, a simulation without the interface) has the natural laws on, and the fire, weather and harm laws;
// the rulers, politics and culture laws are off here and are switched on by the game's interface (it sends the player's choices, with all of them on by default),
// so simulations run without the interface play out as they did before rulers, taxes, alliances, rebellions and culture existed.
// The laws that came later are on in a bare world, as these things always happened (wars, conquest, raids, expansion, breakaway, wanderers, aging, births, hunger),
// except random disasters, daily routines, hunting, fishing and crafting, which are off until the player switches them on.
export const DEFAULT_LAWS: Laws = {
  fire: true,
  weather: true,
  harm: true,
  rulers: false,
  politics: false,
  culture: false,
  wars: true,
  conquest: true,
  raids: true,
  expansion: true,
  breakaway: true,
  wanderers: true,
  aging: true,
  births: true,
  hunger: true,
  disasters: false,
  routines: false,
  hunting: false,
  fishing: false,
  crafting: false,
};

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

// whether a law is on
export function lawOn(w: World, key: keyof Laws): boolean {
  return lawsOf(w)[key];
}
