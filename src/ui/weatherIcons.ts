// Small pixel icons for the weather and disaster tools, drawn on a 16 by 16 canvas.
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

export function snowIcon(): string {
  return icon((ctx) => {
    cloud(ctx, 3, '#f4f7fd', '#a9b6d2');
    ctx.fillStyle = '#ffffff';
    for (const [x, y] of [[4, 11], [8, 13], [11, 11], [6, 14], [13, 13]]) ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = '#9ec4ff';
    for (const [x, y] of [[4, 11], [11, 11]]) ctx.fillRect(x, y + 1, 1, 1);
  });
}

export function heatIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#ff9a2e';
    ctx.fillRect(7, 1, 2, 2);
    ctx.fillRect(7, 11, 2, 2);
    ctx.fillRect(1, 6, 2, 2);
    ctx.fillRect(13, 6, 2, 2);
    ctx.fillRect(3, 3, 2, 2);
    ctx.fillRect(11, 3, 2, 2);
    ctx.fillRect(3, 9, 2, 2);
    ctx.fillRect(11, 9, 2, 2);
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(5, 4, 6, 6);
    ctx.fillRect(4, 5, 8, 4);
    ctx.fillStyle = '#fff2a8';
    ctx.fillRect(6, 5, 3, 2);
    ctx.fillStyle = '#e8532a';
    ctx.fillRect(3, 14, 10, 1);
  });
}

export function clearSkyIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#9fd0ff';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(5, 5, 6, 6);
    ctx.fillRect(4, 6, 8, 4);
    ctx.fillStyle = '#e8a52a';
    ctx.fillRect(6, 9, 4, 1);
  });
}

export function lightningIcon(): string {
  return icon((ctx) => {
    cloud(ctx, 2, '#8b94ad', '#586078');
    ctx.fillStyle = '#ffe14a';
    ctx.fillRect(8, 7, 3, 2);
    ctx.fillRect(6, 9, 4, 2);
    ctx.fillRect(7, 11, 3, 2);
    ctx.fillRect(5, 13, 3, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(8, 7, 1, 2);
    ctx.fillRect(7, 9, 1, 2);
  });
}

export function fireIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#d83a22';
    ctx.fillRect(7, 1, 2, 2);
    ctx.fillRect(6, 3, 4, 3);
    ctx.fillRect(4, 6, 8, 4);
    ctx.fillRect(3, 9, 10, 4);
    ctx.fillRect(4, 13, 8, 2);
    ctx.fillStyle = '#ff8c2a';
    ctx.fillRect(7, 5, 2, 2);
    ctx.fillRect(5, 8, 6, 4);
    ctx.fillRect(5, 12, 6, 2);
    ctx.fillStyle = '#ffe27a';
    ctx.fillRect(7, 10, 2, 3);
    ctx.fillRect(6, 12, 4, 2);
  });
}

export function putOutIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#2a6fd0';
    ctx.fillRect(7, 1, 2, 2);
    ctx.fillRect(6, 3, 4, 3);
    ctx.fillRect(4, 6, 8, 3);
    ctx.fillRect(3, 9, 10, 4);
    ctx.fillRect(4, 13, 8, 2);
    ctx.fillStyle = '#5aa0ff';
    ctx.fillRect(7, 4, 2, 2);
    ctx.fillRect(5, 7, 6, 3);
    ctx.fillRect(4, 10, 8, 3);
    ctx.fillStyle = '#d6ebff';
    ctx.fillRect(5, 9, 2, 3);
  });
}
