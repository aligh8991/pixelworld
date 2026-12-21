import { useMemo } from 'react';
import type { InspectInfo, UnitView } from '../shared/protocol';
import { TRAITS } from '../shared/traits';
import { PixelIcon } from './pixelIcons';
import { WB_CSS, Bar, IconButton } from './wbWindow';
import { themeVars } from './theme';
import { portraitUrl, hungerColor } from './UnitWindow';

// The bar at the bottom of the screen that a tap on a creature opens first: the portrait, the name and what it is doing, its health, hunger and mood, and a few of its traits.
// Open opens the full window (see UnitWindow.tsx), Follow keeps the camera on the creature. The bar is refreshed every half second by the screen (see Game.tsx).
// The type sizes come from type.ts (--fs-s, --fs-m) and the edges from the bevel of theme.ts, the same as in the windows: the portrait is sunken like a picture in a frame, the trait tiles you can tap are raised.
// The health number flashes gold when it changes, so a fight can be followed by eye. Its colors are those of the palette of docs/art-bible.md.
const UB_CSS = `
.ub-wrap{position:absolute;left:0;right:0;bottom:calc(var(--dk-h,calc(140px + env(safe-area-inset-bottom,0px))) + 8px);z-index:5;display:flex;justify-content:center;padding:0 16px;pointer-events:none;font-family:'Courier New',monospace}
.ub-card{padding:8px;gap:8px;max-height:none}
.ub-top{display:flex;align-items:center;gap:8px}
.ub-pic{flex:none;box-sizing:content-box;width:36px;height:40px;padding:4px;border:4px solid var(--wb-wood-dark);box-shadow:var(--bv-sunk,none);background:linear-gradient(#4f8a2f,#2f5a2a)}
.ub-pic img{display:block;width:36px;height:40px;image-rendering:pixelated}
.ub-name{flex:1;min-width:0;display:flex;flex-direction:column;font-weight:bold}
.ub-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--fs-m,16px);color:var(--wb-ink)}
.ub-name small{font-size:var(--fs-s,12px);color:var(--wb-num)}
.ub-bars{display:flex;flex-direction:column;gap:4px}
.ub-traits{display:flex;gap:4px;align-items:center;min-height:44px;padding:0;border:0;background:none;cursor:pointer;color:var(--wb-num);font-weight:bold;font-size:var(--fs-s,12px)}
.ub-t{width:36px;height:36px;display:flex;align-items:center;justify-content:center;background:var(--wb-paper-dark);border:3px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none)}
.ub-more{padding:0 8px}
`;

interface Props {
  info: InspectInfo;
  view: UnitView;
  following: boolean;
  onOpen: () => void;
  onFollow: () => void;
  onClose: () => void;
}

function rim(tone: number): string {
  return tone > 0 ? '#4f8a2f' : tone < 0 ? '#c2392b' : '#6b6b78';
}

function moodColor(m: number): string {
  return m >= 60 ? '#4f8a2f' : m <= 30 ? '#c2392b' : '#c2711c';
}

export function UnitBar({ info, view, following, onOpen, onFollow, onClose }: Props) {
  const url = useMemo(() => portraitUrl(view), [view.kind, view.sex, view.stage, view.role, view.gear, view.look, view.color]);
  const person = view.kind < 4;
  const traits = view.traits || [];
  const shown = traits.slice(0, 5);
  const more = traits.length - shown.length;
  return (
    <div className="ub-wrap" style={themeVars()}>
      <style>{WB_CSS + UB_CSS}</style>
      <div className="wb-card ub-card">
        <div className="ub-top">
          <div className="ub-pic">
            <img src={url} alt="" />
          </div>
          <div className="ub-name">
            <span>{info.title}</span>
            <small>{view.task || ''}</small>
          </div>
          <IconButton icon="scroll" label="Open" onClick={onOpen} />
          <IconButton icon="eye" label={following ? 'Stop following' : 'Follow'} color={following ? '#ffd23a' : undefined} onClick={onFollow} />
          <button className="wb-x" aria-label="Close" onClick={onClose}>x</button>
        </div>
        <div className="ub-bars">
          <Bar icon="heart" value={view.hp} max={view.maxHp} color="#4f8a2f" text={view.hp + '/' + view.maxHp} flash />
          {person && <Bar icon="bread" value={view.hunger} max={100} color={hungerColor(view.hunger)} text={view.hunger + '%'} />}
          {person && view.mood !== undefined && <Bar icon="trait14" value={view.mood} max={100} color={moodColor(view.mood)} text={view.moodWord || ''} />}
        </div>
        {person && (
          <button className="ub-traits" aria-label="Traits and genes" onClick={onOpen}>
            {shown.length === 0 && <span>No marked traits</span>}
            {shown.map((id) => (
              <span key={id} className="ub-t" style={{ borderColor: rim(TRAITS[id].tone) }}>
                <PixelIcon name={'trait' + id} size={18} />
              </span>
            ))}
            {more > 0 && <span className="ub-more">+{more}</span>}
          </button>
        )}
      </div>
    </div>
  );
}
