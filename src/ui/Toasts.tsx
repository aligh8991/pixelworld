import { PixelIcon } from './pixelIcons';
import { registerMenuIcons } from './menuIcons';
import { themeVars } from './theme';

registerMenuIcons();

// The event notices that slide in under the top bar, in the colours of the theme: a wood box with an icon for the kind of event, and the text on parchment beside it.
// Tapping one flies you to where it happened. The frame rate counter is a small plate above the dock. Everything is on the 8-pixel grid.
const CSS = `
.tk-stack{position:absolute;left:0;right:0;top:calc(132px + env(safe-area-inset-top,0px));z-index:6;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 8px;pointer-events:none;font-family:'Courier New',monospace;-webkit-font-smoothing:none;text-rendering:optimizeSpeed}
.tk-toast{pointer-events:auto;display:flex;align-items:stretch;width:100%;max-width:416px;min-height:48px;padding:0;text-align:left;background:var(--wb-paper);border:2px solid var(--wb-wood-dark);box-shadow:0 4px 0 rgba(0,0,0,.35);color:var(--wb-ink);font:bold 14px 'Courier New',monospace;cursor:pointer;animation:tkin .24s steps(4,end)}
.tk-icon{flex:none;width:48px;display:flex;align-items:center;justify-content:center;background:var(--wb-wood);border-right:2px solid var(--wb-wood-dark)}
.tk-text{flex:1;min-width:0;padding:8px 12px;line-height:1.3;display:flex;align-items:center}
@keyframes tkin{0%{opacity:0;transform:translateY(-8px)}100%{opacity:1;transform:translateY(0)}}
.tk-fps{position:absolute;left:8px;bottom:calc(148px + env(safe-area-inset-bottom,0px));z-index:6;min-width:64px;height:32px;padding:0 8px;display:flex;align-items:center;justify-content:center;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:0 4px 0 rgba(0,0,0,.35);font:bold 14px 'Courier New',monospace;pointer-events:none;-webkit-font-smoothing:none}
`;

// the icon of each kind of event (the kinds are those the simulation sends)
const KIND_ICON: Record<string, { icon: string; color?: string }> = {
  found: { icon: 'house' },
  fall: { icon: 'skull' },
  starve: { icon: 'bread' },
  stage: { icon: 'keep' },
  predator: { icon: 'sword' },
  war: { icon: 'swords' },
  peace: { icon: 'banner', color: '#ffffff' },
  rebel: { icon: 'dagger' },
  alliance: { icon: 'shield', color: '#4cbf3f' },
  info: { icon: 'scroll' },
  discovery: { icon: 'book' },
};

export interface ToastItem {
  id: number;
  kind: string;
  text: string;
  x: number;
  y: number;
}

export function Toasts({ toasts, onJump }: { toasts: ToastItem[]; onJump: (x: number, y: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="tk-stack" style={themeVars()}>
      <style>{CSS}</style>
      {toasts.map((t) => {
        const k = KIND_ICON[t.kind] || KIND_ICON.info;
        return (
          <button key={t.id} className="tk-toast" onClick={() => onJump(t.x, t.y)}>
            <span className="tk-icon">
              <PixelIcon name={k.icon} size={27} color={k.color} />
            </span>
            <span className="tk-text">{t.text}</span>
          </button>
        );
      })}
    </div>
  );
}

// the frame rate on a small plate; it turns red when the game runs below 30 frames a second
export function FpsCounter({ fps }: { fps: number }) {
  return (
    <div className="tk-fps" style={{ ...themeVars(), color: fps < 30 ? '#ff8a7a' : 'var(--wb-title)' }}>
      <style>{CSS}</style>
      {fps} fps
    </div>
  );
}
