import { exportRelations, importRelations } from './relations';
import { exportWar, importWar } from './war';
import { exportRulers, importRulers, exportMayors, importMayors } from './ruler';
import { exportOrders, importOrders } from './court';
import { exportFamilies, importFamilies } from './culture';
import { exportKnowledge, importKnowledge } from './knowledge';
import { exportRebellions, importRebellions } from './politics';
import { exportRoads, importRoads } from './roads';
import { exportChronicle, importChronicle } from './chronicle';
import { exportLoadouts, importLoadouts } from './loadout';
import type { World } from './world';

// Everything a world remembers outside its units and kingdoms: what kingdoms think of each other, wars and soldiers, rulers and mayors, tax orders, families, knowledge, rebellions, roads, the chronicle
// and the weapons and metal that the god has handed to people.
// It is plain numbers and text, so it goes into a save as it is. A save from before these were saved has none of it, and the world starts them fresh.
// Not saved, because they only last a moment: clouds, fires, bolts, meteors and quakes, the magnet, and the world laws (the game sends them again from the player's choices).
export type Extras = Record<string, any>;

export function exportExtras(w: World): Extras {
  return {
    relations: exportRelations(w),
    war: exportWar(w),
    rulers: exportRulers(w),
    mayors: exportMayors(w),
    orders: exportOrders(w),
    families: exportFamilies(w),
    knowledge: exportKnowledge(w),
    rebellions: exportRebellions(w),
    roads: exportRoads(w),
    chronicle: exportChronicle(w),
    loadouts: exportLoadouts(w),
  };
}

export function importExtras(w: World, e: Extras): void {
  // the war records come first: they make sure the records of an earlier world are cleared
  if (e.war) importWar(w, e.war);
  if (e.relations) importRelations(w, e.relations);
  if (e.rulers) importRulers(w, e.rulers);
  if (e.mayors) importMayors(w, e.mayors);
  if (e.orders) importOrders(w, e.orders);
  if (e.families) importFamilies(w, e.families);
  if (e.knowledge) importKnowledge(w, e.knowledge);
  if (e.rebellions) importRebellions(w, e.rebellions);
  if (e.roads) importRoads(w, e.roads);
  importChronicle(w, e.chronicle || []);
  importLoadouts(w, e.loadouts || []);
}
