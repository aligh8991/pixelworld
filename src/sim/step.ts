import { T, R, B, ST, ADULT_AGE, isForestLike } from '../shared/constants';
import { isBoat, isPerson } from '../shared/creatures';
import { updateUnit } from './units';
import { foundingScan, updateKingdoms } from './kingdom';
import { updateExpansion } from './expand';
import { updateDuties } from './duties';
import { updatePorts, updateBoat } from './ports';
import { updateIndustry } from './industry';
import { updateWar } from './war';
import { applyArmour } from './armour';
import { updateSiege } from './siege';
import { updateWeather } from './weather';
import { updateFire } from './fire';
import { updateDisasters } from './disaster';
import { updateMagnet } from './magnet';
import { updateRulers } from './ruler';
import { updatePolitics } from './politics';
import { updateCulture } from './culture';
import { beginStatus, updateStatus } from './status';
import { routineAfter } from './daily';
import { lawOn } from './laws';
import { rebuildGrid, touch } from './world';
import { roadWalk } from './roadwalk';
import type { World } from './world';

// The tick of the game. The tools of the player (the brushes, see brush.ts) and the text of the inspect window and the stats (see inspect.ts) have files of their own;
// they are passed on from here, because this is where the rest of the game and the tests ask for them.
export { applyBrush } from './brush';
export { kingdomInfos, buildStats, inspectAt } from './inspect';

// The laws of life are kept here, around the work of every person (updateUnit), which is where they grow older and grow hungry (the children are carried in kingdom.ts, as a count down in tx):
// - aging off: a grown person or animal keeps the age they had before the tick, so nobody grows old and dies of old age (children still grow up);
// - hunger off: nobody is hungry any more, so nobody starves;
// - births off: a woman who is with child is not, so no child is born.
// Each only touches the one who was there before the work of the tick and is still there after it (see pid in world.ts), never a newborn who took the place of someone who died.
// With the routines, hunting, fishing or crafting law on, the daily routines, the hunts, the fishing and the smithing of the villagers are followed and started right after their work (see daily.ts).
// With all three laws of life on and the other four off (the usual in a bare world) nothing here runs but the checks.
export function step(w: World): void {
  w.tick++;
  w.pathBudget = 14;
  rebuildGrid(w);
  // the rulers and the mayors go about their duties before the people decide what to do, so they never pick a job (see duties.ts)
  updateDuties(w);
  const u = w.units;
  // whoever has a status (stunned, chilled) is noted where they stand, so that what the status does to the walking can be done after they have moved (see status.ts)
  beginStatus(w);
  const aging = lawOn(w, 'aging');
  const births = lawOn(w, 'births');
  const hunger = lawOn(w, 'hunger');
  const routines = lawOn(w, 'routines') || lawOn(w, 'hunting') || lawOn(w, 'fishing') || lawOn(w, 'crafting');
  const plain = aging && births && hunger && !routines;
  // start at a different unit every tick so the shared path budget does not always go to the same people
  const total = u.count;
  const offset = total > 0 ? (w.tick * 37) % total : 0;
  for (let k = 0; k < total; k++) {
    const i = (k + offset) % total;
    if (u.alive[i] === 0) continue;
    if (isBoat(u.kind[i])) {
      updateBoat(w, i);
      continue;
    }
    if (plain) {
      updateUnit(w, i);
      continue;
    }
    const pid = u.pid[i];
    const age = u.age[i];
    const idle = u.state[i] === ST.IDLE;
    updateUnit(w, i);
    if (u.alive[i] === 0 || u.pid[i] !== pid) continue;
    if (!aging && age >= ADULT_AGE) u.age[i] = age;
    if (!hunger) u.hunger[i] = 0;
    if (!births && isPerson(u.kind[i])) u.tx[i] = 0;
    if (routines) routineAfter(w, i, idle);
  }
  // people on a road go a little further than they walked this tick
  roadWalk(w);
  // the stunned and the frozen are held where they were, the chilled are slowed, and the burning burn
  updateStatus(w);
  // the better armour of copper and iron gives back part of the damage taken in the blows of this tick
  applyArmour(w);
  updateMagnet(w);
  // the siege engines of the kingdoms at war roll and strike every tick
  updateSiege(w);
  if (w.tick % 10 === 0) {
    updateKingdoms(w);
    updatePorts(w);
    // families are recorded first, and rulers and mayors are chosen before the economy runs, so their traits count from the first second
    updateCulture(w);
    updateRulers(w);
    updateIndustry(w);
    updateWar(w);
    updatePolitics(w);
    // big villages found daughter villages of the same kingdom, and unhappy villages break away from it
    updateExpansion(w);
  }
  if (w.tick % 20 === 5) foundingScan(w);
  updateWeather(w);
  updateDisasters(w);
  updateFire(w);
  environment(w);
  // and again at the end, for whoever was named ruler or mayor, or crowned, in this very tick: nobody who holds an office is left at work or in the army
  updateDuties(w);
}

function environment(w: World): void {
  const n = w.size;
  const samples = Math.max(8, Math.floor((n * n) / 1500));
  for (let s = 0; s < samples; s++) {
    const idx = w.rng.int(n * n);
    const t = w.type[idx];
    if (isForestLike(t) && w.res[idx] === R.NONE && w.bld[idx] === B.NONE && w.reserved[idx] === 0 && w.rng.chance(0.03)) {
      w.res[idx] = R.TREE;
      touch(w, idx);
    } else if (t === T.LAVA && w.rng.chance(0.02)) {
      w.type[idx] = T.MOUNTAIN;
      w.res[idx] = R.ROCK;
      w.bvar[idx] = 0;
      touch(w, idx);
    }
  }
}
