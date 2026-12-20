// Small pixel-art icons for the interface, drawn as crisp squares so they look the same at any size.
// Each icon is rows of letters: a dot is empty, every other letter is a colour of the icon's palette.
// An icon can take one colour of its own (a kingdom's colour on a banner) through the letter c.
// Every pixel of an icon is drawn a whole number of screen pixels wide (the size asked for is rounded to the nearest whole number of screen pixels per icon pixel,
// counted in the pixels of the phone and not in CSS pixels), so no icon is ever blurred or uneven.
// All the icons are on the 16 by 16 grid of docs/art-bible.md: those of a creature (the stats, the traits and the genes) are in traitIcons.ts, those of the dock tools in toolIcons.ts and all the others in interfaceIcons.ts.
import type { ReactElement } from 'react';
import { TRAIT_ICONS } from './traitIcons';
import { INTERFACE_ICONS } from './interfaceIcons';
import { TOOL_ICONS } from './toolIcons';

interface IconArt {
  rows: string[];
  palette: Record<string, string>;
}

export const ICONS: Record<string, IconArt> = {
  ...INTERFACE_ICONS,
  ...TOOL_ICONS,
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
