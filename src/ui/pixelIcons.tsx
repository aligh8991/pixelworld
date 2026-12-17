// Small pixel-art icons for the interface, drawn as crisp squares so they look the same at any size.
// Each icon is rows of letters: a dot is empty, every other letter is a colour of the icon's palette.
// An icon can take one colour of its own (a kingdom's colour on a banner) through the letter c.
import type { ReactElement } from 'react';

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
  // a dagger: a plot
  dagger: {
    rows: ['........s', '.......ss', '......ss.', '.....ss..', '....ss...', '..hss....', '...hh....', '..gh.h...', '.g.......'],
    palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' },
  },
  // a heart: health, and healing
  heart: {
    rows: ['.rr...rr.', 'rwrr.rrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'],
    palette: { r: '#d23a3a', w: '#ff9a9a' },
  },
  // a birthday cake: age
  cake: {
    rows: ['....y....', '....c....', '..ppppp..', '.ppppppp.', '.bbbbbbb.', '.bbbbbbb.', '.ddddddd.'],
    palette: { y: '#ffd23a', c: '#f4ecd8', p: '#ff9ac8', b: '#c98a4a', d: '#2a1f2d' },
  },
  // a loaf of bread: hunger, and feeding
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
  // a crown: a ruler
  crown: {
    rows: ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', 'yyyyryyyy', 'ddddddddd'],
    palette: { y: '#f2c230', r: '#d23a3a', d: '#8a6a14' },
  },
  // a star: a general
  star: {
    rows: ['....y....', '....y....', '...yyy...', 'yyyyyyyyy', '.yyyyyyy.', '..yyyyy..', '..yy.yy..', '.yy...yy.'],
    palette: { y: '#ffd23a' },
  },
  // a scroll: details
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
};

export function PixelIcon(p: { name: string; size?: number; color?: string }): ReactElement | null {
  const art = ICONS[p.name];
  if (!art) return null;
  const h = art.rows.length;
  const w = art.rows[0].length;
  const size = p.size || 20;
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
    <svg width={size} height={(size * h) / w} viewBox={'0 0 ' + w + ' ' + h} shapeRendering="crispEdges" style={{ display: 'block', imageRendering: 'pixelated', flex: 'none' }} aria-hidden="true">
      {rects}
    </svg>
  );
}
