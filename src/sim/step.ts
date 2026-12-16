import { T, R, B, DT, KIND_NAMES, TERRAIN_NAMES, BUILDING_NAMES, JOB_NAMES, RES_NAMES, KIND, ST, isForestLike } from '../shared/constants';
import { updateUnit, spawnUnit, killUnit, releaseJob } from './units';
import { foundingScan, updateKingdoms } from './kingdom';
import { updatePorts, updateBoat } from './ports';
import { updateIndustry } from './industry';
import { updateWar, isSoldier } from './war';
import { wreck } from './rebuild';
import { updateWeather, summonWeather, clearWeather, WEATHER_KIND } from './weather';
import { updateFire, igniteArea, extinguishArea, lightning } from './fire';
import { updateDisasters, summonMeteor, summonQuake } from './disaster';
import { magnet, updateMagnet } from './magnet';
import { updateRulers, rulerLine, rulesKingdom } from './ruler';
import { taxLine } from './court';
import { updatePolitics, politicsLines } from './politics';
import { updateCulture } from './culture';
import { personTitle, personLines, kingdomLines } from './portrait';
import { rebuildGrid, touch, yearOf, queryNear, tileOf, countKind } from './world';
import type { World } from './world';
import type { Brush, InspectInfo, Stats, KingdomInfo } from '../shared/protocol';
import { isWalkable } from './pathfind';

export function step(w: World): void {
  w.tick++;
  w.pathBudget = 14;
  rebuildGrid(w);
  const u = w.units;
  // start at a different unit every tick so the shared path budget does not always go to the same people
  const total = u.count;
  const offset = total > 0 ? (w.tick * 37) % total : 0;
  for (let k = 0; k < total; k++) {
    const i = (k + offset) % total;
    if (u.alive[i] === 0) continue;
    if (u.kind[i] >= KIND.FISHBOAT) updateBoat(w, i);
    else updateUnit(w, i);
  }
  updateMagnet(w);
  if (w.tick % 10 === 0) {
    updateKingdoms(w);
    updatePorts(w);
    // families are recorded first, and rulers are crowned before the economy runs, so their traits count from the first second
    updateCulture(w);
    updateRulers(w);
    updateIndustry(w);
    updateWar(w);
    updatePolitics(w);
  }
  if (w.tick % 20 === 5) foundingScan(w);
  updateWeather(w);
  updateDisasters(w);
  updateFire(w);
  environment(w);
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
      touch(w, idx);
    }
  }
}

function decorate(w: World, idx: number, t: number): void {
  w.res[idx] = R.NONE;
  const r = w.rng.next();
  if (isForestLike(t) && r < (t === T.FOREST ? 0.9 : 0.8)) w.res[idx] = R.TREE;
  else if ((t === T.GRASS || t === T.SAVANNA) && r < 0.15) w.res[idx] = R.FERTILE;
  else if (t === T.SAND && r < 0.04) w.res[idx] = R.TREE;
  else if (t === T.TUNDRA && r < 0.06) w.res[idx] = R.ROCK;
  else if (t === T.MOUNTAIN && r < 0.3) w.res[idx] = R.ROCK;
  else if (t === T.HILLS && r < 0.12) w.res[idx] = R.ROCK;
}

// the player paints a resource on the land, or clears what lies there; water, lava and buildings are left alone
function paintResource(w: World, res: number, x: number, y: number, radius: number): void {
  const n = w.size;
  const r = Math.max(0.5, radius);
  for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(n - 1, Math.ceil(y + r)); ty++) {
    for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(n - 1, Math.ceil(x + r)); tx++) {
      if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > r) continue;
      const idx = ty * n + tx;
      const t = w.type[idx];
      if (t <= T.OCEAN || t === T.LAVA || w.bld[idx] !== B.NONE || w.res[idx] === res) continue;
      w.res[idx] = res;
      touch(w, idx);
    }
  }
}

export function applyBrush(w: World, brush: Brush, x: number, y: number, radius: number): void {
  const n = w.size;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (brush.kind === 'spawn') {
    const kind = brush.unit;
    const count = Math.max(1, radius * 2);
    for (let k = 0; k < count; k++) {
      const px = x + w.rng.range(-radius, radius) * 0.8;
      const py = y + w.rng.range(-radius, radius) * 0.8;
      const tx = Math.floor(px);
      const ty = Math.floor(py);
      if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
      if (!isWalkable(w, ty * n + tx, kind === KIND.DWARF)) continue;
      spawnUnit(w, kind, px, py, -1, kind < 4 ? w.rng.range(10, 30) : w.rng.range(3, 15));
    }
    return;
  }
  if (brush.kind === 'erase') {
    const u = w.units;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 1 && Math.hypot(u.x[i] - x, u.y[i] - y) <= radius + 0.5) killUnit(w, i, 'smitten');
    }
    return;
  }
  if (brush.kind === 'wreck') {
    // knocks buildings down without hurting anyone; their kingdom rebuilds them after a wait
    const r2 = Math.ceil(radius + 0.5);
    for (let ty = Math.max(0, cy - r2); ty <= Math.min(n - 1, cy + r2); ty++) {
      for (let tx = Math.max(0, cx - r2); tx <= Math.min(n - 1, cx + r2); tx++) {
        if ((tx + 0.5 - x) * (tx + 0.5 - x) + (ty + 0.5 - y) * (ty + 0.5 - y) <= (radius + 0.5) * (radius + 0.5)) wreck(w, tx, ty);
      }
    }
    return;
  }
  if (brush.kind === 'resource') {
    paintResource(w, brush.res, x, y, radius);
    return;
  }
  if (brush.kind === 'magnet') {
    magnet(w, brush.phase, x, y, radius);
    return;
  }
  if (brush.kind === 'weather') {
    if (brush.what === 'clear') clearWeather(w, x, y, radius);
    else summonWeather(w, WEATHER_KIND[brush.what], x, y, radius);
    return;
  }
  if (brush.kind === 'disaster') {
    if (brush.what === 'lightning') lightning(w, x, y);
    else if (brush.what === 'fire') igniteArea(w, x, y, radius);
    else if (brush.what === 'meteor') summonMeteor(w, x, y, radius);
    else if (brush.what === 'quake') summonQuake(w, x, y, radius);
    else extinguishArea(w, x, y, radius);
    return;
  }
  const r = Math.max(0.5, radius);
  for (let ty = Math.max(0, cy - Math.ceil(r)); ty <= Math.min(n - 1, cy + Math.ceil(r)); ty++) {
    for (let tx = Math.max(0, cx - Math.ceil(r)); tx <= Math.min(n - 1, cx + Math.ceil(r)); tx++) {
      if ((tx - cx) * (tx - cx) + (ty - cy) * (ty - cy) > r * r) continue;
      const idx = ty * n + tx;
      if (brush.kind === 'tree') {
        // trees grow on any land, beaches included (palms)
        if (w.type[idx] >= T.SAND && w.type[idx] !== T.MOUNTAIN && w.type[idx] !== T.LAVA && w.bld[idx] === B.NONE) {
          w.res[idx] = R.TREE;
          touch(w, idx);
        }
        continue;
      }
      const t = brush.terrain;
      const was = w.type[idx];
      if (was === t) continue;
      w.type[idx] = t;
      if (w.bld[idx] !== B.NONE) {
        if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) {
          // a building cannot stand there: it is destroyed like a wreck, and its kingdom plans around it
          wreck(w, tx, ty);
          if (w.bld[idx] !== B.NONE) {
            // the village center cannot be destroyed, so the ground under it stays
            w.type[idx] = was;
            continue;
          }
        } else {
          // the building stays; no tree, rock or field grows under it
          w.res[idx] = R.NONE;
          touch(w, idx);
          continue;
        }
      }
      decorate(w, idx, t);
      touch(w, idx);
    }
  }
}

export function kingdomInfos(w: World): KingdomInfo[] {
  return w.kingdoms.map((k) => ({
    id: k.id,
    name: k.name,
    race: k.race,
    color: k.color,
    alive: k.alive,
    pop: k.pop,
    housing: k.housing,
    // ore counts in a kingdom's wealth: copper twice as much as a stone, gold five times and gems eight times
    wealth: Math.round(k.food + k.wood + k.stone * 2 + k.iron * 3 + (k.copper || 0) * 2 + (k.gold || 0) * 5 + (k.gems || 0) * 8),
    popularity: k.popularity,
    stage: k.stage,
    stageDone: k.stageDone,
    food: Math.floor(k.food),
    wood: Math.floor(k.wood),
    stone: Math.floor(k.stone),
    x: k.cx,
    y: k.cy,
  }));
}

export function buildStats(w: World): Stats {
  const c = countKind(w);
  const persons = c[0] + c[1] + c[2] + c[3];
  return {
    year: yearOf(w),
    persons,
    animals: c[4] + c[5] + c[6],
    kingdoms: w.kingdoms.filter((k) => k.alive).length,
    list: kingdomInfos(w),
  };
}

export function inspectAt(w: World, x: number, y: number): InspectInfo | null {
  const u = w.units;
  for (let j = 0; j < u.count; j++) {
    if (u.alive[j] === 0 || u.kind[j] < KIND.FISHBOAT || Math.hypot(u.x[j] - x, u.y[j] - y) > 1.8) continue;
    const owner = u.kingdom[j] >= 0 ? w.kingdoms[u.kingdom[j]].name : 'none';
    const lines = ['Kingdom: ' + owner];
    if (u.kind[j] === KIND.TRANSPORT) lines.push(u.look[j] > 0 ? 'Carrying ' + u.look[j] + ' settlers' : 'Waiting in port');
    return { title: KIND_NAMES[u.kind[j]], lines, x: u.x[j], y: u.y[j], kingdom: u.kingdom[j], unit: -1 };
  }
  let best = -1;
  let bd = 1.6 * 1.6;
  queryNear(w, x, y, 1.6, (j: number) => {
    const d = (u.x[j] - x) * (u.x[j] - x) + (u.y[j] - y) * (u.y[j] - y);
    if (u.alive[j] === 1 && d < bd) {
      bd = d;
      best = j;
    }
  });
  if (best >= 0) {
    const k = u.kingdom[best];
    const lines = ['Age ' + Math.floor(u.age[best]) + ', health ' + Math.ceil(u.hp[best]), 'Hunger ' + Math.floor(u.hunger[best]) + '%'];
    if (u.kind[best] < 4) lines.push(u.state[best] === ST.FIGHT ? 'Fighting' : isSoldier(best) ? 'Soldier' : JOB_NAMES[u.job[best]]);
    if (k >= 0) lines.push('Kingdom: ' + w.kingdoms[k].name);
    else if (u.kind[best] < 4) lines.push('No kingdom');
    const ruled = u.kind[best] < 4 ? rulesKingdom(w, best) : -1;
    if (ruled >= 0) lines.push('Rules ' + w.kingdoms[ruled].name);
    // people have names, clans, traits, moods and families; animals only have a kind
    if (u.kind[best] < 4) {
      for (const l of personLines(w, best)) lines.push(l);
      return { title: personTitle(w, best), lines, x: u.x[best], y: u.y[best], kingdom: k, unit: best };
    }
    return { title: KIND_NAMES[u.kind[best]], lines, x: u.x[best], y: u.y[best], kingdom: k, unit: best };
  }
  const idx = tileOf(w, x, y);
  const ow = w.owner[idx];
  const b = w.bld[idx];
  if (b !== B.NONE && ow >= 0) {
    const kd = w.kingdoms[ow];
    const lines = ['Kingdom: ' + kd.name, 'Population ' + kd.pop + ' / ' + kd.housing, 'Food ' + Math.floor(kd.food) + ', wood ' + Math.floor(kd.wood) + ', stone ' + Math.floor(kd.stone), 'Popularity ' + kd.popularity, 'Castle stage ' + kd.stageDone];
    const ore = (kd.copper || 0) + (kd.gold || 0) + (kd.gems || 0);
    if (ore > 0) lines.push('Ore: ' + Math.floor(kd.copper || 0) + ' copper, ' + Math.floor(kd.gold || 0) + ' gold, ' + Math.floor(kd.gems || 0) + ' gems');
    const ruler = rulerLine(w, ow);
    if (ruler) lines.push(ruler);
    const tax = taxLine(w, kd);
    if (tax) lines.push(tax);
    for (const l of kingdomLines(w, kd)) lines.push(l);
    for (const l of politicsLines(w, kd)) lines.push(l);
    return { title: BUILDING_NAMES[b], lines, x, y, kingdom: ow, unit: -1 };
  }
  const lines = [TERRAIN_NAMES[w.type[idx]]];
  const rr = w.res[idx];
  if (rr !== R.NONE) lines.push(RES_NAMES[rr]);
  if (ow >= 0) lines.push('Territory of ' + w.kingdoms[ow].name);
  return { title: 'Tile ' + Math.floor(x) + ', ' + Math.floor(y), lines, x, y, kingdom: ow, unit: -1 };
}

export function releaseAll(w: World): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) if (u.alive[i] === 1) releaseJob(w, i);
}

export const TICK_SECONDS = DT;
