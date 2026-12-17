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

// The creature window, in the manner of WorldBox: tabs on its left edge (overview, details, powers and, for someone who belongs to a kingdom, the kingdom),
// and in the overview a portrait with the banner of its kingdom, a bar for health and one for hunger, and a grid of icon numbers.
// As in WorldBox, the frame of the portrait is gold for a king and silver for a general.
// The window keeps its tab when the creature is edited: it is refreshed by the creature's number and stays open on the tab it was on.
interface Props {
  info: InspectInfo;
  view: UnitView;
  stats: Stats | null;
  onClose: () => void;
  onEdit: (op: EditOp) => void;
  onRename: () => void;
  onJump: (x: number, y: number) => void;
}

const SCALE = 4;

// the portrait of the creature, drawn by the same code as the map and enlarged without blurring
function portraitUrl(v: UnitView): string {
  const img = unitImage({ kind: v.kind, sex: v.sex, stage: v.stage, role: v.role, look: v.look, color: v.color, frame: 0 });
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

function frameStyle(v: UnitView): CSSProperties {
  const rim = v.king ? '#f2c230' : v.general ? '#c8d0dc' : '#26281f';
  return { width: 18 * SCALE + 12, height: 20 * SCALE + 12, padding: 6, boxSizing: 'border-box', background: 'linear-gradient(#5d8a4a, #3f6a38)', border: '3px solid ' + rim, boxShadow: v.king || v.general ? '0 0 0 2px #26281f' : 'none', position: 'relative', flex: 'none' };
}

function hungerColor(h: number): string {
  return h > 75 ? '#d23a3a' : h > 50 ? '#e8a030' : '#8cc63f';
}

export function UnitWindow({ info, view, stats, onClose, onEdit, onRename, onJump }: Props) {
  const [tab, setTab] = useState('overview');
  const url = useMemo(() => portraitUrl(view), [view.kind, view.sex, view.stage, view.role, view.look, view.color]);
  const person = view.kind < 4;
  const hasLifespan = info.lines.some((line) => line.startsWith('Lifespan'));
  const yearsLeft = Math.max(0, view.maxAge - view.age);
  const col = colorOfKingdom(view.color);
  const tabs: WbTab[] = [
    { id: 'overview', icon: 'eye', label: 'Overview' },
    { id: 'details', icon: 'scroll', label: 'Details' },
    { id: 'powers', icon: 'bolt', label: 'Powers' },
  ];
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
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={frameStyle(view)}>
              <img src={url} alt={KIND_NAMES[view.kind]} style={{ width: 18 * SCALE, height: 20 * SCALE, imageRendering: 'pixelated', display: 'block' }} />
              {info.kingdom >= 0 && (
                <div style={{ position: 'absolute', top: -3, right: -3, background: '#26281f', padding: 3 }}>
                  <PixelIcon name="banner" size={14} color={col} />
                </div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center' }}>
              <div className="wb-slot" style={{ justifyContent: 'center', color: '#f0a030' }}>
                {person && <span style={{ color: view.sex === 0 ? '#5aa0f0' : '#f07ab8', fontSize: 16 }}>{view.sex === 0 ? '\u2642' : '\u2640'}</span>}
                <span>{KIND_NAMES[view.kind]}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {view.king && <PixelIcon name="crown" size={18} />}
                {view.general && <PixelIcon name="star" size={18} />}
                {view.soldier && <PixelIcon name="shield" size={18} color={col} />}
                {view.fighting && <PixelIcon name="swords" size={18} />}
              </div>
            </div>
          </div>
          <Bar icon="heart" value={view.hp} max={view.maxHp} color="#4cbf3f" text={view.hp + '/' + view.maxHp} />
          {person && <Bar icon="bread" value={view.hunger} max={100} color={hungerColor(view.hunger)} text={view.hunger + '%'} />}
          <div className="wb-grid">
            <Slot icon="sword" value={view.damage} title="Damage" />
            <Slot icon="shield" value={view.armor + '%'} title="Armour" />
            <Slot icon="boot" value={view.speed} title="Speed" />
            <Slot icon="cake" value={view.age} title="Age" />
            <Slot icon="clock" value={yearsLeft} title="Years left" />
            <Slot icon="banner" value="" color={info.kingdom >= 0 ? col : '#8a8a8a'} title="Kingdom" />
          </div>
        </>
      )}

      {shown === 'details' && (
        <div className="wb-lines">
          {info.lines.map((line, i) => <div key={i}>{line}</div>)}
        </div>
      )}

      {shown === 'powers' && (
        <div className="wb-btnrow">
          <IconButton icon="heart" label="Heal" onClick={() => onEdit('heal')} />
          <IconButton icon="bread" label="Feed" onClick={() => onEdit('feed')} />
          <IconButton icon="cake" label="+10 years" text="+10" onClick={() => onEdit('older')} />
          <IconButton icon="cake" label="-10 years" text="-10" onClick={() => onEdit('younger')} />
          {hasLifespan && <IconButton icon="clock" label="Longer life" text="+" onClick={() => onEdit('longer')} />}
          {hasLifespan && <IconButton icon="clock" label="Shorter life" text="-" onClick={() => onEdit('shorter')} />}
          <IconButton icon="bolt" label="Smite" danger onClick={() => onEdit('smite')} />
        </div>
      )}

      {shown === 'kingdom' && info.kingdom >= 0 && <KingdomPanel kingdom={info.kingdom} stats={stats} lines={[]} diplomacy={false} onEdit={onEdit} onRename={onRename} onJump={onJump} />}
    </WbWindow>
  );
}
