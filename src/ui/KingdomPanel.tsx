import { KINGDOM_COLORS } from '../shared/constants';
import type { EditOp, KingdomInfo, Stats } from '../shared/protocol';
import { Slot, Chip, IconButton } from './wbWindow';
import type { WbTab } from './wbWindow';
import { PixelIcon } from './pixelIcons';

// The four parts of a kingdom window, one for each tab:
// overview (the name, and nine numbers in the order you look at them: people, army and wealth; food, wood and stone; popularity, castle stage and wars),
// ruler (the ruler, the taxes, the culture and the rest of the text about the realm), diplomacy (the wars it fights, with the dead and the soldiers of both sides, and the buttons of war and peace)
// and powers (rename, gift, teach, taxes). The buttons of diplomacy act on the nearest other kingdom, so they are only there when a building was tapped.
export type KingdomSection = 'overview' | 'ruler' | 'diplomacy' | 'powers';

interface Props {
  kingdom: number;
  stats: Stats | null;
  lines: string[];
  section: KingdomSection;
  diplomacy: boolean;
  onEdit: (op: EditOp) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

// these facts are shown as numbers in the overview, so the ruler tab leaves them out
const SHOWN = ['Kingdom:', 'Population', 'Food ', 'Popularity', 'Castle stage'];

export function colorOfKingdom(color: number): string {
  return KINGDOM_COLORS[color % KINGDOM_COLORS.length];
}

// the tabs of a kingdom, with ids that start with 'k-'; with diplomacy off only the overview and the powers are there
export function kingdomTabs(full: boolean): WbTab[] {
  const tabs: WbTab[] = [{ id: 'k-overview', icon: 'banner', label: 'Kingdom' }];
  if (full) {
    tabs.push({ id: 'k-ruler', icon: 'crown', label: 'Ruler' });
    tabs.push({ id: 'k-diplomacy', icon: 'swords', label: 'Diplomacy' });
  }
  tabs.push({ id: 'k-powers', icon: 'bolt', label: 'Powers' });
  return tabs;
}

function nameOf(stats: Stats, id: number): string {
  const k = stats.list.filter((x) => x.id === id)[0];
  return k ? k.name : '?';
}

function colorOf(stats: Stats, id: number): string {
  const k = stats.list.filter((x) => x.id === id)[0];
  return k ? colorOfKingdom(k.color) : '#8a8a8a';
}

export function KingdomPanel(p: Props) {
  const k: KingdomInfo | null = p.stats ? p.stats.list.filter((x) => x.id === p.kingdom)[0] || null : null;
  if (!k || !p.stats) return <div className="wb-text">?</div>;
  const stats = p.stats;
  const col = colorOfKingdom(k.color);
  const wars = stats.wars ? stats.wars.filter((w) => w.a === k.id || w.b === k.id) : [];

  if (p.section === 'overview') {
    return (
      <>
        <button className="wb-btn wide" aria-label="Go to the realm" onClick={() => p.onJump(k.x, k.y)}>
          <PixelIcon name="banner" size={18} color={col} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.name}</span>
        </button>
        <div className="wb-grid">
          <Slot icon="person" value={k.pop + '/' + k.housing} color={col} title="People and housing" />
          <Slot icon="shield" value={k.army || 0} color={col} title="Soldiers" />
          <Slot icon="coin" value={k.wealth} title="Wealth" />
          <Slot icon="bread" value={k.food} title="Food" />
          <Slot icon="log" value={k.wood} title="Wood" />
          <Slot icon="rock" value={k.stone} title="Stone" />
          <Slot icon="heart" value={k.popularity} title="Popularity" />
          <Slot icon="keep" value={k.stageDone} title="Castle stage" />
          <Slot icon="swords" value={wars.length} title="Wars" />
        </div>
      </>
    );
  }

  if (p.section === 'ruler') {
    const rest = p.lines.filter((l) => !SHOWN.some((s) => l.startsWith(s)));
    return (
      <div className="wb-lines">
        {rest.length === 0 && <div className="wb-text">-</div>}
        {rest.map((l, i) => <div key={i} className="wb-text">{l}</div>)}
      </div>
    );
  }

  if (p.section === 'diplomacy') {
    return (
      <>
        {wars.length === 0 && <div className="wb-text">Peace</div>}
        {wars.map((w) => (
          <div key={w.a + '-' + w.b} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { id: w.a, dead: w.deadA, army: w.armyA },
              { id: w.b, dead: w.deadB, army: w.armyB },
            ].map((s) => (
              <div key={s.id} className="wb-row">
                <PixelIcon name="banner" size={18} color={colorOf(stats, s.id)} />
                <span className="name">{nameOf(stats, s.id)}</span>
                <Chip icon="skull" value={s.dead} title="Dead" />
                <Chip icon="shield" value={s.army} color={colorOf(stats, s.id)} title="Soldiers" />
              </div>
            ))}
          </div>
        ))}
        {p.diplomacy && (
          <div className="wb-btnrow">
            <IconButton icon="swords" label="Make war" danger onClick={() => p.onEdit('war')} />
            <IconButton icon="banner" label="Make peace" color="#ffffff" onClick={() => p.onEdit('peace')} />
            <IconButton icon="shield" label="Ally" color="#4cbf3f" onClick={() => p.onEdit('ally')} />
            <IconButton icon="shield" label="End alliances" color="#d23a3a" onClick={() => p.onEdit('unally')} />
            <IconButton icon="dagger" label="Rebellion" danger onClick={() => p.onEdit('rebel')} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="wb-btnrow">
      <IconButton icon="pencil" label="Rename realm" onClick={p.onRename} />
      <IconButton icon="gift" label="Gift supplies" onClick={() => p.onEdit('gift')} />
      <IconButton icon="scroll" label="Teach" onClick={() => p.onEdit('teach')} />
      <IconButton icon="coin" label="Change taxes" onClick={() => p.onEdit('tax')} />
    </div>
  );
}
