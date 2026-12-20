import { useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ICONS, PixelIcon } from './pixelIcons';
import { registerMenuIcons } from './menuIcons';
import { WB_CSS, Slot, Bar, IconButton } from './wbWindow';
import { THEMES, themeVars } from './theme';
import { menuIcon, pauseIcon, playIcon, sunIcon, moonIcon, autoIcon, smiteIcon, wreckIcon, handIcon } from './icons';
import { rainIcon, snowIcon, heatIcon, clearSkyIcon, lightningIcon, fireIcon, putOutIcon, meteorIcon, quakeIcon } from './weatherIcons';
import { magnetIcon, editIcon, lawsIcon, boulderIcon, clearResourceIcon, raiseIcon, smoothIcon, islandIcon } from './influenceIcons';
import { buildTools, CATS, CAT_LABEL } from './tools';

// The developer gallery (docs/art-bible.md, section 7): every icon, font and control on the surfaces of the game, at the size it is used and at twice that size,
// so each one can be judged on the phone before it is accepted. It is not part of the game: open the game address with #gallery after it.
// The icons come in three kinds: the letter set of pixelIcons.ts (drawn from rows of letters, mostly 9 by 9), the small pictures drawn in code in icons.ts (12 by 12),
// and the pictures of the weather, influence and dock tools (16 by 16). Each card shows the real size of what it holds.

registerMenuIcons();

const PARCH = '#f3e6c4';
const OAK_PAPER = THEMES.oak.paper;
const WOOD_DARK = '#3a2414';
const INK = '#2a1d14';

// the palette of the art bible: family, dark, mid, light
const BIBLE: [string, string, string, string][] = [
  ['Ink', '#1f1620', '#2a1d14', ''],
  ['Wood', '#3a2414', '#7a5434', '#c79a62'],
  ['Wood extra', '#5a3a22', '#a07344', ''],
  ['Parchment', '#a8895a', '#e6d3a3', '#f3e6c4'],
  ['Green', '#2f5a2a', '#4f8a2f', '#8cc04a'],
  ['Red', '#7a1f1a', '#c2392b', '#e8705a'],
  ['Gold', '#8a5a12', '#d9a62b', '#ffd23a'],
  ['Blue', '#1f3f7a', '#2f6fc0', '#7ab4f0'],
  ['Orange', '#8a4a10', '#c2711c', '#f0a040'],
  ['Purple', '#5a2f7a', '#9a5ac8', ''],
  ['Stone', '#3a3a44', '#6b6b78', '#a8a8b4'],
];

const FONTS: { name: string; family: string }[] = [
  { name: 'Courier New (the old font)', family: "'Courier New',monospace" },
  { name: 'Pixelify Sans', family: "'Pixelify Sans',monospace" },
  { name: 'Silkscreen', family: "'Silkscreen',monospace" },
];

type Maker = [string, () => string];

const CANVAS_ICONS: Maker[] = [
  ['menu', menuIcon], ['pause', pauseIcon], ['play', playIcon], ['sun', sunIcon], ['moon', moonIcon], ['auto', autoIcon], ['smite', smiteIcon], ['wreck', wreckIcon], ['hand', handIcon],
];

const WEATHER_ICONS: Maker[] = [
  ['rain', rainIcon], ['snow', snowIcon], ['heat', heatIcon], ['clear sky', clearSkyIcon], ['lightning', lightningIcon], ['fire', fireIcon], ['put out', putOutIcon], ['meteor', meteorIcon], ['quake', quakeIcon],
];

const INFLUENCE_ICONS: Maker[] = [
  ['magnet', magnetIcon], ['edit', editIcon], ['laws', lawsIcon], ['boulder (gold)', () => boulderIcon('#ffd23a', '#fff4a8', '#c4901a')], ['clear resource', clearResourceIcon],
  ['raise', () => raiseIcon(true)], ['lower', () => raiseIcon(false)], ['smooth', smoothIcon], ['island', islandIcon],
];

function lum(hex: string): number {
  const v = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function ratio(a: string, b: string): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

interface Art {
  rows: string[];
  palette: Record<string, string>;
}

// what is wrong with an icon of the letter set, by the rules of the art bible
function problems(a: Art): string[] {
  const out: string[] = [];
  const w = a.rows[0].length;
  if (a.rows.some((r) => r.length !== w)) out.push('rows differ in width');
  const used = new Set(a.rows.join('').split(''));
  used.forEach((c) => {
    if (c !== '.' && c !== 'c' && !a.palette[c]) out.push('no color for ' + c);
  });
  if (w !== 16 || a.rows.length !== 16) out.push('not 16x16');
  const dark = Object.keys(a.palette).some((k) => a.palette[k].toLowerCase() === '#1f1620' || a.palette[k].toLowerCase() === '#2a1f2d');
  if (!dark) out.push('no ink outline');
  return out;
}

const tabStyle: CSSProperties = { minHeight: 48, padding: '0 16px', border: '2px solid #1f1620', color: PARCH, background: '#7a5434', fontWeight: 700, fontSize: 14, fontFamily: "'Courier New',monospace", cursor: 'pointer' };

function Pad({ bg, children }: { bg: string; children: ReactNode }) {
  return <div style={{ background: bg, padding: 8, border: '2px solid #1f1620', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, minHeight: 24 }}>{children}</div>;
}

function IconCell({ name }: { name: string }) {
  const art = ICONS[name] as Art;
  const w = art.rows[0].length;
  const colors = Object.keys(art.palette).length;
  const bad = problems(art);
  return (
    <div style={{ background: '#4a3322', border: '2px solid #1f1620', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Pad bg={PARCH}><PixelIcon name={name} size={w} /></Pad>
        <Pad bg={PARCH}><PixelIcon name={name} size={w * 2} /></Pad>
        <Pad bg={WOOD_DARK}><PixelIcon name={name} size={w * 2} /></Pad>
      </div>
      <div style={{ fontSize: 12, color: PARCH }}>{name} - {w}x{art.rows.length}, {colors} colors</div>
      {bad.length > 0 && <div style={{ fontSize: 11, color: '#e8705a' }}>{bad.join('; ')}</div>}
    </div>
  );
}

// a picture made in code (a data address), shown at its real size, at twice that on parchment, and at twice that on dark wood; its size is read from the picture itself
function PicCell({ name, src }: { name: string; src: string }) {
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const img = (scale: number) => (
    <img
      alt=""
      src={src}
      onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
      style={{ display: 'block', imageRendering: 'pixelated', width: size[0] ? size[0] * scale : undefined, height: size[1] ? size[1] * scale : undefined }}
    />
  );
  const off = size[0] !== 0 && (size[0] !== 16 || size[1] !== 16);
  return (
    <div style={{ background: '#4a3322', border: '2px solid #1f1620', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Pad bg={PARCH}>{img(1)}</Pad>
        <Pad bg={PARCH}>{img(2)}</Pad>
        <Pad bg={WOOD_DARK}>{img(2)}</Pad>
      </div>
      <div style={{ fontSize: 12, color: PARCH }}>{name} - {size[0]}x{size[1]}</div>
      {off && <div style={{ fontSize: 11, color: '#e8705a' }}>not 16x16</div>}
    </div>
  );
}

function group(name: string): string {
  if (name.startsWith('trait')) return 'traits';
  if (name.startsWith('gene')) return 'genes';
  return 'interface';
}

const PIC_GROUPS: Record<string, Maker[]> = { canvas: CANVAS_ICONS, weather: WEATHER_ICONS, influence: INFLUENCE_ICONS };

function IconsTab() {
  const [g, setG] = useState('interface');
  const names = Object.keys(ICONS).filter((n) => group(n) === g);
  const all = Object.keys(ICONS);
  const on16 = all.filter((n) => problems(ICONS[n] as Art).indexOf('not 16x16') < 0).length;
  const tools = useMemo(() => buildTools(), []);
  const btn = (id: string, label: string) => (
    <button key={id} onClick={() => setG(id)} style={{ ...tabStyle, background: g === id ? '#d9a62b' : '#7a5434', color: g === id ? INK : PARCH }}>{label}</button>
  );
  const grid = (children: ReactNode) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: 8 }}>{children}</div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ color: PARCH, fontSize: 14 }}>{all.length} icons in the letter set, {on16} of them on the 16x16 grid of the art bible. Interface, Traits and Genes are that set. Drawn in code, Weather, Influence and Dock tools are pictures made in code, and each card shows the real size of its picture. Each card shows 1x on parchment, 2x on parchment and 2x on dark wood.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {btn('interface', 'Interface')}
        {btn('traits', 'Traits')}
        {btn('genes', 'Genes')}
        {btn('canvas', 'Drawn in code')}
        {btn('weather', 'Weather')}
        {btn('influence', 'Influence')}
        {btn('dock', 'Dock tools')}
      </div>
      {(g === 'interface' || g === 'traits' || g === 'genes') && grid(names.map((n) => <IconCell key={n} name={n} />))}
      {PIC_GROUPS[g] && grid(PIC_GROUPS[g].map(([name, fn]) => <PicCell key={name} name={name} src={fn()} />))}
      {g === 'dock' &&
        CATS.map((c) => (
          <div key={c} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ color: '#ffd23a', fontWeight: 700, fontSize: 14 }}>{CAT_LABEL[c]} - {tools[c].length} tools</div>
            {grid(tools[c].map((t) => <PicCell key={t.id} name={t.label} src={t.icon} />))}
          </div>
        ))}
    </div>
  );
}

const SURFACES: [string, string, string][] = [
  ['Parchment (bible)', PARCH, INK],
  ['Paper (oak, now)', OAK_PAPER, THEMES.oak.ink],
  ['Dark wood', WOOD_DARK, '#ffd23a'],
];

function FontsTab() {
  const [s, setS] = useState(0);
  const [name, bg, fg] = SURFACES[s];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <button onClick={() => setS((s + 1) % SURFACES.length)} style={{ ...tabStyle, alignSelf: 'flex-start', background: '#d9a62b', color: INK }}>Surface: {name}</button>
      {FONTS.map((f) => (
        <div key={f.name} style={{ background: bg, color: fg, border: '4px solid #1f1620', padding: 16, display: 'flex', flexDirection: 'column', gap: 8, fontFamily: f.family }}>
          <div style={{ fontSize: 12, opacity: 0.7, fontFamily: "'Courier New',monospace" }}>{f.name}</div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>Rarok the Brave</div>
          <div style={{ fontSize: 16 }}>A soldier of Northmark. Carries a copper sword and walks to the farm.</div>
          <div style={{ fontSize: 14 }}>Fourteen pixels: he is hungry, but the harvest is two days away.</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>HP 40/40 - Age 23 - Gold 1,250</div>
          <div style={{ fontSize: 14 }}>Speed 1.4 | Armor 46% | Years left 57 | 0123456789</div>
          <div style={{ fontSize: 14 }}>HP AGE DMG ARMOR SPEED KINGDOM</div>
          <div style={{ fontSize: 14 }}>The quick brown fox jumps over the lazy dog.</div>
        </div>
      ))}
      <div style={{ color: PARCH, fontSize: 14 }}>The game uses Pixelify Sans for text and Silkscreen for labels (docs/fonts.md). The sizes here are plain CSS sizes, not the snapped ones of the game.</div>
    </div>
  );
}

function ColorsTab() {
  const o = THEMES.oak;
  const pairs: [string, string, string][] = [
    ['ink on paper', o.ink, o.paper],
    ['ink on paper dark', o.ink, o.paperDark],
    ['num on paper', o.num, o.paper],
    ['title on wood', o.title, o.wood],
    ['white on wood dark', '#ffffff', o.woodDark],
    ['white on green bar', '#ffffff', '#4f8a2f'],
    ['white on orange bar', '#ffffff', '#d98a2b'],
    ['white on red bar', '#ffffff', '#c2392b'],
  ];
  const sw = (hex: string) => (
    <div key={hex} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ width: 28, height: 28, background: hex, border: '2px solid #1f1620' }} />
      <span style={{ fontSize: 13, color: PARCH }}>{hex}</span>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ color: PARCH, fontSize: 14 }}>The palette of the art bible: dark, mid and light of each family.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 8 }}>
        {BIBLE.map(([fam, d, m, l]) => (
          <div key={fam} style={{ background: '#4a3322', border: '2px solid #1f1620', padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ color: '#ffd23a', fontWeight: 700, fontSize: 14 }}>{fam}</div>
            {[d, m, l].filter((x) => x).map(sw)}
          </div>
        ))}
      </div>
      <div style={{ color: PARCH, fontSize: 14 }}>The oak theme the game uses now, colour by colour:</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 8 }}>
        {(Object.keys(o) as (keyof typeof o)[]).map((k) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, background: o[k], border: '2px solid #1f1620' }} />
            <span style={{ fontSize: 13, color: PARCH }}>{k} {o[k]}</span>
          </div>
        ))}
      </div>
      <div style={{ color: PARCH, fontSize: 14 }}>Contrast of the pairs the windows use (4.5 or more is good for text):</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {pairs.map(([n, a, b]) => {
          const r = ratio(a, b);
          return (
            <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ background: b, color: a, padding: '4px 8px', border: '2px solid #1f1620', minWidth: 56, textAlign: 'center', fontWeight: 700 }}>Aa 12</div>
              <span style={{ fontSize: 13, color: r >= 4.5 ? '#8cc04a' : '#e8705a' }}>{r.toFixed(1)} to 1 - {n}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ControlsTab() {
  return (
    <div style={{ ...themeVars(), display: 'flex', flexDirection: 'column', gap: 16 }}>
      <style>{WB_CSS}</style>
      <div className="wb-card">
        <div className="wb-head"><span>Rarok the Brave</span><button className="wb-x" aria-label="Close">x</button></div>
        <div className="wb-tabs">
          {['eye', 'scroll', 'bolt', 'banner'].map((n, i) => (
            <button key={n} className={'wb-tab' + (i === 0 ? ' on' : '')} aria-label={n}><PixelIcon name={n} size={27} /></button>
          ))}
        </div>
        <div className="wb-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Bar icon="heart" value={40} max={40} color="#4f8a2f" text="40/40" />
            <Bar icon="bread" value={60} max={100} color="#d98a2b" text="60%" />
            <Bar icon="bread" value={90} max={100} color="#c2392b" text="90%" />
          </div>
          <div className="wb-grid">
            <Slot icon="sword" value="4.4" />
            <Slot icon="shield" value="46%" />
            <Slot icon="boot" value="1.4" />
          </div>
          <div className="wb-btnrow">
            <IconButton icon="heart" label="Heal" onClick={() => undefined} />
            <IconButton icon="cake" label="+10 years" text="+10" onClick={() => undefined} />
            <IconButton icon="bolt" label="Smite" danger onClick={() => undefined} />
          </div>
          <div className="wb-row"><PixelIcon name="crown" size={18} /><span className="name">A row with a long name that has to be cut at the end of the line</span><span>12</span></div>
          <div className="wb-text">A text box: the details of a creature or a kingdom, a line of two or three sentences in the body font.</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {[1, -1, 0].map((tone) => (
          <span key={tone} style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: THEMES.oak.paperDark, border: '3px solid ' + (tone > 0 ? '#4f8a2f' : tone < 0 ? '#c2392b' : '#8a8a8a'), boxShadow: 'var(--bv-raised)' }}>
            <PixelIcon name="trait0" size={18} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function Gallery({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState('fonts');
  const t = (id: string, label: string) => (
    <button key={id} onClick={() => setTab(id)} style={{ ...tabStyle, flex: 1, background: tab === id ? '#d9a62b' : '#7a5434', color: tab === id ? INK : PARCH }}>{label}</button>
  );
  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: '#2a1d14', padding: 16, zIndex: 50, fontFamily: "'Courier New',monospace" }}>
      <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={onBack} style={tabStyle}>Back</button>
          <div style={{ color: '#ffd23a', fontWeight: 700, fontSize: 18 }}>Pixelworld gallery</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {t('fonts', 'Fonts')}
          {t('icons', 'Icons')}
          {t('colors', 'Colors')}
          {t('controls', 'Controls')}
        </div>
        {tab === 'fonts' && <FontsTab />}
        {tab === 'icons' && <IconsTab />}
        {tab === 'colors' && <ColorsTab />}
        {tab === 'controls' && <ControlsTab />}
      </div>
    </div>
  );
}
