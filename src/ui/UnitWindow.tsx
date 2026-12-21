import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { KIND_NAMES } from '../shared/constants';
import type { EditOp, InspectInfo, Stats, UnitView } from '../shared/protocol';
import { unitImage } from '../render/art/units';
import { ca, cr, cg, cb } from '../render/art/color';
import { PixelIcon } from './pixelIcons';
import { WbWindow, Slot, Bar, IconButton } from './wbWindow';
import type { WbTab } from './wbWindow';
import { KingdomPanel, colorOfKingdom } from './KingdomPanel';
import { TraitsTab } from './TraitsTab';

// The creature window: tabs for the overview, the details, the traits and genes (for a person), the powers and, for someone who belongs to a kingdom, the kingdom.
// The overview has the portrait (its frame gold for a king and silver for a general, with the banner of its kingdom), a bar for health and one for hunger, and six numbers in boxes.
// The portrait wears and carries what the creature does on the map (its weapon, crown or tool).
// The window keeps its tab when the creature is edited: it is refreshed by the creature's number.
// A tap on a creature opens the bar at the bottom of the screen first (see UnitBar.tsx), and the window opens from there.
// Its colors are those of the palette of docs/art-bible.md. The traits and genes can be changed from their tab (see TraitsTab.tsx), and the weapon and metal of a person from the Powers tab.
interface Props {
  info: InspectInfo;
  view: UnitView;
  stats: Stats | null;
  onClose: () => void;
  onEdit: (op: EditOp, arg?: string) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

const SCALE = 4;

// the five weapons (the numbers of WEAPON in shared/look.ts) and the three metals (TIER) the god can hand to a person
const WEAPONS = ['Sword', 'Spear', 'Bow', 'Mace', 'Crossbow'];
const METALS = ['Wood', 'Copper', 'Iron'];

// the portrait of the creature, drawn by the same code as the map and enlarged without blurring
export function portraitUrl(v: UnitView): string {
  const img = unitImage({ kind: v.kind, sex: v.sex, stage: v.stage, role: v.role, look: v.look, color: v.color, frame: 0, gear: v.gear || 0 });
  const c = document.createElement('canvas');
  c.width = img.w;
  c.height = img.h;
  const g = c.getContext('2d');
  if (!g) return '';
  const data = g.createImageData(img.w, img.h);
  for (let i = 0; i < img.px.length; i++) {
    const p = img.px[i];
    data.data[i * 4] = cr(p);
    data.data[i * 4 + 1] = cg(p);
    data.data[i * 4 + 2] = cb(p);
    data.data[i * 4 + 3] = ca(p);
  }
  g.putImageData(data, 0, 0);
  return c.toDataURL();
}

// 72 by 80 pixels of picture, 8 of padding and a 4-pixel rim: a frame of 96 by 104
function frameStyle(v: UnitView): CSSProperties {
  const rim = v.king ? '#ffd23a' : v.general ? '#a8a8b4' : 'var(--wb-wood-dark)';
  return { boxSizing: 'content-box', width: 18 * SCALE, height: 20 * SCALE, padding: 8, background: 'linear-gradient(#4f8a2f, #2f5a2a)', border: '4px solid ' + rim, position: 'relative', flex: 'none' };
}

export function hungerColor(h: number): string {
  return h > 75 ? '#c2392b' : h > 50 ? '#c2711c' : '#4f8a2f';
}

export function UnitWindow({ info, view, stats, onClose, onEdit, onRename, onJump }: Props) {
  const [tab, setTab] = useState('overview');
  const url = useMemo(() => portraitUrl(view), [view.kind, view.sex, view.stage, view.role, view.gear, view.look, view.color]);
  const person = view.kind < 4;
  const hasLifespan = info.lines.some((line) => line.startsWith('Lifespan'));
  const yearsLeft = Math.max(0, view.maxAge - view.age);
  const col = colorOfKingdom(view.color);
  const realm = stats && info.kingdom >= 0 ? stats.list.filter((k) => k.id === info.kingdom).map((k) => k.name)[0] || '-' : '-';
  const tabs: WbTab[] = [
    { id: 'overview', icon: 'eye', label: 'Overview' },
    { id: 'details', icon: 'scroll', label: 'Details' },
  ];
  // a person has traits and genes, an animal does not
  if (person && view.traits) tabs.push({ id: 'traits', icon: 'dna', label: 'Traits and genes' });
  tabs.push({ id: 'powers', icon: 'bolt', label: 'Powers' });
  if (info.kingdom >= 0) tabs.push({ id: 'kingdom', icon: 'banner', label: 'Kingdom' });
  // a tab that no longer exists (the creature left its kingdom) falls back to the overview
  const shown = tabs.some((t) => t.id === tab) ? tab : 'overview';
  const titleIcons: string[] = [];
  if (view.king) titleIcons.push('crown');
  if (view.general) titleIcons.push('star');
  return (
    <WbWindow title={info.title} titleIcons={titleIcons} tabs={tabs} tab={shown} onTab={setTab} onClose={onClose}>
      {shown === 'overview' && (
        <>
          <div style={{ display: 'flex', gap: 16 }}>
            <div style={frameStyle(view)}>
              <img src={url} alt={KIND_NAMES[view.kind]} style={{ width: 18 * SCALE, height: 20 * SCALE, imageRendering: 'pixelated', display: 'block' }} />
              {info.kingdom >= 0 && (
                <div style={{ position: 'absolute', top: -4, right: -4, background: 'var(--wb-wood-dark)', padding: 4 }}>
                  <PixelIcon name="banner" size={14} color={col} />
                </div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
              <div className="wb-row" style={{ justifyContent: 'center' }}>
                {person && <span style={{ color: view.sex === 0 ? '#2f6fc0' : '#e8705a', fontSize: 18 }}>{view.sex === 0 ? '\u2642' : '\u2640'}</span>}
                <span className="name" style={{ flex: 'none' }}>{KIND_NAMES[view.kind]}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                {view.king && <PixelIcon name="crown" size={27} />}
                {view.general && <PixelIcon name="star" size={27} />}
                {view.soldier && <PixelIcon name="shield" size={27} color={col} />}
                {view.fighting && <PixelIcon name="swords" size={27} />}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Bar icon="heart" value={view.hp} max={view.maxHp} color="#4f8a2f" text={view.hp + '/' + view.maxHp} />
            {person && <Bar icon="bread" value={view.hunger} max={100} color={hungerColor(view.hunger)} text={view.hunger + '%'} />}
          </div>
          <div className="wb-grid">
            <Slot icon="sword" value={view.damage} title="Damage" />
            <Slot icon="shield" value={view.armor + '%'} title="Armour" />
            <Slot icon="boot" value={view.speed} title="Speed" />
            <Slot icon="cake" value={view.age} title="Age" />
            <Slot icon="clock" value={yearsLeft} title="Years left" />
            <Slot icon="banner" value={realm} color={info.kingdom >= 0 ? col : '#6b6b78'} title="Kingdom" />
          </div>
        </>
      )}

      {shown === 'details' && (
        <div className="wb-lines">
          {info.lines.map((line, i) => <div key={i} className="wb-text">{line}</div>)}
        </div>
      )}

      {shown === 'traits' && person && <TraitsTab view={view} onEdit={onEdit} />}

      {shown === 'powers' && (
        <>
          <div className="wb-btnrow">
            <IconButton icon="heart" label="Heal" onClick={() => onEdit('heal')} />
            <IconButton icon="bread" label="Feed" onClick={() => onEdit('feed')} />
            <IconButton icon="cake" label="+10 years" text="+10" onClick={() => onEdit('older')} />
            <IconButton icon="cake" label="-10 years" text="-10" onClick={() => onEdit('younger')} />
            {hasLifespan && <IconButton icon="clock" label="Longer life" text="+" onClick={() => onEdit('longer')} />}
            {hasLifespan && <IconButton icon="clock" label="Shorter life" text="-" onClick={() => onEdit('shorter')} />}
            <IconButton icon="bolt" label="Smite" danger onClick={() => onEdit('smite')} />
          </div>
          {person && (
            <>
              <div className="wb-text" style={{ fontWeight: 'bold' }}>Weapon</div>
              <div className="wb-btnrow">
                {WEAPONS.map((name, n) => (
                  <IconButton key={name} icon="sword" label={'Hand over a ' + name.toLowerCase()} text={name} onClick={() => onEdit('setweapon', String(n + 1))} />
                ))}
              </div>
              <div className="wb-text" style={{ fontWeight: 'bold' }}>Metal</div>
              <div className="wb-btnrow">
                {METALS.map((name, n) => (
                  <IconButton key={name} icon="shield" label={name + ' arms and armour'} text={name} onClick={() => onEdit('setmetal', String(n))} />
                ))}
                <IconButton icon="scroll" label="Take back what was handed over" text="Reset" onClick={() => onEdit('gearreset')} />
              </div>
              <div style={{ fontSize: 'var(--fs-s, 12px)', lineHeight: 1.3, opacity: 0.75 }}>The weapon and the metal show, and count in a fight, whenever this person is a soldier.</div>
            </>
          )}
        </>
      )}

      {shown === 'kingdom' && info.kingdom >= 0 && (
        <>
          <KingdomPanel kingdom={info.kingdom} stats={stats} section="overview" onEdit={onEdit} onRename={onRename} onJump={onJump} />
          <KingdomPanel kingdom={info.kingdom} stats={stats} section="powers" onEdit={onEdit} onRename={onRename} onJump={onJump} />
        </>
      )}
    </WbWindow>
  );
}
