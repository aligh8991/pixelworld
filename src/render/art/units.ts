import { KIND, KINGDOM_COLORS } from '../../shared/constants';
import { isPredator } from '../../shared/creatures';
import { STAGE, ROLE, WEAPON } from '../../shared/look';
import { newImg, setPx, fillRect, outlineImg, shadowEllipse, getPx } from './img';
import type { Img } from './img';
import { hexc, mix, dark, shadowTint, WHITE } from './color';
import { SHEEP_ROWS, SHEEP_ROWS_B, WOLF_ROWS, WOLF_ROWS_B, BEAR_ROWS } from '../spriteData';
import { tierMetal, drawWeapon, drawCrown, drawScepter } from './gear';
import { hasWildArt, wildSprite, wildLegs, wildShadow } from './wildlife';

export const UNIT_CELL_W = 18;
export const UNIT_CELL_H = 20;
export const NEUTRAL_COLOR = 8;

// gear: what the person carries and wears besides the tool of the job (see WEAPON in shared/look.ts). Left out, a soldier has a spear and silver armour, as before.
export interface UnitSpec {
  kind: number;
  sex: number;
  stage: number;
  role: number;
  look: number;
  color: number;
  frame: number;
  gear?: number;
}

const CX = 9;
const YB = 18;

function tri(hex: string): number[] {
  const b = hexc(hex);
  return [shadowTint(b, 0.72), b, mix(b, WHITE, 0.28)];
}

const SKIN = [
  ['#f6d2b0', '#e8b88a', '#c68e5c', '#8d5a36'],
  ['#f8e8d6', '#efd2b4', '#d8b48a', '#a8805a'],
  ['#7fae4a', '#6a9a3e', '#8fb85a', '#5f8a46'],
  ['#e8b896', '#d89c78', '#c4805c', '#f0c8a8'],
];
const HAIR = [
  ['#3a2a1e', '#6b4423', '#c8a05a', '#a8442a'],
  ['#f2e08a', '#e8e8f0', '#5a8a4a', '#6a4a8a'],
  ['#1e1a22', '#3a2a1e', '#6a2a2a', '#2a3a2a'],
  ['#a8442a', '#6b4423', '#d8d0c0', '#1e1a22'],
];
const GREY_HAIR = '#d8d8e4';
const CLOTH_NEUTRAL = '#a58b6b';
const EYE = hexc('#2a1f2d');
const LEATHER = tri('#6b4a2e');
const BOOT = hexc('#2e2218');
const WOODC = tri('#8a5a30');
const METAL = tri('#8e8a9c');

interface Body {
  legH: number;
  torsoH: number;
  torsoW: number;
  headW: number;
  headH: number;
  armLen: number;
  hunch: number;
  skirt: boolean;
}

export function bodyFor(kind: number, sex: number, stage: number): Body {
  const f = sex === 1;
  let b: Body;
  if (kind === KIND.HUMAN) b = { legH: 3, torsoH: 4, torsoW: f ? 5 : 6, headW: 5, headH: 5, armLen: 3, hunch: 0, skirt: f };
  else if (kind === KIND.ELF) b = { legH: 4, torsoH: 4, torsoW: f ? 4 : 5, headW: 5, headH: 5, armLen: 3, hunch: 0, skirt: f };
  else if (kind === KIND.ORC) b = { legH: 3, torsoH: 4, torsoW: f ? 7 : 8, headW: 6, headH: 5, armLen: 3, hunch: 1, skirt: false };
  else b = { legH: 2, torsoH: 3, torsoW: f ? 6 : 7, headW: 5, headH: 5, armLen: 2, hunch: 0, skirt: f };
  if (stage === STAGE.CHILD) {
    if (kind === KIND.ORC) b = { legH: 2, torsoH: 3, torsoW: 5, headW: 5, headH: 4, armLen: 2, hunch: 0, skirt: false };
    else if (kind === KIND.DWARF) b = { legH: 1, torsoH: 3, torsoW: 5, headW: 4, headH: 4, armLen: 2, hunch: 0, skirt: f };
    else b = { legH: 2, torsoH: 2, torsoW: 4, headW: 4, headH: 4, armLen: 2, hunch: 0, skirt: f };
  } else if (stage === STAGE.ELDER) {
    b.hunch = Math.max(b.hunch, 1);
  }
  return b;
}

function shadedRect(img: Img, x: number, y: number, w: number, h: number, c: number[], roundTop: boolean): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (roundTop && j === 0 && (i === 0 || i === w - 1) && w >= 5) continue;
      let s = 1;
      if (w > 2 && i === 0) s = 2;
      else if (w > 2 && i === w - 1) s = 0;
      else if (h > 2 && j === 0) s = 2;
      else if (h > 2 && j === h - 1) s = 0;
      setPx(img, x + i, y + j, c[s]);
    }
  }
}

function vline(img: Img, x: number, y0: number, y1: number, c: number): void {
  for (let y = y0; y <= y1; y++) setPx(img, x, y, c);
}

// the tools of work: an axe, a pickaxe, a hoe or a scythe, a hammer, and the old plain spear of a soldier whose weapon is not given
function drawTool(img: Img, role: number, pose: number, hx: number, hy: number, scythe: boolean): void {
  let pts: number[][];
  if (pose === 0) pts = [[hx, hy], [hx, hy - 1], [hx, hy - 2], [hx, hy - 3], [hx, hy - 4]];
  else if (pose === 1) pts = [[hx, hy], [hx, hy - 1], [hx + 1, hy - 2], [hx + 1, hy - 3], [hx + 1, hy - 4]];
  else pts = [[hx, hy], [hx + 1, hy], [hx + 2, hy + 1], [hx + 3, hy + 2], [hx + 3, hy + 3]];
  for (const p of pts) setPx(img, p[0], Math.min(p[1], YB), WOODC[1]);
  const e = pts[pts.length - 1];
  const ex = e[0];
  const ey = Math.min(e[1], YB - 1);
  if (role === ROLE.WOOD) {
    setPx(img, ex, ey - 1, METAL[1]);
    setPx(img, ex + 1, ey - 1, METAL[2]);
    setPx(img, ex + 1, ey, METAL[2]);
    setPx(img, ex, ey, METAL[1]);
  } else if (role === ROLE.STONE) {
    for (let i = -1; i <= 1; i++) setPx(img, ex + i, ey - 1, i === 0 ? METAL[2] : METAL[1]);
    setPx(img, ex, ey - 2, METAL[0]);
  } else if (role === ROLE.FARM) {
    if (scythe) {
      // a long curved blade swept out from the top of the shaft
      setPx(img, ex, ey - 1, METAL[0]);
      setPx(img, ex + 1, ey - 1, METAL[1]);
      setPx(img, ex + 2, ey - 1, METAL[2]);
      setPx(img, ex + 3, ey, METAL[2]);
      setPx(img, ex + 3, ey + 1, METAL[1]);
    } else {
      setPx(img, ex + 1, ey - 1, METAL[2]);
      setPx(img, ex + 1, ey, METAL[1]);
      setPx(img, ex + 2, ey, METAL[1]);
    }
  } else if (role === ROLE.BUILD) {
    for (let i = -1; i <= 1; i++) {
      setPx(img, ex + i, ey - 1, i === 1 ? METAL[0] : METAL[1]);
      setPx(img, ex + i, ey - 2, METAL[2]);
    }
  } else if (role === ROLE.SOLDIER) {
    // a spear point on top of the shaft
    setPx(img, ex, ey - 1, METAL[2]);
    setPx(img, ex, ey - 2, METAL[1]);
    setPx(img, ex, ey - 3, METAL[0]);
  }
}

function humanoid(s: UnitSpec): Img {
  const img = newImg(UNIT_CELL_W, UNIT_CELL_H);
  const kind = s.kind;
  const b = bodyFor(kind, s.sex, s.stage);
  const female = s.sex === 1;
  const child = s.stage === STAGE.CHILD;
  const elder = s.stage === STAGE.ELDER;
  // the gear byte: bits 0-2 the weapon (6 and 7 are the crowns), bits 3-4 the metal tier, bit 5 a scythe
  const gear = s.gear || 0;
  const weapon = gear & 7;
  const tier = (gear >> 3) & 3;
  const scythe = (gear & 32) !== 0;
  const crowned = weapon === WEAPON.KING || weapon === WEAPON.QUEEN;
  // the metal of the helmet, armour and shield: silver when no gear is given, else wood, copper or iron by tier
  const tm = s.gear === undefined ? METAL : tierMetal(tier);
  // frames 0-3 are the walking cycle (apart, left foot up, together, right foot up); 4 and 5 are the work swing
  const work = s.frame >= 4;
  const step = s.frame === 1 || s.frame === 3 ? 1 : 0;
  const bob = step;
  const skin = tri(SKIN[kind][s.look & 3]);
  const hairHex = elder ? GREY_HAIR : HAIR[kind][(s.look >> 2) & 3];
  const hair = tri(hairHex);
  const style = (s.look >> 4) & 3;
  const extra = (s.look >> 6) & 3;
  const cloth = tri(s.color >= KINGDOM_COLORS.length ? CLOTH_NEUTRAL : KINGDOM_COLORS[s.color]);
  const pantsHex = kind === KIND.DWARF ? '#4a3a2e' : '#5a4636';
  const pants = tri(pantsHex);

  const tl = CX - Math.floor(b.torsoW / 2);
  const tr = tl + b.torsoW - 1;
  const yt = YB - b.legH - b.torsoH + 1 - bob;
  const legW = b.torsoW >= 7 ? 3 : 2;
  const legLen = b.legH + bob;

  // legs
  const legs = s.frame === 2 ? [tl + 1, tr - legW] : [tl, tr - legW + 1];
  for (let i = 0; i < 2; i++) {
    const lift = (s.frame === 1 && i === 0) || (s.frame === 3 && i === 1) ? 1 : 0;
    const top = YB - legLen + 1;
    const bottom = YB - lift;
    const legColor = kind === KIND.ORC ? skin : pants;
    for (let y = top; y <= bottom; y++) {
      for (let x = 0; x < legW; x++) setPx(img, legs[i] + x, y, x === 0 ? legColor[2] : x === legW - 1 ? legColor[0] : legColor[1]);
    }
    for (let x = 0; x < legW; x++) setPx(img, legs[i] + x, bottom, BOOT);
  }

  // torso, skirt, belt
  if (kind === KIND.ORC) {
    shadedRect(img, tl, yt, b.torsoW, b.torsoH, skin, false);
    if (female || child) fillRect(img, tl, yt, b.torsoW, 2, cloth[1]);
    else for (let j = 0; j < b.torsoH; j++) setPx(img, tl + 1 + j, yt + j, LEATHER[1]);
    fillRect(img, tl, yt + b.torsoH - 1, b.torsoW, 1, LEATHER[0]);
    fillRect(img, tl + 1, yt + b.torsoH, b.torsoW - 2, 2, LEATHER[1]);
  } else {
    shadedRect(img, tl, yt, b.torsoW, b.torsoH, cloth, false);
    if (!b.skirt && !child) fillRect(img, tl, yt + b.torsoH - 1, b.torsoW, 1, LEATHER[0]);
    if (kind === KIND.DWARF && !female && !child) setPx(img, CX, yt + b.torsoH - 1, hexc('#e8c050'));
    if (kind === KIND.ELF) fillRect(img, tl, yt + b.torsoH - 1, b.torsoW, 1, hexc('#79c34f'));
  }
  if (b.skirt) {
    const rows = child ? 1 : 2;
    for (let j = 0; j < rows; j++) {
      const hemR = s.frame === 2 ? tr : tr + 1;
      for (let x = tl - 1; x <= hemR; x++) setPx(img, x, yt + b.torsoH + j, x === tl - 1 ? cloth[2] : x === tr + 1 ? cloth[0] : cloth[1]);
    }
    if (kind === KIND.ELF) fillRect(img, tl - 1, yt + b.torsoH + rows - 1, b.torsoW + 2, 1, hexc('#79c34f'));
  }

  // arms
  const sleeve = kind === KIND.ORC ? skin[1] : cloth[1];
  const lx = tl - 1;
  const rx = tr + 1;
  const leftLen = s.frame === 1 ? Math.max(1, b.armLen - 1) : b.armLen;
  setPx(img, lx, yt, sleeve);
  for (let j = 1; j < leftLen; j++) setPx(img, lx, yt + j, skin[j === leftLen - 1 ? 1 : 2]);
  let handX = rx;
  let handY = yt + b.armLen - 1;
  let pose = 0;
  if (work && s.role !== ROLE.NONE && !child) {
    if (s.frame === 4) {
      setPx(img, rx, yt, sleeve);
      setPx(img, rx, yt - 1, skin[1]);
      handY = yt - 1;
      pose = 1;
    } else {
      setPx(img, rx, yt, sleeve);
      setPx(img, rx + 1, yt + 1, skin[1]);
      handX = rx + 1;
      handY = yt + 1;
      pose = 2;
    }
  } else {
    setPx(img, rx, yt, sleeve);
    const rightLen = s.frame === 3 && s.role === ROLE.NONE ? Math.max(1, b.armLen - 1) : b.armLen;
    for (let j = 1; j < rightLen; j++) setPx(img, rx, yt + j, skin[j === rightLen - 1 ? 1 : 0]);
  }

  // head
  const hx0 = CX - Math.floor(b.headW / 2) + (b.hunch > 0 ? 1 : 0);
  const hy0 = yt - b.headH + b.hunch;
  shadedRect(img, hx0, hy0, b.headW, b.headH, skin, true);
  const eyeRow = hy0 + b.headH - 3;
  const eyeL = hx0 + 1;
  const eyeR = hx0 + b.headW - 2;
  setPx(img, eyeL, eyeRow, EYE);
  setPx(img, eyeR, eyeRow, EYE);
  if (kind === KIND.ORC) {
    setPx(img, eyeL, eyeRow - 1, skin[0]);
    setPx(img, eyeR, eyeRow - 1, skin[0]);
    setPx(img, eyeL, hy0 + b.headH - 1, WHITE);
    setPx(img, eyeR, hy0 + b.headH - 1, WHITE);
    setPx(img, hx0 - 1, eyeRow - 1, skin[0]);
    setPx(img, hx0 + b.headW, eyeRow - 1, skin[0]);
  } else if (kind === KIND.ELF) {
    setPx(img, hx0 - 1, eyeRow, skin[1]);
    setPx(img, hx0 - 2, eyeRow - 1, skin[2]);
    setPx(img, hx0 + b.headW, eyeRow, skin[0]);
    setPx(img, hx0 + b.headW + 1, eyeRow - 1, skin[1]);
  } else {
    setPx(img, hx0 - 1, eyeRow, skin[0]);
    setPx(img, hx0 + b.headW, eyeRow, skin[0]);
  }
  if (female && !child) setPx(img, CX + (b.hunch > 0 ? 1 : 0), hy0 + b.headH - 1, hexc('#c0605a'));

  // hair, beards and headwear
  const hxr = hx0 + b.headW - 1;
  const cap = (rows: number): void => {
    for (let j = 0; j < rows; j++) {
      for (let x = hx0; x <= hxr; x++) {
        if (j === 0 && (x === hx0 || x === hxr) && b.headW >= 5) continue;
        setPx(img, x, hy0 + j, x === hx0 ? hair[2] : x === hxr ? hair[0] : hair[1]);
      }
    }
  };
  const side = (x: number, y0: number, y1: number): void => {
    for (let y = y0; y <= y1; y++) setPx(img, x, y, y % 2 === 0 ? hair[1] : hair[0]);
  };
  const midX = hx0 + Math.floor(b.headW / 2);
  const accent = hexc(['#d9473f', '#3f7fd9', '#e8b832', '#2fb5a3'][extra]);
  const helmet = kind === KIND.DWARF && !female && !child && extra === 3;

  if (child) {
    cap(1);
    if (female) {
      setPx(img, hx0 - 1, hy0 + 1, hair[1]);
      setPx(img, hx0 - 1, hy0 + 2, hair[0]);
      setPx(img, hx0 - 1, hy0, accent);
    } else if (style & 1) setPx(img, midX, hy0 - 1, hair[1]);
  } else if (kind === KIND.DWARF && female) {
    cap(2);
    side(hx0 - 1, hy0 + 1, yt + 3);
    side(hxr + 1, hy0 + 1, yt + 3);
    setPx(img, hx0 - 1, yt + 3, accent);
    setPx(img, hxr + 1, yt + 3, accent);
  } else if (kind === KIND.DWARF) {
    if (helmet) {
      for (let x = hx0; x <= hxr; x++) {
        setPx(img, x, hy0, METAL[x === hx0 ? 2 : x === hxr ? 0 : 1]);
        setPx(img, x, hy0 + 1, METAL[x === hx0 ? 2 : x === hxr ? 0 : 1]);
      }
      setPx(img, midX, hy0 - 1, METAL[2]);
      setPx(img, midX, hy0 + 2, METAL[0]);
    } else cap(2);
    const len = extra === 1 ? 3 : extra === 2 ? 4 : 5;
    for (let j = 0; j < len; j++) {
      const y = hy0 + b.headH - 2 + j;
      const w = j < 2 ? b.headW : Math.max(1, b.headW - (j - 1));
      for (let k = 0; k < w; k++) {
        const x = hx0 + Math.floor((b.headW - w) / 2) + k;
        if (extra === 2 && j >= 3 && k === Math.floor(w / 2) && w > 2) continue;
        setPx(img, x, y, k === 0 ? hair[2] : k === w - 1 ? hair[0] : hair[1]);
      }
    }
    if (extra === 1) {
      setPx(img, midX, hy0 + b.headH + 1, accent);
    }
  } else if (kind === KIND.ORC && !female) {
    if (style <= 1) {
      for (let j = -2; j <= 1; j++) setPx(img, midX, hy0 + j, hair[1]);
      setPx(img, midX - 1, hy0, hair[2]);
    } else if (style === 2) {
      fillRect(img, midX - 1, hy0 - 2, 2, 2, hair[1]);
      setPx(img, midX - 1, hy0 - 2, hair[2]);
      cap(1);
    }
  } else if (female) {
    cap(2);
    if (style === 0) {
      side(hx0 - 1, hy0 + 1, yt + 2);
      side(hxr + 1, hy0 + 1, yt + 2);
    } else if (style === 1) {
      setPx(img, hx0 - 1, hy0 + 1, accent);
      side(hx0 - 2, hy0 + 2, hy0 + 5);
    } else if (style === 2) {
      fillRect(img, midX - 1, hy0 - 2, 2, 2, hair[1]);
      setPx(img, midX - 1, hy0 - 2, hair[2]);
    } else {
      side(hx0 - 1, hy0 + 1, yt + 3);
      setPx(img, hx0 - 1, yt + 4, accent);
    }
  } else {
    let st = style;
    if (elder) st = style < 2 ? 2 : 0;
    if (st === 0) {
      cap(2);
      setPx(img, hx0, hy0 + 2, hair[2]);
      setPx(img, hxr, hy0 + 2, hair[0]);
    } else if (st === 1) {
      cap(1);
      for (const x of [hx0 + 1, hx0 + 3]) setPx(img, x, hy0 - 1, hair[1]);
      setPx(img, hx0 + 2, hy0 - 2, hair[2]);
    } else if (st === 2) {
      setPx(img, hx0, hy0 + 1, hair[2]);
      setPx(img, hxr, hy0 + 1, hair[0]);
      setPx(img, hx0 + 1, hy0, hair[2]);
      setPx(img, hxr - 1, hy0, hair[1]);
    } else {
      cap(2);
      side(hx0 - 1, hy0 + 1, hy0 + 3);
      side(hxr + 1, hy0 + 1, hy0 + 3);
    }
    const beardKind = elder ? Math.max(extra, 1) : extra;
    if ((kind === KIND.HUMAN || kind === KIND.ORC) && beardKind >= 1 && kind === KIND.HUMAN) {
      const rows = beardKind === 1 ? 1 : 3;
      for (let j = 0; j < rows; j++) {
        const y = hy0 + b.headH - 2 + j;
        const w = Math.max(1, b.headW - 2 + (j === 0 ? 0 : -j + 1));
        for (let k = 0; k < w; k++) setPx(img, hx0 + Math.floor((b.headW - w) / 2) + k, y, k === 0 ? hair[2] : k === w - 1 ? hair[0] : hair[1]);
      }
    }
  }

  // soldiers: a helmet with a crest of the race, a breastplate and a shield in the kingdom color, all in the metal of the tier
  if (s.role === ROLE.SOLDIER && !child) {
    for (let x = hx0; x <= hxr; x++) {
      const m = tm[x === hx0 ? 2 : x === hxr ? 0 : 1];
      if ((x !== hx0 && x !== hxr) || b.headW < 5) setPx(img, x, hy0, m);
      setPx(img, x, hy0 + 1, m);
    }
    setPx(img, midX, hy0 + 2, tm[0]);
    if (kind === KIND.HUMAN) {
      setPx(img, midX, hy0 - 1, cloth[2]);
    } else if (kind === KIND.ELF) {
      setPx(img, midX, hy0 - 1, hexc('#79c34f'));
      setPx(img, midX + 1, hy0 - 2, hexc('#79c34f'));
    } else if (kind === KIND.ORC) {
      setPx(img, hx0 - 1, hy0 - 1, WHITE);
      setPx(img, hx0 - 2, hy0 - 2, WHITE);
      setPx(img, hxr + 1, hy0 - 1, WHITE);
      setPx(img, hxr + 2, hy0 - 2, WHITE);
    } else {
      setPx(img, midX, hy0 - 1, tm[2]);
    }
    for (let x = tl; x <= tr; x++) {
      const m = tm[x === tl ? 2 : x === tr ? 0 : 1];
      setPx(img, x, yt, m);
      setPx(img, x, yt + 1, m);
    }
    setPx(img, CX, yt + 1, cloth[2]);
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 3; i++) {
        const border = i === 0 || i === 2 || j === 0 || j === 3;
        setPx(img, lx - 2 + i, yt + j, border ? tm[1] : cloth[2]);
      }
    }
  }

  // a king or a queen: a crown on the head and a scepter in the free hand
  if (crowned && !child) {
    drawCrown(img, hx0, hxr, hy0, midX, weapon === WEAPON.QUEEN);
    drawScepter(img, lx - 1, yt - 3, yt + b.armLen, weapon === WEAPON.QUEEN);
  }

  // tools, weapons and cane
  if (s.role !== ROLE.NONE && !child) {
    if (s.role === ROLE.SOLDIER && weapon >= WEAPON.SWORD && weapon <= WEAPON.CROSSBOW) drawWeapon(img, weapon, tier, pose, handX, handY, YB);
    else drawTool(img, s.role, pose, handX, handY, scythe);
  } else if (elder) {
    vline(img, rx + 1, handY, YB - 1, WOODC[1]);
    setPx(img, rx, handY, WOODC[2]);
  }

  outlineImg(img, 0.38);
  shadowEllipse(img, CX, YB + 1, child ? 3.4 : b.torsoW / 2 + 2, 1.3, 70);
  return img;
}

// ---- animals ----

const WOOL = ['#f6f3ea', '#efe4cc', '#d8d0c0', '#8a7a6a'];
const WOLFC = ['#8e8f9c', '#6a6a78', '#b0a090', '#d8d8e0'];
const BEARC = ['#8a5a33', '#5a3a22', '#2e2a2a', '#b08a5a'];

function rowsToImg(rows: string[], body: number, belly: number, face: number): Img {
  const h = rows.length;
  const w = rows[0].length;
  const img = newImg(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      let c = 0;
      if (ch === 'w' || ch === 'g' || ch === 'b') c = body;
      else if (ch === 'G') c = belly;
      else if (ch === 'd' || ch === 'l' || ch === 'n') c = face;
      else if (ch === 'e') c = hexc('#ffd23a');
      if (c !== 0) img.px[y * w + x] = c;
    }
  }
  return img;
}

function edgeShade(img: Img): void {
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const c = img.px[y * img.w + x];
      if (c === 0) continue;
      if (getPx(img, x, y - 1) === 0) img.px[y * img.w + x] = mix(c, WHITE, 0.22);
      else if (getPx(img, x, y + 1) === 0) img.px[y * img.w + x] = dark(c, 0.8);
    }
  }
}

// The head of an animal moves while it stands still. The front of the picture (the head and the neck, to the right: the animal faces right) is moved d pixels down against the rest (d > 0:
// a sheep grazing) or up (d < 0: a wolf lifting its head to howl, a bear raising its nose). The new picture is two pixels taller.
// (The animals of wildlife.ts have a picture of their own with the head down.)
const HEAD_PART = 0.62;
function headPose(img: Img, d: number): Img {
  const out = newImg(img.w, img.h + 2);
  const cut = Math.floor(img.w * HEAD_PART);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const c = img.px[y * img.w + x];
      if (c === 0) continue;
      const dy = x >= cut ? (d > 0 ? d : 0) : d > 0 ? 0 : -d;
      out.px[(y + dy) * img.w + x] = c;
    }
  }
  return out;
}

function animal(s: UnitSpec): Img {
  const wild = hasWildArt(s.kind);
  let sprite: Img;
  if (wild) {
    sprite = wildSprite(s);
  } else {
    const pal = s.look & 3;
    let rows: string[];
    let body: number;
    let belly: number;
    let face = hexc('#3a2a2a');
    if (s.kind === KIND.SHEEP) {
      rows = s.frame % 2 === 1 ? SHEEP_ROWS_B : SHEEP_ROWS;
      body = hexc(WOOL[pal]);
      belly = body;
    } else if (s.kind === KIND.WOLF) {
      rows = s.frame % 2 === 1 ? WOLF_ROWS_B : WOLF_ROWS;
      body = hexc(WOLFC[pal]);
      belly = mix(body, WHITE, 0.4);
      face = hexc('#2a1f2d');
    } else {
      rows = BEAR_ROWS;
      body = hexc(BEARC[pal]);
      belly = body;
      face = hexc('#2a1f2d');
    }
    sprite = rowsToImg(rows, body, belly, face);
    if (s.kind === KIND.SHEEP && s.sex === 0) {
      const horn = hexc('#e8dcc0');
      setPx(sprite, 9, 1, horn);
      setPx(sprite, 10, 1, horn);
      setPx(sprite, 10, 0, horn);
    }
  }
  // four walking poses: a lifted foot on the left (2), then on the right (3), and a small hop on 1 and 3 (a fish and a bird have no feet to lift: they have two pictures)
  if (!wild || wildLegs(s.kind)) {
    let last = sprite.h - 1;
    while (last > 0 && !sprite.px.slice(last * sprite.w, (last + 1) * sprite.w).some((c) => c !== 0)) last--;
    if (s.frame === 2) for (let x = 0; x < Math.floor(sprite.w / 2); x++) sprite.px[last * sprite.w + x] = 0;
    if (s.frame === 3) for (let x = Math.floor(sprite.w / 2); x < sprite.w; x++) sprite.px[last * sprite.w + x] = 0;
  }
  // the row the feet stand on, counted from the top of the picture, which moves down when the head is raised
  let feet = sprite.h;
  // pose 4, for an animal that stands still: one that grazes lowers its head, a predator raises it
  if (s.frame === 4 && !wild) {
    const d = isPredator(s.kind) ? -2 : 2;
    sprite = headPose(sprite, d);
    if (d < 0) feet += 2;
  }
  edgeShade(sprite);
  const out = newImg(UNIT_CELL_W, UNIT_CELL_H);
  const bobY = s.frame === 1 || s.frame === 3 ? 1 : 0;
  const ox = Math.floor((UNIT_CELL_W - sprite.w) / 2);
  const oy = YB + 1 - feet - bobY;
  for (let y = 0; y < sprite.h; y++) for (let x = 0; x < sprite.w; x++) if (sprite.px[y * sprite.w + x] !== 0) setPx(out, ox + x, oy + y, sprite.px[y * sprite.w + x]);
  outlineImg(out, 0.4);
  if (!wild || wildShadow(s.kind)) shadowEllipse(out, UNIT_CELL_W / 2, YB + 1, sprite.w / 2, 1.2, 70);
  return out;
}

export function unitImage(spec: UnitSpec): Img {
  return spec.kind <= KIND.DWARF ? humanoid(spec) : animal(spec);
}
