import type { CSSProperties } from 'react';
import { typeVars } from './type';

// The colours of the information windows. Every colour in the windows comes from here, so the whole look can be changed by choosing another theme.
// The game uses 'oak' (oak wood with parchment), and its colours are the ones of the palette in docs/art-bible.md (section 2), so the windows, the icons and the gallery all agree.
// The other three are kept so they can be tried again: add ?theme=a, b, c or d to the address once, and the browser remembers the choice (or set DEFAULT_THEME below).
//   wood*: the frame, the title bar and the tabs; paper*: the body and the boxes in it; ink: the text; num: the numbers; accent: the close button and the open tab;
//   gold: highlights; danger: dangerous buttons; ok: good news; title: the text on the title bar.
export interface Theme {
  wood: string;
  woodDark: string;
  woodLight: string;
  paper: string;
  paperDark: string;
  paperLine: string;
  ink: string;
  num: string;
  accent: string;
  gold: string;
  danger: string;
  ok: string;
  title: string;
}

export const THEMES: Record<string, Theme> = {
  // B: oak frame, parchment body, red accents (the Stronghold feel); wood is Wood extra dark, woodDark and woodLight are Wood dark and mid, paper is Parchment light, paperDark mid and paperLine dark,
  // ink is Ink, num is Wood extra dark, accent and danger are Red mid, ok is Green mid, gold and title are Gold light
  oak: { wood: '#5a3a22', woodDark: '#3a2414', woodLight: '#7a5434', paper: '#f3e6c4', paperDark: '#e6d3a3', paperLine: '#a8895a', ink: '#2a1d14', num: '#5a3a22', accent: '#c2392b', gold: '#ffd23a', danger: '#c2392b', ok: '#4f8a2f', title: '#ffd23a' },
  // A: slate stone with gold numbers (closest to WorldBox)
  slate: { wood: '#3b3f46', woodDark: '#14161a', woodLight: '#7a8088', paper: '#33363c', paperDark: '#44484f', paperLine: '#14161a', ink: '#e9e6dc', num: '#f2b84b', accent: '#6bbf59', gold: '#f2b84b', danger: '#d6453d', ok: '#6bbf59', title: '#f2b84b' },
  // C: midnight navy with teal
  midnight: { wood: '#1e2433', woodDark: '#10141f', woodLight: '#3a4560', paper: '#252d40', paperDark: '#303a52', paperLine: '#10141f', ink: '#e6edf7', num: '#ffcf5a', accent: '#4fd1c5', gold: '#ffcf5a', danger: '#ef5b5b', ok: '#4fd1c5', title: '#4fd1c5' },
  // D: oxblood and jade
  oxblood: { wood: '#4a2420', woodDark: '#151018', woodLight: '#6e3a30', paper: '#2f1a1a', paperDark: '#3d2422', paperLine: '#151018', ink: '#f0e0a8', num: '#f0e0a8', accent: '#5fbf9a', gold: '#f0e0a8', danger: '#c2392b', ok: '#5fbf9a', title: '#5fbf9a' },
};

export const DEFAULT_THEME = 'oak';

const LETTERS: Record<string, string> = { a: 'slate', b: 'oak', c: 'midnight', d: 'oxblood' };
const KEY = 'pw-theme';

// The one depth system of the interface (docs/art-bible.md): light comes from the top left, so a raised thing (a button, a tab, a title bar) has a light edge on the top and left
// and a dark edge, thicker, on the bottom and right; a pressed thing has them the other way round; a sunken thing (a slot, a row of facts, a bar's track) has a dark edge on the top and left and a light one on the bottom and right.
// These are shadows with no blur, so every edge is a whole line of pixels. Every surface of the interface takes its edges from these three variables.
export const BEVEL: Record<string, string> = {
  '--bv-raised': 'inset 2px 2px 0 rgba(255,255,255,.3), inset -2px -4px 0 rgba(0,0,0,.3)',
  '--bv-pressed': 'inset 2px 2px 0 rgba(0,0,0,.3), inset -2px -2px 0 rgba(255,255,255,.2)',
  '--bv-sunk': 'inset 2px 2px 0 rgba(0,0,0,.3), inset -2px -2px 0 rgba(255,255,255,.35)',
};

// the theme to use: one named in the address (and remembered), else the one remembered, else the default
export function currentThemeId(): string {
  try {
    const asked = new URLSearchParams(window.location.search).get('theme');
    const named = asked ? LETTERS[asked.toLowerCase()] || (THEMES[asked] ? asked : '') : '';
    if (named) {
      window.localStorage.setItem(KEY, named);
      return named;
    }
    const saved = window.localStorage.getItem(KEY);
    if (saved && THEMES[saved]) return saved;
  } catch {
    // no storage: the default will do
  }
  return DEFAULT_THEME;
}

// the colours as CSS variables (--wb-wood, --wb-wood-dark and so on) for the root of a window, together with the type variables of type.ts (--fs-m, --font-body and so on)
// and the three edges of the bevel (--bv-raised, --bv-pressed and --bv-sunk)
export function themeVars(id: string = currentThemeId()): CSSProperties {
  const t = THEMES[id] || THEMES[DEFAULT_THEME];
  const out: Record<string, string> = {};
  (Object.keys(t) as (keyof Theme)[]).forEach((k) => {
    out['--wb-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())] = t[k];
  });
  return { ...(out as CSSProperties), ...typeVars(), ...(BEVEL as CSSProperties) };
}
