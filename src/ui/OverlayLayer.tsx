import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { GameRenderer } from '../render/GameRenderer';
import type { Stats } from '../shared/protocol';
import { buildOverlay } from './overlay';
import type { OverlayMode } from './overlay';

// The map layer (see overlay.ts), drawn on a canvas over the map and under the name labels. The picture of the layer has a pixel for every tile; each frame the part of it that is on the screen
// is stretched over the canvas without smoothing, so a tile is a sharp square of the layer. The picture is made again when the owners of tiles have changed (at most every 0.4 seconds)
// and in any case every two seconds, since the colours follow the list of villages. While the layer is off the canvas is empty and nothing runs.
export interface OverlayHooks {
  rend: MutableRefObject<GameRenderer | null>;
  // the owner of every tile, kept up to date from the frames of the simulation, and a number that goes up whenever it changes
  owner: MutableRefObject<Int16Array | null>;
  version: MutableRefObject<number>;
  stats: MutableRefObject<Stats | null>;
  size: MutableRefObject<number>;
}

export function OverlayLayer({ mode, hooks }: { mode: OverlayMode; hooks: OverlayHooks }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (mode === 'off') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const off = document.createElement('canvas');
    const octx = off.getContext('2d');
    if (!octx) return;
    let raf = 0;
    let builtVersion = -1;
    let builtAt = -1e9;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const r = hooks.rend.current;
      const owner = hooks.owner.current;
      const st = hooks.stats.current;
      const size = hooks.size.current;
      if (!r || !owner || !st || size <= 0) return;
      const now = performance.now();
      if (now - builtAt > 400 && (hooks.version.current !== builtVersion || now - builtAt > 2000)) {
        if (off.width !== size) off.width = size;
        if (off.height !== size) off.height = size;
        const img = octx.createImageData(size, size);
        img.data.set(buildOverlay(size, owner, st.list, mode));
        octx.putImageData(img, 0, 0);
        builtVersion = hooks.version.current;
        builtAt = now;
      }
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      const a = r.tileAt(0, 0);
      const b = r.tileAt(W, H);
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, a[0], a[1], b[0] - a[0], b[1] - a[1], 0, 0, W, H);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [mode, hooks]);
  return <canvas ref={cv} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }} />;
}
