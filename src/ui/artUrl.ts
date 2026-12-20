import { ICONS } from './pixelIcons';

// A picture (a data address) of an icon of the icon set, for the places that need one and not an element: the tools of the dock.
// It is drawn once on a canvas of the icon's own size, one canvas pixel for each icon pixel, so the dock shows it as sharp as it shows the terrain swatches beside it.
// The tint is the colour of the letter c, for the icons that have one (the flecks of an ore).
const cache: Record<string, string> = {};

export function artUrl(name: string, tint?: string): string {
  const key = name + (tint ? '/' + tint : '');
  if (cache[key]) return cache[key];
  const art = ICONS[name];
  const c = document.createElement('canvas');
  c.width = art.rows[0].length;
  c.height = art.rows.length;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  for (let y = 0; y < art.rows.length; y++) {
    for (let x = 0; x < art.rows[y].length; x++) {
      const ch = art.rows[y][x];
      const fill = ch === 'c' && tint ? tint : art.palette[ch];
      if (ch === '.' || !fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  cache[key] = c.toDataURL();
  return cache[key];
}
