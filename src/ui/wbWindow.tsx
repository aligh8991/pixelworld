import type { ReactNode } from 'react';
import { PixelIcon } from './pixelIcons';
import { themeVars } from './theme';
import { useChanged } from './motion';

// Every information window is built from this one frame, so they all look and measure the same.
// A centered pop-up on an 8-pixel grid (spaces of 4, 8, 16 and 24, boxes and buttons of 48 and 64): a 48-pixel title bar with the name and the close button,
// a row of equal tabs under it, and a body with 16 pixels of padding and 16 pixels between its groups. The colours come from theme.ts, the type from type.ts.
// It sits between the top bar (72 pixels) and the dock, with 8 pixels of air on each side. The dock tells the screen its own height as --dk-h (the value after the comma
// is the unfolded dock, used until it has measured itself), so the window uses the room a folded dock gives back.
// The style is shared (WB_CSS), so the bar that shows a creature at the bottom of the screen (UnitBar.tsx) is made of the same boxes, bars and buttons.
// The text is in Pixelify Sans, the numbers on the bars in Silkscreen, at the sizes of type.ts; the selectors that set the font are two classes deep so they win over the older rule of the screen.
// The depth is one system (the bevel of theme.ts): what you can press is raised (title bar, tabs, buttons) and dips when pressed, what only tells you something is sunken (slots, rows, text boxes, the track of a bar).
// The motion is in steps (see motion.ts): a window rises into place in three steps, a bar slides to its new value in four, and a number that is asked to flash turns gold for a third of a second.
export const WB_CSS = `
.wb-win{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:calc(80px + env(safe-area-inset-top,0px)) 16px calc(var(--dk-h,calc(140px + env(safe-area-inset-bottom,0px))) + 8px);pointer-events:none;font-family:'Courier New',monospace}
.wb-card{pointer-events:auto;width:100%;max-width:416px;max-height:100%;display:flex;flex-direction:column;background:var(--wb-paper);border:4px solid var(--wb-wood-dark);box-shadow:inset 2px 2px 0 rgba(255,255,255,.3),inset -2px -2px 0 rgba(0,0,0,.12),0 0 0 4px var(--wb-wood),0 4px 0 4px rgba(0,0,0,.35);color:var(--wb-ink);animation:wbopen .12s steps(3,end)}
@keyframes wbopen{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:translateY(0)}}
.wb-card,.wb-card *{font-family:var(--font-body,'Courier New',monospace);font-kerning:none;font-synthesis:none}
.wb-card .wb-bartext,.wb-card .ub-name small{font-family:var(--font-label,'Courier New',monospace)}
.wb-head{flex:none;height:48px;display:flex;align-items:center;gap:8px;padding:0 4px 0 16px;background:var(--wb-wood);border-bottom:4px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,none);color:var(--wb-title);font-weight:bold;font-size:var(--fs-l,20px)}
.wb-head span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-x{flex:none;width:44px;height:40px;padding:0;background:var(--wb-accent);border:4px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,none);color:#fff;font-weight:bold;font-size:var(--fs-l,20px);line-height:1;cursor:pointer}
.wb-x:active{box-shadow:var(--bv-pressed,none)}
.wb-tabs{flex:none;display:flex;gap:4px;padding:4px 4px 0;background:var(--wb-wood-dark)}
.wb-tab{flex:1;min-width:44px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:0;border-top:4px solid var(--wb-wood-light);box-shadow:var(--bv-raised,none);cursor:pointer}
.wb-tab.on{background:var(--wb-paper);border-top-color:var(--wb-accent);box-shadow:none}
.wb-body{flex:1;min-height:0;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:16px;font-size:var(--fs-m,16px)}
.wb-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.wb-slot{height:64px;min-width:0;padding:0 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none);font-weight:bold;font-size:var(--fs-m,16px);color:var(--wb-num)}
.wb-slot span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-row{display:flex;align-items:center;gap:8px;min-height:48px;padding:8px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none);font-weight:bold;color:var(--wb-num)}
.wb-row .name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--wb-ink)}
.wb-chip{display:flex;align-items:center;gap:4px}
.wb-bar{position:relative;flex:1;height:24px;background:var(--wb-paper-line);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-sunk,none)}
.wb-fill{height:100%;box-shadow:inset 0 2px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.25);transition:width .2s steps(4,end)}
.wb-bartext{position:absolute;left:0;right:0;top:0;text-align:center;font-size:var(--fs-s,12px);line-height:20px;font-weight:bold;color:#fff;text-shadow:-1px 0 var(--wb-wood-dark),1px 0 var(--wb-wood-dark),0 -1px var(--wb-wood-dark),0 1px var(--wb-wood-dark)}
.wb-bartext.wb-flash{animation:wbflash .3s steps(1,end)}
@keyframes wbflash{from{color:var(--wb-gold,#ffd23a)}to{color:#fff}}
.wb-btnrow{display:flex;flex-wrap:wrap;gap:8px}
.wb-btn{min-width:48px;height:48px;padding:0 12px;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,inset 0 -4px 0 rgba(0,0,0,.25));color:var(--wb-title);font-weight:bold;font-size:var(--fs-m,16px);cursor:pointer}
.wb-btn:active{transform:translateY(2px);box-shadow:var(--bv-pressed,none)}
.wb-btn.danger{background:var(--wb-danger);color:#fff}
.wb-btn.wide{width:100%;justify-content:flex-start}
.wb-lines{display:flex;flex-direction:column;gap:8px;line-height:1.3}
.wb-text{padding:8px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none);line-height:1.3}
`;

export interface WbTab {
  id: string;
  icon: string;
  label: string;
}

export interface WbWindowProps {
  title: string;
  // small icons before the name (a crown for a king)
  titleIcons?: string[];
  tabs: WbTab[];
  tab: string;
  onTab: (id: string) => void;
  onClose: () => void;
  children: ReactNode;
}

export function WbWindow(p: WbWindowProps) {
  return (
    <div className="wb-win" style={themeVars()}>
      <style>{WB_CSS}</style>
      <div className="wb-card">
        <div className="wb-head">
          {p.titleIcons && p.titleIcons.map((n) => <PixelIcon key={n} name={n} size={18} />)}
          <span>{p.title}</span>
          <button className="wb-x" aria-label="Close" onClick={p.onClose}>x</button>
        </div>
        <div className="wb-tabs">
          {p.tabs.map((t) => (
            <button key={t.id} className={'wb-tab' + (p.tab === t.id ? ' on' : '')} aria-label={t.label} title={t.label} onClick={() => p.onTab(t.id)}>
              <PixelIcon name={t.icon} size={27} />
            </button>
          ))}
        </div>
        <div className="wb-body">{p.children}</div>
      </div>
    </div>
  );
}

// a box with an icon on top and a number (or a short text) under it: the way every number of a creature or a kingdom is shown
export function Slot(p: { icon: string; value: ReactNode; color?: string; title?: string }) {
  return (
    <div className="wb-slot" title={p.title}>
      <PixelIcon name={p.icon} size={18} color={p.color} />
      <span>{p.value}</span>
    </div>
  );
}

// a small icon and a number side by side, for inside a row
export function Chip(p: { icon: string; value: ReactNode; color?: string; title?: string }) {
  return (
    <span className="wb-chip" title={p.title}>
      <PixelIcon name={p.icon} size={18} color={p.color} />
      <span>{p.value}</span>
    </span>
  );
}

// a bar that fills with a share of a maximum, with a number over it; with flash set, the number turns gold for a moment whenever it changes (used for health, which matters at once)
export function Bar(p: { icon: string; value: number; max: number; color: string; text: string; flash?: boolean }) {
  const share = p.max > 0 ? Math.max(0, Math.min(1, p.value / p.max)) : 0;
  const changed = useChanged(p.text);
  const flashing = !!p.flash && changed > 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <PixelIcon name={p.icon} size={18} />
      <div className="wb-bar">
        <div className="wb-fill" style={{ width: Math.round(share * 100) + '%', background: p.color }} />
        <div key={flashing ? changed : 0} className={'wb-bartext' + (flashing ? ' wb-flash' : '')}>{p.text}</div>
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
