import { KIND_HP, KIND_DMG, KIND_SPEED, ST, JOB_NAMES } from '../shared/constants';
import { isPerson } from '../shared/creatures';
import { stageOf, ROLE } from '../shared/look';
import { TRAITS, GENE_COUNT, TRAIT_FOUNDER_FLAG } from '../shared/traits';
import type { UnitView } from '../shared/protocol';
import { isSoldier, generalOf } from './war';
import { rulesKingdom } from './ruler';
import { frameGear, baseRole, gearBits } from './gear';
import { attackOf, takenOf } from './arms';
import { hasTrait, geneLevel } from './traits';
import { moodScore, moodWord } from './culture';
import { activityName, shiftName } from './daily';
import type { World } from './world';

// the colour number that means no kingdom (see NEUTRAL_COLOR in render/art/units.ts)
const NO_KINGDOM = 8;

// what a creature is doing now, in a word or two: for a person, also the routine he is on (see daily.ts) or the shift he is working at a shop
function taskOf(w: World, i: number): string {
  const u = w.units;
  const st = u.state[i];
  if (!isPerson(u.kind[i])) return st === ST.FIGHT ? 'Hunting' : st === ST.FLEE ? 'Fleeing' : st === ST.WALK ? 'Wandering' : 'Resting';
  if (st === ST.FIGHT) return 'Fighting';
  if (rulesKingdom(w, i) >= 0) return 'Ruling';
  if (isSoldier(i)) return 'Soldier';
  const doing = activityName(w, i) || shiftName(w, i);
  if (doing) return doing;
  return JOB_NAMES[u.job[i]] || 'Idle';
}

// What the creature window needs about one person or animal. The damage and armour are what the fighting code really uses:
// a soldier hits 2.2 times as hard as a villager, by his weapon and the metal of his kingdom (see arms.ts), and takes 0.6 of a blow in wood, 0.54 in copper and 0.46 in iron;
// a general hits 30% harder again and takes 30% less than a soldier. A person also comes with their traits and genes (see shared/traits.ts) and their mood.
export function buildUnitView(w: World, i: number): UnitView {
  const u = w.units;
  const kind = u.kind[i];
  const person = isPerson(kind);
  const k = u.kingdom[i];
  const soldier = person && isSoldier(i);
  const general = soldier && k >= 0 && generalOf(k) === i;
  const role = person ? baseRole(w, i) : ROLE.NONE;
  const gear = person ? gearBits(w, i, frameGear(w), role) : 0;
  const hp = Math.max(0, Math.ceil(u.hp[i]));
  const damage = KIND_DMG[kind] * (soldier ? 2.2 * attackOf(w, i) : 1) * (general ? 1.3 : 1);
  const armor = soldier ? Math.round((1 - takenOf(w, i) * (general ? 0.7 : 1)) * 100) : 0;
  const view: UnitView = {
    kind,
    sex: u.sex[i],
    stage: stageOf(kind, u.age[i], u.maxAge[i]),
    role,
    gear,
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
    task: taskOf(w, i),
  };
  if (person) {
    view.traits = TRAITS.filter((t) => hasTrait(w, i, t.id)).map((t) => t.id);
    view.genes = [];
    for (let g = 0; g < GENE_COUNT; g++) view.genes.push(geneLevel(w, i, g));
    view.founder = (u.traits[i] & TRAIT_FOUNDER_FLAG) !== 0;
    view.mood = Math.max(0, Math.min(100, Math.round(moodScore(w, i))));
    view.moodWord = moodWord(w, i);
  }
  return view;
}
