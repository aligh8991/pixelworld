import { ICONS } from './pixelIcons';

// The icons of the menu tabs, added to the icon set: a door (the game menu), a book (history), a floppy disk (save), scales (the laws of the world) and a gear (settings).
let done = false;

export function registerMenuIcons(): void {
  if (done) return;
  done = true;
  ICONS.door = {
    rows: ['ddddddddd', 'dbbbbbbbd', 'dbbbbbbbd', 'dbbbbbybd', 'dbbbbbbbd', 'dbbbbbbbd', 'dbbbbbbbd', 'ddddddddd'],
    palette: { d: '#3a2a1c', b: '#8a5a30', y: '#ffd23a' },
  };
  ICONS.book = {
    rows: ['.bbbbbbb.', 'bwwbbwwwb', 'bwwbbwwwb', 'bwwbbwwwb', 'bwwbbwwwb', 'bwwbbwwwb', '.bbbbbbb.'],
    palette: { b: '#6b4a2e', w: '#e8dcc0' },
  };
  ICONS.disk = {
    rows: ['bbbbbbbb.', 'bwwwwwwbb', 'bwwwwwwbb', 'bbbbbbbbb', 'bbssssbbb', 'bbssssbbb', 'bbssssbbb', 'bbbbbbbbb'],
    palette: { b: '#3a5a9a', w: '#e8e8f0', s: '#c0c8d8' },
  };
  ICONS.scales = {
    rows: ['....y....', 'yyyyyyyyy', 'y...y...y', 'y...y...y', 'bbb.y.bbb', '.b..y..b.', '....y....', '..yyyyy..'],
    palette: { b: '#8a9ab8', y: '#d4a53a' },
  };
  ICONS.gear = {
    rows: ['....y....', '.y.yyy.y.', '..yyyyy..', '.yyy.yyy.', 'yyy...yyy', '.yyy.yyy.', '..yyyyy..', '.y.yyy.y.', '....y....'],
    palette: { y: '#aab0c0' },
  };
}
