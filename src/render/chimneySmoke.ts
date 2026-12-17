import { Container, Sprite, Texture } from 'pixi.js';
import { TILE, B } from '../shared/constants';
import { BX } from '../shared/buildings';
import type { TileArrays } from '../shared/protocol';
import { hash2 } from './art/color';
import { clamp01 } from './rendererConfig';
import type { QualityProfile } from './quality';

// Chimney smoke over bigger houses, the brewery, the smithy and the tavern, once you are zoomed in: three round puffs for each
// that rise, grow and fade in turn.
export class ChimneySmoke {
  private tex: Texture;
  private sprites: Sprite[] = [];

  constructor(private layer: Container) {
    // a small round puff
    const puff = document.createElement('canvas');
    puff.width = 8;
    puff.height = 8;
    const pctx = puff.getContext('2d') as CanvasRenderingContext2D;
    pctx.fillStyle = 'rgba(232,228,238,0.95)';
    pctx.beginPath();
    pctx.arc(4, 4, 3, 0, Math.PI * 2);
    pctx.fill();
    this.tex = Texture.from(puff);
    this.tex.source.scaleMode = 'nearest';
  }

  update(t: TileArrays, q: QualityProfile, zoom: number, vx0: number, vy0: number, vx1: number, vy1: number, now: number): void {
    const n = t.size;
    const a = clamp01((zoom - 0.9) / 0.4);
    let shown = 0;
    if (a > 0) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 2);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 2);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 2);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 3);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          const b = t.bld[idx];
          if (b === B.NONE || (t.bvar[idx] & 3) !== 0) continue;
          let source = false;
          if (b === B.HOUSE) source = t.bvar[idx] >> 2 >= 1 && (hash2(x, y) & 1) === 0;
          else if (b === BX.BREWERY || b === BX.SMITHY || b === BX.TAVERN) source = true;
          if (!source) continue;
          const h = hash2(x, y);
          for (let k = 0; k < 3; k++) {
            if (shown >= q.puffs) break;
            const p = (now / 2400 + k / 3 + (h & 255) / 255) % 1;
            let s = this.sprites[shown];
            if (!s) {
              s = new Sprite(this.tex);
              s.anchor.set(0.5);
              this.layer.addChild(s);
              this.sprites[shown] = s;
            }
            s.position.set(x * TILE + 23 + p * 6 + Math.sin(p * 6 + (h & 7)) * 1.5, y * TILE + 3 - p * 16);
            s.scale.set(0.5 + p * 0.9);
            s.alpha = (1 - p) * 0.5 * a;
            s.visible = true;
            shown++;
          }
        }
      }
    }
    for (let i = shown; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}
