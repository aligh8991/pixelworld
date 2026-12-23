import { emptyWorld, createGrid } from './world';
import type { World } from './world';
import type { SaveData } from '../shared/protocol';
import { createRng } from './rng';
import { MAX_UNITS } from '../shared/constants';
import { exportExtras, importExtras } from './extras';

const FIELDS = ['alive', 'kind', 'sex', 'look', 'pid', 'nameSeed', 'traits', 'genes', 'x', 'y', 'hp', 'hunger', 'age', 'maxAge', 'state', 'job', 'kingdom', 'timer', 'target', 'tx', 'ty', 'bubble', 'face', 'moving', 'pathI'];

// The save version. A save of any other version is refused: the game keeps nothing from earlier versions, so there is no code to bring them up to date.
// Change the number whenever what a save holds changes.
export const SAVE_VERSION = 4;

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
  if (d.version !== SAVE_VERSION || !d.extras) throw new Error('This save is from another version of the game and cannot be loaded.');
  const w = emptyWorld(d.seed, d.size, d.style, d.type.slice(), d.res.slice(), d.bld.slice(), d.bvar.slice(), d.owner.slice());
  w.tick = d.tick;
  w.rng = createRng(1);
  w.rng.setState(d.rngState);
  w.grid = createGrid(d.size, MAX_UNITS);
  const u = w.units;
  u.count = d.units.count;
  u.free = d.units.free.slice();
  for (const f of FIELDS) (u as any)[f].set(d.units[f]);
  w.nextPid = d.units.nextPid;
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
  importExtras(w, d.extras);
  return w;
}
