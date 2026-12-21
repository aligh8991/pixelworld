import { FX, FX_STRIDE } from '../shared/fx';
import type { GameEvent } from '../shared/protocol';

// What should be heard, worked out as plain data so it can be tested without any sound hardware (the making of the sounds is in synth.ts, the playing in sound.ts).
// The simulation says what happened (fx: deaths, arrows, collapses, strikes and crowns; effects: meteors and quakes; bolts: lightning; events: wars, peace, new realms and so on),
// and the view says what part of the map is on the screen. A sound on the map is heard when it is on the screen or near it, louder in the middle and to the side it came from,
// and quieter when the map is zoomed out far. Nothing here touches the random numbers of the simulation.
export type SoundName =
  | 'death'
  | 'deathSoft'
  | 'animal'
  | 'arrow'
  | 'collapse'
  | 'strike'
  | 'crown'
  | 'meteorFall'
  | 'meteorHit'
  | 'quake'
  | 'thunder'
  | 'click'
  | 'horn'
  | 'peace'
  | 'found'
  | 'stage'
  | 'rebel'
  | 'alliance'
  | 'discovery';

// the part of the map on the screen, in tiles
export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Cue {
  sound: SoundName;
  // 0 to 1, how loud
  gain: number;
  // -1 left to 1 right
  pan: number;
  // seconds from now
  delay: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Where a sound at a tile lands in the mix, or null when it is too far from the screen. reach is how far past the edge of the screen it can be heard, as a multiple of half the screen.
export function place(view: View, x: number, y: number, reach: number = 1.3): { gain: number; pan: number } | null {
  const hw = Math.max(1, (view.x1 - view.x0) / 2);
  const hh = Math.max(1, (view.y1 - view.y0) / 2);
  const cx = (view.x0 + view.x1) / 2;
  const cy = (view.y0 + view.y1) / 2;
  const nd = Math.hypot((x - cx) / (hw * reach), (y - cy) / (hh * reach));
  if (nd >= 1) return null;
  // zoomed far out, there is too much going on to hear it all
  const near = clamp(24 / hw, 0.15, 1);
  return { gain: Math.pow(1 - nd, 1.5) * near, pan: clamp((x - cx) / hw, -1, 1) * 0.8 };
}

// a big event can be heard from far, and never fades below this
const LOUD_FLOOR = 0.3;

function loud(view: View, x: number, y: number): { gain: number; pan: number } | null {
  const p = place(view, x, y, 2.5);
  return p ? { gain: Math.max(p.gain, LOUD_FLOOR), pan: p.pan } : null;
}

// how many of each kind can start in one frame
const CAPS: Partial<Record<SoundName, number>> = { death: 3, deathSoft: 2, animal: 2, arrow: 3, collapse: 2, strike: 2, crown: 1 };

// the sounds of the deaths, arrows, collapses, strikes and crowns of one frame (see shared/fx.ts)
export function planFx(fx: ArrayLike<number>, view: View): Cue[] {
  const out: Cue[] = [];
  const count: Record<string, number> = {};
  for (let i = 0; i + FX_STRIDE <= fx.length; i += FX_STRIDE) {
    const kind = fx[i];
    const b = fx[i + 4];
    let name: SoundName | null = null;
    if (kind === FX.DEATH) name = (b & 2) !== 0 ? 'animal' : (b & 1) !== 0 ? 'death' : 'deathSoft';
    else if (kind === FX.ARROW) name = 'arrow';
    else if (kind === FX.COLLAPSE) name = 'collapse';
    else if (kind === FX.STRIKE) name = 'strike';
    else if (kind === FX.CROWN) name = 'crown';
    if (!name) continue;
    if ((count[name] || 0) >= (CAPS[name] === undefined ? 2 : (CAPS[name] as number))) continue;
    const p = name === 'crown' ? loud(view, fx[i + 1], fx[i + 2]) : place(view, fx[i + 1], fx[i + 2]);
    if (!p) continue;
    count[name] = (count[name] || 0) + 1;
    out.push({ sound: name, gain: p.gain, pan: p.pan, delay: 0 });
  }
  return out;
}

// the meteors and quakes that are going on (six numbers each: kind, x, y, radius, age and life); seen remembers what was already heard, so each is heard once
export function planEffects(effects: ArrayLike<number>, seen: Map<string, number>, view: View): Cue[] {
  const out: Cue[] = [];
  const live = new Set<string>();
  for (let i = 0; i + 6 <= effects.length; i += 6) {
    const kind = effects[i];
    const x = effects[i + 1];
    const y = effects[i + 2];
    const age = effects[i + 4];
    const key = (kind === 0 ? 'm' : 'q') + Math.round(x) + ',' + Math.round(y);
    live.add(key);
    const flags = seen.get(key) || 0;
    let next = flags;
    const p = loud(view, x, y);
    if (kind === 0) {
      if ((flags & 1) === 0) {
        next |= 1;
        if (p) out.push({ sound: 'meteorFall', gain: p.gain, pan: p.pan, delay: 0 });
      }
      if (age >= 8 && (flags & 2) === 0) {
        next |= 2;
        if (p) out.push({ sound: 'meteorHit', gain: p.gain, pan: p.pan, delay: 0 });
      }
    } else if ((flags & 1) === 0) {
      next |= 1;
      if (p) out.push({ sound: 'quake', gain: p.gain, pan: p.pan, delay: 0 });
    }
    seen.set(key, next);
  }
  const gone: string[] = [];
  seen.forEach((_v, k) => {
    if (!live.has(k)) gone.push(k);
  });
  for (const k of gone) seen.delete(k);
  return out;
}

// the lightning bolts (three numbers each: x, y, age); thunder follows each one, later the farther it is from the middle of the screen
export function planBolts(bolts: ArrayLike<number>, seen: Set<string>, view: View): Cue[] {
  const out: Cue[] = [];
  const live = new Set<string>();
  const cx = (view.x0 + view.x1) / 2;
  const cy = (view.y0 + view.y1) / 2;
  for (let i = 0; i + 3 <= bolts.length; i += 3) {
    const x = bolts[i];
    const y = bolts[i + 1];
    const key = Math.round(x) + ',' + Math.round(y);
    live.add(key);
    if (seen.has(key)) continue;
    seen.add(key);
    const p = loud(view, x, y);
    if (p) out.push({ sound: 'thunder', gain: p.gain, pan: p.pan, delay: clamp(Math.hypot(x - cx, y - cy) * 0.03, 0.1, 1.5) });
  }
  const gone: string[] = [];
  seen.forEach((k) => {
    if (!live.has(k)) gone.push(k);
  });
  for (const k of gone) seen.delete(k);
  return out;
}

// the events of the realms that have a sound of their own, heard wherever they happen (at most one of each kind in a frame)
export function planEvents(events: GameEvent[]): Cue[] {
  const out: Cue[] = [];
  const done = new Set<SoundName>();
  for (const e of events) {
    let name: SoundName | null = null;
    if (e.kind === 'war') {
      if (e.text.indexOf('declared war') >= 0 || e.text.indexOf('went to war') >= 0 || e.text.indexOf('is at war') >= 0) name = 'horn';
    } else if (e.kind === 'peace') name = 'peace';
    else if (e.kind === 'found') name = 'found';
    else if (e.kind === 'stage') name = 'stage';
    else if (e.kind === 'rebel') name = 'rebel';
    else if (e.kind === 'alliance') name = 'alliance';
    else if (e.kind === 'discovery') name = 'discovery';
    if (!name || done.has(name)) continue;
    done.add(name);
    out.push({ sound: name, gain: 0.6, pan: 0, delay: 0 });
  }
  return out;
}

// ---- the sound of the world ----

// how much daylight there is, 0 at midnight and 1 at noon, from the time of day of the sky (0 to 1, see sky.ts; the time 0.5 is noon)
export function dayness(day: number): number {
  return 0.5 - 0.5 * Math.cos(day * Math.PI * 2);
}

// how much rain is falling over the screen, 0 to 1, from the rain clouds of the frame (six numbers each: x, y, radius, thickness, number, kind; kind 0 is rain)
export function rainOver(clouds: ArrayLike<number>, view: View): number {
  const cx = (view.x0 + view.x1) / 2;
  const cy = (view.y0 + view.y1) / 2;
  const reach = Math.max(1, (view.x1 - view.x0) / 2) * 0.6;
  let rain = 0;
  for (let i = 0; i + 6 <= clouds.length; i += 6) {
    if (clouds[i + 5] !== 0) continue;
    if (Math.hypot(clouds[i] - cx, clouds[i + 1] - cy) < clouds[i + 2] + reach) rain += clouds[i + 3];
  }
  return clamp(rain, 0, 1);
}

// ---- the music ----
export type Mood = 'calm' | 'night' | 'war';

export function moodOf(day: number, war: boolean): Mood {
  if (war) return 'war';
  return dayness(day) < 0.3 ? 'night' : 'calm';
}

// the notes of each tune, in half steps above the root (a bright scale by day, a sad one by night, a dark one in war), and the root as a note of the piano (69 is the A of 440 Hz)
export const SCALES: Record<Mood, number[]> = {
  calm: [0, 2, 4, 7, 9],
  night: [0, 3, 5, 7, 10],
  war: [0, 1, 3, 5, 7, 8],
};
export const ROOTS: Record<Mood, number> = { calm: 57, night: 50, war: 38 };
// how many steps of the scale the tune may climb above the root
const SPAN = 2;

export function freqOf(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export interface Note {
  note: number;
  // seconds the note rings, and seconds until the next one
  dur: number;
  wait: number;
  // whether a fifth above it rings with it
  fifth: boolean;
}

// The next note of the tune: a step up or down the scale from the last one (the step is the place in the scale over SPAN octaves), or a rest in the same place.
export function nextNote(mood: Mood, rng: () => number, lastStep: number): { note: Note; step: number } {
  const scale = SCALES[mood];
  const top = scale.length * SPAN - 1;
  const step = clamp(lastStep + Math.floor(rng() * 5) - 2, 0, top);
  const note = ROOTS[mood] + 12 * Math.floor(step / scale.length) + scale[step % scale.length];
  const slow = mood === 'night' ? 1.4 : mood === 'war' ? 0.5 : 1;
  const dur = (2.5 + rng() * 1.5) * slow;
  const wait = (1.8 + rng() * 2.7) * slow;
  return { note: { note, dur, wait, fifth: rng() < 0.3 }, step };
}

// ---- keeping the sounds from piling up ----

// the least time between two sounds of one kind, in milliseconds
const GAPS: Partial<Record<SoundName, number>> = { death: 80, deathSoft: 120, animal: 150, arrow: 50, collapse: 200, strike: 120, click: 30, crown: 500, horn: 1500, thunder: 400, meteorHit: 600, quake: 1500, meteorFall: 600 };
const DEFAULT_GAP = 150;

export class Limiter {
  private last = new Map<SoundName, number>();

  allow(sound: SoundName, now: number): boolean {
    const gap = GAPS[sound] === undefined ? DEFAULT_GAP : (GAPS[sound] as number);
    const before = this.last.get(sound);
    if (before !== undefined && now - before < gap) return false;
    this.last.set(sound, now);
    return true;
  }
}
