import type { KingdomInfo } from '../shared/protocol';
import { WbWindow, Slot, Chip } from './wbWindow';
import { PixelIcon } from './pixelIcons';
import { colorOfKingdom } from './KingdomPanel';

// The Kingdoms page: a list of the kingdoms, and a window for the kingdom that was tapped with its villages, and in it a view of the village that was tapped.
// A kingdom is the group of villages that share a kingdom number (see kingdoms.ts); a village that has no number of its own is a kingdom of one.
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

function KingdomDetail({ group, onVillage, onJump }: { group: KingdomGroup; onVillage: (id: number) => void; onJump: (x: number, y: number) => void }) {
  const col = colorOfKingdom(group.color);
  const alive = group.villages.filter((v) => v.alive);
  const head = group.villages[0];
  const limit = head && head.limit !== undefined ? '/' + head.limit : '';
  const avg = alive.length > 0 ? Math.round(sum(alive, (v) => v.popularity) / alive.length) : 0;
  return (
    <>
      <button className="wb-btn wide" aria-label="Go to the capital" onClick={() => onJump(head.x, head.y)}>
        <PixelIcon name="banner" size={18} color={col} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{group.name}</span>
      </button>
      <div className="wb-grid">
        <Slot icon="keep" value={alive.length + limit} color={col} title="Villages and the most the kingdom may have" />
        <Slot icon="person" value={group.pop} color={col} title="People" />
        <Slot icon="shield" value={group.army} color={col} title="Soldiers" />
        <Slot icon="coin" value={group.wealth} title="Wealth" />
        <Slot icon="bread" value={sum(alive, (v) => v.food)} title="Food" />
        <Slot icon="log" value={sum(alive, (v) => v.wood)} title="Wood" />
        <Slot icon="rock" value={sum(alive, (v) => v.stone)} title="Stone" />
        <Slot icon="heart" value={avg} title="Popularity, on average" />
        <Slot icon="crown" value={group.ruler ? 1 : 0} title="Ruler" />
      </div>
      <div className="wb-text">{group.ruler ? 'Ruler: ' + group.ruler + (group.rulerTrait ? ', ' + group.rulerTrait : '') : 'No ruler: nobody grown-up lives in the capital'}</div>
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
    </>
  );
}

function VillageDetail({ group, village, onBack, onJump }: { group: KingdomGroup; village: KingdomInfo; onBack: () => void; onJump: (x: number, y: number) => void }) {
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
      <div className="wb-grid">
        <Slot icon="person" value={village.pop + '/' + village.housing} color={col} title="People and housing" />
        <Slot icon="shield" value={village.army || 0} color={col} title="Soldiers" />
        <Slot icon="coin" value={village.wealth} title="Wealth" />
        <Slot icon="bread" value={village.food} title="Food" />
        <Slot icon="log" value={village.wood} title="Wood" />
        <Slot icon="rock" value={village.stone} title="Stone" />
        <Slot icon="heart" value={village.popularity} title="Popularity" />
        <Slot icon="keep" value={village.stageDone} title="Castle stage" />
        <Slot icon="banner" value={village.capital ? '-' : village.loyalty === undefined ? '?' : village.loyalty} title="Loyalty to the kingdom" />
      </div>
      <div className="wb-lines">
        <div className="wb-text">{village.capital ? 'Capital of the kingdom of ' + group.name : 'A village of the kingdom of ' + group.name}</div>
        {parent && <div className="wb-text">Founded by settlers from {parent.name}</div>}
        <div className="wb-text">{village.mayor ? 'Mayor: ' + village.mayor : 'No mayor'}</div>
        {group.ruler && village.capital && <div className="wb-text">{'Ruler: ' + group.ruler + (group.rulerTrait ? ', ' + group.rulerTrait : '')}</div>}
        <div className="wb-text">{(village.houses || 0) + ' houses, ' + (village.farms || 0) + ' fields'}</div>
      </div>
    </>
  );
}

// the window of one kingdom: its numbers, its ruler and its villages; with a village chosen it shows that village instead
export function KingdomWindow(p: { group: KingdomGroup; village: number | null; onVillage: (id: number | null) => void; onClose: () => void; onJump: (x: number, y: number) => void }) {
  const village = p.village === null ? null : p.group.villages.filter((v) => v.id === p.village)[0] || null;
  return (
    <WbWindow
      title={village ? village.name : p.group.name}
      titleIcons={[village ? (village.capital ? 'crown' : 'keep') : 'crown']}
      tabs={[{ id: 'kingdom', icon: village ? 'keep' : 'crown', label: village ? 'Village' : 'Kingdom' }]}
      tab="kingdom"
      onTab={() => undefined}
      onClose={p.onClose}
    >
      {village ? (
        <VillageDetail group={p.group} village={village} onBack={() => p.onVillage(null)} onJump={p.onJump} />
      ) : (
        <KingdomDetail group={p.group} onVillage={(id) => p.onVillage(id)} onJump={p.onJump} />
      )}
    </WbWindow>
  );
}
