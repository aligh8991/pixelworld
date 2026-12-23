import { ROLE } from '../../shared/look';
import { setPx, getPx } from './img';
import type { Img } from './img';
import { hexc, mix, ca } from './color';
import { unitImage } from './units';
import type { UnitSpec } from './units';

// The poses of a person (see ROLE in shared/look.ts and sim/pose.ts): the plain picture of the person, standing, with the pose drawn over it. The two phases of a pose are the frames 4 and 5, which the screen swaps
// about four times a second (a burning person who walks has the walking frames 0 to 3, and the flames flicker with them).
// Everything is drawn in code over the one picture of the person, so every race, sex, age and outfit has every pose. A tool of work (the first five roles) is not a pose: see unitImage in units.ts.
const CX = 9;

const SKIN_FALLBACK = hexc('#e8b88a');
const WOOD = hexc('#8a5a30');
const WOOD_DARK = hexc('#5a3a1e');
const STEEL = hexc('#8e8a9c');
const STEEL_DARK = hexc('#4a4a56');
const STEEL_LIGHT = hexc('#c8c8d8');
const WATER_LIGHT = hexc('#8fc1ee');
const WATER_MID = hexc('#4f86c6');
const WATER_DARK = hexc('#2f5a96');
const BUBBLE = hexc('#cfe8ff');
const FLAME_OUTER = hexc('#ff5a1e');
const FLAME_INNER = hexc('#ffd23a');
const ICE_TINT = hexc('#9fd8ff');
const ICE_WHITE = hexc('#e8f8ff');
const STAR = hexc('#ffe45a');
const GOLD_LIGHT = hexc('#fff2a8');
const SPARK_A = hexc('#ffb347');
const SPARK_B = hexc('#ffe27a');
const CHAT = hexc('#f4f4f8');
const CHAT_DOT = hexc('#58506a');
const LINE = hexc('#d8d8e4');
const RED = hexc('#d9473f');
const STRING = hexc('#e8e0d0');

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// the part of a picture that is solid (the ground shadow is not)
function boxOf(img: Img): Box {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (ca(img.px[y * img.w + x]) !== 255) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1 };
}

function copy(img: Img): Img {
  return { w: img.w, h: img.h, px: img.px.slice() };
}

// the colour of the face of the person, to draw hands in
function skinOf(img: Img, b: Box): number {
  const c = getPx(img, CX, b.y0 + 3);
  return ca(c) === 255 ? c : SKIN_FALLBACK;
}

function line(img: Img, pts: number[][], c: number): void {
  for (const p of pts) setPx(img, p[0], p[1], c);
}

// every solid picture element takes a share of a colour
function tint(img: Img, c: number, share: number): void {
  for (let i = 0; i < img.px.length; i++) if (ca(img.px[i]) === 255) img.px[i] = mix(img.px[i], c, share);
}

// the person up to the neck in water, with the arms waving over it
function drown(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  const wl = b.y0 + 6;
  for (let y = wl + 1; y < img.h; y++) for (let x = 0; x < img.w; x++) img.px[y * img.w + x] = 0;
  const skin = skinOf(base, b);
  for (let y = b.y0 - 1 - phase; y < wl; y++) setPx(img, CX - 3, y, skin);
  for (let y = b.y0 - 2 + phase; y < wl; y++) setPx(img, CX + 3, y, skin);
  for (let x = CX - 5; x <= CX + 5; x++) {
    setPx(img, x, wl, (x + phase) & 1 ? WATER_LIGHT : WATER_MID);
    setPx(img, x, wl + 1, WATER_MID);
    if (Math.abs(x - CX) <= 3) setPx(img, x, wl + 2, WATER_DARK);
  }
  setPx(img, CX + 5, b.y0 - 3 - phase, BUBBLE);
  setPx(img, CX + 6, b.y0 - 5, BUBBLE);
  return img;
}

// sitting on a stool: the legs are folded away and the body sinks
function rest(base: Img): Img {
  const b = boxOf(base);
  const img = { w: base.w, h: base.h, px: new Uint32Array(base.px.length) } as Img;
  for (let y = 0; y < base.h; y++) {
    for (let x = 0; x < base.w; x++) {
      const c = base.px[y * base.w + x];
      if (c === 0) continue;
      if (ca(c) !== 255) {
        img.px[y * base.w + x] = c;
        continue;
      }
      if (y === b.y1 - 1 || y === b.y1 - 2) continue;
      setPx(img, x, y < b.y1 - 2 ? y + 2 : y, c);
    }
  }
  for (let x = CX - 3; x <= CX + 2; x++) setPx(img, x, b.y1 - 1, WOOD);
  setPx(img, CX - 3, b.y1, WOOD_DARK);
  setPx(img, CX + 2, b.y1, WOOD_DARK);
  return img;
}

// both arms stretched up over the head, with a glow that rises and falls
function pray(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  const skin = skinOf(base, b);
  for (let y = b.y0 - 1 - phase; y < b.y0 + 6; y++) {
    setPx(img, CX - 3, y, skin);
    setPx(img, CX + 3, y, skin);
  }
  setPx(img, CX, b.y0 - 3 - phase, GOLD_LIGHT);
  setPx(img, CX - 1, b.y0 - 2 - phase, GOLD_LIGHT);
  setPx(img, CX + 1, b.y0 - 2 - phase, GOLD_LIGHT);
  return img;
}

// one hand out in a gesture and a speech bubble that fills with dots
function talk(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  const skin = skinOf(base, b);
  setPx(img, CX + 4, b.y0 + 6 - phase, skin);
  setPx(img, CX + 5, b.y0 + 5 - phase, skin);
  for (let x = CX + 3; x <= CX + 7; x++) {
    setPx(img, x, b.y0 - 4, CHAT);
    setPx(img, x, b.y0 - 3, CHAT);
  }
  setPx(img, CX + 3, b.y0 - 2, CHAT);
  setPx(img, CX + 4, b.y0 - 3, CHAT_DOT);
  if (phase === 1) setPx(img, CX + 6, b.y0 - 3, CHAT_DOT);
  return img;
}

// a rod over the shoulder, a line in the water and a float that bobs
function fish(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  line(img, [[CX + 3, b.y0 + 8], [CX + 4, b.y0 + 7], [CX + 5, b.y0 + 6], [CX + 6, b.y0 + 5], [CX + 7, b.y0 + 4], [CX + 8, b.y0 + 3]], WOOD);
  for (let y = b.y0 + 4; y < b.y1 - 2 + phase; y++) setPx(img, CX + 8, y, LINE);
  setPx(img, CX + 8, b.y1 - 2 + phase, RED);
  setPx(img, CX + 8, b.y1 - 1 + phase, CHAT);
  return img;
}

// a bow drawn back: the string and the arrow come back on the second frame
function hunt(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  const y = b.y0 + 6;
  line(img, [[CX + 5, y - 2], [CX + 6, y - 1], [CX + 6, y], [CX + 6, y + 1], [CX + 5, y + 2]], WOOD);
  for (let k = -1; k <= 1; k++) setPx(img, CX + 5 - (k === 0 ? phase : 0), y + k, STRING);
  for (let x = CX + 2 + phase; x <= CX + 7; x++) setPx(img, x, y, x === CX + 7 ? STEEL_LIGHT : WOOD_DARK);
  return img;
}

// the hammer of the builder, over an anvil, and sparks that fly when it comes down
function forge(spec: UnitSpec, phase: number): Img {
  const img = unitImage({ ...spec, role: ROLE.BUILD, frame: 4 + phase });
  const b = boxOf(img);
  for (let x = CX + 3; x <= CX + 6; x++) setPx(img, x, b.y1 - 1, x === CX + 3 ? STEEL_LIGHT : STEEL);
  for (let x = CX + 4; x <= CX + 5; x++) setPx(img, x, b.y1, STEEL_DARK);
  if (phase === 1) {
    setPx(img, CX + 7, b.y1 - 3, SPARK_A);
    setPx(img, CX + 6, b.y1 - 5, SPARK_B);
    setPx(img, CX + 4, b.y1 - 5, SPARK_A);
  } else {
    setPx(img, CX + 6, b.y1 - 3, SPARK_A);
  }
  return img;
}

// the flames of a burning person: three arrangements that follow one another, so they flicker
const FLAMES: number[][][] = [
  [[-3, 3], [3, 2], [0, -1], [-2, 7], [3, 8]],
  [[-3, 2], [3, 4], [1, -2], [-3, 8], [2, 6]],
  [[-2, 4], [3, 1], [-1, -1], [3, 7], [-3, 6]],
];

function burn(base: Img, frame: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  tint(img, hexc('#ff7a2a'), 0.28);
  for (const f of FLAMES[frame % 3]) {
    const x = CX + f[0];
    const y = b.y0 + f[1];
    setPx(img, x, y, FLAME_OUTER);
    setPx(img, x, y - 1, FLAME_INNER);
  }
  return img;
}

// frozen stiff: a blue-white cast, frost on the head, and ice that glints
function frozen(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  tint(img, ICE_TINT, 0.5);
  for (let x = CX - 2; x <= CX + 2; x++) setPx(img, x, b.y0 - 1, ICE_WHITE);
  setPx(img, b.x0 - 1, b.y0 + 4 + phase, ICE_WHITE);
  setPx(img, b.x1 + 1, b.y1 - 4 - phase, ICE_WHITE);
  setPx(img, CX + 1 + phase * 2, b.y0 + 2, ICE_WHITE);
  return img;
}

// stars that circle the head
function stunned(base: Img, phase: number): Img {
  const img = copy(base);
  const b = boxOf(img);
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + phase * (Math.PI / 3);
    const x = CX + Math.round(Math.cos(a) * 4);
    const y = b.y0 - 2 + Math.round(Math.sin(a) * 1.5);
    setPx(img, x, y, STAR);
    setPx(img, x, y - 1, GOLD_LIGHT);
  }
  return img;
}

// The picture of a person with a pose (a role of REST or more), or the plain picture for any other role.
export function posedUnitImage(spec: UnitSpec): Img {
  if (spec.role < ROLE.REST) return unitImage(spec);
  const phase = spec.frame & 1;
  if (spec.role === ROLE.FORGE) return forge(spec, phase);
  // a person who burns may be walking: the walking frames 0 to 3 are kept, and any other frame stands
  const frame = spec.role === ROLE.BURN && spec.frame < 4 ? spec.frame : 0;
  const base = unitImage({ ...spec, role: ROLE.NONE, frame });
  switch (spec.role) {
    case ROLE.DROWN:
      return drown(base, phase);
    case ROLE.REST:
      return rest(base);
    case ROLE.PRAY:
      return pray(base, phase);
    case ROLE.TALK:
      return talk(base, phase);
    case ROLE.FISH:
      return fish(base, phase);
    case ROLE.HUNT:
      return hunt(base, phase);
    case ROLE.BURN:
      return burn(base, spec.frame);
    case ROLE.FROZEN:
      return frozen(base, phase);
    default:
      return stunned(base, phase);
  }
}
