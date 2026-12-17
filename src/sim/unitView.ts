import { KIND_HP, KIND_DMG, KIND_SPEED, JOB, ST } from '../shared/constants';
import { stageOf, roleOf, ROLE } from '../shared/look';
import type { UnitView } from '../shared/protocol';
import { isSoldier, generalOf } from './war';
import { shopRole } from './units';
import { rulesKingdom } from './ruler';
import type { World } from './world';

// the colour number that means no kingdom (see NEUTRAL_COLOR in render/art/units.ts)
const NO_KINGDOM = 8;

// What the creature window needs about one person or animal. The damage and armour are what the fighting code really uses:
// a soldier hits 2.2 times as hard and takes 40% less, a general hits 30% harder again and takes 30% less than a soldier.
export function buildUnitView(w: World, i: number): UnitView {
  const u = w.units;
  const kind = u.kind[i];
  const person = kind < 4;
  const k = u.kingdom[i];
  const soldier = person && isSoldier(i);
  const general = soldier && k >= 0 && generalOf(k) === i;
  let role = ROLE.NONE;
  if (person) {
    if (soldier) role = ROLE.SOLDIER;
    else if (u.job[i] === JOB.WANDER && u.state[i] === ST.WORK && u.target[i] <= -2) role = shopRole(w, i);
    else role = roleOf(u.job[i], u.state[i]);
  }
  const hp = Math.max(0, Math.ceil(u.hp[i]));
  const damage = KIND_DMG[kind] * (soldier ? 2.2 : 1) * (general ? 1.3 : 1);
  const armor = soldier ? Math.round((1 - 0.6 * (general ? 0.7 : 1)) * 100) : 0;
  return {
    kind,
    sex: u.sex[i],
    stage: stageOf(kind, u.age[i], u.maxAge[i]),
    role,
    look: u.look[i],
    color: k >= 0 && w.kingdoms[k] ? w.kingdoms[k].color : NO_KINGDOM,
    age: Math.floor(u.age[i]),
    maxAge: Math.round(u.maxAge[i]),
    hp,
    maxHp: Math.max(KIND_HP[kind], hp),
    hunger: Math.max(0, Math.min(100, Math.floor(u.hunger[i]))),
    damage: Math.round(damage * 10) / 10,
    armor,
    speed: KIND_SPEED[kind],
    soldier,
    general,
    king: person && rulesKingdom(w, i) >= 0,
    fighting: u.state[i] === ST.FIGHT,
  };
}
