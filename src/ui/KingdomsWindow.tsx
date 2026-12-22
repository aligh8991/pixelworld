import { useEffect, useState } from 'react';
import type { EditOp, InspectInfo, KingdomInfo, Stats } from '../shared/protocol';
import { TRAITS } from '../shared/traits';
import { WbWindow, Slot, Chip, Bar, IconButton } from './wbWindow';
import { PixelIcon } from './pixelIcons';
import { colorOfKingdom } from './KingdomPanel';
import { portraitUrl, hungerColor } from './UnitWindow';

// The Kingdoms page: a list of the kingdoms, and a window for the kingdom that was tapped, and in it a view of the village that was tapped.
// A kingdom is the group of villages that share a kingdom number (see kingdoms.ts); a village that has no number of its own is a kingdom of one.
// The window is built in the manner of WorldBox, from the frame of wbWindow.tsx: a header with the banner in the colour of the kingdom, its name and its ruler, then tabs.
// A kingdom has the tabs Realm (the header, the bars of villages and popularity, the main numbers), Ruler (the ruler as a card: portrait, bars, numbers, traits, and the facts about the realm),
// Stores (food, wood, stone and wealth, kingdom-wide and village by village), Villages, Diplomacy (the wars it fights, and the buttons of war, peace, alliance and rebellion) and Powers (rename, gift supplies, teach, taxes).
// A village has the tabs Village (the bars of housing, popularity and loyalty, and its numbers), Stores, Diplomacy (a single button: rebel against its kingdom) and Powers.
// The parts are shared with the window of a building (BuildingWindow.tsx), which shows the village, realm and ruler tabs for the village the building is in, and nothing to command.
// The ruler and the facts about the realm are asked of the simulation once a second while the window is open (see Game.tsx); what comes back is in the peek.
// Its colors are those of the palette of docs/art-bible.md (the colors of the kingdoms themselves are the game's own, see KINGDOM_COLORS).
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
  rulerUnit?: number;
}

// what the simulation answered about the ruler (a creature) and about the capital (its building, with the lines about the realm)
export interface KingdomPeek {
  ruler: InspectInfo | null;
  realm: InspectInfo | null;
}

// what the window needs from the screen: the stats (for the wars and the names), the peek, a way to ask for it, and the orders that change a kingdom;
// onOpenCreature opens the full window of a creature (the ruler, from the ruler card) and moves the map to it
export interface KingdomHooks {
  stats: Stats | null;
  peek: KingdomPeek;
  onPeek: (kind: 'ruler' | 'realm', x: number, y: number, unit: number) => void;
  onEdit: (op: EditOp, kingdom: number) => void;
  onRename: (kingdom: number) => void;
  onOpenCreature?: (unit: number, x: number, y: number) => void;
}

export const KD_CSS = `
.kd-head{display:flex;align-items:center;gap:8px;padding:8px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none)}
.kd-flag{flex:none;width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,none)}
.kd-pic{flex:none;box-sizing:content-box;width:36px;height:40px;padding:4px;border:4px solid var(--wb-wood-dark);box-shadow:var(--bv-sunk,none);background:linear-gradient(#4f8a2f,#2f5a2a)}
.kd-pic img{display:block;width:36px;height:40px;image-rendering:pixelated}
.kd-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.kd-title b{font-size:var(--fs-l,20px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--wb-ink)}
.kd-title small{font-size:var(--fs-s,12px);line-height:1.3;color:var(--wb-num)}
.kd-bars{display:flex;flex-direction:column;gap:8px}
.kd-traits{display:flex;gap:4px;flex-wrap:wrap}
.kd-t{width:36px;height:36px;display:flex;align-items:center;justify-content:center;background:var(--wb-paper-dark);border:3px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none)}
.kd-hint{font-size:var(--fs-s,12px);line-height:1.3;opacity:.75}
`;

// palette colours of the bars (docs/art-bible.md): green, orange and red for how well things are, blue for housing, gold for loyalty, stone for nothing in particular
const GOOD = '#4f8a2f';
const MIDDLE = '#c2711c';
const BAD = '#c2392b';
const HOUSING = '#2f6fc0';
const LOYAL = '#d9a62b';
const NEUTRAL = '#6b6b78';

// the facts of the realm that the numbers of the other tabs show already, so the Ruler tab leaves them out
const NUMBERS = ['Kingdom:', 'Population', 'Food ', 'Popularity', 'Castle stage'];

function mood(v: number): string {
  return v >= 60 ? GOOD : v <= 30 ? BAD : MIDDLE;
}

function rim(tone: number): string {
  return tone > 0 ? GOOD : tone < 0 ? BAD : NEUTRAL;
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
      rulerUnit: ruled ? ruled.rulerUnit : undefined,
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

// the header of the windows: a picture on a wooden plate (the banner in the colour of the kingdom, or the icon of a building), the name, and a line under it
export function Header({ name, line, color, icon, dead }: { name: string; line: string; color?: string; icon?: string; dead?: boolean }) {
  return (
    <div className="kd-head">
      <div className="kd-flag">
        <PixelIcon name={icon || 'banner'} size={48} color={color} />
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

export function Realm({ group, onJump }: { group: KingdomGroup; onJump: (x: number, y: number) => void }) {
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

// the ruler as a card, in the manner of WorldBox: the portrait, the name and what they are doing, the bars of health, hunger and mood, the numbers, the traits, and the facts of the realm (taxes, culture and the rest);
// two buttons sit by the name: the eye moves the map to the ruler, and the person opens the full window of the ruler (see onOpenCreature)
export function RulerTab({ group, hooks, onJump }: { group: KingdomGroup; hooks: KingdomHooks; onJump: (x: number, y: number) => void }) {
  // the answers count only for this kingdom: the ruler must be the one of the group, and the facts must come from one of its villages
  const asked = hooks.peek.ruler;
  const ruler = asked && asked.unit === group.rulerUnit ? asked : null;
  const view = ruler && ruler.view ? ruler.view : null;
  const answer = hooks.peek.realm;
  const realm = answer && group.villages.some((v) => v.id === answer.kingdom) ? answer : null;
  const facts = realm ? realm.lines.filter((l) => !NUMBERS.some((s) => l.startsWith(s))) : [];
  const traits = view && view.traits ? view.traits : [];
  const open = hooks.onOpenCreature;
  return (
    <>
      {!group.ruler && <div className="wb-text">{rulerLine(group)}</div>}
      {group.ruler && (
        <div className="kd-head">
          {view && (
            <div className="kd-pic">
              <img src={portraitUrl(view)} alt="" />
            </div>
          )}
          <div className="kd-title">
            <b>{group.ruler}</b>
            <small>{view && view.task ? view.task : group.rulerTrait}</small>
          </div>
          {ruler && <IconButton icon="eye" label="Go to the ruler" onClick={() => onJump(ruler.x, ruler.y)} />}
          {ruler && open && <IconButton icon="person" label="Open the ruler's window" onClick={() => open(ruler.unit, ruler.x, ruler.y)} />}
        </div>
      )}
      {view && (
        <>
          <div className="kd-bars">
            <Bar icon="heart" value={view.hp} max={view.maxHp} color={GOOD} text={view.hp + '/' + view.maxHp} flash />
            <Bar icon="bread" value={view.hunger} max={100} color={hungerColor(view.hunger)} text={view.hunger + '%'} />
            {view.mood !== undefined && <Bar icon="trait14" value={view.mood} max={100} color={mood(view.mood)} text={view.moodWord || ''} />}
          </div>
          <div className="wb-grid">
            <Slot icon="cake" value={view.age + '/' + view.maxAge} title="Age and lifespan, in years" />
            <Slot icon="sword" value={view.damage} title="Damage per second" />
            <Slot icon="shield" value={view.armor + '%'} title="Armor" />
            <Slot icon="boot" value={view.speed} title="Speed, in tiles per second" />
          </div>
          <div className="kd-traits">
            {traits.length === 0 && <div className="wb-hint">No marked traits</div>}
            {traits.map((id) => (
              <span key={id} className="kd-t" title={TRAITS[id].name} style={{ borderColor: rim(TRAITS[id].tone) }}>
                <PixelIcon name={'trait' + id} size={18} />
              </span>
            ))}
          </div>
        </>
      )}
      <div className="wb-lines">
        {facts.map((l, i) => <div key={i} className="wb-text">{l}</div>)}
      </div>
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

function nameOf(stats: Stats | null, id: number): string {
  const k = stats ? stats.list.filter((x) => x.id === id)[0] : null;
  return k ? k.name : '?';
}

function colorOf(stats: Stats | null, id: number): string {
  const k = stats ? stats.list.filter((x) => x.id === id)[0] : null;
  return k ? colorOfKingdom(k.color) : NEUTRAL;
}

// the wars the kingdom fights, with the dead and the soldiers of both sides, and the buttons of war, peace, alliance and rebellion, which act on the nearest other kingdom
function Diplomacy({ group, hooks }: { group: KingdomGroup; hooks: KingdomHooks }) {
  const stats = hooks.stats;
  const wars = stats && stats.wars ? stats.wars.filter((w) => w.a === group.id || w.b === group.id) : [];
  const id = group.id;
  return (
    <>
      {wars.length === 0 && <div className="wb-text">Peace</div>}
      {wars.map((w) => (
        <div key={w.a + '-' + w.b} className="wb-group">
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
      <div className="wb-btnrow">
        <IconButton icon="swords" label="Make war" text="War" danger onClick={() => hooks.onEdit('war', id)} />
        <IconButton icon="banner" label="Make peace" text="Peace" color="#ffffff" onClick={() => hooks.onEdit('peace', id)} />
        <IconButton icon="shield" label="Ally" text="Ally" color="#8cc04a" onClick={() => hooks.onEdit('ally', id)} />
        <IconButton icon="shield" label="End alliances" text="Unally" color="#c2392b" onClick={() => hooks.onEdit('unally', id)} />
        <IconButton icon="dagger" label="Rebellion" text="Rebel" danger onClick={() => hooks.onEdit('rebel', id)} />
      </div>
      <div className="kd-hint">War, peace and alliance act on the nearest other kingdom. Rebellion splits this kingdom.</div>
    </>
  );
}

// the diplomacy of one village: only the rebellion (a capital has nothing to rebel against)
function Rebellion({ village, hooks }: { village: KingdomInfo; hooks: KingdomHooks }) {
  if (village.capital) return <div className="wb-text">The capital rules the kingdom, so it has nothing to rebel against.</div>;
  return (
    <>
      <div className="wb-btnrow">
        <IconButton icon="dagger" label="Rebellion" text="Rebel" danger onClick={() => hooks.onEdit('rebel', village.id)} />
      </div>
      <div className="kd-hint">The village rebels against its kingdom.</div>
    </>
  );
}

// the powers of the god over a realm: give it a new name, gift it supplies, teach it (30 points of knowledge) or set its taxes (low, normal, high, and back to the ruler's own choice)
function Powers({ kingdom, hooks }: { kingdom: number; hooks: KingdomHooks }) {
  return (
    <>
      <div className="wb-btnrow">
        <IconButton icon="pencil" label="Rename realm" text="Rename" onClick={() => hooks.onRename(kingdom)} />
        <IconButton icon="gift" label="Gift supplies" text="Gift supplies" onClick={() => hooks.onEdit('gift', kingdom)} />
        <IconButton icon="scroll" label="Teach" text="Teach" onClick={() => hooks.onEdit('teach', kingdom)} />
        <IconButton icon="coin" label="Change taxes" text="Taxes" onClick={() => hooks.onEdit('tax', kingdom)} />
      </div>
      <div className="kd-hint">Teach gives the realm 30 points of knowledge. Taxes go from low to normal to high, then back to the ruler's own choice.</div>
    </>
  );
}

// one village: the bars of housing, popularity and loyalty, its numbers and who lives in charge; onBack is there when the village was opened from the list of a kingdom
export function VillageView({ group, village, onBack, onJump }: { group: KingdomGroup; village: KingdomInfo; onBack?: () => void; onJump: (x: number, y: number) => void }) {
  const col = colorOfKingdom(village.color);
  const parent = village.parent === undefined ? null : group.villages.filter((v) => v.id === village.parent)[0] || null;
  return (
    <>
      <div className="wb-btnrow">
        {onBack && <button className="wb-btn" style={{ flex: 1 }} onClick={onBack}>Back to {group.name}</button>}
        <button className={'wb-btn' + (onBack ? '' : ' wide')} aria-label="Go to the village" title="Go to the village" onClick={() => onJump(village.x, village.y)}>
          <PixelIcon name="banner" size={18} color={col} />
          {!onBack && <span>Go to the village</span>}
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
export function KingdomWindow(p: { group: KingdomGroup; village: number | null; hooks: KingdomHooks; onVillage: (id: number | null) => void; onClose: () => void; onJump: (x: number, y: number) => void }) {
  const village = p.village === null ? null : p.group.villages.filter((v) => v.id === p.village)[0] || null;
  const [tab, setTab] = useState('realm');
  const head = p.group.villages[0];
  const onPeek = p.hooks.onPeek;
  // the ruler and the facts of the realm are asked about once a second while the window is open
  useEffect(() => {
    if (!head) return;
    const ask = () => {
      onPeek('realm', head.x, head.y, -2);
      if (p.group.rulerUnit !== undefined) onPeek('ruler', head.x, head.y, p.group.rulerUnit);
    };
    ask();
    const id = setInterval(ask, 1000);
    return () => clearInterval(id);
  }, [p.group.id, p.group.rulerUnit, head ? head.x : 0, head ? head.y : 0, onPeek]);
  if (village) {
    const t = tab === 'stores' || tab === 'diplomacy' || tab === 'powers' ? tab : 'village';
    return (
      <WbWindow
        title={village.name}
        titleIcons={[village.capital ? 'crown' : 'keep']}
        tabs={[
          { id: 'village', icon: 'keep', label: 'Village' },
          { id: 'stores', icon: 'coin', label: 'Stores' },
          { id: 'diplomacy', icon: 'swords', label: 'Diplomacy' },
          { id: 'powers', icon: 'bolt', label: 'Powers' },
        ]}
        tab={t}
        onTab={setTab}
        onClose={p.onClose}
      >
        <style>{KD_CSS}</style>
        {t === 'stores' && <VillageStores village={village} />}
        {t === 'diplomacy' && <Rebellion village={village} hooks={p.hooks} />}
        {t === 'powers' && <Powers kingdom={village.id} hooks={p.hooks} />}
        {t === 'village' && <VillageView group={p.group} village={village} onBack={() => p.onVillage(null)} onJump={p.onJump} />}
      </WbWindow>
    );
  }
  const t = ['stores', 'villages', 'ruler', 'diplomacy', 'powers'].indexOf(tab) >= 0 ? tab : 'realm';
  return (
    <WbWindow
      title={p.group.name}
      titleIcons={['crown']}
      tabs={[
        { id: 'realm', icon: 'banner', label: 'Realm' },
        { id: 'ruler', icon: 'crown', label: 'Ruler' },
        { id: 'stores', icon: 'coin', label: 'Stores' },
        { id: 'villages', icon: 'keep', label: 'Villages' },
        { id: 'diplomacy', icon: 'swords', label: 'Diplomacy' },
        { id: 'powers', icon: 'bolt', label: 'Powers' },
      ]}
      tab={t}
      onTab={setTab}
      onClose={p.onClose}
    >
      <style>{KD_CSS}</style>
      {t === 'realm' && <Realm group={p.group} onJump={p.onJump} />}
      {t === 'ruler' && <RulerTab group={p.group} hooks={p.hooks} onJump={p.onJump} />}
      {t === 'stores' && <Stores group={p.group} />}
      {t === 'villages' && <Villages group={p.group} onVillage={(id) => p.onVillage(id)} />}
      {t === 'diplomacy' && <Diplomacy group={p.group} hooks={p.hooks} />}
      {t === 'powers' && <Powers kingdom={p.group.id} hooks={p.hooks} />}
    </WbWindow>
  );
}
