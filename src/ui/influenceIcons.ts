// Small pixel icons for the Influence tools, drawn on a 16 by 16 canvas.
function icon(draw: (ctx: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  draw(ctx);
  return c.toDataURL();
}

// a horseshoe magnet
export function magnetIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#d83a22';
    ctx.fillRect(2, 2, 4, 9);
    ctx.fillRect(10, 2, 4, 9);
    ctx.fillRect(3, 10, 3, 3);
    ctx.fillRect(10, 10, 3, 3);
    ctx.fillRect(4, 12, 8, 2);
    ctx.fillStyle = '#f2f4f8';
    ctx.fillRect(2, 1, 4, 3);
    ctx.fillRect(10, 1, 4, 3);
    ctx.fillStyle = '#8a1f12';
    ctx.fillRect(5, 3, 1, 8);
    ctx.fillRect(13, 3, 1, 8);
    ctx.fillRect(5, 12, 7, 2);
  });
}

// a pencil
export function editIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(10, 2, 3, 3);
    ctx.fillRect(8, 4, 3, 3);
    ctx.fillRect(6, 6, 3, 3);
    ctx.fillRect(4, 8, 3, 3);
    ctx.fillStyle = '#e8a52a';
    ctx.fillRect(9, 3, 1, 3);
    ctx.fillRect(7, 5, 1, 3);
    ctx.fillRect(5, 7, 1, 3);
    ctx.fillStyle = '#f4c9a0';
    ctx.fillRect(3, 10, 3, 3);
    ctx.fillStyle = '#333333';
    ctx.fillRect(2, 12, 2, 2);
    ctx.fillStyle = '#e07a8a';
    ctx.fillRect(12, 1, 3, 3);
  });
}

// a scroll of laws
export function lawsIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#e8d8a8';
    ctx.fillRect(3, 2, 10, 12);
    ctx.fillStyle = '#c8b078';
    ctx.fillRect(2, 1, 12, 2);
    ctx.fillRect(2, 13, 12, 2);
    ctx.fillStyle = '#6a5030';
    ctx.fillRect(5, 5, 6, 1);
    ctx.fillRect(5, 7, 6, 1);
    ctx.fillRect(5, 9, 4, 1);
    ctx.fillStyle = '#b02a2a';
    ctx.fillRect(10, 10, 3, 3);
  });
}
