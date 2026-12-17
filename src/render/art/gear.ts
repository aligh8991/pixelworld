import { WEAPON } from '../../shared/look';
import { setPx } from './img';
import type { Img } from './img';
import { hexc, mix, shadowTint, WHITE } from './color';

// The things people carry and wear, drawn over the body: the five weapons (sword, spear, bow, mace and crossbow), the crowns of kings and queens and their scepter.
// Each weapon is drawn from the hand, in the three poses of the body (held up, raised for a blow, and swung or shot), and in the metal of its tier: wood, copper or iron.
// Everything is drawn facing right; the picture is turned over for people who face left. Pixels never go below the floor, the row the feet stand on.
function tri(hex: string): number[] {
  const b = hexc(hex);
  return [shadowTint(b, 0.72), b, mix(b, WHITE, 0.28)];
}

const TIERS: number[][] = [tri('#9a7a4a'), tri('#c97a3c'), tri('#aeb4c8')];
const WOOD = tri('#8a5a30');
const LEATHER = hexc('#4a3220');
const STRING = hexc('#e8e0c8');
const GOLD = tri('#f2c230');
const GOLD_Q = tri('#ffe27a');
const RUBY = hexc('#d9473f');
const SAPPHIRE = hexc('#3f7fd9');

// the three shades of the metal of a tier (0 wood, 1 copper, 2 iron)
export function tierMetal(tier: number): number[] {
  return TIERS[tier < 0 ? 0 : tier > 2 ? 2 : tier];
}

// five points along the shaft from the hand: held up, raised, and swung down and forward
function shaft(pose: number, hx: number, hy: number): number[][] {
  if (pose === 0) return [[hx, hy], [hx, hy - 1], [hx, hy - 2], [hx, hy - 3], [hx, hy - 4]];
  if (pose === 1) return [[hx, hy], [hx, hy - 1], [hx + 1, hy - 2], [hx + 1, hy - 3], [hx + 1, hy - 4]];
  return [[hx, hy], [hx + 1, hy], [hx + 2, hy + 1], [hx + 3, hy + 2], [hx + 3, hy + 3]];
}

export function drawWeapon(img: Img, weapon: number, tier: number, pose: number, hx: number, hy: number, floor: number): void {
  const m = tierMetal(tier);
  const put = (x: number, y: number, c: number): void => setPx(img, x, Math.min(y, floor), c);
  const p = shaft(pose, hx, hy);
  const e = p[4];
  const down = pose === 2;
  const dx = down ? 1 : 0;
  const dy = down ? 1 : -1;

  if (weapon === WEAPON.SWORD) {
    // a grip, a golden guard across it, and a blade whose edge is lighter
    put(p[0][0], p[0][1], LEATHER);
    const g = p[1];
    put(g[0], g[1], GOLD[1]);
    if (down) {
      put(g[0], g[1] - 1, GOLD[0]);
      put(g[0], g[1] + 1, GOLD[0]);
    } else {
      put(g[0] - 1, g[1], GOLD[0]);
      put(g[0] + 1, g[1], GOLD[2]);
    }
    for (let k = 2; k <= 4; k++) put(p[k][0], p[k][1], k === 2 ? m[2] : m[1]);
    put(e[0] + dx, e[1] + dy, m[2]);
  } else if (weapon === WEAPON.SPEAR) {
    // a wooden shaft and a leaf-shaped head, barbed above wood
    for (let k = 0; k <= 3; k++) put(p[k][0], p[k][1], WOOD[1]);
    put(e[0], e[1], m[1]);
    put(e[0] + dx, e[1] + dy, m[2]);
    put(e[0] + 2 * dx, e[1] + 2 * dy, m[0]);
    if (tier > 0) {
      if (down) {
        put(e[0], e[1] + 1, m[0]);
        put(e[0] + 1, e[1], m[0]);
      } else {
        put(e[0] - 1, e[1], m[0]);
        put(e[0] + 1, e[1], m[0]);
      }
    }
  } else if (weapon === WEAPON.MACE) {
    // a heavy head on a short shaft: a plain club in wood, with spikes in metal
    for (let k = 0; k <= 3; k++) put(p[k][0], p[k][1], WOOD[1]);
    const head = tier === 0 ? WOOD : m;
    put(e[0], e[1], head[1]);
    put(e[0] + 1, e[1], head[0]);
    put(e[0], e[1] - 1, head[2]);
    put(e[0] + 1, e[1] - 1, head[1]);
    if (tier > 0) {
      put(e[0] - 1, e[1] - 1, m[2]);
      put(e[0] + 2, e[1] - 1, m[2]);
      put(e[0], e[1] - 2, m[2]);
    }
  } else if (weapon === WEAPON.BOW) {
    // a curved limb with tips of the tier's metal and a pale string; swung or shot it shows an arrow
    const x = hx + 1;
    const arc = [[x, hy - 4], [x + 1, hy - 3], [x + 1, hy - 2], [x + 1, hy - 1], [x + 1, hy], [x, hy + 1]];
    for (const a of arc) put(a[0], a[1], WOOD[1]);
    put(x, hy - 4, m[2]);
    put(x, hy + 1, m[2]);
    for (let y = hy - 3; y <= hy; y++) put(x, y, STRING);
    if (down) {
      for (let k = 1; k <= 3; k++) put(x + k, hy - 1, WOOD[2]);
      put(x + 4, hy - 1, m[2]);
    }
  } else if (weapon === WEAPON.CROSSBOW) {
    // a stock held level, a stiff cross piece in metal across its end, and a bolt that flies when it is fired
    put(hx, hy, WOOD[0]);
    for (let k = 0; k <= 3; k++) put(hx + k, hy - 1, WOOD[1]);
    for (let y = hy - 3; y <= hy + 1; y++) put(hx + 3, y, m[1]);
    put(hx + 3, hy - 3, m[2]);
    put(hx + 3, hy + 1, m[0]);
    put(hx + 2, hy - 2, STRING);
    put(hx + 2, hy, STRING);
    if (down) {
      put(hx + 4, hy - 1, WOOD[2]);
      put(hx + 5, hy - 1, m[2]);
    }
  }
}

// the crown of a king (gold, three points, a ruby) or of a queen (pale gold, a tall middle point, a sapphire), on the top row of the head
export function drawCrown(img: Img, hx0: number, hxr: number, hy0: number, midX: number, queen: boolean): void {
  const g = queen ? GOLD_Q : GOLD;
  for (let x = hx0; x <= hxr; x++) setPx(img, x, hy0, g[x === hx0 ? 2 : x === hxr ? 0 : 1]);
  if (queen) {
    setPx(img, hx0 + 1, hy0 - 1, g[1]);
    setPx(img, hxr - 1, hy0 - 1, g[1]);
    setPx(img, midX, hy0 - 1, g[2]);
    setPx(img, midX, hy0 - 2, g[1]);
    setPx(img, midX, hy0, SAPPHIRE);
  } else {
    setPx(img, hx0, hy0 - 1, g[2]);
    setPx(img, midX, hy0 - 1, g[1]);
    setPx(img, hxr, hy0 - 1, g[0]);
    setPx(img, midX, hy0, RUBY);
  }
}

// a gold rod with a jewel on top, held in the free hand of a ruler
export function drawScepter(img: Img, x: number, top: number, bottom: number, queen: boolean): void {
  for (let y = top + 1; y <= bottom; y++) setPx(img, x, y, GOLD[1]);
  setPx(img, x, top, queen ? SAPPHIRE : RUBY);
}
