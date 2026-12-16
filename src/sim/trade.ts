import { pushEvent } from './world';
import { addOpinion } from './relations';
import { shareKnowledge } from './knowledge';
import type { World, Kingdom } from './world';

// Trade ships carry ore and books. When one reaches a port of another kingdom, the kingdom that knows less learns from the one that knows more (see knowledge.ts),
// and the home kingdom sells one piece of the ore it can spare; the other kingdom pays in food, wood and stone, a third of the price of each.
// The price is what the buyer would pay: it is higher for a kingdom that has none of that ore and lower for one with plenty. Every sale makes the two kingdoms like each other a little more.
export interface OreTrade {
  key: 'gems' | 'gold' | 'copper';
  label: string;
  value: number;
  keep: number;
}

// the best ore first; keep is how many pieces the seller never sells
export const ORE_TRADES: OreTrade[] = [
  { key: 'gems', label: 'gems', value: 24, keep: 1 },
  { key: 'gold', label: 'gold', value: 15, keep: 5 },
  { key: 'copper', label: 'copper', value: 6, keep: 3 },
];

export function orePrice(buyer: Kingdom, ore: OreTrade): number {
  const have = buyer[ore.key] || 0;
  const scarcity = have < 1 ? 1.4 : have > 8 ? 0.7 : 1;
  return ore.value * scarcity;
}

// returns true when a piece of ore changed hands
export function tradeOre(w: World, seller: Kingdom, buyer: Kingdom): boolean {
  if (seller.id === buyer.id || !seller.alive || !buyer.alive) return false;
  shareKnowledge(w, seller, buyer);
  for (const ore of ORE_TRADES) {
    if ((seller[ore.key] || 0) - ore.keep < 1) continue;
    const each = orePrice(buyer, ore) / 3;
    if (buyer.food < each || buyer.wood < each || buyer.stone < each) continue;
    seller[ore.key] = (seller[ore.key] || 0) - 1;
    buyer[ore.key] = (buyer[ore.key] || 0) + 1;
    buyer.food -= each;
    buyer.wood -= each;
    buyer.stone -= each;
    seller.food += each;
    seller.wood += each;
    seller.stone += each;
    addOpinion(w, seller.id, buyer.id, 5);
    pushEvent(w, 'trade', 'A trade ship of ' + seller.name + ' sold ' + ore.label + ' to ' + buyer.name, buyer.cx, buyer.cy, seller.id);
    return true;
  }
  return false;
}
