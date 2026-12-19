// Small pixel-art icons for the interface, drawn as crisp squares so they look the same at any size.
// Each icon is rows of letters: a dot is empty, every other letter is a colour of the icon's palette.
// An icon can take one colour of its own (a kingdom's colour on a banner) through the letter c.
// Every pixel of an icon is drawn a whole number of screen pixels wide (the size asked for is rounded to the nearest whole scale), so no icon is ever blurred.
// The icons of the traits and the genes are in traitIcons.ts.
import type { ReactElement } from 'react';
import { TRAIT_ICONS } from './traitIcons';

interface IconArt {
  rows: string[];
  palette: Record<string, string>;
}

export const ICONS: Record<string, IconArt> = {
  // crossed swords: war
  swords: {
    rows: ['s.......s', '.s.....s.', '..s...s..', '...s.s...', '....s....', '...h.h...', '..hh.hh..', '.g.....g.', 'g.......g'],
    palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' },
  },
  // a skull: the dead
  skull: {
    rows: ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wkkwwwkkw', 'wkkwwwkkw', 'wwwwkwwww', '.wwwwwww.', '..wkwkw..', '..wkwkw..'],
    palette: { w: '#f1ece2', k: '#2a1f2d' },
  },
  // a clock: how long
  clock: {
    rows: ['..ddddd..', '.dwwwwwd.', 'dwwwdwwwd', 'dwwwdwwwd', 'dwwwdddwd', 'dwwwwwwwd', 'dwwwwwwwd', '.dwwwwwd.', '..ddddd..'],
    palette: { w: '#f4ecd8', d: '#2a1f2d' },
  },
  // a shield: the army, and armour
  shield: {
    rows: ['ddddddddd', 'dcccccccd', 'dcccccccd', 'dcccccccd', 'dcccccccd', '.dcccccd.', '..dcccd..', '...dcd...', '....d....'],
    palette: { d: '#2a1f2d', c: '#8a9ab8' },
  },
  // a banner on a pole; its cloth takes the colour you give it
  banner: {
    rows: ['pcccccc', 'pcccccc', 'pcccccc', 'pccccc.', 'pcccc..', 'pccc...', 'p......', 'p......', 'p......'],
    palette: { p: '#3a2a1c' },
  },
  // a dagger: a plot, and a rebellion
  dagger: {
    rows: ['........s', '.......ss', '......ss.', '.....ss..', '....ss...', '..hss....', '...hh....', '..gh.h...', '.g.......'],
    palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' },
  },
  // a heart: health, popularity, and healing
  heart: {
    rows: ['.rr...rr.', 'rwrr.rrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'],
    palette: { r: '#d23a3a', w: '#ff9a9a' },
  },
  // a birthday cake: age
  cake: {
    rows: ['....y....', '....c....', '..ppppp..', '.ppppppp.', '.bbbbbbb.', '.bbbbbbb.', '.ddddddd.'],
    palette: { y: '#ffd23a', c: '#f4ecd8', p: '#ff9ac8', b: '#c98a4a', d: '#2a1f2d' },
  },
  // a loaf of bread: hunger, food, and feeding
  bread: {
    rows: ['.........', '..bbbbb..', '.bbwbwbb.', 'bbbbbbbbb', 'bbbbbbbbb', '.bbbbbbb.', '..ddddd..'],
    palette: { b: '#d29a4a', w: '#f0c878', d: '#8a5a28' },
  },
  // a sword: damage
  sword: {
    rows: ['........s', '.......ss', '......ss.', '.....ss..', '.h..ss...', '..hss....', '...hh....', '..g..h...', '.g.......'],
    palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' },
  },
  // a boot: speed
  boot: {
    rows: ['...bbb...', '...bbb...', '...bbb...', '...bbb...', '...bbbbb.', '..bbbbbbb', '.bbbbbbbb', '.dddddddd'],
    palette: { b: '#8a5a30', d: '#3e2a1a' },
  },
  // a crown: a ruler, and the realms
  crown: {
    rows: ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', 'yyyyryyyy', 'ddddddddd'],
    palette: { y: '#f2c230', r: '#d23a3a', d: '#8a6a14' },
  },
  // a star: a general
  star: {
    rows: ['....y....', '....y....', '...yyy...', 'yyyyyyyyy', '.yyyyyyy.', '..yyyyy..', '..yy.yy..', '.yy...yy.'],
    palette: { y: '#ffd23a' },
  },
  // a scroll: details, and teaching
  scroll: {
    rows: ['ppppppppp', 'pdddddddp', 'ppppppppp', 'pdddddppp', 'ppppppppp', 'pdddddddp', 'ppppppppp'],
    palette: { p: '#e8dcc0', d: '#6b4a2e' },
  },
  // a lightning bolt: the powers of a god
  bolt: {
    rows: ['....yyy..', '...yyy...', '..yyy....', '.yyyyyyy.', '...yyy...', '..yy.....', '.yy......', 'y........'],
    palette: { y: '#ffd23a' },
  },
  // an eye: the overview
  eye: {
    rows: ['..ddddd..', '.dwwwwwd.', 'dwwwkwwwd', 'dwwkkkwwd', 'dwwwkwwwd', '.dwwwwwd.', '..ddddd..'],
    palette: { d: '#2a1f2d', w: '#f4ecd8', k: '#3f7fd9' },
  },
  // a person: population; its clothes take the colour you give it
  person: {
    rows: ['...sss...', '..sssss..', '...sss...', '..ccccc..', '.ccccccc.', '.ccccccc.', '..cc.cc..', '..cc.cc..'],
    palette: { s: '#f0c7a0', c: '#5a7ab8' },
  },
  // a house: housing, and the building tab
  house: {
    rows: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', 'rrrrrrrrr', '.wwwwwww.', '.wwdddww.', '.wwdddww.', '.wwdddww.'],
    palette: { r: '#b8453a', w: '#e8dcc0', d: '#6b4a2e' },
  },
  // a log: wood
  log: {
    rows: ['..bbbbbbb', '.bwwwbbbb', 'bwwkwwbbb', 'bwwwwwbbb', '.bwwwbbbb', '..bbbbbbb'],
    palette: { b: '#8a5a30', w: '#d8b070', k: '#8a5a30' },
  },
  // a rock: stone
  rock: {
    rows: ['...ggg...', '..ggggg..', '.gHgggg..', 'ggggggggg', 'gggggDggg', '.ggggDgg.', '..DDDDD..'],
    palette: { g: '#8f8c9a', H: '#b4b1c0', D: '#615e6e' },
  },
  // a castle: the castle stage
  keep: {
    rows: ['s.s.s.s.s', 'sssssssss', '.sssssss.', '.ssdddss.', '.ssdddss.', '.ssdddss.'],
    palette: { s: '#aab0c0', d: '#3a3040' },
  },
  // a coin: wealth and taxes
  coin: {
    rows: ['..yyyyy..', '.yYYyyyy.', 'yyYyyyyyy', 'yyYyyyyyy', 'yyyyyyyoy', '.yyyyyoo.', '..yyyoo..'],
    palette: { y: '#ffd23a', Y: '#fff4a8', o: '#c4901a' },
  },
  // a pencil: rename
  pencil: {
    rows: ['......pp.', '.....pppp', '....pyyp.', '...pyyp..', '..pyyp...', '.pyyp....', 'pkyp.....', 'kk.......'],
    palette: { p: '#d86a6a', y: '#ffd23a', k: '#3a2a1c' },
  },
  // a wrapped gift: gift supplies
  gift: {
    rows: ['..rr.rr..', '...rrr...', 'bbbbrbbbb', 'bbbbrbbbb', 'rrrrrrrrr', 'bbbbrbbbb', 'bbbbrbbbb', 'bbbbrbbbb'],
    palette: { b: '#5a7ab8', r: '#d23a3a' },
  },
  ...TRAIT_ICONS,
};

export function PixelIcon(p: { name: string; size?: number; color?: string }): ReactElement | null {
  const art = ICONS[p.name];
  if (!art) return null;
  const h = art.rows.length;
  const w = art.rows[0].length;
  // a whole number of screen pixels for every icon pixel, never less than one
  const scale = Math.max(1, Math.round((p.size || 20) / w));
  const rects: ReactElement[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = art.rows[y][x];
      const fill = c === 'c' && p.color ? p.color : art.palette[c];
      if (c === '.' || !fill) continue;
      rects.push(<rect key={x + ',' + y} x={x} y={y} width={1} height={1} fill={fill} />);
    }
  }
  return (
    <svg width={w * scale} height={h * scale} viewBox={'0 0 ' + w + ' ' + h} shapeRendering="crispEdges" style={{ display: 'block', imageRendering: 'pixelated', flex: 'none' }} aria-hidden="true">
      {rects}
    </svg>
  );
}
