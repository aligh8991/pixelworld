import { T, R, B, TILE, CHUNK, KINGDOM_COLORS } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { getBank, wallMask } from './sprites';
import { hash2 } from './pixel';
import { FOAM } from './palette';

export function paintChunk(ctx: CanvasRenderingContext2D, tiles: TileArrays, cx: number, cy: number, kmeta: Int8Array): void {
  const bank = getBank();
  const n = tiles.size;
  const { type, res, bld, bvar, owner } = tiles;
  ctx.clearRect(0, 0, CHUNK * TILE, CHUNK * TILE);
  const objects: number[] = [];
  for (let ty = 0; ty < CHUNK; ty++) {
    for (let tx = 0; tx < CHUNK; tx++) {
      const x = cx * CHUNK + tx;
      const y = cy * CHUNK + ty;
      if (x >= n || y >= n) continue;
      const idx = y * n + x;
      const t = type[idx];
      const px = tx * TILE;
      const py = ty * TILE;
      const h = hash2(x, y);
      ctx.drawImage(bank.terrain(t, h & 3), px, py);
      if (t <= T.OCEAN) {
        ctx.fillStyle = FOAM;
        ctx.globalAlpha = 0.85;
        if (x > 0 && type[idx - 1] > T.OCEAN) ctx.fillRect(px, py, 2, TILE);
        if (x < n - 1 && type[idx + 1] > T.OCEAN) ctx.fillRect(px + TILE - 2, py, 2, TILE);
        if (y > 0 && type[idx - n] > T.OCEAN) ctx.fillRect(px, py, TILE, 2);
        if (y < n - 1 && type[idx + n] > T.OCEAN) ctx.fillRect(px, py + TILE - 2, TILE, 2);
        ctx.globalAlpha = 1;
        continue;
      }
      const ow = owner[idx];
      if (ow >= 0) {
        const col = KINGDOM_COLORS[(kmeta[ow * 2] || 0) % KINGDOM_COLORS.length];
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = col;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.globalAlpha = 0.9;
        if (x === 0 || owner[idx - 1] !== ow) ctx.fillRect(px, py, 1, TILE);
        if (x === n - 1 || owner[idx + 1] !== ow) ctx.fillRect(px + TILE - 1, py, 1, TILE);
        if (y === 0 || owner[idx - n] !== ow) ctx.fillRect(px, py, TILE, 1);
        if (y === n - 1 || owner[idx + n] !== ow) ctx.fillRect(px, py + TILE - 1, TILE, 1);
        ctx.globalAlpha = 1;
      }
      if (res[idx] !== R.NONE || bld[idx] !== B.NONE) objects.push(tx, ty);
    }
  }
  for (let k = 0; k < objects.length; k += 2) {
    const tx = objects[k];
    const ty = objects[k + 1];
    const x = cx * CHUNK + tx;
    const y = cy * CHUNK + ty;
    const idx = y * n + x;
    const px = tx * TILE;
    const py = ty * TILE;
    const h = hash2(x, y);
    const b = bld[idx];
    if (b === B.NONE) {
      const r = res[idx];
      const t = type[idx];
      if (r === R.TREE) ctx.drawImage(bank.tree(h % 4, t === T.SNOW || t === T.HILLS), px, py);
      else if (r === R.ROCK) ctx.drawImage(bank.rock(h % 3, false), px, py);
      else if (r === R.IRON) ctx.drawImage(bank.rock(h % 3, true), px, py);
      else if (r === R.FERTILE) ctx.drawImage(bank.fertile(h % 3, false), px, py);
      else if (r === R.HOPS) ctx.drawImage(bank.fertile(0, true), px, py);
      continue;
    }
    const ow = owner[idx];
    const color = ow >= 0 ? kmeta[ow * 2] || 0 : 0;
    const race = ow >= 0 ? kmeta[ow * 2 + 1] || 0 : 0;
    if (b === B.KEEP) {
      const v = bvar[idx];
      ctx.drawImage(bank.keepSheet(color), (v % 2) * TILE, (v >> 1) * TILE, TILE, TILE, px, py, TILE, TILE);
      continue;
    }
    let mask = 0;
    if (b === B.PALISADE || b === B.WALL || b === B.GATE) {
      const nb = (dx: number, dy: number): number => {
        const xx = x + dx;
        const yy = y + dy;
        return xx < 0 || yy < 0 || xx >= n || yy >= n ? 0 : bld[yy * n + xx];
      };
      mask = wallMask(nb(0, -1), nb(1, 0), nb(0, 1), nb(-1, 0));
    }
    ctx.drawImage(bank.building(b, bvar[idx], color, race, mask), px, py);
  }
}
