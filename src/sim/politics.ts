import { B, R, T, ADULT_AGE } from '../shared/constants';
import { TRAIT } from '../shared/traits';
import { createKingdom } from './kingdom';
import { releaseJob } from './units';
import { pushEvent, touch } from './world';
import type { World, Kingdom } from './world';
import { rulerOf } from './ruler';
import { lawsOf } from './laws';
import { atWar, declareWar, makePeace, enemiesOf, warReady, soldier } from './war';
import { allied, setAlliance, alliesOf, opinionOf, addOpinion } from './relations';
import { sameKingdom } from './kingdoms';
import { modsOf, hasTrait } from './traits';

// Diplomacy and rebellions.
// The player's buttons (war, peace, alliance, rebellion) always work and act on the kingdom that was inspected: war and alliance on the nearest other kingdom that is not already an enemy or an ally,
// peace and ending alliances on all of them. With the politics law on, kingdoms also act on their own, every ten seconds of game time:
// near kingdoms form opinions of each other (kind and wise rulers are liked, greedy ones are not, neighbors rub against each other, trade helps),
// a pair that likes each other enough becomes allies (at most three alliances each), allies who come to dislike each other part ways, and a pair that dislikes each other may go to war.
// The diplomacy stat of a ruler (see traits.ts: charismatic and hotheaded rulers) sways it too: 20 points of liking for each 1.0 above or below the plain value,
// and a hotheaded ruler makes the chance of a war between rivals greater, up to half as much again, a charismatic one smaller.
// A kingdom whose people are unhappy may rebel. In a rebellion the ambitious are the first to go with the rebels and the loyal the last.
// Villages of the same kingdom are not allies, they are one kingdom: they have no opinions of each other, never part ways and never make or end an alliance (their alliance is only how the war code sees them).
export const ALLY_AT = 12;
export const PART_AT = -5;
export const RIVALS_AT = -15;
export const MAX_ALLIES = 3;
export const REBEL_BELOW = 25;
export const REBEL_MIN_POP = 16;
export const REBEL_SHARE = 0.35;
export const REBEL_COOLDOWN = 3000;
const DIPLOMACY_WEIGHT = 20;

const lastRebellion = new WeakMap<World, Map<number, number>>();

// when each kingdom last had a rebellion, as a list of [kingdom, tick]; saved with the world
export function exportRebellions(w: World): number[][] {
  const out: number[][] = [];
  const map = lastRebellion.get(w);
  if (map) map.forEach((tick: number, id: number) => out.push([id, tick]));
  return out;
}

export function importRebellions(w: World, list: number[][]): void {
  const map = new Map<number, number>();
  for (const p of list) map.set(p[0], p[1]);
  lastRebellion.set(w, map);
}

function note(w: World, kd: Kingdom, text: string): void {
  pushEvent(w, 'info', text, kd.cx, kd.cy, kd.id);
}

function nearest(w: World, id: number, ok: (other: number) => boolean): number {
  const a = w.kingdoms[id];
  let best = -1;
  let bd = 1e9;
  for (const k of w.kingdoms) {
    if (!k.alive || k.id === id || !ok(k.id)) continue;
    const d = Math.hypot(k.cx - a.cx, k.cy - a.cy);
    if (d < bd) {
      bd = d;
      best = k.id;
    }
  }
  return best;
}

function living(w: World, id: number): Kingdom | null {
  const kd = w.kingdoms[id];
  return kd && kd.alive ? kd : null;
}

// the player sends a kingdom to war with the nearest kingdom it is not fighting yet (an ally is dropped as an ally first); the other villages of its own kingdom are not asked, since they never fight each other
export function playerWar(w: World, id: number): boolean {
  const a = living(w, id);
  if (!a) return false;
  const t = nearest(w, id, (o) => !atWar(id, o) && !sameKingdom(w, id, o));
  if (t < 0) {
    note(w, a, a.name + ' has no one left to fight');
    return false;
  }
  return declareWar(w, id, t, a.name + ' declared war on ' + w.kingdoms[t].name);
}

// the player ends every war of a kingdom; returns how many ended
export function playerPeace(w: World, id: number): number {
  const a = living(w, id);
  if (!a) return 0;
  let ended = 0;
  for (const f of enemiesOf(id)) {
    const b = w.kingdoms[f];
    if (b && b.alive && makePeace(w, id, f, a.name + ' and ' + b.name + ' made peace')) ended++;
  }
  if (ended === 0) note(w, a, a.name + ' is not at war');
  return ended;
}

// the player allies a kingdom with the nearest kingdom that is neither an enemy nor an ally yet (the other villages of its own kingdom are not asked)
export function playerAlly(w: World, id: number): boolean {
  const a = living(w, id);
  if (!a) return false;
  const t = nearest(w, id, (o) => !atWar(id, o) && !allied(w, id, o) && !sameKingdom(w, id, o));
  if (t < 0) {
    note(w, a, a.name + ' has no one to ally with');
    return false;
  }
  setAlliance(w, id, t, true);
  addOpinion(w, id, t, 20);
  pushEvent(w, 'alliance', a.name + ' and ' + w.kingdoms[t].name + ' formed an alliance', a.cx, a.cy, id);
  return true;
}

// the player ends every alliance of a kingdom, except the bond of the villages of one kingdom; returns how many ended
export function playerUnally(w: World, id: number): number {
  const a = living(w, id);
  if (!a) return 0;
  let ended = 0;
  for (const o of alliesOf(w, id)) {
    if (sameKingdom(w, id, o)) continue;
    setAlliance(w, id, o, false);
    addOpinion(w, id, o, -20);
    ended++;
    pushEvent(w, 'alliance', 'The alliance of ' + a.name + ' and ' + w.kingdoms[o].name + ' ended', a.cx, a.cy, id);
  }
  if (ended === 0) note(w, a, a.name + ' has no allies');
  return ended;
}

// who goes with the rebels first: the ambitious, then everyone else, and the loyal last
function leaning(w: World, i: number): number {
  if (hasTrait(w, i, TRAIT.LOYAL)) return 1;
  if (hasTrait(w, i, TRAIT.AMBITIOUS)) return -1;
  return 0;
}

// A rebellion: about a third of the grown-ups (never the ruler) settle on the far side of the kingdom's land, take the ground around them and the same share of its supplies,
// and found a kingdom of their own that is at war with the old one. The men take up arms. It needs at least 6 grown-ups and some free ground 9 to 16 tiles from the center.
// The ambitious go first, the loyal last, and of equal kind those nearest the new village.
export function startRebellion(w: World, id: number): boolean {
  const kd = living(w, id);
  if (!kd) return false;
  const n = w.size;
  const u = w.units;
  const ruler = rulerOf(w, id);
  const cands: number[] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] < 4 && u.kingdom[i] === id && u.age[i] >= ADULT_AGE && !(ruler && ruler.unit === i)) cands.push(i);
  }
  if (cands.length < 6) {
    note(w, kd, kd.name + ' is too small to rebel');
    return false;
  }
  let site = -1;
  let bestScore = -1;
  for (let dy = -16; dy <= 16; dy++) {
    for (let dx = -16; dx <= 16; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      const d = Math.hypot(dx, dy);
      if (d < 9 || d > 16 || x < 3 || y < 3 || x >= n - 3 || y >= n - 3) continue;
      const idx = y * n + x;
      const t = w.type[idx];
      if (w.owner[idx] !== id || w.bld[idx] !== B.NONE || t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN || t === T.SWAMP) continue;
      let clear = true;
      for (let j = -2; j <= 2 && clear; j++) {
        for (let i = -2; i <= 2; i++) {
          if (w.bld[(y + j) * n + x + i] !== B.NONE) {
            clear = false;
            break;
          }
        }
      }
      if (!clear) continue;
      const score = d + w.rng.next() * 3;
      if (score > bestScore) {
        bestScore = score;
        site = idx;
      }
    }
  }
  if (site < 0) {
    note(w, kd, kd.name + ' has no free ground for a rebellion');
    return false;
  }
  const sx = site % n;
  const sy = (site - sx) / n;
  const rebel = createKingdom(w, kd.race, sx, sy);
  w.bld[site] = B.CENTER;
  w.res[site] = R.NONE;
  w.owner[site] = rebel.id;
  touch(w, site);
  for (let y = Math.max(0, sy - 5); y <= Math.min(n - 1, sy + 5); y++) {
    for (let x = Math.max(0, sx - 5); x <= Math.min(n - 1, sx + 5); x++) {
      const idx = y * n + x;
      if (w.owner[idx] === id && w.bld[idx] === B.NONE && Math.hypot(x - sx, y - sy) <= 5) {
        w.owner[idx] = rebel.id;
        touch(w, idx);
      }
    }
  }
  for (const r of ['food', 'wood', 'stone', 'iron'] as const) {
    const take = kd[r] * REBEL_SHARE;
    kd[r] -= take;
    rebel[r] += take;
  }
  addOpinion(w, id, rebel.id, -30);
  const map = lastRebellion.get(w) || new Map<number, number>();
  map.set(id, w.tick);
  lastRebellion.set(w, map);
  pushEvent(w, 'rebel', rebel.name + ' rose in rebellion against ' + kd.name, sx, sy, rebel.id);
  // the war comes before the men take up arms, because it makes sure the war records belong to this world
  declareWar(w, id, rebel.id, kd.name + ' is at war with the rebels of ' + rebel.name);
  cands.sort((p, q) => leaning(w, p) - leaning(w, q) || Math.hypot(u.x[p] - sx, u.y[p] - sy) - Math.hypot(u.x[q] - sx, u.y[q] - sy));
  const count = Math.max(3, Math.floor(cands.length * REBEL_SHARE));
  for (let k = 0; k < count; k++) {
    const m = cands[k];
    releaseJob(w, m);
    u.kingdom[m] = rebel.id;
    u.x[m] = sx + 0.5 + w.rng.range(-1, 1);
    u.y[m] = sy + 0.5 + w.rng.range(-1, 1);
    u.state[m] = 0;
    u.path[m] = null;
    u.timer[m] = 0;
    soldier[m] = u.sex[m] === 0 ? 1 : 0;
  }
  rebel.pop = count;
  return true;
}

// the diplomacy stat of the ruler of a kingdom (1 is the plain value, and also what a kingdom with no ruler has)
function temper(w: World, id: number): number {
  const r = rulerOf(w, id);
  return r ? modsOf(w, r.unit).diplomacy : 1;
}

// how much a ruler is liked by other kingdoms: by the trait of the ruler, and by how well they get on with others
function bias(w: World, id: number): number {
  const r = rulerOf(w, id);
  if (!r) return 0;
  const manner = (temper(w, id) - 1) * DIPLOMACY_WEIGHT;
  if (r.trait === 'kind') return 10 + manner;
  if (r.trait === 'wise') return 6 + manner;
  if (r.trait === 'greedy') return -10 + manner;
  return 2 + manner;
}

// the lines the inspect window shows about a kingdom's allies and enemies (the other villages of its own kingdom are not allies)
export function politicsLines(w: World, kd: Kingdom): string[] {
  const out: string[] = [];
  const friends = alliesOf(w, kd.id).filter((o) => w.kingdoms[o] && w.kingdoms[o].alive && !sameKingdom(w, kd.id, o)).map((o) => w.kingdoms[o].name);
  if (friends.length > 0) out.push('Allies: ' + friends.join(', '));
  const foes = enemiesOf(kd.id).filter((o) => w.kingdoms[o] && w.kingdoms[o].alive).map((o) => w.kingdoms[o].name);
  if (foes.length > 0) out.push('At war with: ' + foes.join(', '));
  return out;
}

// Called every second of game time; it acts every ten seconds, and only with the politics law on.
export function updatePolitics(w: World): void {
  if (!lawsOf(w).politics || w.tick % 100 !== 0) return;
  const K = w.kingdoms.length;
  for (let a = 0; a < K; a++) {
    const ka = w.kingdoms[a];
    if (!ka.alive) continue;
    for (let b = a + 1; b < K; b++) {
      const kb = w.kingdoms[b];
      if (!kb.alive) continue;
      // villages of one kingdom are not two kingdoms: no opinions, no alliance to end or to make
      if (sameKingdom(w, a, b)) continue;
      const d = Math.hypot(ka.cx - kb.cx, ka.cy - kb.cy);
      if (d >= 70) continue;
      if (atWar(a, b)) {
        addOpinion(w, a, b, -2);
        continue;
      }
      const baseline = bias(w, a) + bias(w, b) - (d < 35 ? 5 : 0);
      addOpinion(w, a, b, (baseline - opinionOf(w, a, b)) * 0.05);
      const op = opinionOf(w, a, b);
      if (allied(w, a, b)) {
        if (op <= PART_AT) {
          setAlliance(w, a, b, false);
          pushEvent(w, 'alliance', 'The alliance of ' + ka.name + ' and ' + kb.name + ' ended', ka.cx, ka.cy, a);
        }
      } else if (op >= ALLY_AT && alliesOf(w, a).length < MAX_ALLIES && alliesOf(w, b).length < MAX_ALLIES) {
        setAlliance(w, a, b, true);
        pushEvent(w, 'alliance', ka.name + ' and ' + kb.name + ' formed an alliance', ka.cx, ka.cy, a);
      } else if (op <= RIVALS_AT && warReady(w, a, b) && w.rng.chance(0.02 * (2 - Math.min(temper(w, a), temper(w, b))))) {
        declareWar(w, a, b, ka.name + ' declared war on ' + kb.name + ', its old rival');
      }
    }
  }
  const map = lastRebellion.get(w) || new Map<number, number>();
  lastRebellion.set(w, map);
  for (const kd of w.kingdoms) {
    if (!kd.alive || kd.pop < REBEL_MIN_POP || kd.popularity >= REBEL_BELOW) continue;
    const last = map.get(kd.id);
    if (last !== undefined && w.tick - last < REBEL_COOLDOWN) continue;
    if (w.rng.chance(0.02)) startRebellion(w, kd.id);
  }
}
