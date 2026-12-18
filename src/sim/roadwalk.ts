import { DT, KIND_SPEED, ST } from '../shared/constants';
import { tileOf } from './world';
import type { World } from './world';

// How much faster a person walks on a road: on a dirt road by 40%, on a stone road by 70%. Index is the road kind (0 none, 1 dirt, 2 stone).
const ROAD_SPEED = [1, 1.4, 1.7];

// Once a tick, after everyone has moved: a person who is walking along a road tile goes on a little further along the same path,
// by the share of a normal step that the road adds. Walking itself is in units.ts, which does not know about roads; this only adds the extra distance.
// If the extra step reaches the end of the path, the person simply arrives on the next tick.
export function roadWalk(w: World): void {
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] >= 4 || u.state[i] !== ST.WALK || u.moving[i] === 0) continue;
    const path = u.path[i];
    if (!path || u.pathI[i] >= path.length) continue;
    const kind = w.road[tileOf(w, u.x[i], u.y[i])];
    if (kind === 0) continue;
    let extra = KIND_SPEED[u.kind[i]] * DT * (ROAD_SPEED[kind] - 1);
    const n = w.size;
    while (extra > 0 && u.pathI[i] < path.length) {
      const wp = path[u.pathI[i]];
      const wx = (wp % n) + 0.5;
      const wy = Math.floor(wp / n) + 0.5;
      const dx = wx - u.x[i];
      const dy = wy - u.y[i];
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.02) u.face[i] = dx < 0 ? 1 : 0;
      if (dist <= extra) {
        u.x[i] = wx;
        u.y[i] = wy;
        u.pathI[i]++;
        extra -= dist;
      } else {
        u.x[i] += (dx / dist) * extra;
        u.y[i] += (dy / dist) * extra;
        extra = 0;
      }
    }
  }
}
