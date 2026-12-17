import { useState } from 'react';
import type { EditOp, InspectInfo, Stats } from '../shared/protocol';
import { BUILDING_LABELS } from '../shared/buildings';
import { PixelIcon } from './pixelIcons';
import { WbWindow } from './wbWindow';
import type { WbTab } from './wbWindow';
import { KingdomPanel, kingdomTabs, colorOfKingdom } from './KingdomPanel';
import type { KingdomSection } from './KingdomPanel';
import { BUILDING_ROLES } from './buildingRoles';

// The window of a building (or a ship). The title is the village with its people beside the name. The first tab is the building itself (what it is for and who owns it);
// the others are the village's kingdom: overview, ruler, diplomacy and powers.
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
  if (k) for (const t of kingdomTabs(true)) tabs.push(t);
  const shown = tabs.some((t) => t.id === tab) ? tab : 'building';
  const col = k ? colorOfKingdom(k.color) : '#8a8a8a';
  const role = info.building !== undefined ? BUILDING_ROLES[info.building] || '' : '';
  const name = info.building !== undefined ? BUILDING_LABELS[info.building] || info.title : info.title;
  return (
    <WbWindow title={k ? k.name + ' ' + k.pop : info.title} tabs={tabs} tab={shown} onTab={setTab} onClose={onClose}>
      {shown === 'building' && (
        <>
          <div className="wb-row" style={{ fontSize: 16 }}>
            <PixelIcon name="house" size={27} />
            <span className="name">{name}</span>
          </div>
          {role && <div className="wb-text">{role}</div>}
          {!role && info.lines.length > 0 && (
            <div className="wb-lines">
              {info.lines.map((l, i) => <div key={i} className="wb-text">{l}</div>)}
            </div>
          )}
          {k && (
            <button className="wb-btn wide" aria-label="Go to the realm" onClick={() => onJump(k.x, k.y)}>
              <PixelIcon name="banner" size={18} color={col} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.name}</span>
            </button>
          )}
        </>
      )}
      {shown.startsWith('k-') && k && (
        <KingdomPanel kingdom={k.id} stats={stats} lines={info.lines} section={shown.slice(2) as KingdomSection} diplomacy={info.unit < 0} onEdit={onEdit} onRename={onRename} onJump={onJump} />
      )}
    </WbWindow>
  );
}
