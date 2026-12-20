import type { CSSProperties } from 'react';

// The type of the interface. On the target phone every size of both pixel fonts (Pixelify Sans and Silkscreen) looked sharp in the sharpness lab, and 44 screen pixels looked sharpest.
// The grid of the fonts is not known for sure, so the sizes are snapped to whole multiples of 11 screen pixels (22, 33, 44, 55, 66) as a precaution: 44 is the size judged best, and the others follow from it.
// A phone draws a CSS pixel as several screen pixels (the device pixel ratio), so a size is chosen in screen pixels and turned into CSS pixels here:
// on a phone with a ratio of 2.75 the four steps come out as exactly 12, 16, 20 and 24 CSS pixels, and the logo at 56.
export const FONT_GRID = 11;

// the CSS size, nearest to the wanted one, that is a whole multiple of the grid in screen pixels (never less than one grid step)
export function snapFont(wanted: number, dpr: number): number {
  const k = Math.max(1, Math.round((wanted * dpr) / FONT_GRID));
  return (FONT_GRID * k) / dpr;
}

const BODY = "'Pixelify Sans','Courier New',monospace";
const LABEL = "'Silkscreen','Courier New',monospace";

// the ratio of the screen (1 where there is no screen, as in the tests)
function screenRatio(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
}

// the sizes and fonts as CSS variables for the root of a window or a screen: --fs-s (labels and bar numbers), --fs-m (text), --fs-l (titles), --fs-xl, --fs-logo, --font-body and --font-label.
// The page itself gets them too (see App.tsx), so anything outside a window can use them.
export function typeVars(dpr: number = screenRatio()): CSSProperties {
  const out: Record<string, string> = {
    '--fs-s': snapFont(12, dpr) + 'px',
    '--fs-m': snapFont(16, dpr) + 'px',
    '--fs-l': snapFont(20, dpr) + 'px',
    '--fs-xl': snapFont(24, dpr) + 'px',
    '--fs-logo': snapFont(56, dpr) + 'px',
    '--font-body': BODY,
    '--font-label': LABEL,
  };
  return out as CSSProperties;
}
