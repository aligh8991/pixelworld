// Small pixel-art icons for the interface, drawn as crisp squares so they look the same at any size.
// Each icon is rows of letters: a dot is empty, every other letter is a colour of the icon's palette.
// An icon can take one colour of its own (a kingdom's colour on a banner) through the letter c.
// Every pixel of an icon is drawn a whole number of screen pixels wide (the size asked for is rounded to the nearest whole number of screen pixels per icon pixel,
// counted in the pixels of the phone and not in CSS pixels), so no icon is ever blurred or uneven.
// The icons of a creature (the stats, the traits and the genes) are in traitIcons.ts, on the 16 by 16 grid of docs/art-bible.md; they are added last, so they win over any icon of the same name here.
// The icons that are still on the old 9 by 9 grid are redrawn step by step.
import type { ReactElement } from 'react';
import { TRAIT_ICONS } from './traitIcons';

interface IconArt {
  rows: string[];
  palette: Record<string, string>;
}

export const ICONS: Record<string, IconArt> = {
  // a dagger: a plot, and a rebellion
  dagger: {
    rows: ['........s', '.......ss', '......ss.', '.....ss..', '....ss...', '..hss....', '...hh....', '..gh.h...', '.g.......'],
    palette: { s: '#dfe6f2', h: '#c79a3a', g: '#6b4a2a' },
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

// the pixel ratio of the screen (1 where there is no screen, as in the tests)
function screenRatio(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
}

export function PixelIcon(p: { name: string; size?: number; color?: string }): ReactElement | null {
  const art = ICONS[p.name];
  if (!art) return null;
  const h = art.rows.length;
  const w = art.rows[0].length;
  // a whole number of screen pixels for every icon pixel, never less than one, and the size in CSS pixels that makes exactly that many
  const dpr = screenRatio();
  const per = Math.max(1, Math.round(((p.size || 20) * dpr) / w));
  const css = per / dpr;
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
    <svg width={w * css} height={h * css} viewBox={'0 0 ' + w + ' ' + h} shapeRendering="crispEdges" style={{ display: 'block', imageRendering: 'pixelated', flex: 'none' }} aria-hidden="true">
      {rects}
    </svg>
  );
}
