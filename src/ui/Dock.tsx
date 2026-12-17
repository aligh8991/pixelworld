import { useMemo } from 'react';
import { T } from '../shared/constants';
import { CATS, CAT_LABEL, BRUSH_DOT, BRUSH_NAME } from './tools';
import type { Cat, Tool } from './tools';
import { handIcon, terrainIcon, unitIcon } from './icons';
import { rainIcon, meteorIcon } from './weatherIcons';
import { magnetIcon } from './influenceIcons';
import { PixelIcon } from './pixelIcons';
import { themeVars } from './theme';

// The bottom dock, in the manner of WorldBox and without words, in the colours of the theme. A row of icon tabs along the bottom (the picked one is lifted and lit),
// a row of icon tools above it that scrolls sideways, and at the right end of the tabs the two pages: the realms and the wars.
// A tool's name is in its aria-label and its title, so a screen reader and a long press still tell it.
// Sizes are on the 8-pixel grid: 48-pixel buttons with 8 pixels around them, so the tool row is 68 pixels high and the tab row 64 (plus the safe area of the phone).
// The classes start with dk-, so they never meet the classes of the windows.
const CSS = `
.dk-dock{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-direction:column;pointer-events:none;font-family:'Courier New',monospace}
.dk-tools{pointer-events:auto;display:flex;gap:8px;overflow-x:auto;padding:8px;background:var(--wb-wood);border-top:4px solid var(--wb-wood-dark);scrollbar-width:none;-webkit-overflow-scrolling:touch}
.dk-tools::-webkit-scrollbar{display:none}
.dk-tile{position:relative;flex:none;width:48px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:2px solid var(--wb-wood-dark);box-shadow:inset 0 -4px 0 rgba(0,0,0,.25);cursor:pointer;color:#fff}
.dk-tile:active{transform:translateY(2px)}
.dk-tile img{width:32px;height:32px;image-rendering:pixelated;display:block}
.dk-tile.on{background:var(--wb-accent);border-color:var(--wb-gold)}
.dk-bar{pointer-events:auto;display:flex;justify-content:space-around;align-items:flex-end;gap:8px;padding:12px 8px calc(8px + env(safe-area-inset-bottom,0px));background:var(--wb-wood-dark);border-top:4px solid var(--wb-wood-dark);box-shadow:inset 0 4px 0 rgba(255,255,255,.08)}
.dk-tab{position:relative;flex:1;max-width:56px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:2px solid var(--wb-wood-dark);box-shadow:inset 0 -4px 0 rgba(0,0,0,.25);cursor:pointer;color:#fff}
.dk-tab img{width:32px;height:32px;image-rendering:pixelated;display:block}
.dk-tab.on{transform:translateY(-8px);background:var(--wb-accent);border-color:var(--wb-gold)}
.dk-sep{flex:none;width:4px;align-self:stretch;background:var(--wb-wood)}
.dk-dot{position:absolute;top:2px;right:2px;width:8px;height:8px;background:var(--wb-danger);border:2px solid var(--wb-wood-dark)}
`;

interface DockProps {
  tools: Record<Cat, Tool[]>;
  cat: Cat;
  toolId: string;
  size: number;
  warring: boolean;
  onPick: (cat: Cat, id: string) => void;
  onSize: () => void;
  onRealms: () => void;
  onWars: () => void;
}

export function Dock(p: DockProps) {
  // one picture for each tab, made once
  const tabIcon = useMemo<Record<Cat, string>>(() => ({
    god: handIcon(),
    terrain: terrainIcon(T.GRASS),
    life: unitIcon(0),
    weather: rainIcon(),
    disasters: meteorIcon(),
    influence: magnetIcon(),
  }), []);
  const list = p.tools[p.cat];
  // the brush size button belongs to every brush tab and to the magnet (its reach)
  const sized = (p.cat !== 'god' && p.cat !== 'influence') || (p.cat === 'influence' && p.toolId === 'magnet');
  const sizeName = BRUSH_NAME[p.size];
  return (
    <div className="dk-dock" style={themeVars()}>
      <style>{CSS}</style>
      <div className="dk-tools">
        {sized && (
          <button className="dk-tile" aria-label={'Brush size: ' + sizeName} title={'Brush size: ' + sizeName} onClick={p.onSize}>
            <i style={{ display: 'block', width: BRUSH_DOT[p.size], height: BRUSH_DOT[p.size], background: '#fff', border: '2px solid #3a2414', borderRadius: '50%', boxSizing: 'border-box', maxWidth: 32, maxHeight: 32 }} />
          </button>
        )}
        {list.map((t) => (
          <button key={t.id} className={'dk-tile' + (p.toolId === t.id ? ' on' : '')} aria-label={t.label} title={t.label} onClick={() => p.onPick(p.cat, t.id)}>
            <img src={t.icon} alt="" />
          </button>
        ))}
      </div>
      <div className="dk-bar">
        {CATS.map((c) => (
          <button key={c} className={'dk-tab' + (p.cat === c ? ' on' : '')} aria-label={CAT_LABEL[c]} title={CAT_LABEL[c]} onClick={() => p.onPick(c, p.tools[c][0].id)}>
            <img src={tabIcon[c]} alt="" />
          </button>
        ))}
        <span className="dk-sep" />
        <button className="dk-tab" aria-label="Realms" title="Realms" onClick={p.onRealms}>
          <PixelIcon name="crown" size={27} />
        </button>
        <button className="dk-tab" aria-label="Wars" title="Wars" onClick={p.onWars}>
          <PixelIcon name="swords" size={27} />
          {p.warring && <span className="dk-dot" />}
        </button>
      </div>
    </div>
  );
}
