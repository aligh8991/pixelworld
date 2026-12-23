import { KIND, MAX_UNITS } from '../shared/constants';
import { lawsOf } from './laws';
import { harmTaken } from './resist';
import { killUnit } from './units';
import { igniteArea } from './fire';
import { cloudsOf, intensity, RAIN, SNOW, HEAT } from './weather';
import { queryNear } from './world';
import type { World } from './world';
import type { Cloud } from './weather';

// Status effects: something that has happened to a person or an animal and lasts a little while. They are not saved with the world, like fire and weather.
// Burning: it hurts every half second and sets fire to the dry ground the one who burns walks on. Rain puts it out. It comes from fire, lightning and meteors.
// Stunned: the one who is stunned stands still for a moment. It comes from lightning, meteors and earthquakes.
// Chilled: the one who is chilled walks slower. It comes from standing in a snow cloud. After ten seconds in the snow a chilled one is frozen: frozen stands still for a few seconds.
// A patch of heat thaws the chilled and the frozen at once.
// The walking itself is in units.ts, so it is not changed there: the positions of everyone who has a status are noted before the people move (see beginStatus), and afterwards
// (see updateStatus) the stunned and the frozen are put back where they stood, and the chilled are brought back to a part of the way they went.
// It never touches the random numbers of the world except to set fire to the ground, and without any status or snow it does nothing.
export const STATUS = { BURNING: 0, STUNNED: 1, CHILLED: 2, FROZEN: 3 };
export const STATUS_NAMES = ['burning', 'stunned', 'chilled', 'frozen'];
const COUNT = 4;

// the harm of burning every half second, before the blessed and the cursed are counted (see harmTaken in resist.ts)
export const BURN_DAMAGE = 2;
// the share of the way that a chilled person still walks
export const CHILL_SLOW = 0.6;
// how long the cold of a snow cloud lasts after the person has left it, in ticks, and how many half seconds in the snow freeze a person, and how long the freezing lasts
export const CHILL_TICKS = 15;
const FREEZE_AFTER = 20;
export const FREEZE_TICKS = 40;

interface State {
  // the person number whose statuses this place in the list holds
  pid: Int32Array;
  // the tick until which each status lasts, four for every place
  until: Int32Array;
  // half seconds spent in the snow
  cold: Uint8Array;
  px: Float32Array;
  py: Float32Array;
  // the tick at which the position was noted
  seen: Int32Array;
  active: Set<number>;
}

const states = new WeakMap<World, State>();

function stateOf(w: World, create: boolean): State | undefined {
  let s = states.get(w);
  if (!s && create) {
    s = {
      pid: new Int32Array(MAX_UNITS),
      until: new Int32Array(MAX_UNITS * COUNT),
      cold: new Uint8Array(MAX_UNITS),
      px: new Float32Array(MAX_UNITS),
      py: new Float32Array(MAX_UNITS),
      seen: new Int32Array(MAX_UNITS).fill(-1),
      active: new Set<number>(),
    };
    states.set(w, s);
  }
  return s;
}

// makes sure the record of this place belongs to whoever stands there now
function claim(w: World, s: State, i: number): void {
  const pid = w.units.pid[i];
  if (s.pid[i] === pid) return;
  s.pid[i] = pid;
  for (let k = 0; k < COUNT; k++) s.until[i * COUNT + k] = 0;
  s.cold[i] = 0;
  s.seen[i] = -1;
}

// gives a status for this many ticks (a status that is there already is made to last at least as long)
export function setStatus(w: World, i: number, kind: number, ticks: number): void {
  if (i < 0 || i >= w.units.count || w.units.alive[i] === 0 || w.units.kind[i] >= KIND.FISHBOAT) return;
  const s = stateOf(w, true) as State;
  claim(w, s, i);
  const at = i * COUNT + kind;
  s.until[at] = Math.max(s.until[at], w.tick + ticks);
  s.active.add(i);
}

export function hasStatus(w: World, i: number, kind: number): boolean {
  const s = stateOf(w, false);
  if (!s || i < 0 || i >= w.units.count || s.pid[i] !== w.units.pid[i]) return false;
  return s.until[i * COUNT + kind] > w.tick;
}

// the statuses of a person, by name, for the screen
export function statusNames(w: World, i: number): string[] {
  const out: string[] = [];
  for (let k = 0; k < COUNT; k++) if (hasStatus(w, i, k)) out.push(STATUS_NAMES[k]);
  return out;
}

// Called before the people move: notes where everyone who has a status stands.
export function beginStatus(w: World): void {
  const s = stateOf(w, false);
  if (!s || s.active.size === 0) return;
  const u = w.units;
  s.active.forEach((i) => {
    if (u.alive[i] === 0) return;
    s.px[i] = u.x[i];
    s.py[i] = u.y[i];
    s.seen[i] = w.tick;
  });
}

function under(list: Cloud[], kind: number, x: number, y: number): boolean {
  for (const c of list) if (c.kind === kind && Math.hypot(c.x - x, c.y - y) <= c.r * 0.9 && intensity(c) > 0.3) return true;
  return false;
}

// whether a snow cloud is over the world at all
function snowing(w: World): boolean {
  for (const c of cloudsOf(w)) if (c.kind === SNOW) return true;
  return false;
}

// every half second the people in a snow cloud take the cold
function coldPass(w: World, s: State, touched: Set<number>): void {
  if (!lawsOf(w).weather) return;
  const u = w.units;
  for (const c of cloudsOf(w)) {
    if (c.kind !== SNOW || intensity(c) <= 0.3) continue;
    queryNear(w, c.x, c.y, c.r * 0.9, (j: number) => {
      if (u.alive[j] === 0 || u.kind[j] >= KIND.FISHBOAT || Math.hypot(u.x[j] - c.x, u.y[j] - c.y) > c.r * 0.9) return;
      setStatus(w, j, STATUS.CHILLED, CHILL_TICKS);
      touched.add(j);
      if (s.cold[j] < 255) s.cold[j]++;
      if (s.cold[j] >= FREEZE_AFTER) {
        setStatus(w, j, STATUS.FROZEN, FREEZE_TICKS);
        s.cold[j] = 0;
      }
    });
  }
}

// Called after the people have moved, every tick.
export function updateStatus(w: World): void {
  let s = stateOf(w, false);
  if (!s) {
    // nobody has a status yet: only a snow cloud can give the first one, and only every half second
    if (w.tick % 5 !== 0 || !snowing(w)) return;
    s = stateOf(w, true) as State;
  }
  const u = w.units;
  const pass = w.tick % 5 === 0;
  const touched = new Set<number>();
  if (pass) coldPass(w, s, touched);
  if (s.active.size === 0) return;
  const harm = lawsOf(w).harm;
  const clouds = cloudsOf(w);
  const gone: number[] = [];
  s.active.forEach((i) => {
    if (u.alive[i] === 0 || s.pid[i] !== u.pid[i]) {
      gone.push(i);
      return;
    }
    const t = w.tick;
    const at = i * COUNT;
    if (pass && clouds.length > 0 && (s.until[at + STATUS.CHILLED] > t || s.until[at + STATUS.FROZEN] > t || s.cold[i] > 0) && under(clouds, HEAT, u.x[i], u.y[i])) {
      // a patch of heat thaws them
      s.until[at + STATUS.CHILLED] = 0;
      s.until[at + STATUS.FROZEN] = 0;
      s.cold[i] = 0;
    }
    if (pass && !touched.has(i) && s.cold[i] > 0) s.cold[i]--;
    const stopped = s.until[at + STATUS.STUNNED] > t || s.until[at + STATUS.FROZEN] > t;
    const chilled = s.until[at + STATUS.CHILLED] > t;
    if (s.seen[i] === t && (stopped || chilled)) {
      if (stopped) {
        u.x[i] = s.px[i];
        u.y[i] = s.py[i];
        u.moving[i] = 0;
      } else {
        u.x[i] = s.px[i] + (u.x[i] - s.px[i]) * CHILL_SLOW;
        u.y[i] = s.py[i] + (u.y[i] - s.py[i]) * CHILL_SLOW;
      }
    }
    if (pass && s.until[at + STATUS.BURNING] > t) {
      if (under(clouds, RAIN, u.x[i], u.y[i])) {
        // the rain puts it out
        s.until[at + STATUS.BURNING] = 0;
      } else {
        if (harm) {
          u.hp[i] -= harmTaken(w, i, BURN_DAMAGE);
          if (u.hp[i] <= 0) {
            killUnit(w, i, 'fire');
            gone.push(i);
            return;
          }
        }
        // someone on fire sets the dry ground where they walk alight, once a second
        if (w.tick % 10 === 0) igniteArea(w, u.x[i], u.y[i], 0.6);
      }
    }
    let any = s.cold[i] > 0;
    for (let k = 0; k < COUNT; k++) if (s.until[at + k] > t) any = true;
    if (!any) gone.push(i);
  });
  for (const i of gone) s.active.delete(i);
}
