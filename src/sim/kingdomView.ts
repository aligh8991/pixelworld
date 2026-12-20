import { kingdomOf, capitalOf } from './kingdoms';
import { rulerOf, mayorOf, rulerTitle } from './ruler';
import { villageLimit, loyaltyOf } from './expand';
import type { World } from './world';
import type { KingdomInfo } from '../shared/protocol';

// What the Kingdoms page needs to know about every village besides its numbers: which kingdom it belongs to, whether it is the capital, who founded it,
// who its mayor is, who rules the kingdom (the title and name, the trait, and the number of the person so the window can ask about them), how loyal the village is and how many villages the kingdom may have. Added to the list of the stats.
export function addKingdomFields(w: World, list: KingdomInfo[]): void {
  for (const info of list) {
    const v = w.kingdoms[info.id];
    if (!v) continue;
    const kid = kingdomOf(w, v.id);
    info.kingdom = kid;
    info.capital = capitalOf(w, kid) === v.id;
    if (v.parent !== undefined) info.parent = v.parent;
    info.houses = v.houses;
    info.farms = v.farms;
    const mayor = mayorOf(w, v.id);
    if (mayor) info.mayor = mayor.name;
    const ruler = rulerOf(w, v.id);
    if (ruler) {
      info.ruler = rulerTitle(w.kingdoms[kid].race, w.units.sex[ruler.unit] === 1) + ' ' + ruler.name;
      info.rulerTrait = ruler.trait;
      info.rulerUnit = ruler.unit;
    }
    if (info.capital) info.limit = villageLimit(w, kid);
    if (v.alive && !info.capital) info.loyalty = Math.round(loyaltyOf(w, v));
  }
}
