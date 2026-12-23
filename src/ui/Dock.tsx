import { useEffect, useMemo, useRef, useState } from 'react';
import { T } from '../shared/constants';
import { CATS, CAT_LABEL, BRUSH_DOT, BRUSH_NAME } from './tools';
import type { Cat, Tool } from './tools';
import { terrainIcon, unitIcon } from './icons';
import { artUrl } from './artUrl';
import { PixelIcon } from './pixelIcons';
import { themeVars } from './theme';

// The bottom dock, in the manner of WorldBox and without words, in the colours of the theme. A row of icon tabs along the bottom (the picked one is lifted and lit),
// a row of icon tools above it that scrolls sideways, and at the right end of the tabs the pages and layers: the kingdoms, the wars, the laws and the map layer.
// The laws are a window of their own, opened from here as the kingdoms and the wars are. The map layer button steps through the layers of the map (see overlay.ts); it is lit while a layer is on,
// and its name is the layer that the next tap brings. When there are more buttons than the width of the phone holds, the row of tabs scrolls sideways.
// Tapping the open tab again folds the tool row away (and tapping any tab opens it again); tapping the picked tool again deselects it, and then a tap on the map just inspects.
// A tool's name is in its aria-label and its title, so a screen reader and a long press still tell it.
// Sizes are on the 8-pixel grid: 48-pixel buttons with 8 pixels around them, so the tool row is 68 pixels high and the tab row 72 (plus the safe area of the phone).
// The dock measures its own height and passes it to the screen as --dk-h, so the windows and the frame rate counter always keep clear of it, folded or not.
// The classes start with dk-, so they never meet the classes of the windows. The buttons are raised and the picked one is pressed in (the bevel of theme.ts).
const CSS = `
.dk-dock{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-direction:column;pointer-events:none;font-family:var(--font-body,'Courier New',monospace)}
.dk-tools{pointer-events:auto;display:flex;gap:8px;overflow-x:auto;padding:8px;background:var(--wb-wood);border-top:4px solid var(--wb-wood-dark);scrollbar-width:none;-webkit-overflow-scrolling:touch}
.dk-tools::-webkit-scrollbar{display:none}
.dk-tile{position:relative;flex:none;width:48px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,inset 0 -4px 0 rgba(0,0,0,.25));cursor:pointer;color:#fff}
.dk-tile:active{transform:translateY(2px);box-shadow:var(--bv-pressed,none)}
.dk-tile img{width:32px;height:32px;image-rendering:pixelated;display:block}
.dk-tile.on{background:var(--wb-accent);border-color:var(--wb-gold);box-shadow:var(--bv-pressed,none)}
.dk-bar{pointer-events:auto;display:flex;justify-content:space-around;align-items:flex-end;gap:8px;padding:12px 8px calc(8px + env(safe-area-inset-bottom,0px));overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;background:var(--wb-wood-dark);border-top:4px solid var(--wb-wood-dark);box-shadow:inset 0 4px 0 rgba(255,255,255,.08)}
.dk-bar::-webkit-scrollbar{display:none}
.dk-tab{position:relative;flex:1 0 40px;max-width:56px;height:48px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--wb-wood-light);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,inset 0 -4px 0 rgba(0,0,0,.25));cursor:pointer;color:#fff}
.dk-tab:active{box-shadow:var(--bv-pressed,none)}
.dk-tab img{width:32px;height:32px;image-rendering:pixelated;display:block}
.dk-tab.on{transform:translateY(-8px);background:var(--wb-accent);border-color:var(--wb-gold)}
.dk-tab.shut.on{background:var(--wb-wood);border-color:var(--wb-gold)}
.dk-tab.lit{background:var(--wb-accent);border-color:var(--wb-gold);box-shadow:var(--bv-pressed,none)}
.dk-sep{flex:none;width:4px;align-self:stretch;background:var(--wb-wood)}
.dk-dot{position:absolute;top:2px;right:2px;width:8px;height:8px;background:var(--wb-danger);border:2px solid var(--wb-wood-dark)}
.dk-glyph{display:grid;grid-template-columns:12px 12px;gap:2px}
.dk-glyph i{display:block;width:12px;height:12px;background:#fff;opacity:.9}
.dk-glyph i:nth-child(2),.dk-glyph i:nth-child(3){opacity:.45}
`;

interface DockProps {
  tools: Record<Cat, Tool[]>;
  cat: Cat;
  toolId: string;
  size: number;
  warring: boolean;
  // the name of the layer that the next tap on the layer button brings, and whether a layer is on now
  layer: string;
  layerOn: boolean;
  onPick: (cat: Cat, id: string) => void;
  onSize: () => void;
  onRealms: () => void;
  onWars: () => void;
  onLaws: () => void;
  onLayer: () => void;
}

export function Dock(p: DockProps) {
  // whether the row of tools is unfolded
  const [open, setOpen] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  // the height of the dock, handed to the screen it sits in as --dk-h and kept up to date as the row folds and unfolds
  useEffect(() => {
    const el = root.current;
    const screen = el ? el.parentElement : null;
    if (!el || !screen) return;
    const tell = () => screen.style.setProperty('--dk-h', el.offsetHeight + 'px');
    tell();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    return () => {
      watch.disconnect();
      screen.style.removeProperty('--dk-h');
    };
  }, []);
  // one picture for each tab, made once
  const tabIcon = useMemo<Record<Cat, string>>(() => ({
    god: artUrl('tool_hand'),
    terrain: terrainIcon(T.GRASS),
    life: unitIcon(0),
    weather: artUrl('tool_rain'),
    disasters: artUrl('tool_meteor'),
    influence: artUrl('tool_magnet'),
  }), []);
  const list = p.tools[p.cat];
  // the brush size button belongs to every brush tab and to the magnet (its reach), and only while a tool is picked
  const sized = p.toolId !== '' && ((p.cat !== 'god' && p.cat !== 'influence') || (p.cat === 'influence' && p.toolId === 'magnet'));
  const sizeName = BRUSH_NAME[p.size];
  // the open tab folds the tools away; another tab opens its tools and picks the first of them
  const tapTab = (c: Cat) => {
    if (c === p.cat) {
      setOpen(!open);
      return;
    }
    setOpen(true);
    p.onPick(c, p.tools[c][0].id);
  };
  // the picked tool, tapped again, is deselected (the empty name is nothing picked)
  const tapTool = (id: string) => p.onPick(p.cat, p.toolId === id ? '' : id);
  return (
    <div ref={root} className="dk-dock" style={themeVars()}>
      <style>{CSS}</style>
      {open && (
        <div className="dk-tools">
          {sized && (
            <button className="dk-tile" aria-label={'Brush size: ' + sizeName} title={'Brush size: ' + sizeName} onClick={p.onSize}>
              <i style={{ display: 'block', width: BRUSH_DOT[p.size], height: BRUSH_DOT[p.size], background: '#fff', border: '2px solid #3a2414', borderRadius: '50%', boxSizing: 'border-box', maxWidth: 32, maxHeight: 32 }} />
            </button>
          )}
          {list.map((t) => (
            <button key={t.id} className={'dk-tile' + (p.toolId === t.id ? ' on' : '')} aria-label={t.label} title={t.label} aria-pressed={p.toolId === t.id} onClick={() => tapTool(t.id)}>
              <img src={t.icon} alt="" />
            </button>
          ))}
        </div>
      )}
      <div className="dk-bar">
        {CATS.map((c) => (
          <button key={c} className={'dk-tab' + (p.cat === c ? ' on' : '') + (p.cat === c && !open ? ' shut' : '')} aria-label={CAT_LABEL[c]} title={CAT_LABEL[c]} aria-expanded={p.cat === c ? open : undefined} onClick={() => tapTab(c)}>
            <img src={tabIcon[c]} alt="" />
          </button>
        ))}
        <span className="dk-sep" />
        <button className="dk-tab" aria-label="Kingdoms" title="Kingdoms" onClick={p.onRealms}>
          <PixelIcon name="crown" size={27} />
        </button>
        <button className="dk-tab" aria-label="Wars" title="Wars" onClick={p.onWars}>
          <PixelIcon name="swords" size={27} />
          {p.warring && <span className="dk-dot" />}
        </button>
        <button className="dk-tab" aria-label="Laws" title="Laws" onClick={p.onLaws}>
          <PixelIcon name="scales" size={27} />
        </button>
        <button className={'dk-tab' + (p.layerOn ? ' lit' : '')} aria-label={p.layer} title={p.layer} aria-pressed={p.layerOn} onClick={p.onLayer}>
          <span className="dk-glyph" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>
    </div>
  );
}
