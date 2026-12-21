import { KINGDOM_COLORS } from '../shared/constants';
import type { EditOp, KingdomInfo, Stats } from '../shared/protocol';
import { Slot, IconButton } from './wbWindow';
import { PixelIcon } from './pixelIcons';

// The kingdom tab of the creature window (UnitWindow.tsx): two parts of a kingdom, one under the other.
// overview (the name, and nine numbers in the order you look at them: people, army and wealth; food, wood and stone; popularity, castle stage and wars)
// and powers (rename, gift, teach, taxes). The full windows of a kingdom, with the ruler and the diplomacy, are in KingdomsWindow.tsx and BuildingWindow.tsx.
interface Props {
  kingdom: number;
  stats: Stats | null;
  section: 'overview' | 'powers';
  onEdit: (op: EditOp) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

export function colorOfKingdom(color: number): string {
  return KINGDOM_COLORS[color % KINGDOM_COLORS.length];
}

export function KingdomPanel(p: Props) {
  const k: KingdomInfo | null = p.stats ? p.stats.list.filter((x) => x.id === p.kingdom)[0] || null : null;
  if (!k || !p.stats) return <div className="wb-text">?</div>;
  const col = colorOfKingdom(k.color);
  const wars = p.stats.wars ? p.stats.wars.filter((w) => w.a === k.id || w.b === k.id) : [];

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

  return (
    <div className="wb-btnrow">
      <IconButton icon="pencil" label="Rename realm" onClick={p.onRename} />
      <IconButton icon="gift" label="Gift supplies" onClick={() => p.onEdit('gift')} />
      <IconButton icon="scroll" label="Teach" onClick={() => p.onEdit('teach')} />
      <IconButton icon="coin" label="Change taxes" onClick={() => p.onEdit('tax')} />
    </div>
  );
}
