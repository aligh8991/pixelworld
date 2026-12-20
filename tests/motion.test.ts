import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/save/settings';
import { WB_CSS } from '../src/ui/wbWindow';

describe('the motion of the interface', () => {
  it('is on by default, and an old settings file without the choice keeps it on', () => {
    expect(DEFAULT_SETTINGS.uiMotion).toBe(true);
    const old = { ...DEFAULT_SETTINGS, ...JSON.parse('{"quality":"low"}') };
    expect(old.uiMotion).toBe(true);
  });

  it('moves in steps only: every animation and transition of the windows counts its steps', () => {
    const lines = WB_CSS.split('\n').filter((l) => /animation:|transition:/.test(l));
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const l of lines) {
      expect(l).toContain('steps(');
      expect(/ease|linear|cubic-bezier/.test(l)).toBe(false);
    }
  });

  it('lets nothing run longer than a third of a second', () => {
    const times = WB_CSS.match(/(animation|transition):[^;}]*?\s(\.\d+|\d+(\.\d+)?)s\s/g) || [];
    expect(times.length).toBeGreaterThanOrEqual(3);
    for (const t of times) {
      const m = t.match(/\s(\.\d+|\d+(\.\d+)?)s\s/);
      expect(parseFloat((m as RegExpMatchArray)[1])).toBeLessThanOrEqual(0.3);
    }
  });
});
