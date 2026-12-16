import type { World } from './world';
import type { Laws } from '../shared/protocol';

export const DEFAULT_LAWS: Laws = { fire: true, weather: true, harm: true };

const byWorld = new WeakMap<World, Laws>();

// The laws of this world. Every world starts with all of them on; the interface sends the player's choices when a world opens.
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
