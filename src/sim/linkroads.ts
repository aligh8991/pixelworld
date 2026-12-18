import { findPath } from './pathfind';
import { layRoad, ROAD } from './roads';
import { kingdomOf } from './kingdoms';
import type { World, Village } from './world';

// The road between a village and the village that sent its settlers. It follows the way people walk (see findPath, so it goes through the gates of the walls and round buildings),
// and it is laid from the parent to the daughter, a few tiles a second, at the cost of wood, by the daughter if it can spare it and by the parent if not.
// It crosses any land, owned or not. The way is worked out once and kept for a while: again after a minute if there was none, and again after ten minutes if there was one
// (the new way follows the road already laid, which is a little cheaper to walk).
const ROAD_WOOD = 0.5;
const WOOD_RESERVE = 30;
const TILES_PER_CALL = 2;
const REROUTE_TICKS = 6000;
const RETRY_TICKS = 600;
const MAX_NODES = 20000;

interface Route {
  path: Int32Array | null;
  at: number;
}

const routes = new WeakMap<World, Map<number, Route>>();

function routesOf(w: World): Map<number, Route> {
  let m = routes.get(w);
  if (!m) {
    m = new Map<number, Route>();
    routes.set(w, m);
  }
  return m;
}

// the tiles next to the center of a village, to start from and to arrive at
function around(v: Village): number[][] {
  return [[v.cx, v.cy + 1], [v.cx + 1, v.cy], [v.cx - 1, v.cy], [v.cx, v.cy - 1]];
}

function routeBetween(w: World, from: Village, to: Village): Int32Array | null {
  const n = w.size;
  for (const s of around(from)) {
    for (const g of around(to)) {
      if (s[0] < 0 || s[1] < 0 || g[0] < 0 || g[1] < 0 || s[0] >= n || s[1] >= n || g[0] >= n || g[1] >= n) continue;
      const p = findPath(w, s[0], s[1], g[0], g[1], false, MAX_NODES);
      if (!p) continue;
      const out = new Int32Array(p.length + 1);
      out[0] = s[1] * n + s[0];
      out.set(p, 1);
      return out;
    }
  }
  return null;
}

// once a second: every village that was founded by another village of its kingdom, and has a house, gets a little more of its road to its parent
export function layLinkRoads(w: World): void {
  const m = routesOf(w);
  for (const v of w.kingdoms) {
    if (!v.alive || v.parent === undefined || v.houses < 1) continue;
    const parent = w.kingdoms[v.parent];
    if (!parent || !parent.alive || kingdomOf(w, parent.id) !== kingdomOf(w, v.id)) continue;
    let r = m.get(v.id);
    if (!r || w.tick - r.at > (r.path ? REROUTE_TICKS : RETRY_TICKS)) {
      r = { path: routeBetween(w, parent, v), at: w.tick };
      m.set(v.id, r);
    }
    if (!r.path) continue;
    let laid = 0;
    for (let i = 0; i < r.path.length && laid < TILES_PER_CALL; i++) {
      const idx = r.path[i];
      if (w.road[idx] !== ROAD.NONE) continue;
      const payer = v.wood >= WOOD_RESERVE ? v : parent.wood >= WOOD_RESERVE ? parent : null;
      if (!payer) break;
      if (layRoad(w, idx, ROAD.DIRT)) {
        payer.wood -= ROAD_WOOD;
        laid++;
      }
    }
  }
}
