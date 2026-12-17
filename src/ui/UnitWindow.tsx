import { useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { KINGDOM_COLORS, KIND_NAMES } from '../shared/constants';
import type { EditOp, InspectInfo, UnitView } from '../shared/protocol';
import { unitImage } from '../render/art/units';
import { ca, cr, cg, cb } from '../render/art/color';
import { PixelIcon } from './pixelIcons';

// The creature window, in the manner of WorldBox. A portrait in a frame with the banner of its kingdom; a bar for health and one for hunger;
// a grid of icon stats (damage, armour, speed, age, years left) with only numbers; badges for a king, a general, a soldier and a fight;
// and three tabs of icons on top: the overview, the details as text, and the powers of a god (heal, feed, age, lifespan, smite).
interface Props {
  info: InspectInfo;
  view: UnitView;
  onClose: () => void;
  onEdit: (op: EditOp) => void;
  onRename: () => void;
}

const SCALE = 4;

function colorOf(color: number): string {
  return color >= 0 && color < KINGDOM_COLORS.length ? KINGDOM_COLORS[color] : '#8a8a8a';
}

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

const frame: CSSProperties = { width: 18 * SCALE + 12, height: 20 * SCALE + 12, padding: 6, boxSizing: 'border-box', background: 'linear-gradient(#5d8a4a, #3f6a38)', border: '3px solid #2a1f2d', position: 'relative', flex: 'none' };
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 };
const cell: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '4px 6px', background: 'rgba(42,31,45,.55)', border: '2px solid #2a1f2d', fontWeight: 'bold', fontSize: 13 };
const barBox: CSSProperties = { position: 'relative', flex: 1, height: 16, background: '#2a1f2d', border: '2px solid #2a1f2d', boxSizing: 'content-box' };
const barText: CSSProperties = { position: 'absolute', left: 0, right: 0, top: 0, textAlign: 'center', fontSize: 11, lineHeight: '16px', fontWeight: 'bold', color: '#fff', textShadow: '1px 1px 0 #2a1f2d' };

function Bar(p: { icon: string; value: number; max: number; color: string; text: string }) {
  const share = p.max > 0 ? Math.max(0, Math.min(1, p.value / p.max)) : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <PixelIcon name={p.icon} size={16} />
      <div style={barBox}>
        <div style={{ width: Math.round(share * 100) + '%', height: '100%', background: p.color }} />
        <div style={barText}>{p.text}</div>
      </div>
    </div>
  );
}

function Stat(p: { icon: string; value: ReactNode; color?: string }) {
  return (
    <div style={cell}>
      <PixelIcon name={p.icon} size={16} color={p.color} />
      <span>{p.value}</span>
    </div>
  );
}

function hungerColor(h: number): string {
  return h > 75 ? '#d23a3a' : h > 50 ? '#e8a030' : '#8cc63f';
}

export function UnitWindow({ info, view, onClose, onEdit, onRename }: Props) {
  const [tab, setTab] = useState<'overview' | 'details' | 'powers'>('overview');
  const url = useMemo(() => portraitUrl(view), [view.kind, view.sex, view.stage, view.role, view.look, view.color]);
  const person = view.kind < 4;
  const hasLifespan = info.lines.some((line) => line.startsWith('Lifespan'));
  const yearsLeft = Math.max(0, view.maxAge - view.age);
  const power = (op: EditOp, icon: string, label: string, extra?: string, danger?: boolean) => (
    <button key={op} className={'px-btn' + (danger ? ' danger' : '')} aria-label={label} title={label} onClick={() => onEdit(op)} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <PixelIcon name={icon} size={16} />
      {extra && <span style={{ fontSize: 12, fontWeight: 'bold' }}>{extra}</span>}
    </button>
  );
  const tabButton = (id: 'overview' | 'details' | 'powers', icon: string, label: string) => (
    <button key={id} className={'px-btn sq' + (tab === id ? ' on' : '')} aria-label={label} title={label} onClick={() => setTab(id)}>
      <PixelIcon name={icon} size={16} />
    </button>
  );
  return (
    <div className="inspect px-panel">
      <button className="px-btn sq close" aria-label="Close" onClick={onClose}>x</button>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 6, paddingRight: 36 }}>
        {view.king && <PixelIcon name="crown" size={18} />}
        {view.general && <PixelIcon name="star" size={16} />}
        <b style={{ fontSize: 16 }}>{info.title}</b>
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
        {tabButton('overview', 'eye', 'Overview')}
        {tabButton('details', 'scroll', 'Details')}
        {tabButton('powers', 'bolt', 'Powers')}
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={frame}>
              <img src={url} alt={KIND_NAMES[view.kind]} style={{ width: 18 * SCALE, height: 20 * SCALE, imageRendering: 'pixelated', display: 'block' }} />
              {info.kingdom >= 0 && (
                <div style={{ position: 'absolute', top: -3, right: -3, background: '#2a1f2d', padding: 3 }}>
                  <PixelIcon name="banner" size={12} color={colorOf(view.color)} />
                </div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center' }}>
              <div style={{ ...cell, justifyContent: 'center' }}>
                {person && <span style={{ color: view.sex === 0 ? '#5aa0f0' : '#f07ab8', fontSize: 16 }}>{view.sex === 0 ? '\u2642' : '\u2640'}</span>}
                <span>{KIND_NAMES[view.kind]}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {view.king && <PixelIcon name="crown" size={20} />}
                {view.general && <PixelIcon name="star" size={18} />}
                {view.soldier && <PixelIcon name="shield" size={16} color={colorOf(view.color)} />}
                {view.fighting && <PixelIcon name="swords" size={18} />}
              </div>
            </div>
          </div>
          <Bar icon="heart" value={view.hp} max={view.maxHp} color="#4cbf3f" text={view.hp + '/' + view.maxHp} />
          {person && <Bar icon="bread" value={view.hunger} max={100} color={hungerColor(view.hunger)} text={view.hunger + '%'} />}
          <div style={grid}>
            <Stat icon="sword" value={view.damage} />
            <Stat icon="shield" value={view.armor + '%'} />
            <Stat icon="boot" value={view.speed} />
            <Stat icon="cake" value={view.age} />
            <Stat icon="clock" value={yearsLeft} />
            {info.kingdom >= 0 ? <Stat icon="banner" value={''} color={colorOf(view.color)} /> : <Stat icon="banner" value={''} color="#8a8a8a" />}
          </div>
        </div>
      )}

      {tab === 'details' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {info.lines.map((line, i) => <div key={i}>{line}</div>)}
        </div>
      )}

      {tab === 'powers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {power('heal', 'heart', 'Heal')}
            {power('feed', 'bread', 'Feed')}
            {power('older', 'cake', '+10 years', '+10')}
            {power('younger', 'cake', '-10 years', '-10')}
            {hasLifespan && power('longer', 'clock', 'Longer life', '+')}
            {hasLifespan && power('shorter', 'clock', 'Shorter life', '-')}
            {power('smite', 'bolt', 'Smite', undefined, true)}
          </div>
          {info.kingdom >= 0 && (
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <button className="px-btn" onClick={onRename}>Rename realm</button>
              <button className="px-btn" onClick={() => onEdit('gift')}>Gift supplies</button>
              <button className="px-btn" onClick={() => onEdit('teach')}>Teach</button>
              <button className="px-btn" onClick={() => onEdit('tax')}>Change taxes</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
