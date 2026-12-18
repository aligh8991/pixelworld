import { Container, Sprite, Texture } from 'pixi.js';
import { TILE } from '../shared/constants';
import { BX } from '../shared/buildings';
import type { TileArrays } from '../shared/protocol';
import { windmillSails, WINDMILL_SAIL_FRAMES } from './art/buildings';
import { imgToCanvas } from './art/dom';
import { windTuning } from './windTuning';
import { skyAtDay, newSky } from './sky';
import type { GameRenderer } from './GameRenderer';

// The sails of the windmills turn. The map paints a windmill without its sails (see windmillSprite in art/buildings.ts) and this draws the sails over it, one picture of the sails for every
// eighth of a quarter turn. They turn with the wind settings: faster with the wind speed and a little slower when the wind strength is low, and not at all when the wind speed is 0.
// Every mill is out of step with the others. The layer is lit by the sky like the map, so the sails are not bright at night. Windmills in view are looked for twice a second;
// only so many turn at once (fewer on the low quality setting), and the rest keep their sails still.
const MIN_ZOOM = 0.58;
const SCAN_MS = 500;
const MAX_MILLS = 40;
const MAX_MILLS_LOW = 12;
// pictures of the sails a second at the normal wind
const FPS = 6;

export class WindmillFx {
  private layer = new Container();
  private host: GameRenderer;
  private tiles: TileArrays;
  private frames: Texture[] = [];
  private sprites: Sprite[] = [];
  private mills: number[] = [];
  private nextScan = 0;
  private spin = 0;
  private sky = newSky();
  private tickFn = (): void => this.tick();
  private dead = false;

  constructor(r: GameRenderer, tiles: TileArrays) {
    this.host = r;
    this.tiles = tiles;
    for (let f = 0; f < WINDMILL_SAIL_FRAMES; f++) {
      const t = Texture.from(imgToCanvas(windmillSails(f).img));
      t.source.scaleMode = 'nearest';
      this.frames.push(t);
    }
    r.addEffects(this.layer);
    r.onFrame(this.tickFn);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.layer);
    this.layer.destroy({ children: true });
    for (const t of this.frames) t.destroy(true);
  }

  // the windmills in view, as the tile (x, y of its bottom right piece) of every whole lot of four tiles
  private scan(): void {
    const n = this.tiles.size;
    const { bld, bvar } = this.tiles;
    const a = this.host.tileAt(0, 0);
    const b = this.host.tileAt(window.innerWidth, window.innerHeight);
    const x0 = Math.max(1, Math.floor(Math.min(a[0], b[0])) - 3);
    const x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0])) + 3);
    const y0 = Math.max(1, Math.floor(Math.min(a[1], b[1])) - 4);
    const y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1])) + 4);
    const found: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * n + x;
        if (bld[idx] !== BX.WINDMILL || (bvar[idx] & 3) !== 3) continue;
        if (bld[idx - 1] !== BX.WINDMILL || bld[idx - n] !== BX.WINDMILL || bld[idx - n - 1] !== BX.WINDMILL) continue;
        found.push(x, y);
      }
    }
    this.mills = found;
  }

  private tick(): void {
    if (this.dead) return;
    const zoom = this.host.getZoom();
    this.layer.visible = zoom >= MIN_ZOOM;
    if (!this.layer.visible) return;
    const now = performance.now();
    if (now >= this.nextScan) {
      this.nextScan = now + SCAN_MS;
      this.scan();
    }
    const dt = Math.min(0.1, this.host.frameMs() / 1000);
    const speed = windTuning.speed * (0.35 + 0.65 * Math.min(1, windTuning.strength));
    this.spin += dt * speed * FPS;
    // lit by the sky like the map
    this.layer.tint = skyAtDay(this.host.getDay(), this.sky).ambient;
    const cap = windTuning.quality === 'low' ? MAX_MILLS_LOW : MAX_MILLS;
    const count = Math.min(cap, this.mills.length / 2);
    for (let i = 0; i < count; i++) {
      const tx = this.mills[i * 2];
      const ty = this.mills[i * 2 + 1];
      let s = this.sprites[i];
      if (!s) {
        s = new Sprite(this.frames[0]);
        // the same anchor as the windmill: the middle of its foot, 49 pixels down in a picture 44 wide and 54 high
        s.anchor.set(22 / 44, 49 / 54);
        this.layer.addChild(s);
        this.sprites[i] = s;
      }
      const phase = (tx * 7 + ty * 13) % WINDMILL_SAIL_FRAMES;
      s.texture = this.frames[(Math.floor(this.spin) + phase) % WINDMILL_SAIL_FRAMES];
      // where the map draws the windmill: from the bottom right tile of its lot
      s.position.set(tx * TILE, ty * TILE + TILE - 3);
      s.visible = true;
    }
    for (let i = count; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}
