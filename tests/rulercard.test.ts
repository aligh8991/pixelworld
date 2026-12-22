/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';

// The sources of the windows are read as text through Vite (the project has no Node types, so no fs), as tests/uicolors.test.ts does.
const SOURCES = import.meta.glob('../src/ui/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function source(name: string): string {
  const text = SOURCES['../src/ui/' + name + '.tsx'];
  expect(typeof text, name + ' was not found').toBe('string');
  return text;
}

describe('the button of the ruler card that opens the window of the ruler', () => {
  it('is on the card, and its hook goes from the screen through the menu and the building window to it', () => {
    const card = source('KingdomsWindow');
    expect(card).toContain('onOpenCreature?: (unit: number, x: number, y: number) => void');
    expect(card).toContain('label="Open the ruler\'s window"');
    expect(card).toContain('open(ruler.unit, ruler.x, ruler.y)');
    expect(source('GameMenu')).toContain('onOpenCreature: p.onOpenCreature');
    const game = source('Game');
    expect(game).toContain('const openCreature = (unit: number, x: number, y: number) =>');
    expect(game).toContain('onOpenCreature={openCreature}');
    expect(game).toContain('onOpenCreature: openCreature');
  });

  it('opens the full window of the creature, not the bar, and asks for it by its number', () => {
    const game = source('Game');
    const at = game.indexOf('const openCreature =');
    const body = game.slice(at, game.indexOf('const sendSpeed'));
    expect(body).toContain('setOpenId(unit)');
    expect(body).toContain("post({ type: 'inspect', x, y, req: REQ_TAP, unit })");
    expect(body).toContain('closeMenu()');
  });
});
