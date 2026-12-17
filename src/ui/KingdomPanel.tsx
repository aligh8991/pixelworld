import { KINGDOM_COLORS } from '../shared/constants';
import type { EditOp, KingdomInfo, Stats } from '../shared/protocol';
import { Slot, IconButton } from './wbWindow';
import { PixelIcon } from './pixelIcons';

// The kingdom tab, shared by the creature window and the building window: the banner and name, a grid of icon numbers
// (people and housing, food, wood, stone, wealth, popularity, castle stage, soldiers, wars), the ruler and the other details as text,
// and the powers over the realm. The diplomacy buttons are only for a tap on a building, since they act on the nearest other kingdom.
interface Props {
  kingdom: number;
  stats: Stats | null;
  lines: string[];
  diplomacy: boolean;
  onEdit: (op: EditOp) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

// these facts are already shown as numbers, so they are left out of the text below the grid
const SHOWN = ['Kingdom:', 'Population', 'Food ', 'Popularity', 'Castle stage'];

export function colorOfKingdom(color: number): string {
  return KINGDOM_COLORS[color % KINGDOM_COLORS.length];
}

export function KingdomPanel(p: Props) {
  const k: KingdomInfo | null = p.stats ? p.stats.list.filter((x) => x.id === p.kingdom)[0] || null : null;
  if (!k) return <div>?</div>;
  const col = colorOfKingdom(k.color);
  const wars = p.stats && p.stats.wars ? p.stats.wars.filter((w) => w.a === k.id || w.b === k.id).length : 0;
  const rest = p.lines.filter((l) => !SHOWN.some((s) => l.startsWith(s)));
  return (
    <>
      <button className="wb-btn" style={{ justifyContent: 'flex-start', width: '100%' }} aria-label="Go to the realm" onClick={() => p.onJump(k.x, k.y)}>
        <PixelIcon name="banner" size={16} color={col} />
        <span style={{ color: '#7ff0e0', fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.name}</span>
      </button>
      <div className="wb-grid">
        <Slot icon="person" value={k.pop + '/' + k.housing} color={col} title="People and housing" />
        <Slot icon="bread" value={k.food} title="Food" />
        <Slot icon="log" value={k.wood} title="Wood" />
        <Slot icon="rock" value={k.stone} title="Stone" />
        <Slot icon="coin" value={k.wealth} title="Wealth" />
        <Slot icon="heart" value={k.popularity} title="Popularity" />
        <Slot icon="keep" value={k.stageDone} title="Castle stage" />
        <Slot icon="shield" value={k.army || 0} color={col} title="Soldiers" />
        <Slot icon="swords" value={wars} title="Wars" />
      </div>
      {rest.length > 0 && (
        <div className="wb-lines">
          {rest.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      )}
      <div className="wb-btnrow">
        <IconButton icon="pencil" label="Rename realm" onClick={p.onRename} />
        <IconButton icon="gift" label="Gift supplies" onClick={() => p.onEdit('gift')} />
        <IconButton icon="scroll" label="Teach" onClick={() => p.onEdit('teach')} />
        <IconButton icon="coin" label="Change taxes" onClick={() => p.onEdit('tax')} />
      </div>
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
