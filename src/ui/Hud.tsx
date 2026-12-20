import type { TimeMode } from '../save/settings';
import { themeVars } from './theme';
import { useChanged } from './motion';
import { PixelIcon } from './pixelIcons';

// The bar along the top of the screen, in the colours of the theme: the menu button, a plate with the year, the time of day and what is going on in the world,
// and the buttons of pause, game speed and time of day. Everything is on the 8-pixel grid: a 48-pixel button, 8 pixels of space, a 64-pixel bar.
// The icons are on the 16 by 16 grid and drawn at twice that size (32 pixels), so every pixel of them stays square and sharp. The text is in the pixel font at the sizes of type.ts.
// The buttons are raised and dip when pressed, the plate is sunken (the bevel of theme.ts), and the year flashes for a third of a second when a new one begins (see motion.ts).
const CSS = `
.hd-bar{position:absolute;left:0;right:0;top:0;z-index:4;display:flex;align-items:center;gap:8px;padding:8px 8px 8px;padding-top:calc(8px + env(safe-area-inset-top,0px));background:var(--wb-wood);border-bottom:4px solid var(--wb-wood-dark);box-shadow:0 4px 0 rgba(0,0,0,.25);font-family:var(--font-body,'Courier New',monospace);-webkit-font-smoothing:none;text-rendering:optimizeSpeed}
.hd-btn{flex:none;width:48px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,inset 0 -4px 0 rgba(0,0,0,.25));color:var(--wb-title);font-weight:bold;font-size:var(--fs-m,16px);font-family:inherit;cursor:pointer}
.hd-btn:active{transform:translateY(2px);box-shadow:var(--bv-pressed,none)}
.hd-btn.on{background:var(--wb-accent);color:#fff;box-shadow:var(--bv-pressed,none)}
.hd-plate{flex:1;min-width:0;height:48px;padding:0 12px;display:flex;flex-direction:column;justify-content:center;background:var(--wb-paper);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-sunk,none);color:var(--wb-ink)}
.hd-year{display:flex;align-items:baseline;gap:8px;font-weight:bold;font-size:var(--fs-m,16px);line-height:20px;white-space:nowrap}
.hd-flash{animation:hdflash .3s steps(1,end)}
@keyframes hdflash{from{color:var(--wb-accent)}to{color:var(--wb-ink)}}
.hd-period{font-size:var(--fs-s,12px);color:var(--wb-accent)}
.hd-sub{font-size:var(--fs-s,12px);line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

export interface HudProps {
  year: number;
  period: string;
  sub: string;
  paused: boolean;
  speed: number;
  timeMode: TimeMode;
  onMenu: () => void;
  onPause: () => void;
  onSpeed: () => void;
  onTime: () => void;
}

export function Hud(p: HudProps) {
  const time = p.timeMode === 'day' ? 'sun' : p.timeMode === 'night' ? 'moon' : 'auto';
  const yearChanged = useChanged(p.year);
  return (
    <div className="hd-bar" style={themeVars()}>
      <style>{CSS}</style>
      <button className="hd-btn" aria-label="Menu" title="Menu" onClick={p.onMenu}>
        <PixelIcon name="menu" size={32} />
      </button>
      <div className="hd-plate">
        <div className="hd-year">
          <span key={yearChanged} className={yearChanged > 0 ? 'hd-flash' : ''}>Year {p.year}</span>
          {p.period && <span className="hd-period">{p.period}</span>}
        </div>
        <div className="hd-sub">{p.sub}</div>
      </div>
      <button className={'hd-btn' + (p.paused ? ' on' : '')} aria-label={p.paused ? 'Resume' : 'Pause'} title={p.paused ? 'Resume' : 'Pause'} onClick={p.onPause}>
        <PixelIcon name={p.paused ? 'play' : 'pause'} size={32} />
      </button>
      <button className="hd-btn" aria-label="Game speed" title="Game speed" onClick={p.onSpeed}>
        {p.speed}x
      </button>
      <button className="hd-btn" aria-label="Time of day" title="Time of day" onClick={p.onTime}>
        <PixelIcon name={time} size={32} />
      </button>
    </div>
  );
}
