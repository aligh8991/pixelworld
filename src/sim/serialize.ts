import { emptyWorld, createGrid } from './world';
import type { World } from './world';
import type { SaveData } from '../shared/protocol';
import { createRng } from './rng';
import { MAX_UNITS } from '../shared/constants';
import { exportExtras, importExtras } from './extras';

const FIELDS = ['alive', 'kind', 'sex', 'look', 'pid', 'nameSeed', 'x', 'y', 'hp', 'hunger', 'age', 'maxAge', 'state', 'job', 'kingdom', 'timer', 'target', 'tx', 'ty', 'bubble', 'face', 'moving', 'pathI'];

// Save versions: 1 had the land, the units and the kingdoms. 2 adds extras (see extras.ts). 3 adds the person numbers, the name seeds and the next person number. All of them load.
export const SAVE_VERSION = 3;

export function serializeWorld(w: World): SaveData {
  const u = w.units;
  const units: Record<string, any> = { count: u.count, free: u.free.slice(), nextPid: w.nextPid };
  for (const f of FIELDS) units[f] = (u as any)[f].slice();
  return {
    version: SAVE_VERSION,
    seed: w.seed,
    size: w.size,
    style: w.style,
    tick: w.tick,
    rngState: w.rng.getState(),
    type: w.type.slice(),
    res: w.res.slice(),
    bld: w.bld.slice(),
    bvar: w.bvar.slice(),
    owner: w.owner.slice(),
    units,
    kingdoms: JSON.parse(JSON.stringify(w.kingdoms)),
    extras: exportExtras(w),
  };
}

export function deserializeWorld(d: SaveData): World {
  const w = emptyWorld(d.seed, d.size, d.style, d.type.slice(), d.res.slice(), d.bld.slice(), d.bvar.slice(), d.owner.slice());
  w.tick = d.tick;
  w.rng = createRng(1);
  w.rng.setState(d.rngState);
  w.grid = createGrid(d.size, MAX_UNITS);
  const u = w.units;
  u.count = d.units.count;
  u.free = d.units.free.slice();
  for (const f of FIELDS) {
    // saves from before sex and look existed do not have these arrays
    if (d.units[f]) (u as any)[f].set(d.units[f]);
  }
  if (!d.units.sex) {
    for (let i = 0; i < u.count; i++) {
      u.sex[i] = (i * 7 + 3) % 2;
      u.look[i] = (i * 37 + 11) & 255;
    }
  }
  // A save from before person numbers: everyone gets a number now, and their name seed is the place they have in the list, because that is what their name was worked out from. So everyone keeps their name.
  if (!d.units.pid) {
    for (let i = 0; i < u.count; i++) {
      u.pid[i] = i + 1;
      u.nameSeed[i] = i;
    }
  }
  // the next number is above every number in use and above the one that was saved, so a number is never given out twice
  let top = 0;
  for (let i = 0; i < u.count; i++) if (u.pid[i] > top) top = u.pid[i];
  w.nextPid = Math.max(d.units.nextPid || 1, top + 1);
  w.kingdoms = JSON.parse(JSON.stringify(d.kingdoms));
  for (const kd of w.kingdoms) {
    kd.workers = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const p of kd.plan) {
      if (p.st === 1) {
        p.st = 0;
        kd.wood += p.w;
        kd.stone += p.s;
      }
    }
  }
  for (let i = 0; i < u.count; i++) {
    u.state[i] = 0;
    u.job[i] = 0;
    u.target[i] = -1;
    u.path[i] = null;
  }
  // saves of version 2 and later remember relations, wars, rulers, families and more
  if (d.extras) importExtras(w, d.extras);
  return w;
}
