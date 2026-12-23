import type { World } from './world';
import type { Laws } from '../shared/protocol';

// A bare world has the three natural laws on. The rulers, politics and culture laws are off here and are switched on by the game's interface (it sends the player's choices, with all of them on by default),
// so simulations run without the interface play out as they did before rulers, taxes, alliances, rebellions and culture existed.
// The laws of war and of growth (wars, conquest, raids, expansion, breakaway, wanderers) and of life (aging, births, hunger) are on in a bare world too, as these things always happened;
// a world or a save without them has them on (see lawOn). Random disasters are off in a bare world and in the interface until the player switches them on.
export const DEFAULT_LAWS: Laws = { fire: true, weather: true, harm: true, rulers: false, politics: false, culture: false, wars: true, conquest: true, raids: true, expansion: true, breakaway: true, wanderers: true, aging: true, births: true, hunger: true, disasters: false };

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

// whether a law is on: a law that is not named at all (an older order or save) counts as on, except random disasters, which count as off
export function lawOn(w: World, key: keyof Laws): boolean {
  const v = lawsOf(w)[key];
  return key === 'disasters' ? v === true : v !== false;
}
