import type { ReactNode } from 'react';
import { PixelIcon } from './pixelIcons';

// The frame of every information window, in the manner of WorldBox: a stone panel with a dark title plate on its top edge, a red cross to close it,
// and a column of icon tabs on its left edge (the open tab is red). Small pieces for the inside (a stat slot with an icon and a number, a bar) are here too.
const CSS = `
.wb-win{position:absolute;left:0;right:0;margin:0 auto;width:calc(100% - 16px);max-width:460px;bottom:calc(150px + env(safe-area-inset-bottom,0px));z-index:5;display:flex;gap:6px;align-items:flex-start;pointer-events:none}
.wb-wtabs{pointer-events:auto;display:flex;flex-direction:column;gap:6px;padding-top:22px}
.wb-wtab{width:44px;height:44px;padding:0;display:flex;align-items:center;justify-content:center;background:#4a4d43;border:3px solid #26281f;box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.3);cursor:pointer}
.wb-wtab.on{background:#d8543a;border-color:#ffd9a0}
.wb-wrap{pointer-events:auto;position:relative;flex:1;min-width:0;margin-top:16px}
.wb-panel{background:#3a3d35;border:5px solid #6b7064;box-shadow:0 0 0 3px #26281f,inset 0 0 0 3px #4a4d43;color:#e8e4d8;font-size:13px}
.wb-body{padding:26px 10px 10px;max-height:44vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px}
.wb-title{position:absolute;left:50%;top:-16px;transform:translateX(-50%);max-width:70%;padding:3px 16px;background:#121410;border:3px solid #6b7064;box-shadow:0 0 0 2px #26281f;font-weight:bold;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
.wb-x{position:absolute;right:-12px;top:-22px;width:36px;height:36px;padding:0;background:#26281f;border:3px solid #6b7064;color:#e04040;font:bold 22px/1 'Courier New',monospace;cursor:pointer}
.wb-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.wb-slot{display:flex;align-items:center;gap:6px;padding:4px 6px;background:#4a4d43;border:2px solid #26281f;box-shadow:inset 0 2px 0 rgba(0,0,0,.25);font-weight:bold;font-size:14px;color:#f0a030;min-width:0}
.wb-slot span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-bar{position:relative;flex:1;height:18px;background:#26281f;border:2px solid #26281f;box-sizing:content-box}
.wb-bartext{position:absolute;left:0;right:0;top:0;text-align:center;font-size:12px;line-height:18px;font-weight:bold;color:#fff;text-shadow:1px 1px 0 #26281f}
.wb-btnrow{display:flex;flex-wrap:wrap;gap:6px}
.wb-btn{min-width:44px;height:40px;padding:0 8px;display:flex;align-items:center;justify-content:center;gap:4px;background:#4a4d43;border:3px solid #26281f;box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.3);color:#f0a030;font-weight:bold;font-size:13px;cursor:pointer}
.wb-btn.danger{background:#7a2a2a}
.wb-lines{display:flex;flex-direction:column;gap:2px;font-size:12px}
`;

export interface WbTab {
  id: string;
  icon: string;
  label: string;
}

export interface WbWindowProps {
  title: string;
  // the colour of the name on the title plate
  titleColor?: string;
  // a small icon before the name (a crown for a king)
  titleIcons?: string[];
  tabs: WbTab[];
  tab: string;
  onTab: (id: string) => void;
  onClose: () => void;
  children: ReactNode;
}

export function WbWindow(p: WbWindowProps) {
  return (
    <div className="wb-win">
      <style>{CSS}</style>
      <div className="wb-wtabs">
        {p.tabs.map((t) => (
          <button key={t.id} className={'wb-wtab' + (p.tab === t.id ? ' on' : '')} aria-label={t.label} title={t.label} onClick={() => p.onTab(t.id)}>
            <PixelIcon name={t.icon} size={22} />
          </button>
        ))}
      </div>
      <div className="wb-wrap">
        <div className="wb-title" style={{ color: p.titleColor || '#7ff0e0' }}>
          {p.titleIcons && p.titleIcons.map((n) => <PixelIcon key={n} name={n} size={16} />)}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.title}</span>
        </div>
        <button className="wb-x" aria-label="Close" onClick={p.onClose}>x</button>
        <div className="wb-panel">
          <div className="wb-body">{p.children}</div>
        </div>
      </div>
    </div>
  );
}

// an icon and a number (or a short text) in a dark slot, the way WorldBox lists the numbers of a creature or a kingdom
export function Slot(p: { icon: string; value: ReactNode; color?: string; title?: string }) {
  return (
    <div className="wb-slot" title={p.title}>
      <PixelIcon name={p.icon} size={16} color={p.color} />
      <span>{p.value}</span>
    </div>
  );
}

// a bar that fills with a share of a maximum, with a number over it
export function Bar(p: { icon: string; value: number; max: number; color: string; text: string }) {
  const share = p.max > 0 ? Math.max(0, Math.min(1, p.value / p.max)) : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <PixelIcon name={p.icon} size={16} />
      <div className="wb-bar">
        <div style={{ width: Math.round(share * 100) + '%', height: '100%', background: p.color }} />
        <div className="wb-bartext">{p.text}</div>
      </div>
    </div>
  );
}

// a square button with an icon, and a short text beside it if there is one; the name is in the tooltip and for screen readers
export function IconButton(p: { icon: string; label: string; onClick: () => void; text?: string; color?: string; danger?: boolean }) {
  return (
    <button className={'wb-btn' + (p.danger ? ' danger' : '')} aria-label={p.label} title={p.label} onClick={p.onClick}>
      <PixelIcon name={p.icon} size={18} color={p.color} />
      {p.text && <span>{p.text}</span>}
    </button>
  );
}
