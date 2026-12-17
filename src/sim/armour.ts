import { MAX_UNITS, ST } from '../shared/constants';
import { soldier } from './war';
import { BASE_TAKEN, takenOf } from './arms';
import type { World } from './world';

// The armour of copper and iron. The fighting code takes 0.6 of a blow from a soldier (see hit in units.ts); here, every tick, a soldier who was hurt in a fight
// gets back the share of the damage that his better armour keeps off (see takenOf in arms.ts), so an iron soldier takes 0.46 of a blow in the end.
// Wood armour is the old 0.6 and gives nothing back.
const lastHp = new Float32Array(MAX_UNITS);

export function applyArmour(w: World): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || soldier[i] !== 1) {
      lastHp[i] = 0;
      continue;
    }
    const before = lastHp[i];
    if (u.state[i] === ST.FIGHT && before > 0 && u.hp[i] < before) {
      const kept = 1 - takenOf(w, i) / BASE_TAKEN;
      if (kept > 0) u.hp[i] += (before - u.hp[i]) * kept;
    }
    lastHp[i] = u.hp[i];
  }
}
