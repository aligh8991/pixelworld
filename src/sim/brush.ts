import { T, R, B, KIND, isForestLike } from '../shared/constants';
import { isPerson, domainOf, DOMAIN } from '../shared/creatures';
import { enters } from '../shared/habitat';
import { FX } from '../shared/fx';
import { spawnUnit, killUnit } from './units';
import { wreck } from './rebuild';
import { pushFx } from './fx';
import { summonWeather, clearWeather, WEATHER_KIND } from './weather';
import { igniteArea, extinguishArea, lightning } from './fire';
import { summonMeteor, summonQuake } from './disaster';
import { magnet } from './magnet';
import { touch } from './world';
import { removeRoad } from './roads';
import { isWalkable } from './pathfind';
import type { World } from './world';
import type { Brush } from '../shared/protocol';

// The tools of the player: what a brush does to the world where it is used (spawning people and animals, erasing, wrecking buildings, resources, the map tools, magnet, weather, disasters, trees and the ground).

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
    // whoever walks on the land is put where people can walk; a fish only in the sea, a bird anywhere
    const walker = domainOf(kind) === DOMAIN.LAND;
    for (let k = 0; k < count; k++) {
      const px = x + w.rng.range(-radius, radius) * 0.8;
      const py = y + w.rng.range(-radius, radius) * 0.8;
      const tx = Math.floor(px);
      const ty = Math.floor(py);
      if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
      const here = ty * n + tx;
      if (walker ? !isWalkable(w, here, kind === KIND.DWARF) : !enters(kind, w.type[here])) continue;
      spawnUnit(w, kind, px, py, -1, isPerson(kind) ? w.rng.range(10, 30) : w.rng.range(3, 15));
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
