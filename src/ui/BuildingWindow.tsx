import { useEffect, useState } from 'react';
import type { InspectInfo, Stats } from '../shared/protocol';
import { BUILDING_LABELS } from '../shared/buildings';
import { PixelIcon } from './pixelIcons';
import { WbWindow } from './wbWindow';
import type { WbTab } from './wbWindow';
import { colorOfKingdom } from './KingdomPanel';
import { BUILDING_ROLES } from './buildingRoles';
import { KD_CSS, Header, Realm, RulerTab, Diplomacy, Powers, VillageView, groupKingdoms } from './KingdomsWindow';
import type { KingdomHooks } from './KingdomsWindow';

// The window of a building (or a ship), in the manner of WorldBox and from the same parts as the kingdom window (KingdomsWindow.tsx).
// The first tab is the building itself: a header with its icon, its name and the village it stands in, what it is for, and a button to the realm.
// The others are the village it belongs to and that village's kingdom: Village (bars of housing, popularity and loyalty, and its numbers), Realm, Ruler (the ruler as a card), Diplomacy and Powers.
// The orders act on the village that was tapped, as they always did, and after one the window is refreshed by the screen (see Game.tsx). A ship or a building of nobody has the first tab only.
interface Props {
  info: InspectInfo;
  stats: Stats | null;
  hooks: KingdomHooks;
  onClose: () => void;
  onJump: (x: number, y: number) => void;
}

export function BuildingWindow({ info, stats, hooks, onClose, onJump }: Props) {
  const [tab, setTab] = useState('building');
  const k = stats && info.kingdom >= 0 ? stats.list.filter((x) => x.id === info.kingdom)[0] || null : null;
  const group = k ? groupKingdoms(stats ? stats.list : []).filter((g) => g.villages.some((v) => v.id === k.id))[0] || null : null;
  const onPeek = hooks.onPeek;
  // the ruler of the kingdom is asked about once a second while the window is open on a kingdom
  useEffect(() => {
    if (!k || !group || group.rulerUnit === undefined) return;
    const ask = () => onPeek('ruler', k.x, k.y, group.rulerUnit as number);
    ask();
    const id = setInterval(ask, 1000);
    return () => clearInterval(id);
  }, [k ? k.id : -1, group ? group.rulerUnit : undefined, onPeek]);
  const tabs: WbTab[] = [{ id: 'building', icon: 'house', label: 'Building' }];
  if (k && group) {
    tabs.push({ id: 'village', icon: 'keep', label: 'Village' });
    tabs.push({ id: 'realm', icon: 'banner', label: 'Realm' });
    tabs.push({ id: 'ruler', icon: 'crown', label: 'Ruler' });
    tabs.push({ id: 'diplomacy', icon: 'swords', label: 'Diplomacy' });
    tabs.push({ id: 'powers', icon: 'bolt', label: 'Powers' });
  }
  const shown = tabs.some((t) => t.id === tab) ? tab : 'building';
  const col = k ? colorOfKingdom(k.color) : '#6b6b78';
  const role = info.building !== undefined ? BUILDING_ROLES[info.building] || '' : '';
  const name = info.building !== undefined ? BUILDING_LABELS[info.building] || info.title : info.title;
  // the realm facts of this tap are the answer for the Ruler tab, and the orders go to the village that was tapped
  const here: KingdomHooks = { ...hooks, peek: { ...hooks.peek, realm: info } };
  return (
    <WbWindow title={k ? k.name + ' ' + k.pop : info.title} titleIcons={[k && k.capital ? 'crown' : 'house']} tabs={tabs} tab={shown} onTab={setTab} onClose={onClose}>
      <style>{KD_CSS}</style>
      {shown === 'building' && (
        <>
          <Header name={name} line={k && group ? 'In ' + k.name + ', of the kingdom of ' + group.name : 'Belongs to no village'} icon="house" />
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
      {shown === 'village' && k && group && <VillageView group={group} village={k} onJump={onJump} />}
      {shown === 'realm' && group && <Realm group={group} onJump={onJump} />}
      {shown === 'ruler' && group && <RulerTab group={group} hooks={here} onJump={onJump} />}
      {shown === 'diplomacy' && group && k && <Diplomacy group={group} hooks={here} target={k.id} />}
      {shown === 'powers' && k && <Powers kingdom={k.id} hooks={here} />}
    </WbWindow>
  );
}
