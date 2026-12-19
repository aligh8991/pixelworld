import type { CSSProperties } from 'react';

// The type of the interface. Both pixel fonts (Pixelify Sans and Silkscreen) were found to be crisp when the size is a whole multiple of 11 screen pixels
// (44 was sharp on the target phone, 28 to 40 and 48 to 64 were not): each design pixel of the font then covers a whole number of screen pixels.
// A phone draws a CSS pixel as several screen pixels (the device pixel ratio), so a size is chosen in screen pixels and turned into CSS pixels here:
// on a phone with a ratio of 2.75 the four steps come out as exactly 12, 16, 20 and 24 CSS pixels.
export const FONT_GRID = 11;

// the CSS size, nearest to the wanted one, at which the font lies on its grid (never less than one grid step)
export function snapFont(wanted: number, dpr: number): number {
  const k = Math.max(1, Math.round((wanted * dpr) / FONT_GRID));
  return (FONT_GRID * k) / dpr;
}

const BODY = "'Pixelify Sans','Courier New',monospace";
const LABEL = "'Silkscreen','Courier New',monospace";

// the sizes and fonts as CSS variables for the root of a window: --fs-s (labels and bar numbers), --fs-m (text), --fs-l (titles), --fs-xl, --font-body and --font-label
export function typeVars(dpr: number = window.devicePixelRatio || 1): CSSProperties {
  const out: Record<string, string> = {
    '--fs-s': snapFont(12, dpr) + 'px',
    '--fs-m': snapFont(16, dpr) + 'px',
    '--fs-l': snapFont(20, dpr) + 'px',
    '--fs-xl': snapFont(24, dpr) + 'px',
    '--font-body': BODY,
    '--font-label': LABEL,
  };
  return out as CSSProperties;
}
