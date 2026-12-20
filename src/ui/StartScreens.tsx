import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MAP_SIZES } from '../shared/constants';
import type { MapSizeName, TerrainStyle } from '../shared/constants';
import type { GenOptions, SaveData, SaveMeta } from '../shared/protocol';
import { parseSeed } from '../sim/rng';
import { generateWorld } from '../sim/worldgen';
import { terrainBaseColor } from '../render/art/terrain';
import { getSave, listSaves } from '../save/storage';
import type { Settings } from '../save/settings';
import type { StartConfig } from './Game';
import { PixelIcon } from './pixelIcons';
import { registerMenuIcons } from './menuIcons';
import { MENU_CSS, MSection, MSeg, MenuSettings } from './MenuPanels';
import { themeVars } from './theme';

registerMenuIcons();

// The screens before the game, in the colours of the theme and on the same 8-pixel grid as the windows: the title, the new world, the saved worlds and the settings.
// A screen is a 64-pixel bar with a back button and the title, a body that scrolls (one column, at most 480 pixels wide, 16 pixels from the edges, 16 pixels between its groups),
// and, where there is one main action, a footer with its button. Buttons are 48 pixels high, and the main ones 64.
// The few rules of the .wb-btn button are repeated here because the windows that normally bring them are not on these screens.
// The text is in the pixel fonts at the sizes of type.ts; the logo is in Silkscreen. The buttons are raised and the text box is sunken (the bevel of theme.ts).
const START_CSS = `
.ss-screen{position:fixed;inset:0;display:flex;flex-direction:column;background:var(--wb-wood-dark);color:var(--wb-ink);font-family:var(--font-body,'Courier New',monospace);-webkit-font-smoothing:none;text-rendering:optimizeSpeed}
.ss-head{flex:none;display:flex;align-items:center;gap:8px;padding:8px;padding-top:calc(8px + env(safe-area-inset-top,0px));background:var(--wb-wood);border-bottom:4px solid var(--wb-wood-dark)}
.ss-head h1{flex:1;margin:0;text-align:center;font-size:var(--fs-l,20px);color:var(--wb-title)}
.ss-spacer{flex:none;width:48px}
.ss-body{flex:1;min-height:0;overflow-y:auto;padding:16px}
.ss-col{max-width:480px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
.ss-card{display:flex;flex-direction:column;gap:16px;padding:16px;background:var(--wb-paper);border:4px solid var(--wb-wood);box-shadow:0 0 0 2px var(--wb-wood-dark)}
.ss-foot{flex:none;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));background:var(--wb-wood);border-top:4px solid var(--wb-wood-dark)}
.ss-foot .ss-col{gap:0}
.ss-label{font-weight:bold;font-size:var(--fs-m,16px)}
.ss-input{flex:1;min-width:0;height:48px;padding:0 12px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-sunk,none);color:var(--wb-ink);font-weight:bold;font-size:var(--fs-m,16px);font-family:inherit}
.ss-row{display:flex;gap:8px}
.ss-preview{display:block;margin:0 auto;width:288px;height:288px;max-width:100%;image-rendering:pixelated;border:4px solid var(--wb-wood);box-shadow:0 0 0 2px var(--wb-wood-dark)}
.ss-title{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:24px 16px calc(24px + env(safe-area-inset-bottom,0px))}
.ss-logo{display:flex;flex-direction:column;align-items:center;font-weight:bold;font-family:var(--font-label,'Courier New',monospace);font-size:var(--fs-logo,56px);line-height:1.1;letter-spacing:4px;color:var(--wb-gold);text-shadow:4px 4px 0 var(--wb-wood),-2px 0 0 var(--wb-wood-dark),2px 0 0 var(--wb-wood-dark),0 -2px 0 var(--wb-wood-dark),0 2px 0 var(--wb-wood-dark)}
.ss-tag{max-width:320px;margin:0;text-align:center;font-size:var(--fs-m,16px);line-height:1.4;color:var(--wb-paper)}
.ss-menu{width:100%;max-width:320px;display:flex;flex-direction:column;gap:16px}
.wb-btn{min-width:48px;height:48px;padding:0 12px;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--wb-wood);border:2px solid var(--wb-wood-dark);box-shadow:var(--bv-raised,inset 0 -4px 0 rgba(0,0,0,.25));color:var(--wb-title);font-weight:bold;font-size:var(--fs-m,16px);font-family:inherit;cursor:pointer}
.wb-btn:active{transform:translateY(2px);box-shadow:var(--bv-pressed,none)}
.wb-btn.wide{width:100%;justify-content:flex-start}
.wb-btn.big{height:64px;font-size:var(--fs-l,20px);justify-content:center}
.wb-btn.primary{background:var(--wb-accent);color:#fff}
.ss-slotnums{display:flex;flex-wrap:wrap;gap:8px 16px;color:var(--wb-num);font-weight:bold}
.ss-chip{display:flex;align-items:center;gap:4px}
`;

type Screen = 'title' | 'new' | 'saves' | 'settings';

type LandChoice = 'less' | 'usual' | 'more';
type OreChoice = 'none' | 'usual' | 'rich';
type AnimalChoice = 'none' | 'usual' | 'many';
type StartChoice = 'generated' | 'empty ocean' | 'empty meadow';

const LAND_VALUE: Record<LandChoice, number> = { less: 0.7, usual: 1, more: 1.3 };
const ORE_VALUE: Record<OreChoice, number> = { none: 0, usual: 1, rich: 2 };
const ANIMAL_VALUE: Record<AnimalChoice, number> = { none: 0, usual: 1, many: 2 };
const START_VALUE: Record<StartChoice, 'none' | 'ocean' | 'grass'> = { generated: 'none', 'empty ocean': 'ocean', 'empty meadow': 'grass' };

function ScreenFrame({ title, onBack, footer, children }: { title: string; onBack: () => void; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="ss-screen" style={themeVars()}>
      <style>{MENU_CSS}</style>
      <style>{START_CSS}</style>
      <header className="ss-head">
        <button className="wb-btn" aria-label="Back" title="Back" onClick={onBack}>&lt;</button>
        <h1>{title}</h1>
        <span className="ss-spacer" />
      </header>
      <div className="ss-body">
        <div className="ss-col">{children}</div>
      </div>
      {footer && (
        <footer className="ss-foot">
          <div className="ss-col">{footer}</div>
        </footer>
      )}
    </div>
  );
}

function Preview({ seed, style, size, options }: { seed: number; style: TerrainStyle; size: number; options: GenOptions }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = [options.land, options.ores, options.animals, options.blank].join('/');
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = generateWorld(seed, size, style, options).tiles;
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const col = terrainBaseColor(g.type[i]);
      img.data[i * 4] = col & 255;
      img.data[i * 4 + 1] = (col >> 8) & 255;
      img.data[i * 4 + 2] = (col >> 16) & 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [seed, style, size, key]);
  return <canvas ref={ref} className="ss-preview" />;
}

export function TitleScreen({ go }: { go: (s: Screen) => void }) {
  return (
    <div className="ss-screen" style={themeVars()}>
      <style>{START_CSS}</style>
      <div className="ss-title">
        <div className="ss-logo">
          <span>PIXEL</span>
          <span>WORLD</span>
        </div>
        <p className="ss-tag">Be a god. Watch kingdoms rise, build castles and fall.</p>
        <div className="ss-menu">
          <button className="wb-btn big primary" onClick={() => go('new')}>
            <PixelIcon name="banner" size={18} color="#ffffff" />
            New World
          </button>
          <button className="wb-btn big" onClick={() => go('saves')}>
            <PixelIcon name="disk" size={18} />
            Continue
          </button>
          <button className="wb-btn big" onClick={() => go('settings')}>
            <PixelIcon name="gear" size={18} />
            Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function NewWorldScreen({ onStart, onBack }: { onStart: (c: StartConfig) => void; onBack: () => void }) {
  const [size, setSize] = useState<MapSizeName>('medium');
  const [style, setStyle] = useState<TerrainStyle>('continents');
  const [seedText, setSeedText] = useState(String(Math.floor(Math.random() * 1e6)));
  const [land, setLand] = useState<LandChoice>('usual');
  const [ores, setOres] = useState<OreChoice>('usual');
  const [animals, setAnimals] = useState<AnimalChoice>('usual');
  const [startFrom, setStartFrom] = useState<StartChoice>('generated');
  const seed = parseSeed(seedText);
  const options: GenOptions = { land: LAND_VALUE[land], ores: ORE_VALUE[ores], animals: ANIMAL_VALUE[animals], blank: START_VALUE[startFrom] };
  const blank = startFrom !== 'generated';
  return (
    <ScreenFrame
      title="New World"
      onBack={onBack}
      footer={
        <button className="wb-btn big primary" onClick={() => onStart({ mode: 'new', seed, size: MAP_SIZES[size], style, options })}>
          Create world
        </button>
      }
    >
      <Preview seed={seed} style={style} size={96} options={options} />
      <div className="ss-card">
        <MSection title="Map">
          <span className="ss-label">Size</span>
          <MSeg<MapSizeName> options={['small', 'medium', 'large']} labels={['Small', 'Medium', 'Large']} value={size} onChange={setSize} />
          <span className="ss-label">Terrain</span>
          <MSeg<TerrainStyle> options={['continents', 'islands', 'pangaea']} labels={['Continents', 'Islands', 'Pangaea']} value={style} onChange={setStyle} />
          <span className="ss-label">Start from</span>
          <MSeg<StartChoice> options={['generated', 'empty ocean', 'empty meadow']} labels={['World', 'Ocean', 'Meadow']} value={startFrom} onChange={setStartFrom} />
          {blank && <p className="wb-hint">An empty map is a blank page: use the Terrain tab to raise land, stamp islands and paint ores, then add people.</p>}
        </MSection>
      </div>
      <div className="ss-card">
        <MSection title="World options">
          <span className="ss-label">Land</span>
          <MSeg<LandChoice> options={['less', 'usual', 'more']} labels={['Less', 'Usual', 'More']} value={land} onChange={setLand} />
          <span className="ss-label">Ores</span>
          <MSeg<OreChoice> options={['none', 'usual', 'rich']} labels={['None', 'Usual', 'Rich']} value={ores} onChange={setOres} />
          <span className="ss-label">Animals</span>
          <MSeg<AnimalChoice> options={['none', 'usual', 'many']} labels={['None', 'Usual', 'Many']} value={animals} onChange={setAnimals} />
        </MSection>
      </div>
      <div className="ss-card">
        <MSection title="Seed">
          <div className="ss-row">
            <input className="ss-input" value={seedText} onChange={(e) => setSeedText(e.target.value)} />
            <button className="wb-btn" onClick={() => setSeedText(String(Math.floor(Math.random() * 1e6)))}>Random</button>
          </div>
          <p className="wb-hint">The same seed, size, terrain and options always make the same world.</p>
        </MSection>
      </div>
    </ScreenFrame>
  );
}

export function SavesScreen({ onLoad, onBack }: { onLoad: (d: SaveData) => void; onBack: () => void }) {
  const [list, setList] = useState<SaveMeta[] | null>(null);
  useEffect(() => {
    listSaves().then(setList).catch(() => setList([]));
  }, []);
  return (
    <ScreenFrame title="Saved worlds" onBack={onBack}>
      {list === null && <p className="wb-hint">Loading...</p>}
      {list && list.length === 0 && <p className="wb-hint">No saved worlds yet.</p>}
      {list &&
        list.map((m) => (
          <button key={m.slot} className="wb-rowbtn" onClick={() => getSave(m.slot).then((d) => d && onLoad(d))}>
            <div className="wb-rowtop">
              <PixelIcon name="disk" size={18} />
              <span className="name">{m.slot === 'auto' ? 'Autosave' : 'Slot ' + m.slot}</span>
            </div>
            <div className="ss-slotnums">
              <span className="ss-chip"><PixelIcon name="clock" size={18} />{m.year}</span>
              <span className="ss-chip"><PixelIcon name="person" size={18} />{m.pop}</span>
              <span className="ss-chip"><PixelIcon name="banner" size={18} color="#b8452f" />{m.kingdoms}</span>
            </div>
            <span className="wb-hint">{new Date(m.savedAt).toLocaleString()}</span>
          </button>
        ))}
    </ScreenFrame>
  );
}

export function SettingsScreen({ settings, onChange, onBack }: { settings: Settings; onChange: (s: Settings) => void; onBack: () => void }) {
  return (
    <ScreenFrame title="Settings" onBack={onBack}>
      <div className="ss-card">
        <MenuSettings settings={settings} onChange={onChange} />
      </div>
    </ScreenFrame>
  );
}
