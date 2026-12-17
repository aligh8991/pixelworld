import { Container, Sprite, Texture } from 'pixi.js';
import { CHUNK_PX, LIGHT_KINDS } from './art/chunk';
import { LIGHT_COLORS, LIGHT_BRIGHT, LIGHT_FLICKER, clamp01 } from './rendererConfig';
import type { QualityProfile } from './quality';

// The glow of lit windows, forges and torches at night. The chunk painter lists where the lights are for each chunk (four numbers each:
// x, y, size and kind); this draws a soft round glow at every one in view, flickering a little, brighter as the night deepens.
export class NightLights {
  private lightTex: Texture[] = [];
  private lightSprites: Sprite[] = [];

  constructor(private layer: Container) {
    for (let k = 0; k < LIGHT_KINDS; k++) this.lightTex.push(this.makeTexture(LIGHT_COLORS[k]));
  }

  // a soft round glow, bright in the middle and fading to nothing at the edge
  private makeTexture(rgb: number[]): Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    const col = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(' + col + ',0.95)');
    g.addColorStop(0.3, 'rgba(' + col + ',0.45)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return Texture.from(c);
  }

  // chunkLights is the list of lights of every chunk, chunksN the number of chunks along a side
  update(chunkLights: (number[] | null)[], chunksN: number, q: QualityProfile, vx0: number, vy0: number, vx1: number, vy1: number, now: number, night: number): void {
    let shown = 0;
    if (this.layer.visible) {
      const strength = clamp01((night - 0.1) / 0.5);
      const c0x = Math.max(0, Math.floor(vx0 / CHUNK_PX));
      const c1x = Math.min(chunksN - 1, Math.floor(vx1 / CHUNK_PX));
      const c0y = Math.max(0, Math.floor(vy0 / CHUNK_PX));
      const c1y = Math.min(chunksN - 1, Math.floor(vy1 / CHUNK_PX));
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const list = chunkLights[cy * chunksN + cx];
          if (!list) continue;
          for (let k = 0; k < list.length; k += 4) {
            const x = list[k];
            const y = list[k + 1];
            if (x < vx0 - 40 || x > vx1 + 40 || y < vy0 - 40 || y > vy1 + 40) continue;
            if (shown >= q.lights) break;
            const kind = list[k + 3];
            let s = this.lightSprites[shown];
            if (!s) {
              s = new Sprite();
              s.anchor.set(0.5);
              this.layer.addChild(s);
              this.lightSprites[shown] = s;
            }
            const flick = 1 - LIGHT_FLICKER[kind] * (0.5 + 0.5 * Math.sin(now / (90 + ((k * 7) % 60)) + x * 0.37 + y * 0.21));
            s.texture = this.lightTex[kind];
            s.position.set(x, y);
            s.scale.set((list[k + 2] * 1.7) / 32);
            s.alpha = strength * LIGHT_BRIGHT[kind] * flick;
            s.visible = true;
            shown++;
          }
        }
      }
    }
    for (let i = shown; i < this.lightSprites.length; i++) this.lightSprites[i].visible = false;
  }
}
