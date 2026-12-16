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
  // a shield: the army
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
