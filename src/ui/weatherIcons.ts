// Small pixel icons for the weather tools, drawn on a 16 by 16 canvas.
function icon(draw: (ctx: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  draw(ctx);
  return c.toDataURL();
}

function cloud(ctx: CanvasRenderingContext2D, y: number, body: string, shade: string): void {
  ctx.fillStyle = shade;
  ctx.fillRect(2, y + 4, 12, 3);
  ctx.fillRect(4, y + 2, 4, 3);
  ctx.fillRect(7, y, 5, 5);
  ctx.fillStyle = body;
  ctx.fillRect(2, y + 3, 12, 3);
  ctx.fillRect(4, y + 1, 4, 3);
  ctx.fillRect(7, y - 1, 5, 4);
}

export function rainIcon(): string {
  return icon((ctx) => {
    cloud(ctx, 3, '#dde3f0', '#8d98b4');
    ctx.fillStyle = '#5aa0ff';
    for (const [x, y] of [[4, 10], [7, 12], [10, 10], [5, 13], [11, 13]]) ctx.fillRect(x, y, 1, 3);
  });
}

export function clearSkyIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(5, 5, 6, 6);
    ctx.fillRect(4, 6, 8, 4);
    ctx.fillRect(7, 1, 2, 2);
    ctx.fillRect(7, 13, 2, 2);
    ctx.fillRect(1, 7, 2, 2);
    ctx.fillRect(13, 7, 2, 2);
    ctx.fillStyle = '#e8a52a';
    ctx.fillRect(6, 9, 4, 1);
  });
}
