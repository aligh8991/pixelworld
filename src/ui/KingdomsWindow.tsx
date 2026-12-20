import { useState } from 'react';
import type { KingdomInfo } from '../shared/protocol';
import { WbWindow, Slot, Chip, Bar } from './wbWindow';
import { PixelIcon } from './pixelIcons';
import { colorOfKingdom } from './KingdomPanel';

// The Kingdoms page: a list of the kingdoms, and a window for the kingdom that was tapped, and in it a view of the village that was tapped.
// A kingdom is the group of villages that share a kingdom number (see kingdoms.ts); a village that has no number of its own is a kingdom of one.
// The window is built in the manner of WorldBox, from the frame of wbWindow.tsx: a header with the banner in the colour of the kingdom, its name and its ruler, then tabs.
// A kingdom has the tabs Realm (the header, the bars of villages and popularity, the main numbers), Stores (food, wood, stone and wealth, kingdom-wide and village by village) and Villages.
// A village has the tabs Village (the bars of housing, popularity and loyalty, and its numbers) and Stores.
export interface KingdomGroup {
  id: number;
  name: string;
  color: number;
  alive: boolean;
  villages: KingdomInfo[];
  pop: number;
  army: number;
  wealth: number;
  ruler: string;
  rulerTrait: string;
}

const KD_CSS = `
.kd-head{display:flex;align-items:center;gap:8px;padding:8px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none)}
.kd-flag{flex:none;width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,none)}
.kd-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.kd-title b{font-size:var(--fs-l,20px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--wb-ink)}
.kd-title small{font-size:var(--fs-s,12px);line-height:1.3;color:var(--wb-num)}
.kd-bars{display:flex;flex-direction:column;gap:8px}
`;

// palette colours of the bars (docs/art-bible.md): green, orange and red for how well things are, blue for housing, gold for loyalty
const GOOD = '#4f8a2f';
const MIDDLE = '#c2711c';
const BAD = '#c2392b';
const HOUSING = '#2f6fc0';
const LOYAL = '#d9a62b';

function mood(v: number): string {
  return v >= 60 ? GOOD : v <= 30 ? BAD : MIDDLE;
}

function sum(list: KingdomInfo[], pick: (v: KingdomInfo) => number): number {
  let s = 0;
  for (const v of list) s += pick(v);
  return s;
}

// the kingdoms of the list of villages: the living ones first, the biggest first, and the villages of each with its capital first
export function groupKingdoms(list: KingdomInfo[]): KingdomGroup[] {
  const by = new Map<number, KingdomInfo[]>();
  for (const k of list) {
    const kid = k.kingdom === undefined ? k.id : k.kingdom;
    const members = by.get(kid);
    if (members) members.push(k);
    else by.set(kid, [k]);
  }
  const out: KingdomGroup[] = [];
  by.forEach((members, kid) => {
    const alive = members.filter((v) => v.alive);
    const shown = (alive.length > 0 ? alive : members).slice().sort((a, b) => Number(!!b.capital) - Number(!!a.capital) || b.pop - a.pop);
    const first = members.filter((v) => v.id === kid)[0] || shown[0];
    const ruled = shown.filter((v) => !!v.ruler)[0];
    out.push({
      id: kid,
      name: first.name,
      color: shown[0].color,
      alive: alive.length > 0,
      villages: shown,
      pop: sum(shown, (v) => v.pop),
      army: sum(shown, (v) => v.army || 0),
      wealth: sum(shown, (v) => v.wealth),
      ruler: ruled ? (ruled.ruler as string) : '',
      rulerTrait: ruled && ruled.rulerTrait ? ruled.rulerTrait : '',
    });
  });
  return out.sort((a, b) => Number(b.alive) - Number(a.alive) || b.pop - a.pop);
}

export function KingdomList({ groups, onOpen }: { groups: KingdomGroup[]; onOpen: (kingdom: number) => void }) {
  if (groups.length === 0) return <p className="wb-hint">No kingdoms yet. Spawn a few people of one race close together and they will found one.</p>;
  return (
    <div className="wb-group">
      {groups.map((g) => {
        const col = colorOfKingdom(g.color);
        return (
          <button key={g.id} className={'wb-rowbtn' + (g.alive ? '' : ' dead')} aria-label={g.name} onClick={() => onOpen(g.id)}>
            <div className="wb-rowtop">
              <PixelIcon name="banner" size={18} color={col} />
              <span className="name">{g.name}</span>
              {!g.alive && <PixelIcon name="skull" size={18} />}
            </div>
            <div className="wb-rownums">
              <Chip icon="keep" value={g.villages.filter((v) => v.alive).length} color={col} title="Villages" />
              <Chip icon="person" value={g.pop} color={col} title="People" />
              <Chip icon="shield" value={g.army} color={col} title="Soldiers" />
              <Chip icon="coin" value={g.wealth} title="Wealth" />
            </div>
            {g.ruler && <div className="wb-hint">{g.ruler}</div>}
          </button>
        );
      })}
    </div>
  );
}

// the header of both views: the banner in the colour of the kingdom on a wooden plate, the name, and a line under it
function Header({ name, line, color, dead }: { name: string; line: string; color: string; dead?: boolean }) {
  return (
    <div className="kd-head">
      <div className="kd-flag">
        <PixelIcon name="banner" size={48} color={color} />
      </div>
      <div className="kd-title">
        <b>{name}</b>
        <small>{line}</small>
      </div>
      {dead && <PixelIcon name="skull" size={32} />}
    </div>
  );
}

function rulerLine(group: KingdomGroup): string {
  return group.ruler ? 'Ruler: ' + group.ruler + (group.rulerTrait ? ', ' + group.rulerTrait : '') : 'No ruler: nobody grown-up lives in the capital';
}

function Realm({ group, onJump }: { group: KingdomGroup; onJump: (x: number, y: number) => void }) {
  const col = colorOfKingdom(group.color);
  const alive = group.villages.filter((v) => v.alive);
  const head = group.villages[0];
  const limit = head && head.limit !== undefined ? head.limit : Math.max(1, alive.length);
  const avg = alive.length > 0 ? Math.round(sum(alive, (v) => v.popularity) / alive.length) : 0;
  return (
    <>
      <Header name={group.name} line={rulerLine(group)} color={col} dead={!group.alive} />
      <div className="kd-bars">
        <Bar icon="keep" value={alive.length} max={limit} color={col} text={alive.length + '/' + limit} />
        <Bar icon="heart" value={avg} max={100} color={mood(avg)} text={avg + '%'} />
      </div>
      <div className="wb-grid">
        <Slot icon="person" value={group.pop} color={col} title="People" />
        <Slot icon="shield" value={group.army} color={col} title="Soldiers" />
        <Slot icon="coin" value={group.wealth} title="Wealth" />
      </div>
      <button className="wb-btn wide" aria-label="Go to the capital" onClick={() => onJump(head.x, head.y)}>
        <PixelIcon name="crown" size={18} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Go to the capital, {head.name}</span>
      </button>
    </>
  );
}

function Stores({ group }: { group: KingdomGroup }) {
  const alive = group.villages.filter((v) => v.alive);
  return (
    <>
      <div className="wb-grid">
        <Slot icon="bread" value={sum(alive, (v) => v.food)} title="Food" />
        <Slot icon="log" value={sum(alive, (v) => v.wood)} title="Wood" />
        <Slot icon="rock" value={sum(alive, (v) => v.stone)} title="Stone" />
      </div>
      <div className="wb-group">
        {alive.map((v) => (
          <div key={v.id} className="wb-row">
            <span className="name">{v.name}</span>
            <Chip icon="bread" value={v.food} title="Food" />
            <Chip icon="log" value={v.wood} title="Wood" />
            <Chip icon="rock" value={v.stone} title="Stone" />
            <Chip icon="coin" value={v.wealth} title="Wealth" />
          </div>
        ))}
        {alive.length === 0 && <p className="wb-hint">No village of this kingdom is left.</p>}
      </div>
    </>
  );
}

function Villages({ group, onVillage }: { group: KingdomGroup; onVillage: (id: number) => void }) {
  const col = colorOfKingdom(group.color);
  return (
    <div className="wb-group">
      {group.villages.map((v) => (
        <button key={v.id} className={'wb-rowbtn' + (v.alive ? '' : ' dead')} aria-label={v.name} onClick={() => onVillage(v.id)}>
          <div className="wb-rowtop">
            <PixelIcon name={v.capital ? 'crown' : 'keep'} size={18} color={col} />
            <span className="name">{v.name}</span>
            {!v.alive && <PixelIcon name="skull" size={18} />}
          </div>
          <div className="wb-rownums">
            <Chip icon="person" value={v.pop} color={col} title="People" />
            <Chip icon="shield" value={v.army || 0} color={col} title="Soldiers" />
            <Chip icon="heart" value={v.popularity} title="Popularity" />
          </div>
          <div className="wb-hint">{v.mayor ? 'Mayor ' + v.mayor : 'No mayor'}</div>
        </button>
      ))}
    </div>
  );
}

function VillageView({ group, village, onBack, onJump }: { group: KingdomGroup; village: KingdomInfo; onBack: () => void; onJump: (x: number, y: number) => void }) {
  const col = colorOfKingdom(village.color);
  const parent = village.parent === undefined ? null : group.villages.filter((v) => v.id === village.parent)[0] || null;
  return (
    <>
      <div className="wb-btnrow">
        <button className="wb-btn" style={{ flex: 1 }} onClick={onBack}>Back to {group.name}</button>
        <button className="wb-btn" aria-label="Go to the village" title="Go to the village" onClick={() => onJump(village.x, village.y)}>
          <PixelIcon name="banner" size={18} color={col} />
        </button>
      </div>
      <Header name={village.name} line={village.capital ? 'Capital of the kingdom of ' + group.name : 'A village of the kingdom of ' + group.name} color={col} dead={!village.alive} />
      <div className="kd-bars">
        <Bar icon="person" value={village.pop} max={Math.max(1, village.housing)} color={HOUSING} text={village.pop + '/' + village.housing} />
        <Bar icon="heart" value={village.popularity} max={100} color={mood(village.popularity)} text={village.popularity + '%'} />
        {!village.capital && village.loyalty !== undefined && <Bar icon="banner" value={village.loyalty} max={100} color={LOYAL} text={village.loyalty + '%'} />}
      </div>
      <div className="wb-grid">
        <Slot icon="shield" value={village.army || 0} color={col} title="Soldiers" />
        <Slot icon="keep" value={village.stageDone} title="Castle stage" />
        <Slot icon="house" value={village.houses || 0} title="Houses" />
      </div>
      <div className="wb-lines">
        {parent && <div className="wb-text">Founded by settlers from {parent.name}</div>}
        <div className="wb-text">{village.mayor ? 'Mayor: ' + village.mayor : 'No mayor'}</div>
        {group.ruler && village.capital && <div className="wb-text">{rulerLine(group)}</div>}
        <div className="wb-text">{(village.farms || 0) + ' fields'}</div>
      </div>
    </>
  );
}

function VillageStores({ village }: { village: KingdomInfo }) {
  return (
    <div className="wb-grid">
      <Slot icon="bread" value={village.food} title="Food" />
      <Slot icon="log" value={village.wood} title="Wood" />
      <Slot icon="rock" value={village.stone} title="Stone" />
      <Slot icon="coin" value={village.wealth} title="Wealth" />
    </div>
  );
}

// the window of one kingdom, with its tabs; with a village chosen it shows that village instead, with the tabs of a village
export function KingdomWindow(p: { group: KingdomGroup; village: number | null; onVillage: (id: number | null) => void; onClose: () => void; onJump: (x: number, y: number) => void }) {
  const village = p.village === null ? null : p.group.villages.filter((v) => v.id === p.village)[0] || null;
  const [tab, setTab] = useState('realm');
  if (village) {
    const t = tab === 'stores' ? 'stores' : 'village';
    return (
      <WbWindow
        title={village.name}
        titleIcons={[village.capital ? 'crown' : 'keep']}
        tabs={[{ id: 'village', icon: 'keep', label: 'Village' }, { id: 'stores', icon: 'coin', label: 'Stores' }]}
        tab={t}
        onTab={setTab}
        onClose={p.onClose}
      >
        <style>{KD_CSS}</style>
        {t === 'stores' ? <VillageStores village={village} /> : <VillageView group={p.group} village={village} onBack={() => p.onVillage(null)} onJump={p.onJump} />}
      </WbWindow>
    );
  }
  const t = tab === 'stores' || tab === 'villages' ? tab : 'realm';
  return (
    <WbWindow
      title={p.group.name}
      titleIcons={['crown']}
      tabs={[{ id: 'realm', icon: 'crown', label: 'Realm' }, { id: 'stores', icon: 'coin', label: 'Stores' }, { id: 'villages', icon: 'keep', label: 'Villages' }]}
      tab={t}
      onTab={setTab}
      onClose={p.onClose}
    >
      <style>{KD_CSS}</style>
      {t === 'stores' && <Stores group={p.group} />}
      {t === 'villages' && <Villages group={p.group} onVillage={(id) => p.onVillage(id)} />}
      {t === 'realm' && <Realm group={p.group} onJump={p.onJump} />}
    </WbWindow>
  );
}
