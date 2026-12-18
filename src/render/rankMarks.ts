// The marks over the head of a ruler (a gold crown) and of a mayor (a green badge), so that both can be told from the people around them at a glance, even from far away.
// Each is a small picture of 7 by 5 pixels, drawn from a few lines of letters: o is the dark outline, g gold, r a red jewel, b green and w white.
const PALETTE: Record<string, string> = { o: '#2b1a05', g: '#ffd23f', r: '#d23a3a', b: '#2f8f5b', w: '#ffffff' };
const CROWN = ['o.o.o.o', 'ogogogo', 'ogggggo', 'ogrgrgo', 'ooooooo'];
const BADGE = ['ooooooo', 'obbbbbo', 'obwwwbo', '.obbbo.', '..obo..'];

// kind 1 is the crown of a ruler, kind 2 the badge of a mayor
export function getRankCanvas(kind: number): HTMLCanvasElement {
  const rows = kind === 1 ? CROWN : BADGE;
  const c = document.createElement('canvas');
  c.width = 7;
  c.height = 5;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const col = PALETTE[rows[y][x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
