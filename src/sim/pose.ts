import { T } from '../shared/constants';
import { ROLE } from '../shared/look';
import { isPerson } from '../shared/creatures';
import { isSoldier } from './war';
import { tileOf } from './world';
import { hasStatus, STATUS } from './status';
import { activityName } from './daily';
import type { World } from './world';

// What a person is shown doing besides the work of a job (see ROLE in shared/look.ts), worked out from what is really happening to them, most urgent first:
// in water (a person cannot swim: drowning), frozen, stunned, burning (not a soldier, who keeps his arms in the picture), and then the routine of the day (see daily.ts).
// 0 means no pose: the tool of the job or the plain picture is drawn.
const ROUTINE_POSE: Record<string, number> = {
  'Resting at home': ROLE.REST,
  'Praying at the temple': ROLE.PRAY,
  'Socializing at the tavern': ROLE.TALK,
  Fishing: ROLE.FISH,
  'Hunting game': ROLE.HUNT,
  'Forging armour': ROLE.FORGE,
};

export function poseOf(w: World, i: number): number {
  const u = w.units;
  if (!isPerson(u.kind[i])) return ROLE.NONE;
  if (w.type[tileOf(w, u.x[i], u.y[i])] <= T.OCEAN) return ROLE.DROWN;
  if (hasStatus(w, i, STATUS.FROZEN)) return ROLE.FROZEN;
  if (hasStatus(w, i, STATUS.STUNNED)) return ROLE.STUNNED;
  if (isSoldier(i)) return ROLE.NONE;
  if (hasStatus(w, i, STATUS.BURNING)) return ROLE.BURN;
  return ROUTINE_POSE[activityName(w, i)] || ROLE.NONE;
}
