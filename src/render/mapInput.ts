import { TILE } from '../shared/constants';
import { MAX_ZOOM } from './rendererConfig';
import type { Camera } from './camera';

export interface RendererCallbacks {
  onTap: (tx: number, ty: number) => void;
  onStroke: (tx: number, ty: number, first: boolean) => void;
  onStrokeEnd: () => void;
}

interface Ptr {
  x: number;
  y: number;
}

interface Size {
  w: number;
  h: number;
}

// Touch, mouse and wheel input for the map. One finger pans (or paints, with a brush tool), two fingers pan and zoom together, a tap inspects (or paints once).
// It moves the camera and calls back with the tiles the player touched; it draws nothing but the round brush cursor.
export class MapInput {
  // pan: a drag moves the map; brush: a drag paints with the tool
  mode: 'pan' | 'brush' = 'pan';
  private brushRadius = 1;
  private ptrs: Record<number, Ptr> = {};
  private downPos: Ptr | null = null;
  private downTime = 0;
  private moved = false;
  private strokeOn = false;
  private lastStroke = 0;
  private lastTile = -1;
  private lastMid: Ptr = { x: 0, y: 0 };
  private lastDist = 0;
  private gestureLock = false;
  private cursor: HTMLDivElement | null = null;

  constructor(private cam: Camera, private cb: RendererCallbacks, private screen: () => Size) {}

  // true while a finger or the mouse button is down
  hasPointers(): boolean {
    return Object.keys(this.ptrs).length > 0;
  }

  setBrush(radius: number): void {
    this.brushRadius = radius;
  }

  // screen position (css pixels inside the map host) to tile coordinates; independent of the last drawn frame
  tileAt(sx: number, sy: number): number[] {
    const s = this.screen();
    const wx = this.cam.x + (sx - s.w / 2) / this.cam.zoom;
    const wy = this.cam.y + (sy - s.h / 2) / this.cam.zoom;
    return [wx / TILE, wy / TILE];
  }

  destroy(): void {
    if (this.cursor && this.cursor.parentElement) this.cursor.parentElement.removeChild(this.cursor);
    this.cursor = null;
  }

  attach(host: HTMLElement, canvas: HTMLCanvasElement): void {
    const cam = this.cam;
    const cursor = document.createElement('div');
    cursor.style.cssText = 'position:absolute;pointer-events:none;border:2px solid rgba(255,255,255,.85);border-radius:50%;display:none;box-sizing:border-box;transform:translate(-50%,-50%);z-index:2';
    host.appendChild(cursor);
    this.cursor = cursor;

    const rect = (): DOMRect => host.getBoundingClientRect();
    const pos = (e: MouseEvent): Ptr => {
      const r = rect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const count = (): number => Object.keys(this.ptrs).length;
    // One gesture step: the map point that was under the previous midpoint ends up under the new midpoint.
    const gestureStep = (mid: Ptr, dist: number): void => {
      const s = this.screen();
      const wx = cam.x + (this.lastMid.x - s.w / 2) / cam.zoom;
      const wy = cam.y + (this.lastMid.y - s.h / 2) / cam.zoom;
      if (this.lastDist > 0 && dist > 0) cam.zoom = Math.max(cam.minZoom, Math.min(MAX_ZOOM, cam.zoom * (dist / this.lastDist)));
      cam.x = wx - (mid.x - s.w / 2) / cam.zoom;
      cam.y = wy - (mid.y - s.h / 2) / cam.zoom;
      this.lastMid = mid;
      this.lastDist = dist;
      cam.lastGesture = performance.now();
    };
    const twoFingers = (): { mid: Ptr; dist: number } => {
      const k = Object.keys(this.ptrs);
      const a = this.ptrs[Number(k[0])];
      const b = this.ptrs[Number(k[1])];
      return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const showCursor = (p: Ptr | null): void => {
      if (!p || this.mode !== 'brush') {
        cursor.style.display = 'none';
        return;
      }
      const d = Math.max(8, this.brushRadius * 2 * TILE * cam.zoom);
      cursor.style.display = 'block';
      cursor.style.width = d + 'px';
      cursor.style.height = d + 'px';
      cursor.style.left = p.x + 'px';
      cursor.style.top = p.y + 'px';
    };

    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const p = pos(e);
      this.ptrs[e.pointerId] = p;
      cam.lastGesture = performance.now();
      if (count() === 1) {
        this.downPos = p;
        this.downTime = performance.now();
        this.moved = false;
        this.strokeOn = false;
        this.lastTile = -1;
      } else if (count() === 2) {
        const f = twoFingers();
        this.lastMid = f.mid;
        this.lastDist = f.dist;
        this.strokeOn = false;
        this.moved = true;
        this.gestureLock = true;
      }
      showCursor(p);
    });

    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      const prev = this.ptrs[e.pointerId];
      const p = pos(e);
      if (!prev) {
        showCursor(p);
        return;
      }
      this.ptrs[e.pointerId] = p;
      if (count() >= 2) {
        const f = twoFingers();
        gestureStep(f.mid, f.dist);
        return;
      }
      const dp = this.downPos as Ptr;
      if (!this.moved && Math.hypot(p.x - dp.x, p.y - dp.y) > 6) this.moved = true;
      const wantPan = this.mode === 'pan' || this.gestureLock || e.buttons === 2 || e.buttons === 4;
      if (wantPan) {
        if (this.moved) {
          cam.x -= (p.x - prev.x) / cam.zoom;
          cam.y -= (p.y - prev.y) / cam.zoom;
          cam.lastGesture = performance.now();
        }
      } else if (this.moved) {
        const t = this.tileAt(p.x, p.y);
        const key = Math.floor(t[1]) * 4096 + Math.floor(t[0]);
        const now = performance.now();
        if (!this.strokeOn) {
          this.strokeOn = true;
          this.cb.onStroke(t[0], t[1], true);
          this.lastStroke = now;
          this.lastTile = key;
        } else if (key !== this.lastTile && now - this.lastStroke > 60) {
          this.cb.onStroke(t[0], t[1], false);
          this.lastStroke = now;
          this.lastTile = key;
        }
      }
      showCursor(p);
    });

    const end = (e: PointerEvent): void => {
      const p = this.ptrs[e.pointerId];
      const wasSingle = count() === 1;
      delete this.ptrs[e.pointerId];
      if (!p) return;
      cam.lastGesture = performance.now();
      if (count() === 1) {
        const f = this.ptrs[Number(Object.keys(this.ptrs)[0])];
        this.lastMid = f;
        this.lastDist = 0;
      }
      if (wasSingle && !this.moved && performance.now() - this.downTime < 600 && e.type === 'pointerup') {
        const t = this.tileAt(p.x, p.y);
        if (this.mode === 'pan') this.cb.onTap(t[0], t[1]);
        else this.cb.onStroke(t[0], t[1], true);
      }
      if (this.strokeOn) this.cb.onStrokeEnd();
      this.strokeOn = false;
      if (count() === 0) this.gestureLock = false;
      if (e.pointerType !== 'mouse') showCursor(null);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => showCursor(null));
    canvas.addEventListener('contextmenu', (e: Event) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const p = pos(e);
        this.lastMid = p;
        this.lastDist = 1;
        gestureStep(p, e.deltaY < 0 ? 1.15 : 1 / 1.15);
        this.lastDist = 0;
      },
      { passive: false },
    );
  }
}
