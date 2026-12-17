import { useMemo } from 'react';
import { T } from '../shared/constants';
import { CATS, CAT_LABEL, BRUSH_DOT, BRUSH_NAME } from './tools';
import type { Cat, Tool } from './tools';
import { handIcon, terrainIcon, unitIcon } from './icons';
import { rainIcon, meteorIcon } from './weatherIcons';
import { magnetIcon } from './influenceIcons';
import { PixelIcon } from './pixelIcons';

// The bottom dock, in the manner of WorldBox and without words. A row of icon tabs along the bottom (the picked one is lifted and lit),
// a row of icon tools above it that scrolls sideways, and at the right end of the tabs the two pages: the realms and the wars.
// A tool's name is in its aria-label and its title, so a screen reader and a long press still tell it.
const CSS = `
.wb-dock{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-direction:column;pointer-events:none}
.wb-tools{pointer-events:auto;display:flex;gap:6px;overflow-x:auto;padding:6px 8px;background:rgba(42,31,45,.92);border-top:3px solid #1a1320;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.wb-tools::-webkit-scrollbar{display:none}
.wb-tile{position:relative;flex:none;width:46px;height:46px;padding:0;display:flex;align-items:center;justify-content:center;background:#5a4a5e;border:3px solid #2a1f2d;box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.25);cursor:pointer;color:#fff}
.wb-tile img{width:30px;height:30px;image-rendering:pixelated;display:block}
.wb-tile.on{background:#8a6a3a;border-color:#ffd23a}
.wb-bar{pointer-events:auto;display:flex;justify-content:space-around;align-items:flex-end;gap:4px;padding:10px 8px calc(6px + env(safe-area-inset-bottom,0px));background:#3a3040;border-top:3px solid #2a1f2d;box-shadow:inset 0 3px 0 rgba(255,255,255,.12)}
.wb-tab{position:relative;flex:1;max-width:56px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:#5a4a5e;border:3px solid #2a1f2d;box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.25);cursor:pointer;transition:transform .08s;color:#fff}
.wb-tab img{width:30px;height:30px;image-rendering:pixelated;display:block}
.wb-tab.on{transform:translateY(-8px);background:#e8832f;border-color:#ffd23a}
.wb-sep{flex:none;width:3px;align-self:stretch;background:#2a1f2d}
.wb-dot{position:absolute;top:2px;right:2px;width:8px;height:8px;background:#d23a3a;border:2px solid #2a1f2d}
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
    <div className="wb-dock">
      <style>{CSS}</style>
      <div className="wb-tools">
        {sized && (
          <button className="wb-tile" aria-label={'Brush size: ' + sizeName} title={'Brush size: ' + sizeName} onClick={p.onSize}>
            <i style={{ display: 'block', width: BRUSH_DOT[p.size], height: BRUSH_DOT[p.size], background: '#fff', border: '2px solid #2a1f2d', borderRadius: '50%', boxSizing: 'border-box', maxWidth: 30, maxHeight: 30 }} />
          </button>
        )}
        {list.map((t) => (
          <button key={t.id} className={'wb-tile' + (p.toolId === t.id ? ' on' : '')} aria-label={t.label} title={t.label} onClick={() => p.onPick(p.cat, t.id)}>
            <img src={t.icon} alt="" />
          </button>
        ))}
      </div>
      <div className="wb-bar">
        {CATS.map((c) => (
          <button key={c} className={'wb-tab' + (p.cat === c ? ' on' : '')} aria-label={CAT_LABEL[c]} title={CAT_LABEL[c]} onClick={() => p.onPick(c, p.tools[c][0].id)}>
            <img src={tabIcon[c]} alt="" />
          </button>
        ))}
        <span className="wb-sep" />
        <button className="wb-tab" aria-label="Realms" title="Realms" onClick={p.onRealms}>
          <PixelIcon name="crown" size={26} />
        </button>
        <button className="wb-tab" aria-label="Wars" title="Wars" onClick={p.onWars}>
          <PixelIcon name="swords" size={24} />
          {p.warring && <span className="wb-dot" />}
        </button>
      </div>
    </div>
  );
}
