import type { CSSProperties } from 'react';
import type { KingdomInfo, PlotView, Stats, WarView } from '../shared/protocol';
import { KINGDOM_COLORS } from '../shared/constants';
import { PixelIcon } from './pixelIcons';

// The Wars page, in the colours of the theme. Every war going on is a card with the two kingdoms on either side of crossed swords, and under each the dead and the soldiers left;
// the clock shows how long the war has lasted, and a bar under a kingdom fills in the colour of the enemy as that enemy takes its village.
// Every war being plotted is a card with a dagger and a bar that fills until the war is declared.
// Tapping a kingdom flies you to it. A white flag ends a war and a cross stops a plot. The text sizes are those of type.ts.
// Its colors are those of the palette of docs/art-bible.md (the colors of the kingdoms themselves are the game's own).
export interface WarsPanelProps {
  stats: Stats | null;
  onJump: (x: number, y: number) => void;
  onOp: (op: 'peace' | 'stopplot', a: number, b: number) => void;
}

function find(list: KingdomInfo[], id: number): KingdomInfo | null {
  for (const k of list) if (k.id === id) return k;
  return null;
}

function colorOf(k: KingdomInfo | null): string {
  return k ? KINGDOM_COLORS[k.color % KINGDOM_COLORS.length] : '#6b6b78';
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

const card: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };
const row: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 };
const side: CSSProperties = { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left', background: 'none', border: 'none', color: 'inherit', font: 'inherit', padding: 4, cursor: 'pointer' };
const stat: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--fs-s, 12px)', color: 'var(--wb-num)', fontWeight: 'bold' };
const nameStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, fontWeight: 'bold', fontSize: 'var(--fs-m, 16px)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' };
const barBack: CSSProperties = { display: 'block', width: '100%', height: 8, background: 'var(--wb-paper-line)' };

interface SideProps {
  k: KingdomInfo | null;
  dead: number;
  army: number;
  // how far the enemy has come in taking this kingdom's village (0 to 100), and in whose colour
  threat?: number;
  threatColor?: string;
  right?: boolean;
  onJump: (x: number, y: number) => void;
}

function Side(p: SideProps) {
  const k = p.k;
  const threat = p.threat || 0;
  return (
    <button style={{ ...side, alignItems: p.right ? 'flex-end' : 'flex-start' }} aria-label={k ? k.name : ''} onClick={() => { if (k) p.onJump(k.x, k.y); }}>
      <span style={nameStyle}>
        <PixelIcon name="banner" size={18} color={colorOf(k)} />
        {k ? k.name : '?'}
      </span>
      <span style={stat}>
        <PixelIcon name="skull" size={18} />
        {p.dead}
        <PixelIcon name="shield" size={18} color={colorOf(k)} />
        {p.army}
      </span>
      {threat > 0 && (
        <span style={barBack}>
          <span style={{ display: 'block', width: threat + '%', height: '100%', background: p.threatColor || '#c2392b' }} />
        </span>
      )}
    </button>
  );
}

function WarCard(p: { war: WarView; list: KingdomInfo[]; onJump: WarsPanelProps['onJump']; onOp: WarsPanelProps['onOp'] }) {
  const w = p.war;
  const ka = find(p.list, w.a);
  const kb = find(p.list, w.b);
  return (
    <div className="wb-text" style={card}>
      <div style={row}>
        <Side k={ka} dead={w.deadA} army={w.armyA} threat={w.captureBA} threatColor={colorOf(kb)} onJump={p.onJump} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <PixelIcon name="swords" size={27} />
          <span style={stat}>
            <PixelIcon name="clock" size={18} />
            {clock(w.seconds)}
          </span>
        </div>
        <Side k={kb} dead={w.deadB} army={w.armyB} threat={w.captureAB} threatColor={colorOf(ka)} right onJump={p.onJump} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button className="wb-btn" aria-label="End the war" onClick={() => p.onOp('peace', w.a, w.b)}>
          <PixelIcon name="banner" size={18} color="#ffffff" />
        </button>
      </div>
    </div>
  );
}

function PlotCard(p: { plot: PlotView; list: KingdomInfo[]; onJump: WarsPanelProps['onJump']; onOp: WarsPanelProps['onOp'] }) {
  const pl = p.plot;
  const from = find(p.list, pl.from);
  const to = find(p.list, pl.to);
  return (
    <div className="wb-text" style={card}>
      <div style={row}>
        <Side k={from} dead={0} army={0} onJump={p.onJump} />
        <PixelIcon name="dagger" size={27} />
        <Side k={to} dead={0} army={0} right onJump={p.onJump} />
      </div>
      <div style={row}>
        <div style={{ flex: 1, height: 12, background: 'var(--wb-paper-line)' }}>
          <div style={{ width: Math.round(pl.progress * 100) + '%', height: '100%', background: colorOf(from) }} />
        </div>
        <button className="wb-btn" aria-label="Stop the plot" onClick={() => p.onOp('stopplot', pl.from, pl.to)}>x</button>
      </div>
    </div>
  );
}

export function WarsPanel(p: WarsPanelProps) {
  const list = p.stats ? p.stats.list : [];
  const wars = p.stats && p.stats.wars ? p.stats.wars : [];
  const plots = p.stats && p.stats.plots ? p.stats.plots : [];
  if (wars.length === 0 && plots.length === 0) {
    // nothing to show: a dimmed flag means peace
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 24, opacity: 0.6 }} aria-label="No wars">
        <PixelIcon name="banner" size={49} color="#7a5434" />
      </div>
    );
  }
  return (
    <>
      {plots.map((pl) => (
        <PlotCard key={'p' + pl.from + '_' + pl.to} plot={pl} list={list} onJump={p.onJump} onOp={p.onOp} />
      ))}
      {wars.map((w) => (
        <WarCard key={'w' + w.a + '_' + w.b} war={w} list={list} onJump={p.onJump} onOp={p.onOp} />
      ))}
    </>
  );
}
