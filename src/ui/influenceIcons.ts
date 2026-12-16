// Small pixel icons for the Influence tools, the ore tools and the map tools, drawn on a 16 by 16 canvas.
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

// a grey boulder with flecks of the given colors in it: a main color, a light one and a dark one
export function boulderIcon(main: string, light: string, dark: string): string {
  return icon((ctx) => {
    ctx.fillStyle = '#615e6e';
    ctx.fillRect(2, 6, 12, 8);
    ctx.fillRect(3, 4, 10, 2);
    ctx.fillStyle = '#8f8c9a';
    ctx.fillRect(2, 6, 11, 6);
    ctx.fillRect(3, 4, 9, 2);
    ctx.fillStyle = '#b4b1c0';
    ctx.fillRect(3, 5, 5, 2);
    for (const [x, y] of [[4, 8], [8, 6], [10, 10], [6, 11]]) {
      ctx.fillStyle = main;
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = light;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = dark;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  });
}

// a crossed-out boulder: clears what lies on the ground
export function clearResourceIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#8f8c9a';
    ctx.fillRect(3, 6, 10, 7);
    ctx.fillRect(4, 4, 8, 2);
    ctx.fillStyle = '#d83a22';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(2 + i, 2 + i, 2, 2);
      ctx.fillRect(13 - i, 2 + i, 2, 2);
    }
  });
}

// the ground with an arrow pointing up (raise) or down (lower)
export function raiseIcon(up: boolean): string {
  return icon((ctx) => {
    ctx.fillStyle = '#6a9a4a';
    ctx.fillRect(1, 10, 14, 5);
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(1, 13, 14, 2);
    ctx.fillStyle = '#f2f4f8';
    if (up) {
      ctx.fillRect(7, 2, 2, 7);
      ctx.fillRect(5, 4, 6, 1);
      ctx.fillRect(6, 3, 4, 1);
    } else {
      ctx.fillRect(7, 1, 2, 7);
      ctx.fillRect(5, 6, 6, 1);
      ctx.fillRect(6, 7, 4, 1);
    }
  });
}

// a smooth wave
export function smoothIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#3b7bd4';
    ctx.fillRect(1, 6, 3, 2);
    ctx.fillRect(4, 5, 3, 2);
    ctx.fillRect(7, 6, 3, 2);
    ctx.fillRect(10, 5, 3, 2);
    ctx.fillRect(13, 6, 2, 2);
    ctx.fillStyle = '#8fc3f2';
    ctx.fillRect(1, 10, 14, 1);
    ctx.fillRect(2, 12, 12, 1);
  });
}

// a small island with a palm in the sea
export function islandIcon(): string {
  return icon((ctx) => {
    ctx.fillStyle = '#2f6fbf';
    ctx.fillRect(0, 9, 16, 7);
    ctx.fillStyle = '#e8d7a0';
    ctx.fillRect(3, 9, 10, 3);
    ctx.fillRect(5, 8, 6, 1);
    ctx.fillStyle = '#6a9a4a';
    ctx.fillRect(5, 9, 6, 2);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(8, 4, 1, 5);
    ctx.fillStyle = '#3f8a3a';
    ctx.fillRect(6, 3, 5, 1);
    ctx.fillRect(5, 4, 2, 1);
    ctx.fillRect(10, 4, 2, 1);
  });
}
