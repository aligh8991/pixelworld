import type { ReactNode } from 'react';
import { KINGDOM_COLORS } from '../shared/constants';
import type { KingdomInfo } from '../shared/protocol';
import { PixelIcon } from './pixelIcons';
import { registerMenuIcons } from './menuIcons';
import { themeVars } from './theme';
import { typeVars } from './type';

registerMenuIcons();

// The event notices, as small as they can be: a little icon for the kind of event and a line of text with a dark outline (no box behind it), stacked in the top left corner under the top bar.
// Every kingdom named in a notice is written in the colour of that kingdom. Tapping a notice flies you to where it happened.
// The frame rate counter is a small plate just above the dock (the dock tells the screen its height as --dk-h). The text is in the pixel fonts at the sizes of type.ts.
const CSS = `
.tk-stack{position:absolute;left:8px;top:calc(80px + env(safe-area-inset-top,0px));z-index:6;max-width:calc(100% - 16px);display:flex;flex-direction:column;align-items:flex-start;gap:4px;pointer-events:none;font-family:var(--font-body,'Courier New',monospace);-webkit-font-smoothing:none;text-rendering:optimizeSpeed}
.tk-toast{pointer-events:auto;display:flex;align-items:center;gap:4px;padding:0;text-align:left;background:none;border:0;box-shadow:none;color:#fff;font-weight:bold;font-size:var(--fs-s,12px);line-height:16px;font-family:inherit;text-shadow:-1px 0 #000,1px 0 #000,0 -1px #000,0 1px #000,1px 1px 0 #000,-1px -1px 0 #000;cursor:pointer;animation:tkin .24s steps(4,end)}
.tk-text{min-width:0}
@keyframes tkin{0%{opacity:0;transform:translateX(-8px)}100%{opacity:1;transform:translateX(0)}}
.tk-fps{position:absolute;left:8px;bottom:calc(var(--dk-h,calc(140px + env(safe-area-inset-bottom,0px))) + 8px);z-index:6;min-width:64px;height:32px;padding:0 8px;display:flex;align-items:center;justify-content:center;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:0 4px 0 rgba(0,0,0,.35);font-weight:bold;font-size:var(--fs-s,12px);font-family:var(--font-label,'Courier New',monospace);pointer-events:none;-webkit-font-smoothing:none}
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

// the text with every kingdom name in that kingdom's colour (the longest names are looked for first, so a name that holds another is not cut in two)
function colored(text: string, kingdoms: KingdomInfo[]): ReactNode[] {
  const names = kingdoms.filter((k) => k.name.length > 0).slice().sort((a, b) => b.name.length - a.name.length);
  if (names.length === 0) return [text];
  const escaped = names.map((k) => k.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp('(' + escaped.join('|') + ')', 'g'));
  return parts.map((part, i) => {
    const k = names.filter((n) => n.name === part)[0];
    return k ? <span key={i} style={{ color: KINGDOM_COLORS[k.color % KINGDOM_COLORS.length] }}>{part}</span> : part;
  });
}

export function Toasts({ toasts, kingdoms, onJump }: { toasts: ToastItem[]; kingdoms: KingdomInfo[]; onJump: (x: number, y: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="tk-stack" style={typeVars()}>
      <style>{CSS}</style>
      {toasts.map((t) => {
        const k = KIND_ICON[t.kind] || KIND_ICON.info;
        return (
          <button key={t.id} className="tk-toast" onClick={() => onJump(t.x, t.y)}>
            <PixelIcon name={k.icon} size={18} color={k.color} />
            <span className="tk-text">{colored(t.text, kingdoms)}</span>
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
