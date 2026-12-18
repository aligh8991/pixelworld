import { KIND, ADULT_AGE, MAX_UNITS } from '../shared/constants';
import { FX } from '../shared/fx';
import { BX } from '../shared/buildings';
import { builtCounts } from './industry';
import { killUnit, releaseJob } from './units';
import { pushEvent, touch } from './world';
import { wreck } from './rebuild';
import { allied, setAlliance, alliesOf } from './relations';
import { sameKingdom } from './kingdoms';
import { pushFx } from './fx';
import { attackOf } from './arms';
import type { World, Kingdom } from './world';

// soldier[i] is 1 for a villager who has joined the army. Every village has its own army. Soldiers, wars, sieges and calm times are saved with the world (see exportWar).
export const soldier = new Uint8Array(MAX_UNITS);
// wiped counts the wars that ended because one of the two kingdoms was wiped out
export const warStats = { declared: 0, peace: 0, tribute: 0, kills: 0, wrecked: 0, captured: 0, wiped: 0 };

const wars: Map<number, number> = new Map();
const siege: Map<number, number> = new Map();
const calm: Map<number, number> = new Map();
// how many each side has lost in a war: [the lower kingdom number, the higher one]. They are not saved, so a loaded war counts from the load.
const deaths: Map<number, number[]> = new Map();
// A kingdom plots a war for a minute before it declares it; the plot is in the open, so the player can stop it. Plots are not saved.
interface Plot {
  from: number;
  to: number;
  start: number;
  ends: number;
}
const plots: Map<number, Plot> = new Map();
// How far an attacking kingdom has come in taking a village, from 0 to 100: the key is attacker * 256 + defender. Not saved: a loaded siege starts again.
const capture: Map<number, number> = new Map();
// the sieges that have been announced, so the message comes once
const announced: Set<number> = new Set();
// Each army has a general: its strongest soldier. He is chosen again whenever there is none, so generals are not saved with the world.
// In a war the army gathers around him before it marches: gathered is true once most of the soldiers are near him and the army is strong enough (or after a wait), and stays true until the war ends.
const generals: Map<number, number> = new Map();
const gathered: Map<number, boolean> = new Map();
const rallyFrom: Map<number, number> = new Map();
// kingdoms whose army has lost its general and is running for home, until this tick
const routUntil: Map<number, number> = new Map();
let current: World | null = null;

const WAR_SEC = 600;
const CALM_SEC = 360;
const PLOT_TICKS = 600;
// after a plot is stopped, the two kingdoms do not plot against each other again for two minutes
const PLOT_CALM_TICKS = 1200;
const RALLY_RADIUS = 10;
const RALLY_SHARE = 0.6;
// an army this strong, as a share of the size its kingdom aims for, is ready to march; a weaker one waits for more soldiers
const READY_SHARE = 0.7;
const RALLY_WAIT = 600;
// how long a weak army waits for more soldiers before it marches anyway
const MUSTER_WAIT = 1500;
const COMMAND_RADIUS = 8;
const ROUT_TICKS = 150;
const MAX_ARMY = 24;
// a village needs at least this many attackers at its center to be besieged; every defender counts for one and a half, a watchtower for one and an archer tower for two
const SIEGE_MIN = 3;
const DEFENDER_WEIGHT = 1.5;
// capture points gained each second for every attacker the defence does not cancel (at most ten count), and lost each second when the siege weakens or stops
const CAPTURE_GAIN = 1.2;
const CAPTURE_DECAY = 3;
const CAPTURE_IDLE_DECAY = 2;

function key(a: number, b: number): number {
  return a < b ? a * 256 + b : b * 256 + a;
}

export function isSoldier(i: number): boolean {
  return soldier[i] === 1;
}

export function atWar(a: number, b: number): boolean {
  return wars.has(key(a, b));
}

export function enemiesOf(id: number): number[] {
  const out: number[] = [];
  wars.forEach((_t: number, k: number) => {
    const a = k >> 8;
    const b = k & 255;
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  });
  return out;
}

// how many soldiers a village aims to have: one for every eight people, at most 24
export function armyTarget(kd: Kingdom): number {
  return Math.min(MAX_ARMY, Math.floor(kd.pop / 8));
}

// how many soldiers a village has right now
export function armySize(w: World, kingdom: number): number {
  const u = w.units;
  let n = 0;
  for (let i = 0; i < u.count; i++) if (u.alive[i] === 1 && soldier[i] === 1 && u.kingdom[i] === kingdom) n++;
  return n;
}

// how far the attacking kingdom has come in taking the village of the defending one, from 0 to 100
export function captureOf(attacker: number, defender: number): number {
  return Math.round(capture.get(attacker * 256 + defender) || 0);
}

// the unit number of a kingdom's general, or -1
export function generalOf(kingdom: number): number {
  const g = generals.get(kingdom);
  return g === undefined ? -1 : g;
}

// false while the army of this kingdom is still gathering around its general before it marches
export function armyGathered(kingdom: number): boolean {
  return gathered.get(kingdom) !== false;
}

// true while the army of this kingdom is scattered and running home after its general fell
export function isRouting(w: World, kingdom: number): boolean {
  const until = routUntil.get(kingdom);
  return until !== undefined && w.tick < until;
}

// How much harder a soldier hits: by his weapon and the metal of his kingdom (see arms.ts), the general by 30% more, the soldiers near him by 15% more.
export function commandBonus(w: World, i: number): number {
  const u = w.units;
  const power = attackOf(w, i);
  const g = generalOf(u.kingdom[i]);
  if (g < 0) return power;
  if (g === i) return 1.3 * power;
  return (Math.hypot(u.x[g] - u.x[i], u.y[g] - u.y[i]) < COMMAND_RADIUS ? 1.15 : 1) * power;
}

// a soldier or villager of this kingdom has died in war: it counts against the kingdom in every war it is fighting
export function noteDeath(kingdom: number): void {
  wars.forEach((_t: number, k: number) => {
    const a = k >> 8;
    const b = k & 255;
    if (a !== kingdom && b !== kingdom) return;
    let d = deaths.get(k);
    if (!d) {
      d = [0, 0];
      deaths.set(k, d);
    }
    d[a === kingdom ? 0 : 1]++;
  });
}

export interface WarInfo {
  a: number;
  b: number;
  start: number;
  deadA: number;
  deadB: number;
}

// every war going on: the two sides (a is the lower kingdom number), the tick it began, and how many each side has lost
export function warList(w: World): WarInfo[] {
  own(w);
  const out: WarInfo[] = [];
  wars.forEach((start: number, k: number) => {
    const d = deaths.get(k) || [0, 0];
    out.push({ a: k >> 8, b: k & 255, start, deadA: d[0], deadB: d[1] });
  });
  return out;
}

export interface PlotInfo {
  from: number;
  to: number;
  start: number;
  ends: number;
}

// every war being plotted: who plots against whom, and when the war will be declared
export function plotList(w: World): PlotInfo[] {
  own(w);
  const out: PlotInfo[] = [];
  plots.forEach((p: Plot) => out.push({ from: p.from, to: p.to, start: p.start, ends: p.ends }));
  return out;
}

// One kingdom starts to plot a war against another. Nothing happens if they are at war already, one of them is gone, a plot is going on, or they are villages of one kingdom.
export function plotWar(w: World, from: number, to: number): boolean {
  own(w);
  const kf = w.kingdoms[from];
  const kt = w.kingdoms[to];
  if (from === to || !kf || !kt || !kf.alive || !kt.alive || sameKingdom(w, from, to) || atWar(from, to) || plots.has(key(from, to))) return false;
  plots.set(key(from, to), { from, to, start: w.tick, ends: w.tick + PLOT_TICKS });
  pushEvent(w, 'war', kf.name + ' is plotting war against ' + kt.name, kf.cx, kf.cy, from);
  return true;
}

// the player (or anything else) stops a plot; the two kingdoms leave each other alone for two minutes
export function cancelPlot(w: World, a: number, b: number): boolean {
  own(w);
  if (!plots.delete(key(a, b))) return false;
  calm.set(key(a, b), Math.max(calm.get(key(a, b)) || 0, w.tick + PLOT_CALM_TICKS));
  return true;
}

function forgetCommand(k: number): void {
  generals.delete(k);
  gathered.delete(k);
  rallyFrom.delete(k);
}

// Makes sure the war records belong to this world; they are cleared when a different world starts.
function own(w: World): void {
  if (current !== w) {
    current = w;
    wars.clear();
    siege.clear();
    calm.clear();
    deaths.clear();
    plots.clear();
    capture.clear();
    announced.clear();
    generals.clear();
    gathered.clear();
    rallyFrom.clear();
    routUntil.clear();
    soldier.fill(0);
  }
}

function listOf(m: Map<number, number>): number[][] {
  const out: number[][] = [];
  m.forEach((v: number, k: number) => out.push([k, v]));
  return out;
}

// the wars, sieges and calm times as lists of [pair key, tick], and the soldiers as a list of unit numbers
export function exportWar(w: World): { wars: number[][]; siege: number[][]; calm: number[][]; soldiers: number[] } {
  own(w);
  const soldiers: number[] = [];
  for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && soldier[i] === 1) soldiers.push(i);
  return { wars: listOf(wars), siege: listOf(siege), calm: listOf(calm), soldiers };
}

export function importWar(w: World, d: { wars: number[][]; siege: number[][]; calm: number[][]; soldiers: number[] }): void {
  current = w;
  wars.clear();
  siege.clear();
  calm.clear();
  deaths.clear();
  plots.clear();
  capture.clear();
  announced.clear();
  generals.clear();
  gathered.clear();
  rallyFrom.clear();
  routUntil.clear();
  soldier.fill(0);
  for (const p of d.wars) wars.set(p[0], p[1]);
  for (const p of d.siege) siege.set(p[0], p[1]);
  for (const p of d.calm) calm.set(p[0], p[1]);
  for (const i of d.soldiers) soldier[i] = 1;
}

function endWar(w: World, a: number, b: number, text: string, kind: string): void {
  wars.delete(key(a, b));
  siege.delete(key(a, b));
  deaths.delete(key(a, b));
  capture.delete(a * 256 + b);
  capture.delete(b * 256 + a);
  announced.delete(a * 256 + b);
  announced.delete(b * 256 + a);
  calm.set(key(a, b), w.tick + CALM_SEC * 10);
  const ka = w.kingdoms[a];
  pushEvent(w, kind, text, ka.cx, ka.cy, a);
}

// War starts between two kingdoms. An alliance between them ends, and the allies of each side join it, unless they are allied with the other side as well.
// Villages of one kingdom never go to war with each other; they join each other's wars as allies.
export function declareWar(w: World, a: number, b: number, text?: string): boolean {
  own(w);
  const ka = w.kingdoms[a];
  const kb = w.kingdoms[b];
  if (a === b || !ka || !kb || !ka.alive || !kb.alive || sameKingdom(w, a, b) || atWar(a, b)) return false;
  if (allied(w, a, b)) setAlliance(w, a, b, false);
  plots.delete(key(a, b));
  wars.set(key(a, b), w.tick);
  warStats.declared++;
  pushEvent(w, 'war', text || ka.name + ' and ' + kb.name + ' went to war', ka.cx, ka.cy, a);
  const sides = [[a, b], [b, a]];
  for (const side of sides) {
    for (const c of alliesOf(w, side[0])) {
      const kc = w.kingdoms[c];
      if (c === side[1] || !kc || !kc.alive || atWar(c, side[1]) || allied(w, c, side[1])) continue;
      wars.set(key(c, side[1]), w.tick);
      pushEvent(w, 'war', kc.name + ' joined ' + w.kingdoms[side[0]].name + ' against ' + w.kingdoms[side[1]].name, kc.cx, kc.cy, c);
    }
  }
  return true;
}

// The war between two kingdoms ends in peace, and they stay out of each other's way for six minutes.
export function makePeace(w: World, a: number, b: number, text?: string): boolean {
  own(w);
  const ka = w.kingdoms[a];
  const kb = w.kingdoms[b];
  if (!ka || !kb || !atWar(a, b)) return false;
  warStats.peace++;
  endWar(w, a, b, text || ka.name + ' and ' + kb.name + ' made peace', 'peace');
  return true;
}

// Two kingdoms could fight now: six minutes since their last war and at least three soldiers each.
export function warReady(w: World, a: number, b: number): boolean {
  own(w);
  if (atWar(a, b) || w.tick < (calm.get(key(a, b)) || 0)) return false;
  let ca = 0;
  let cb = 0;
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || soldier[i] !== 1) continue;
    if (u.kingdom[i] === a) ca++;
    else if (u.kingdom[i] === b) cb++;
  }
  return ca >= 3 && cb >= 3;
}

// The winner takes the outer land of the loser on its side, except ground close to a building.
function takeLand(w: World, win: number, lose: number): number {
  const n = w.size;
  const a = w.kingdoms[win];
  const b = w.kingdoms[lose];
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return 0;
  const taken: number[] = [];
  for (let y = Math.max(0, b.cy - 24); y <= Math.min(n - 1, b.cy + 24); y++) {
    for (let x = Math.max(0, b.cx - 24); x <= Math.min(n - 1, b.cx + 24); x++) {
      const idx = y * n + x;
      if (w.owner[idx] !== lose) continue;
      const d = Math.hypot(x - b.cx, y - b.cy);
      if (d < 11 || ((x - b.cx) * dx + (y - b.cy) * dy) / (d * dist) < 0.3) continue;
      let near = false;
      for (let j = -2; j <= 2 && !near; j++) {
        for (let i = -2; i <= 2 && !near; i++) {
          const xx = x + i;
          const yy = y + j;
          if (xx >= 0 && yy >= 0 && xx < n && yy < n && w.bld[yy * n + xx] !== 0 && w.owner[yy * n + xx] === lose) near = true;
        }
      }
      if (!near) taken.push(idx);
    }
  }
  for (const idx of taken) {
    w.owner[idx] = win;
    touch(w, idx);
  }
  return taken.length;
}

function train(w: World): void {
  const u = w.units;
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    const built = builtCounts(w, kd);
    if (built[BX.BARRACKS] === 0 || kd.iron < 1) continue;
    let have = 0;
    for (let i = 0; i < u.count; i++) if (u.alive[i] === 1 && soldier[i] === 1 && u.kingdom[i] === kd.id) have++;
    if (have >= armyTarget(kd)) continue;
    const start = w.rng.int(Math.max(1, u.count));
    for (let k = 0; k < u.count; k++) {
      const i = (k + start) % u.count;
      if (u.alive[i] !== 1 || u.kind[i] > KIND.DWARF || u.kingdom[i] !== kd.id || u.sex[i] !== 0 || u.age[i] < ADULT_AGE || soldier[i] === 1) continue;
      if (u.age[i] > u.maxAge[i] * 0.7 || u.state[i] === 2) continue;
      releaseJob(w, i);
      soldier[i] = 1;
      u.state[i] = 0;
      u.timer[i] = 0;
      kd.iron -= 1;
      break;
    }
  }
}

// Every army has a general, its healthiest soldier. When he falls the army is scattered for fifteen seconds, then the next one takes over and it gathers again.
// In a war the army waits until 60% of its soldiers are within ten tiles of him and it has at least 70% of the soldiers its kingdom aims for.
// A weaker army waits up to two and a half minutes for more soldiers, a strong one up to a minute for the stragglers; then it marches and stays marching until peace.
function commandArmies(w: World, army: number[]): void {
  const u = w.units;
  const K = w.kingdoms.length;
  const best: number[] = new Array(K).fill(-1);
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || soldier[i] !== 1) continue;
    const k = u.kingdom[i];
    if (k < 0 || k >= K) continue;
    if (best[k] < 0 || u.hp[i] > u.hp[best[k]]) best[k] = i;
  }
  for (let k = 0; k < K; k++) {
    const kd = w.kingdoms[k];
    const g = generals.get(k);
    if (!kd.alive || army[k] === 0 || best[k] < 0) {
      if (g !== undefined) forgetCommand(k);
      continue;
    }
    const valid = g !== undefined && u.alive[g] === 1 && soldier[g] === 1 && u.kingdom[g] === k;
    if (!valid) {
      if (g !== undefined) {
        // the general fell: in a war his soldiers lose heart and run for home
        const atWarNow = enemiesOf(k).length > 0;
        if (atWarNow) routUntil.set(k, w.tick + ROUT_TICKS);
        pushEvent(w, 'war', 'The general of ' + kd.name + ' has fallen' + (atWarNow ? ' and its army is scattered' : ''), kd.cx, kd.cy, k);
      } else if (army[k] >= 3) {
        pushEvent(w, 'info', kd.name + ' named a general', kd.cx, kd.cy, k);
      }
      forgetCommand(k);
      generals.set(k, best[k]);
    }
    const gen = generals.get(k) as number;
    if (enemiesOf(k).length === 0) {
      gathered.delete(k);
      rallyFrom.delete(k);
      continue;
    }
    if (gathered.get(k) === true) continue;
    let near = 0;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 1 && soldier[i] === 1 && u.kingdom[i] === k && Math.hypot(u.x[i] - u.x[gen], u.y[i] - u.y[gen]) <= RALLY_RADIUS) near++;
    }
    if (!rallyFrom.has(k)) {
      rallyFrom.set(k, w.tick);
      if (army[k] >= 3) pushEvent(w, 'info', kd.name + ' is mustering its army', kd.cx, kd.cy, k);
    }
    const waited = w.tick - (rallyFrom.get(k) as number);
    const strong = army[k] >= Math.ceil(armyTarget(kd) * READY_SHARE);
    const together = near >= Math.ceil(army[k] * RALLY_SHARE);
    gathered.set(k, (strong && together) || waited > (strong ? RALLY_WAIT : MUSTER_WAIT));
  }
}

function towers(w: World): void {
  const u = w.units;
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    const foes = enemiesOf(kd.id);
    for (const p of kd.plan) {
      if ((p.t !== BX.WATCHTOWER && p.t !== BX.ARCHERTOWER) || p.st !== 2 || (p.v & 3) !== 0 || w.bld[p.y * w.size + p.x] !== p.t) continue;
      const range = p.t === BX.ARCHERTOWER ? 10 : 7;
      const dmg = p.t === BX.ARCHERTOWER ? 4 : 2;
      let best = -1;
      let bd = range * range;
      for (let j = 0; j < u.count; j++) {
        if (u.alive[j] !== 1) continue;
        const kind = u.kind[j];
        const foe = kind === KIND.WOLF || kind === KIND.BEAR || (kind < 4 && u.kingdom[j] >= 0 && foes.indexOf(u.kingdom[j]) >= 0);
        if (!foe) continue;
        const d = (u.x[j] - (p.x + 1)) * (u.x[j] - (p.x + 1)) + (u.y[j] - (p.y + 1)) * (u.y[j] - (p.y + 1));
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      if (best >= 0) {
        // the arrow is only drawn, it does its work at once
        pushFx(w, FX.ARROW, p.x + 1, p.y + 1, u.x[best], u.y[best]);
        u.hp[best] -= dmg;
        if (u.hp[best] <= 0) killUnit(w, best, 'arrow');
      }
    }
  }
}

// Raiders in enemy land now and then knock down a building next to them. The random numbers are used exactly as before the pictures existed:
// the raider that is not lucky this second only makes a strike to be drawn, chosen without them, about one second in three.
function raid(w: World): void {
  const u = w.units;
  const n = w.size;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || soldier[i] !== 1 || u.kingdom[i] < 0) continue;
    const foes = enemiesOf(u.kingdom[i]);
    if (foes.length === 0) continue;
    const tx = Math.floor(u.x[i]);
    const ty = Math.floor(u.y[i]);
    if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
    const ow = w.owner[ty * n + tx];
    if (ow < 0 || foes.indexOf(ow) < 0) continue;
    const lucky = w.rng.chance(0.12);
    const spots: number[] = [];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (x >= 0 && y >= 0 && x < n && y < n && w.bld[y * n + x] !== 0 && w.owner[y * n + x] === ow) spots.push(y * n + x);
      }
    }
    if (spots.length === 0) continue;
    if (!lucky) {
      if ((Math.floor(w.tick / 10) + i) % 3 === 0) {
        const s = spots[(w.tick + i) % spots.length];
        pushFx(w, FX.STRIKE, (s % n) + 0.5, Math.floor(s / n) + 0.5, 0, 0);
      }
      continue;
    }
    const pick = spots[w.rng.int(spots.length)];
    if (wreck(w, pick % n, Math.floor(pick / n)) > 0) {
      warStats.wrecked++;
      pushFx(w, FX.COLLAPSE, (pick % n) + 0.5, Math.floor(pick / n) + 0.5, 0, 0);
    }
  }
}

// The siege of one village by one kingdom, once a second. With three or more attackers at its center the capture bar fills by 1.2 points for every attacker
// that the defence does not cancel out (a defender soldier at home cancels one and a half, a watchtower one, an archer tower two; at most ten count).
// When the defence is stronger or the attackers leave, it drains. Returns true when the bar is full and the village has fallen.
function besiege(w: World, att: number, def: number, attackers: number, defenders: number): boolean {
  const ck = att * 256 + def;
  let p = capture.get(ck) || 0;
  if (attackers >= SIEGE_MIN) {
    const built = builtCounts(w, w.kingdoms[def]);
    const rate = attackers - defenders * DEFENDER_WEIGHT - built[BX.WATCHTOWER] - built[BX.ARCHERTOWER] * 2;
    p = rate > 0 ? p + Math.min(rate, 10) * CAPTURE_GAIN : p - CAPTURE_DECAY;
  } else {
    p -= CAPTURE_IDLE_DECAY;
  }
  p = Math.max(0, Math.min(100, p));
  if (p > 0) capture.set(ck, p);
  else {
    capture.delete(ck);
    announced.delete(ck);
  }
  if (p >= 50 && !announced.has(ck)) {
    announced.add(ck);
    const kd = w.kingdoms[def];
    pushEvent(w, 'war', w.kingdoms[att].name + ' is taking the village of ' + kd.name, kd.cx, kd.cy, att);
  }
  return p >= 100;
}

// A war with a kingdom that has been wiped out is over: nobody is left to fight it, and it must not go on for ever.
function endWarsOfFallen(w: World): void {
  wars.forEach((_t: number, k: number) => {
    const a = k >> 8;
    const b = k & 255;
    const ka = w.kingdoms[a];
    const kb = w.kingdoms[b];
    if (!ka || !kb) {
      wars.delete(k);
      siege.delete(k);
      deaths.delete(k);
      return;
    }
    if (ka.alive && kb.alive) return;
    warStats.wiped++;
    const gone = ka.alive ? kb : ka;
    const won = ka.alive ? ka : kb;
    endWar(w, a, b, 'The war ended: ' + gone.name + ' has been wiped out' + (won.alive ? ' by ' + won.name : ''), 'peace');
  });
}

export function updateWar(w: World): void {
  own(w);
  const u = w.units;
  const K = w.kingdoms.length;
  const army: number[] = new Array(K).fill(0);
  const home: number[] = new Array(K).fill(0);
  const near: Record<number, number> = {};
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || soldier[i] !== 1 || u.kingdom[i] < 0) continue;
    const k = u.kingdom[i];
    army[k]++;
    const kd = w.kingdoms[k];
    if (Math.hypot(u.x[i] - kd.cx, u.y[i] - kd.cy) < 14) home[k]++;
    for (const e of enemiesOf(k)) {
      const ek = w.kingdoms[e];
      if (ek && Math.hypot(u.x[i] - ek.cx, u.y[i] - ek.cy) < 8) near[k * 256 + e] = (near[k * 256 + e] || 0) + 1;
    }
  }
  if (w.tick % 100 === 0) train(w);
  commandArmies(w, army);
  towers(w);
  raid(w);
  endWarsOfFallen(w);
  // a plot dies with either kingdom
  plots.forEach((p: Plot, k: number) => {
    const f = w.kingdoms[p.from];
    const t = w.kingdoms[p.to];
    if (!f || !t || !f.alive || !t.alive) plots.delete(k);
  });

  for (let a = 0; a < K; a++) {
    const ka = w.kingdoms[a];
    if (!ka.alive) continue;
    for (let b = a + 1; b < K; b++) {
      const kb = w.kingdoms[b];
      if (!kb.alive) continue;
      const kk = key(a, b);
      const started = wars.get(kk);
      if (started === undefined) {
        const plot = plots.get(kk);
        if (plot) {
          // the plot goes on until its time is up, unless the two kingdoms become allies or the plotter loses its army
          if (allied(w, a, b) || army[plot.from] < 3) plots.delete(kk);
          else if (w.tick >= plot.ends) {
            plots.delete(kk);
            declareWar(w, plot.from, plot.to, w.kingdoms[plot.from].name + ' declared war on ' + w.kingdoms[plot.to].name);
          }
          continue;
        }
        const d = Math.hypot(ka.cx - kb.cx, ka.cy - kb.cy);
        // allies do not go to war with each other by chance; the bigger army is the one that plots
        if (d < 70 && army[a] >= 3 && army[b] >= 3 && w.tick >= (calm.get(kk) || 0) && !allied(w, a, b) && w.rng.chance(0.004)) {
          if (army[a] >= army[b]) plotWar(w, a, b);
          else plotWar(w, b, a);
        }
        continue;
      }
      // the siege of each village: when a capture bar is full the village falls, its kingdom pays tribute and gives up land, and the war ends
      for (const pair of [[a, b], [b, a]]) {
        const att = pair[0];
        const def = pair[1];
        if (!besiege(w, att, def, near[att * 256 + def] || 0, home[def])) continue;
        const win = w.kingdoms[att];
        const lose = w.kingdoms[def];
        for (const r of ['food', 'wood', 'stone', 'iron'] as const) {
          const loot = lose[r] * 0.4;
          lose[r] -= loot;
          win[r] += loot;
        }
        warStats.tribute++;
        const land = takeLand(w, att, def);
        warStats.captured += land;
        // the village is taken: its defenders break and the attackers cheer, with flames and smoke over the center
        routUntil.set(def, w.tick + ROUT_TICKS);
        for (let s = 0; s < 4; s++) pushFx(w, FX.STRIKE, lose.cx + 0.5 + (s % 2) * 2 - 1, lose.cy + 0.5 + (s >> 1) * 2 - 1, 0, 0);
        endWar(w, a, b, win.name + ' captured the village of ' + lose.name + (land > 0 ? ' and took ' + land + ' tiles of land' : ''), 'peace');
        break;
      }
      if (!wars.has(kk)) continue;
      if (w.tick - started > WAR_SEC * 10 || (army[a] === 0 && army[b] === 0)) {
        warStats.peace++;
        endWar(w, a, b, ka.name + ' and ' + kb.name + ' made peace', 'peace');
      }
    }
  }
}
