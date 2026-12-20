import { describe, it, expect } from 'vitest';
import { themeVars, THEMES, BEVEL } from '../src/ui/theme';
import { WB_CSS } from '../src/ui/wbWindow';
import { MENU_CSS } from '../src/ui/MenuPanels';

describe('the panel kit', () => {
  it('gives every window the colours, the type and the three edges of the bevel', () => {
    const v = themeVars('oak') as Record<string, string>;
    expect(v['--wb-wood']).toBe(THEMES.oak.wood);
    expect(v['--fs-m']).toMatch(/px$/);
    expect(v['--font-body']).toContain('Pixelify Sans');
    for (const k of Object.keys(BEVEL)) expect(v[k]).toBe(BEVEL[k]);
    expect(Object.keys(BEVEL).sort()).toEqual(['--bv-pressed', '--bv-raised', '--bv-sunk']);
  });

  it('has the same light on every edge: raised is light on the top left, sunken is dark there', () => {
    expect(BEVEL['--bv-raised'].startsWith('inset 2px 2px 0 rgba(255,255,255')).toBe(true);
    expect(BEVEL['--bv-sunk'].startsWith('inset 2px 2px 0 rgba(0,0,0')).toBe(true);
    expect(BEVEL['--bv-pressed'].startsWith('inset 2px 2px 0 rgba(0,0,0')).toBe(true);
  });

  it('uses the bevel for buttons and wells, and no blurred shadow anywhere', () => {
    expect(WB_CSS).toContain('.wb-btn');
    expect(WB_CSS).toContain('var(--bv-raised');
    expect(WB_CSS).toContain('var(--bv-sunk');
    expect(MENU_CSS).toContain('var(--bv-pressed');
    const blurred = /box-shadow:[^;]*\s\d+px\s\d+px\s[1-9]\d*px/;
    expect(blurred.test(WB_CSS)).toBe(false);
    expect(blurred.test(MENU_CSS)).toBe(false);
  });
});
