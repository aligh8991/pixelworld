// Pure pixel-art data (no DOM) so it can be unit-tested.
export const UNIT_W = 12;
export const UNIT_H = 14;

export function humanoidRows(race: number, frame: number): string[] {
  const rows = [
    '...oooo...',
    '..ohhhho..',
    '..oseseo..',
    '..osssso..',
    '...oooo...',
    '..obbbbo..',
    '.obbbbbbo.',
    '.osbbbbso.',
    '..obbbbo..',
    '..opoopo..',
    '..oo..oo..',
  ];
  if (frame === 1) {
    rows[9] = '...oppo...';
    rows[10] = '...oooo...';
  }
  if (race === 1) rows[2] = '.xoseseox.';
  if (race === 2) {
    rows[3] = '..oswwso..';
    rows[6] = 'obbbbbbbbo';
  }
  if (race === 3) {
    rows[3] = '..orrrro..';
    rows[4] = '...orro...';
  }
  return rows;
}

export const SHEEP_ROWS = [
  '..ooooo....',
  '.owwwwwoo..',
  'owwwwwwwwdo',
  'owwwwwwwwdo',
  '.owwwwwwoo.',
  '..olo.olo..',
  '..ooo.ooo..',
];
export const SHEEP_ROWS_B = [
  '..ooooo....',
  '.owwwwwoo..',
  'owwwwwwwwdo',
  'owwwwwwwwdo',
  '.owwwwwwoo.',
  '..olo..olo.',
  '..ooo..ooo.',
];
export const WOLF_ROWS = [
  '.........o.o',
  '.ooooooooggo',
  'ogggggggggeo',
  'ogggggggggno',
  'oggGGGGgggoo',
  '.ogoogo.ogo.',
  '.ooooo..ooo.',
];
export const WOLF_ROWS_B = [
  '.........o.o',
  '.ooooooooggo',
  'ogggggggggeo',
  'ogggggggggno',
  'oggGGGGgggoo',
  '.og.ogo.ogo.',
  '.oo.ooo.ooo.',
];
export const BEAR_ROWS = [
  '..oo....oo..',
  '.obbbbbbbbbo',
  'obbbbbbbbbeo',
  'obbbbbbbbbno',
  'obbbbbbbbbbo',
  'obbbbbbbbbbo',
  '.obbbbbbbbo.',
  '.obo.oo.obo.',
  '.ooo..ooo...',
];

export const HOUSE_ROWS = [
  '....oooo....',
  '..ooRRrroo..',
  '.oRRrrrrrro.',
  'oRRrrrrrrrro',
  'orrrrrrrrrro',
  'oooooooooooo',
  '.owwwwwwwwo.',
  '.owgwwwwgwo.',
  '.owwwwwwwwo.',
  '.owwwddwwwo.',
  '.owwwddwwwo.',
  '.oooooooooo.',
];

export const CENTER_ROWS = [
  '.ooooooo....',
  '.occcccoo...',
  '.occcccco...',
  '.occcccoo...',
  '.ooooooo....',
  '.opo........',
  '.opo...oo...',
  '.opo..oyyo..',
  '.opo..oyro..',
  '.opo...oo...',
  'ogggggggggo.',
  '.oooooooooo.',
];

export const ICON_ROWS: Record<number, string[]> = {
  1: ['.......', '..ooo..', '.obbbo.', 'obnbnbo', 'obbbbbo', '.ooooo.', '.......'],
  2: ['.......', '.ooooo.', 'obbbbbo', 'obnnnbo', 'obbbbbo', '.ooooo.', '.......'],
  3: ['.......', '..ooo..', '.ogggo.', 'ogghggo', 'oggggho', '.ooooo.', '.......'],
  4: ['.ooooo.', '.ogggo.', '.ooboo.', '..obo..', '..obo..', '..obo..', '..ooo..'],
  5: ['...y...', '..yyy..', '...y...', '..yyy..', '...y...', '...g...', '...g...'],
  6: ['g.....g', '.g...g.', '..g.g..', '...b...', '..g.g..', '.b...b.', 'b.....b'],
};

export const BUBBLE_W = 11;
export const BUBBLE_H = 13;

export function bubbleRows(): string[] {
  const rows: string[] = [];
  for (let y = 0; y < 11; y++) {
    let r = '';
    for (let x = 0; x < 11; x++) {
      const corner = (x === 0 || x === 10) && (y === 0 || y === 10);
      if (corner) r += '.';
      else if (x === 0 || x === 10 || y === 0 || y === 10) r += 'o';
      else r += 'w';
    }
    rows.push(r);
  }
  rows.push('...oo......');
  rows.push('....o......');
  return rows;
}

export function allRowSets(): string[][] {
  const sets: string[][] = [];
  for (let race = 0; race < 4; race++) for (let f = 0; f < 2; f++) sets.push(humanoidRows(race, f));
  sets.push(SHEEP_ROWS, SHEEP_ROWS_B, WOLF_ROWS, WOLF_ROWS_B, BEAR_ROWS, HOUSE_ROWS, CENTER_ROWS, bubbleRows());
  for (const k of Object.keys(ICON_ROWS)) sets.push(ICON_ROWS[Number(k)]);
  return sets;
}
