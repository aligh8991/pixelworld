import { useState } from 'react';
import type { EditOp, InspectInfo, Stats } from '../shared/protocol';
import { PixelIcon } from './pixelIcons';
import { WbWindow, Slot } from './wbWindow';
import type { WbTab } from './wbWindow';
import { KingdomPanel, colorOfKingdom } from './KingdomPanel';

// The window of a village building (or a ship), as WorldBox does its village window: the title is the village with its people beside the name,
// the tabs on the left edge are the building and the kingdom, and the kingdom banner is beside the name.
// The kingdom tab has the kingdom's numbers, the ruler, and the powers over the realm and its diplomacy.
interface Props {
  info: InspectInfo;
  stats: Stats | null;
  onClose: () => void;
  onEdit: (op: EditOp) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

export function BuildingWindow({ info, stats, onClose, onEdit, onRename, onJump }: Props) {
  const [tab, setTab] = useState('building');
  const k = stats && info.kingdom >= 0 ? stats.list.filter((x) => x.id === info.kingdom)[0] || null : null;
  const tabs: WbTab[] = [{ id: 'building', icon: 'house', label: 'Building' }];
  if (k) tabs.push({ id: 'kingdom', icon: 'banner', label: 'Kingdom' });
  const shown = tabs.some((t) => t.id === tab) ? tab : 'building';
  const col = k ? colorOfKingdom(k.color) : '#8a8a8a';
  return (
    <WbWindow title={k ? k.name + ' ' + k.pop : info.title} titleIcons={k ? [] : []} tabs={tabs} tab={shown} onTab={setTab} onClose={onClose}>
      {shown === 'building' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 64, height: 64, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(#5d8a4a, #3f6a38)', border: '3px solid #26281f' }}>
              <PixelIcon name="house" size={45} />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="wb-slot" style={{ justifyContent: 'center' }}>
                <span>{info.title}</span>
              </div>
              {k && (
                <button className="wb-btn" style={{ justifyContent: 'flex-start', minWidth: 0 }} aria-label="Go to the realm" onClick={() => onJump(k.x, k.y)}>
                  <PixelIcon name="banner" size={16} color={col} />
                  <span style={{ color: '#7ff0e0', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.name}</span>
                </button>
              )}
            </div>
          </div>
          {k && (
            <div className="wb-grid">
              <Slot icon="person" value={k.pop + '/' + k.housing} color={col} title="People and housing" />
              <Slot icon="heart" value={k.popularity} title="Popularity" />
              <Slot icon="keep" value={k.stageDone} title="Castle stage" />
            </div>
          )}
          {!k && info.lines.length > 0 && (
            <div className="wb-lines">
              {info.lines.map((l, i) => <div key={i}>{l}</div>)}
            </div>
          )}
        </>
      )}
      {shown === 'kingdom' && k && <KingdomPanel kingdom={k.id} stats={stats} lines={info.lines} diplomacy={info.unit < 0} onEdit={onEdit} onRename={onRename} onJump={onJump} />}
    </WbWindow>
  );
}
