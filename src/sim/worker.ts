import { createWorld } from './world';
import type { World } from './world';
import { step, applyBrush, buildStats, inspectAt } from './step';
import { serializeWorld, deserializeWorld } from './serialize';
import { yearOf } from './world';
import { TICK_MS, ST } from '../shared/constants';
import { isPerson } from '../shared/creatures';
import { stageOf } from '../shared/look';
import { isSoldier, generalOf, makePeace, cancelPlot } from './war';
import { buildWarView } from './warView';
import { buildUnitView } from './unitView';
import { frameGear, baseRole, gearBits } from './gear';
import { poseOf } from './pose';
import { rulerOf, mayorOf } from './ruler';
import { addKingdomFields } from './kingdomView';
import { engineFrame } from './siege';
import { cloudsOf, intensity } from './weather';
import { fireTiles, boltList } from './fire';
import { effectsOf } from './disaster';
import { drainFx } from './fx';
import { applyEdit } from './edit';
import { setLaws } from './laws';
import type { ToWorker, FromWorker, UnitFrame, TileArrays, SaveMeta } from '../shared/protocol';

const ctx: any = self;
let world: World | null = null;
let speed = 1;
let acc = 0;
let last = performance.now();
let lastFrame = 0;
let forceFrame = false;
let metaCount = 0;

function post(msg: FromWorker, transfer: any[]): void {
  ctx.postMessage(msg, transfer);
}

function kmeta(w: World): Int8Array {
  const m = new Int8Array(w.kingdoms.length * 2);
  for (let i = 0; i < w.kingdoms.length; i++) {
    m[i * 2] = w.kingdoms[i].color;
    m[i * 2 + 1] = w.kingdoms[i].race;
  }
  return m;
}

function sendReady(w: World): void {
  const tiles: TileArrays = { size: w.size, type: w.type.slice(), res: w.res.slice(), bld: w.bld.slice(), bvar: w.bvar.slice(), owner: w.owner.slice(), road: w.road.slice() };
  post({ type: 'ready', tiles, kmeta: kmeta(w), seed: w.seed, style: w.style }, [tiles.type.buffer, tiles.res.buffer, tiles.bld.buffer, tiles.bvar.buffer, tiles.owner.buffer, (tiles.road as Uint8Array).buffer]);
  w.dirty = [];
  w.dirtyMark.fill(0);
  forceFrame = true;
}

// the rulers of the kingdoms and the mayors of the villages, who are marked on the map (see rankMarks.ts)
function rankedUnits(w: World): { rulers: Set<number>; mayors: Set<number> } {
  const rulers = new Set<number>();
  const mayors = new Set<number>();
  for (const v of w.kingdoms) {
    if (!v.alive) continue;
    const r = rulerOf(w, v.id);
    if (r) rulers.add(r.unit);
    const m = mayorOf(w, v.id);
    if (m) mayors.add(m.unit);
  }
  return { rulers, mayors };
}

// the units of a frame, with what every person is shown doing (role: the tool of the job, or a pose, see pose.ts) and what they carry and wear (gear, see gear.ts)
function buildUnitFrame(w: World): UnitFrame & { gear: Uint8Array } {
  const u = w.units;
  const g = frameGear(w);
  const ranked = rankedUnits(w);
  let n = 0;
  for (let i = 0; i < u.count; i++) if (u.alive[i] === 1) n++;
  const f: UnitFrame & { gear: Uint8Array } = {
    n,
    id: new Int32Array(n),
    x: new Float32Array(n),
    y: new Float32Array(n),
    kind: new Uint8Array(n),
    kingdom: new Int16Array(n),
    bubble: new Uint8Array(n),
    flags: new Uint8Array(n),
    sex: new Uint8Array(n),
    look: new Uint8Array(n),
    stage: new Uint8Array(n),
    role: new Uint8Array(n),
    gear: new Uint8Array(n),
  };
  let k = 0;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0) continue;
    f.id[k] = i;
    f.x[k] = u.x[i];
    f.y[k] = u.y[i];
    f.kind[k] = u.kind[i];
    f.kingdom[k] = u.kingdom[i];
    f.bubble[k] = u.bubble[i];
    // bit 0 faces left, bit 1 is moving, bit 2 is working, bit 3 is a general, bit 4 is a ruler, bit 5 is a mayor
    f.flags[k] = u.face[i] | (u.moving[i] << 1) | (u.state[i] === ST.WORK ? 4 : 0) | (isSoldier(i) && generalOf(u.kingdom[i]) === i ? 8 : 0) | (ranked.rulers.has(i) ? 16 : 0) | (ranked.mayors.has(i) ? 32 : 0);
    f.sex[k] = u.sex[i];
    f.look[k] = u.look[i];
    f.stage[k] = stageOf(u.kind[i], u.age[i], u.maxAge[i]);
    const role = isPerson(u.kind[i]) ? baseRole(w, i) : 0;
    // what they carry follows the job, but a pose is what is drawn
    f.role[k] = poseOf(w, i) || role;
    f.gear[k] = gearBits(w, i, g, role);
    k++;
  }
  return f;
}

function buildClouds(w: World): Float32Array {
  const list = cloudsOf(w);
  const a = new Float32Array(list.length * 6);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    a[i * 6] = c.x;
    a[i * 6 + 1] = c.y;
    a[i * 6 + 2] = c.r;
    a[i * 6 + 3] = intensity(c);
    a[i * 6 + 4] = c.id;
    a[i * 6 + 5] = c.kind;
  }
  return a;
}

function buildEffects(w: World): Float32Array {
  const list = effectsOf(w);
  const a = new Float32Array(list.length * 6);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    a[i * 6] = e.kind;
    a[i * 6 + 1] = e.x;
    a[i * 6 + 2] = e.y;
    a[i * 6 + 3] = e.r;
    a[i * 6 + 4] = e.age;
    a[i * 6 + 5] = e.life;
  }
  return a;
}

function sendFrame(w: World): void {
  const uf = buildUnitFrame(w);
  const d = w.dirty;
  const patches = new Int32Array(d.length * 6);
  for (let i = 0; i < d.length; i++) {
    const idx = d[i];
    patches[i * 6] = idx;
    patches[i * 6 + 1] = w.type[idx];
    patches[i * 6 + 2] = w.res[idx];
    patches[i * 6 + 3] = w.bld[idx];
    // the road of the tile rides in the bits above the variant's lowest eight
    patches[i * 6 + 4] = w.bvar[idx] + 256 * w.road[idx];
    patches[i * 6 + 5] = w.owner[idx];
    w.dirtyMark[idx] = 0;
  }
  w.dirty = [];
  const events = w.events;
  w.events = [];
  metaCount++;
  const stats = metaCount % 10 === 1 || forceFrame ? buildStats(w) : null;
  // the wars and plots for the Wars page travel with the stats, and so do the kingdom facts for the Kingdoms page
  if (stats) {
    const view = buildWarView(w);
    stats.wars = view.wars;
    stats.plots = view.plots;
    addKingdomFields(w, stats.list);
  }
  forceFrame = false;
  const km = kmeta(w);
  const clouds = buildClouds(w);
  const fires = Int32Array.from(fireTiles(w));
  const bolts = Float32Array.from(boltList(w));
  const effects = buildEffects(w);
  const fx = Float32Array.from(drainFx(w));
  const engines = engineFrame(w);
  post(
    { type: 'frame', tick: w.tick, year: yearOf(w), units: uf, patches, kmeta: km, clouds, fires, bolts, effects, fx, engines, events, stats },
    [uf.id.buffer, uf.x.buffer, uf.y.buffer, uf.kind.buffer, uf.kingdom.buffer, uf.bubble.buffer, uf.flags.buffer, uf.sex.buffer, uf.look.buffer, uf.stage.buffer, uf.role.buffer, uf.gear.buffer, patches.buffer, km.buffer, clouds.buffer, fires.buffer, bolts.buffer, effects.buffer, fx.buffer, engines.buffer],
  );
}

function loop(): void {
  const now = performance.now();
  const dt = now - last;
  last = now;
  const w = world;
  if (!w) return;
  if (speed > 0) {
    acc += Math.min(dt, 250) * speed;
    const deadline = performance.now() + 14;
    while (acc >= TICK_MS && performance.now() < deadline) {
      step(w);
      acc -= TICK_MS;
    }
    if (acc > TICK_MS * 4) acc = 0;
  }
  if (now - lastFrame >= 50 && (speed > 0 || forceFrame || w.dirty.length > 0)) {
    lastFrame = now;
    sendFrame(w);
  }
}

ctx.onmessage = (e: MessageEvent) => {
  const m = e.data as ToWorker;
  if (m.type === 'init') {
    world = createWorld(m.seed, m.size, m.style, m.options);
    sendReady(world);
  } else if (m.type === 'load') {
    world = deserializeWorld(m.data);
    sendReady(world);
  } else if (m.type === 'speed') {
    speed = m.value;
  } else if (world && m.type === 'apply') {
    applyBrush(world, m.brush, m.x, m.y, m.radius);
    forceFrame = true;
  } else if (world && m.type === 'edit') {
    applyEdit(world, m);
    forceFrame = true;
  } else if (world && m.type === 'warop') {
    // from the Wars page: end a war, or stop a plot before it becomes one
    if (m.op === 'peace') makePeace(world, m.a, m.b);
    else cancelPlot(world, m.a, m.b);
    forceFrame = true;
  } else if (world && m.type === 'laws') {
    setLaws(world, m.laws);
  } else if (world && m.type === 'inspect') {
    // a window that refreshes itself asks for its creature by number, so it never lands on a neighbour
    const info = inspectAt(world, m.x, m.y, m.unit === undefined ? -1 : m.unit);
    // a person or an animal also comes with the numbers and the look for the creature window
    if (info && info.unit >= 0) info.view = buildUnitView(world, info.unit);
    post({ type: 'inspect', req: m.req, info }, []);
  } else if (world && m.type === 'save') {
    const data = serializeWorld(world);
    const st = buildStats(world);
    const meta: SaveMeta = { slot: m.slot, savedAt: Date.now(), seed: world.seed, size: world.size, year: st.year, pop: st.persons, kingdoms: st.kingdoms };
    post({ type: 'saved', slot: m.slot, data, meta }, []);
  }
};

setInterval(loop, 16);
