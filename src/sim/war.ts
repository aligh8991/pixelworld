import { KIND, ADULT_AGE, MAX_UNITS } from '../shared/constants';
import { FX } from '../shared/fx';
import { BX } from '../shared/buildings';
import { builtCounts } from './industry';
import { killUnit, releaseJob } from './units';
import { pushEvent, touch } from './world';
import { wreck } from './rebuild';
import { allied, setAlliance, alliesOf } from './relations';
import { pushFx } from './fx';
import type { World } from './world';

// soldier[i] is 1 for a villager who has joined the army. Soldiers, wars, sieges and calm times are saved with the world (see exportWar).
export const soldier = new Uint8Array(MAX_UNITS);
export const warStats = { declared: 0, peace: 0, tribute: 0, kills: 0, wrecked: 0, captured: 0 };

const wars: Map<number, number> = new Map();
const siege: Map<number, number> = new Map();
const calm: Map<number, number> = new Map();
let current: World | null = null;

const WAR_SEC = 600;
const CALM_SEC = 360;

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

// Makes sure the war records belong to this world; they are cleared when a different world starts.
function own(w: World): void {
  if (current !== w) {
    current = w;
    wars.clear();
    siege.clear();
    calm.clear();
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
  soldier.fill(0);
  for (const p of d.wars) wars.set(p[0], p[1]);
  for (const p of d.siege) siege.set(p[0], p[1]);
  for (const p of d.calm) calm.set(p[0], p[1]);
  for (const i of d.soldiers) soldier[i] = 1;
}

function endWar(w: World, a: number, b: number, text: string, kind: string): void {
  wars.delete(key(a, b));
  siege.delete(key(a, b));
  calm.set(key(a, b), w.tick + CALM_SEC * 10);
  const ka = w.kingdoms[a];
  pushEvent(w, kind, text, ka.cx, ka.cy, a);
}

// War starts between two kingdoms. An alliance between them ends, and the allies of each side join it, unless they are allied with the other side as well.
export function declareWar(w: World, a: number, b: number, text?: string): boolean {
  own(w);
  const ka = w.kingdoms[a];
  const kb = w.kingdoms[b];
  if (a === b || !ka || !kb || !ka.alive || !kb.alive || atWar(a, b)) return false;
  if (allied(w, a, b)) setAlliance(w, a, b, false);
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
    if (have >= Math.min(24, Math.floor(kd.pop / 8))) continue;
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
  towers(w);
  raid(w);

  for (let a = 0; a < K; a++) {
    const ka = w.kingdoms[a];
    if (!ka.alive) continue;
    for (let b = a + 1; b < K; b++) {
      const kb = w.kingdoms[b];
      if (!kb.alive) continue;
      const kk = key(a, b);
      const started = wars.get(kk);
      if (started === undefined) {
        const d = Math.hypot(ka.cx - kb.cx, ka.cy - kb.cy);
        // allies do not go to war with each other by chance
        if (d < 70 && army[a] >= 3 && army[b] >= 3 && w.tick >= (calm.get(kk) || 0) && !allied(w, a, b) && w.rng.chance(0.004)) {
          declareWar(w, a, b);
        }
        continue;
      }
      // a siege: three or more soldiers at the enemy center and nobody left to defend it
      for (const pair of [[a, b], [b, a]]) {
        const att = pair[0];
        const def = pair[1];
        if ((near[att * 256 + def] || 0) >= 3 && home[def] === 0) {
          const s = (siege.get(kk) || 0) + 1;
          siege.set(kk, s);
          if (s >= 12) {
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
            endWar(w, a, b, lose.name + ' paid tribute to ' + win.name + ' and the war ended' + (land > 0 ? ', giving up ' + land + ' tiles of land' : ''), 'peace');
            break;
          }
        }
      }
      if (!wars.has(kk)) continue;
      if (w.tick - started > WAR_SEC * 10 || (army[a] === 0 && army[b] === 0)) {
        warStats.peace++;
        endWar(w, a, b, ka.name + ' and ' + kb.name + ' made peace', 'peace');
      }
    }
  }
}
