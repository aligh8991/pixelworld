import { T, R, B, KIND_NAMES, BUILDING_NAMES, JOB_NAMES, KIND, ST, isForestLike } from '../shared/constants';
import { FX } from '../shared/fx';
import { updateUnit, spawnUnit, killUnit } from './units';
import { foundingScan, updateKingdoms } from './kingdom';
import { updateExpansion } from './expand';
import { updateDuties } from './duties';
import { updatePorts, updateBoat } from './ports';
import { updateIndustry } from './industry';
import { updateWar, isSoldier, armySize } from './war';
import { applyArmour } from './armour';
import { updateSiege } from './siege';
import { wreck } from './rebuild';
import { pushFx } from './fx';
import { updateWeather, summonWeather, clearWeather, WEATHER_KIND } from './weather';
import { updateFire, igniteArea, extinguishArea, lightning } from './fire';
import { updateDisasters, summonMeteor, summonQuake } from './disaster';
import { magnet, updateMagnet } from './magnet';
import { updateRulers, rulerLine, mayorLine, rulesKingdom } from './ruler';
import { taxLine } from './court';
import { updatePolitics, politicsLines } from './politics';
import { updateCulture } from './culture';
import { personTitle, personLines, animalLines, kingdomLines } from './portrait';
import { rebuildGrid, touch, yearOf, queryNear, tileOf, countKind } from './world';
import { roadWalk } from './roadwalk';
import { removeRoad } from './roads';
import type { World } from './world';
import type { Brush, InspectInfo, Stats, KingdomInfo } from '../shared/protocol';
import { isWalkable } from './pathfind';

export function step(w: World): void {
  w.tick++;
  w.pathBudget = 14;
  rebuildGrid(w);
  // the rulers and the mayors go about their duties before the people decide what to do, so they never pick a job (see duties.ts)
  updateDuties(w);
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
  // people on a road go a little further than they walked this tick
  roadWalk(w);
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

// Changes the ground of one tile. A building cannot stand on water, lava or a mountain, so it is destroyed like a wreck and its kingdom plans around it;
// the village center cannot be destroyed, so the ground under it stays. On other ground a building stays and nothing grows under it.
// A road cannot lie on water, lava or a mountain either, so it is taken away there.
// Snow keeps the height of the ground it is painted on: on a mountain (or lava, or snow already on a mountain) it gets a 1 in bvar and on a hill a 2, so the painter
// draws it as high as the ground around it and not as a hollow (see levelOfTile in render/art/terrain.ts). Any other ground clears the mark.
function setTerrain(w: World, tx: number, ty: number, t: number): void {
  const idx = ty * w.size + tx;
  const was = w.type[idx];
  if (was === t) return;
  const wasMark = w.bvar[idx];
  const wasHigh = was === T.MOUNTAIN || was === T.LAVA || (was === T.SNOW && wasMark === 1);
  const wasHill = was === T.HILLS || (was === T.SNOW && wasMark === 2);
  w.type[idx] = t;
  if (w.bld[idx] !== B.NONE) {
    if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) {
      wreck(w, tx, ty);
      if (w.bld[idx] !== B.NONE) {
        w.type[idx] = was;
        return;
      }
    } else {
      w.res[idx] = R.NONE;
      touch(w, idx);
      return;
    }
  }
  if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) removeRoad(w, idx);
  w.bvar[idx] = t === T.SNOW ? (wasHigh ? 1 : wasHill ? 2 : 0) : 0;
  decorate(w, idx, t);
  touch(w, idx);
}

// the steps of the ground from the deep sea up to the mountains
const LADDER = [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.HILLS, T.MOUNTAIN];

function levelOf(t: number): number {
  if (t === T.DEEP) return 0;
  if (t === T.OCEAN) return 1;
  if (t === T.SAND) return 2;
  if (t === T.HILLS) return 4;
  if (t === T.MOUNTAIN || t === T.SNOW || t === T.LAVA) return 5;
  return 3;
}

// The map tools. Raise and lower move the ground one step along the ladder (deep sea, sea, shore, meadow, hills, mountain). Smooth gives every tile the ground
// most of its neighbors have, if at least five of the nine tiles around it (itself included) agree and it is not already the most common. Island stamps meadow with a sandy shore
// into the sea, 7, 10 or 16 tiles wide for the three brush sizes.
function mapEdit(w: World, op: 'raise' | 'lower' | 'smooth' | 'island', x: number, y: number, radius: number): void {
  const n = w.size;
  const r = op === 'island' ? 4 + radius * 3 : radius + 0.5;
  const x0 = Math.max(0, Math.floor(x - r));
  const x1 = Math.min(n - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r));
  const y1 = Math.min(n - 1, Math.ceil(y + r));
  const tilesAt: number[] = [];
  const wanted: number[] = [];
  const counts = new Int32Array(16);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d > r) continue;
      const idx = ty * n + tx;
      const t = w.type[idx];
      if (op === 'raise') {
        const l = levelOf(t);
        if (l < 5) {
          tilesAt.push(idx);
          wanted.push(LADDER[l + 1]);
        }
      } else if (op === 'lower') {
        const l = levelOf(t);
        if (l > 0) {
          tilesAt.push(idx);
          wanted.push(LADDER[l - 1]);
        }
      } else if (op === 'island') {
        if (t <= T.OCEAN) {
          tilesAt.push(idx);
          wanted.push(d / r < 0.75 ? T.GRASS : T.SAND);
        }
      } else {
        counts.fill(0);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = tx + dx;
            const yy = ty + dy;
            if (xx >= 0 && yy >= 0 && xx < n && yy < n) counts[w.type[yy * n + xx]]++;
          }
        }
        let best = t;
        let bc = counts[t];
        for (let k = 0; k < 16; k++) {
          if (counts[k] > bc) {
            best = k;
            bc = counts[k];
          }
        }
        if (best !== t && bc >= 5) {
          tilesAt.push(idx);
          wanted.push(best);
        }
      }
    }
  }
  // all the changes are worked out first and made afterwards, so a tool does not feed on its own work
  for (let k = 0; k < tilesAt.length; k++) setTerrain(w, tilesAt[k] % n, Math.floor(tilesAt[k] / n), wanted[k]);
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
        if ((tx + 0.5 - x) * (tx + 0.5 - x) + (ty + 0.5 - y) * (ty + 0.5 - y) <= (radius + 0.5) * (radius + 0.5)) {
          if (wreck(w, tx, ty) > 0) pushFx(w, FX.COLLAPSE, tx + 0.5, ty + 0.5, 0, 0);
        }
      }
    }
    return;
  }
  if (brush.kind === 'resource') {
    paintResource(w, brush.res, x, y, radius);
    return;
  }
  if (brush.kind === 'map') {
    mapEdit(w, brush.op, x, y, radius);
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
      setTerrain(w, tx, ty, brush.terrain);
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
    army: k.alive ? armySize(w, k.id) : 0,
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

// What a tap finds: a ship, a person or animal, or a building. Plain land (even inside a kingdom) is not inspected, so it returns null.
// prefer is for a window that refreshes itself after an edit: a creature's number asks for that creature (or nothing, never its neighbour),
// and -2 asks for the building on the tile only, so a kingdom window never turns into the window of someone standing next to it.
export function inspectAt(w: World, x: number, y: number, prefer: number = -1): InspectInfo | null {
  const u = w.units;
  if (prefer === -1) {
    for (let j = 0; j < u.count; j++) {
      if (u.alive[j] === 0 || u.kind[j] < KIND.FISHBOAT || Math.hypot(u.x[j] - x, u.y[j] - y) > 1.8) continue;
      const owner = u.kingdom[j] >= 0 ? w.kingdoms[u.kingdom[j]].name : 'none';
      const lines = ['Kingdom: ' + owner];
      if (u.kind[j] === KIND.TRANSPORT) lines.push(u.look[j] > 0 ? 'Carrying ' + u.look[j] + ' settlers' : 'Waiting in port');
      return { title: KIND_NAMES[u.kind[j]], lines, x: u.x[j], y: u.y[j], kingdom: u.kingdom[j], unit: -1 };
    }
  }
  let best = -1;
  if (prefer >= 0) {
    if (prefer < u.count && u.alive[prefer] === 1 && u.kind[prefer] < KIND.FISHBOAT) best = prefer;
    else return null;
  } else if (prefer === -1) {
    let bd = 1.6 * 1.6;
    queryNear(w, x, y, 1.6, (j: number) => {
      const d = (u.x[j] - x) * (u.x[j] - x) + (u.y[j] - y) * (u.y[j] - y);
      if (u.alive[j] === 1 && d < bd) {
        bd = d;
        best = j;
      }
    });
  }
  if (best >= 0) {
    const k = u.kingdom[best];
    const lines = ['Age ' + Math.floor(u.age[best]) + ', health ' + Math.ceil(u.hp[best]), 'Hunger ' + Math.floor(u.hunger[best]) + '%'];
    if (u.kind[best] < 4) lines.push(u.state[best] === ST.FIGHT ? 'Fighting' : isSoldier(best) ? 'Soldier' : JOB_NAMES[u.job[best]]);
    if (k >= 0) lines.push('Kingdom: ' + w.kingdoms[k].name);
    else if (u.kind[best] < 4) lines.push('No kingdom');
    const ruled = u.kind[best] < 4 ? rulesKingdom(w, best) : -1;
    if (ruled >= 0) lines.push('Rules ' + w.kingdoms[ruled].name);
    // people have names, clans, traits, moods and families; animals have names, traits, a mother and a herd
    if (u.kind[best] < 4) {
      for (const l of personLines(w, best)) lines.push(l);
    } else {
      for (const l of animalLines(w, best)) lines.push(l);
    }
    return { title: personTitle(w, best), lines, x: u.x[best], y: u.y[best], kingdom: k, unit: best };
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
    const mayor = mayorLine(w, ow);
    if (mayor) lines.push(mayor);
    const tax = taxLine(w, kd);
    if (tax) lines.push(tax);
    for (const l of kingdomLines(w, kd)) lines.push(l);
    for (const l of politicsLines(w, kd)) lines.push(l);
    return { title: BUILDING_NAMES[b], lines, x, y, kingdom: ow, unit: -1, building: b };
  }
  // plain land: nothing to inspect
  return null;
}
