import { KIND } from '../../shared/constants';
import { newImg, setPx } from './img';
import type { Img } from './img';
import { hexc, mix, dark, WHITE } from './color';
import type { UnitSpec } from './units';

// The pictures of the animals that are not the sheep, the wolf and the bear (those are in spriteData.ts): the deer, the boar and the horse.
// Each is drawn in rows of letters, facing right, in three sets: one walking pose (a), the other (b), and the animal with its head down, grazing or rooting (graze).
// b is the body, G the belly, d the hooves and the nose, k the eye, m the mane, w the white of a tail, and a an antler or a tusk. A dot is nothing.
interface WildArt {
  a: string[];
  b: string[];
  graze: string[];
  palette: (look: number) => Record<string, number>;
}

const DEER_COATS = ['#a8794a', '#8a5a33', '#c4955a', '#6e4a2e'];
const BOAR_COATS = ['#5e4a3c', '#3e3028', '#7a5a44', '#8a7a6a'];
const HORSE_COATS = ['#8a5a33', '#2e2a2e', '#e8e4dc', '#b4703a'];
const HOOF = hexc('#2a1f1a');
const EYE = hexc('#1a1418');
const ANTLER = hexc('#d8c8a0');

// a few blank rows over the top of a picture, for something that stands over the head
function pad(rows: string[], n: number): string[] {
  const blank = '.'.repeat(rows[0].length);
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(blank);
  return out.concat(rows);
}

const DEER: WildArt = {
  a: pad(
    [
      '.........b.b..',
      '.........bbbb.',
      '........bbbbbd',
      '........bbkbb.',
      '.......bbbbb..',
      '..bbbbbbbbbb..',
      '.wbbbbbbbbbb..',
      '..bbbbbbbbbb..',
      '..GGGGGGGGG...',
      '..b.b....b.b..',
      '..b.b....b.b..',
      '..d.d....d.d..',
    ],
    3,
  ),
  b: pad(
    [
      '.........b.b..',
      '.........bbbb.',
      '........bbbbbd',
      '........bbkbb.',
      '.......bbbbb..',
      '..bbbbbbbbbb..',
      '.wbbbbbbbbbb..',
      '..bbbbbbbbbb..',
      '..GGGGGGGGG...',
      '..b..b..b..b..',
      '..b..b..b..b..',
      '..d..d..d..d..',
    ],
    3,
  ),
  graze: pad(
    [
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..bbbbbbbbbb..',
      '.wbbbbbbbbbbb.',
      '..bbbbbbbbbbbb',
      '..GGGGGGGGG.bb',
      '..b.b....b.bbk',
      '..b.b....b.b.d',
      '..d.d....d.d..',
    ],
    3,
  ),
  palette: (look) => {
    const body = hexc(DEER_COATS[look]);
    return { b: body, G: mix(body, WHITE, 0.4), d: hexc('#3a2a22'), k: EYE, w: hexc('#f4ece0') };
  },
};

// the antlers of a stag: they stand over the head, in the blank rows the deer has above it
const ANTLERS = [[9, 2], [9, 1], [8, 0], [11, 2], [11, 1], [12, 0], [10, 1]];

const BOAR: WildArt = {
  a: [
    '.....mmmm....',
    '..bbbbbbbbbb.',
    '.wbbbbbbbbbbb',
    '..bbbbbbbbkbd',
    '..GGGGGGGGGa.',
    '..b.b...b.b..',
    '..d.d...d.d..',
  ],
  b: [
    '.....mmmm....',
    '..bbbbbbbbbb.',
    '.wbbbbbbbbbbb',
    '..bbbbbbbbkbd',
    '..GGGGGGGGGa.',
    '..b..b.b..b..',
    '..d..d.d..d..',
  ],
  graze: [
    '.............',
    '.....mmmm....',
    '..bbbbbbbbbb.',
    '.wbbbbbbbbbbb',
    '..bbbbbbbbbbb',
    '..GGGGGGGGkbd',
    '..b.b...b.b..',
    '..d.d...d.d..',
  ],
  palette: (look) => {
    const body = hexc(BOAR_COATS[look]);
    return { b: body, G: mix(body, WHITE, 0.12), m: dark(body, 0.6), d: HOOF, k: EYE, w: mix(body, WHITE, 0.3), a: hexc('#f0e8d0') };
  },
};

const HORSE: WildArt = {
  a: [
    '..........bb....',
    '..........bbb...',
    '.........mbbbbd.',
    '.........mbkbbb.',
    '........mmbbbb..',
    '.......mmbbbb...',
    '..bbbbbbbbbbb...',
    '.mbbbbbbbbbbb...',
    '.mbbbbbbbbbbb...',
    '..bbbbbbbbbbb...',
    '..GGGGGGGGGGG...',
    '..b.b.....b.b...',
    '..b.b.....b.b...',
    '..d.d.....d.d...',
  ],
  b: [
    '..........bb....',
    '..........bbb...',
    '.........mbbbbd.',
    '.........mbkbbb.',
    '........mmbbbb..',
    '.......mmbbbb...',
    '..bbbbbbbbbbb...',
    '.mbbbbbbbbbbb...',
    '.mbbbbbbbbbbb...',
    '..bbbbbbbbbbb...',
    '..GGGGGGGGGGG...',
    '..b..b...b..b...',
    '..b..b...b..b...',
    '..d..d...d..d...',
  ],
  graze: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '..bbbbbbbbbbb...',
    '.mbbbbbbbbbbbbb.',
    '.mbbbbbbbbbbb.bb',
    '..bbbbbbbbbbb.bk',
    '..GGGGGGGGGGG.bd',
    '..b.b.....b.b...',
    '..b.b.....b.b...',
    '..d.d.....d.d...',
  ],
  palette: (look) => {
    const body = hexc(HORSE_COATS[look]);
    return { b: body, G: dark(body, 0.88), m: look === 2 ? hexc('#b8b0a0') : dark(body, 0.55), d: HOOF, k: EYE };
  },
};

const ART: Record<number, WildArt> = {};
ART[KIND.DEER] = DEER;
ART[KIND.BOAR] = BOAR;
ART[KIND.HORSE] = HORSE;

// whether the kind is drawn here
export function hasWildArt(kind: number): boolean {
  return ART[kind] !== undefined;
}

// every row of letters of an animal, for the tests
export function wildRows(kind: number): string[][] {
  const art = ART[kind];
  return [art.a, art.b, art.graze];
}

function paint(rows: string[], pal: Record<string, number>): Img {
  const h = rows.length;
  const w = rows[0].length;
  const img = newImg(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = pal[rows[y][x]];
      if (c !== undefined) img.px[y * w + x] = c;
    }
  }
  return img;
}

// The picture of one of these animals, before the walking pose, the shading and the shadow that every animal gets (see animal in units.ts):
// frame 4 is the head down, an odd frame the second walking pose; a stag has antlers.
export function wildSprite(s: UnitSpec): Img {
  const art = ART[s.kind];
  const rows = s.frame === 4 ? art.graze : s.frame % 2 === 1 ? art.b : art.a;
  const img = paint(rows, art.palette(s.look & 3));
  if (s.kind === KIND.DEER && s.sex === 0 && s.frame !== 4) for (const p of ANTLERS) setPx(img, p[0], p[1], ANTLER);
  return img;
}
