import { useEffect, useRef, useState } from 'react';
import { MAP_SIZES } from '../shared/constants';
import type { MapSizeName, TerrainStyle } from '../shared/constants';
import type { GenOptions, SaveData, SaveMeta } from '../shared/protocol';
import { parseSeed } from '../sim/rng';
import { generateWorld } from '../sim/worldgen';
import { terrainBaseColor } from '../render/art/terrain';
import { getSave, listSaves } from '../save/storage';
import { loadSettings, saveSettings } from '../save/settings';
import type { Settings } from '../save/settings';
import { Game } from './Game';
import type { StartConfig } from './Game';
import { SettingsPanel } from './Panels';
import { Page, Section, Seg } from './kit';

type Screen = 'title' | 'new' | 'saves' | 'settings' | 'game';

type LandChoice = 'less' | 'usual' | 'more';
type OreChoice = 'none' | 'usual' | 'rich';
type AnimalChoice = 'none' | 'usual' | 'many';
type StartChoice = 'generated' | 'empty ocean' | 'empty meadow';

const LAND_VALUE: Record<LandChoice, number> = { less: 0.7, usual: 1, more: 1.3 };
const ORE_VALUE: Record<OreChoice, number> = { none: 0, usual: 1, rich: 2 };
const ANIMAL_VALUE: Record<AnimalChoice, number> = { none: 0, usual: 1, many: 2 };
const START_VALUE: Record<StartChoice, 'none' | 'ocean' | 'grass'> = { generated: 'none', 'empty ocean': 'ocean', 'empty meadow': 'grass' };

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
  return (
    <div className="frame">
      <canvas ref={ref} className="preview" />
    </div>
  );
}

function Title({ go }: { go: (s: Screen) => void }) {
  return (
    <div className="page title">
      <div className="logo">
        <span>PIXEL</span>
        <span>WORLD</span>
      </div>
      <p className="tag">Be a god. Watch kingdoms rise, build castles and fall.</p>
      <div className="menu">
        <button className="px-btn big primary" onClick={() => go('new')}>New World</button>
        <button className="px-btn big" onClick={() => go('saves')}>Continue</button>
        <button className="px-btn big" onClick={() => go('settings')}>Settings</button>
      </div>
    </div>
  );
}

function NewWorld({ onStart, onBack }: { onStart: (c: StartConfig) => void; onBack: () => void }) {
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
    <Page
      title="New World"
      onBack={onBack}
      footer={
        <button className="px-btn big primary" onClick={() => onStart({ mode: 'new', seed, size: MAP_SIZES[size], style, options })}>
          Create world
        </button>
      }
    >
      <Preview seed={seed} style={style} size={96} options={options} />
      <Section title="Map">
        <label>Size</label>
        <Seg<MapSizeName> options={['small', 'medium', 'large']} value={size} onChange={setSize} />
        <label>Terrain</label>
        <Seg<TerrainStyle> options={['continents', 'islands', 'pangaea']} value={style} onChange={setStyle} />
        <label>Start from</label>
        <Seg<StartChoice> options={['generated', 'empty ocean', 'empty meadow']} value={startFrom} onChange={setStartFrom} />
        {blank && <p className="hint">An empty map is a blank page: use the Terrain tab to raise land, stamp islands and paint ores, then add people.</p>}
      </Section>
      <Section title="World options">
        <label>Land</label>
        <Seg<LandChoice> options={['less', 'usual', 'more']} value={land} onChange={setLand} />
        <label>Ores</label>
        <Seg<OreChoice> options={['none', 'usual', 'rich']} value={ores} onChange={setOres} />
        <label>Animals</label>
        <Seg<AnimalChoice> options={['none', 'usual', 'many']} value={animals} onChange={setAnimals} />
      </Section>
      <Section title="Seed">
        <div className="row">
          <input className="px-input" value={seedText} onChange={(e) => setSeedText(e.target.value)} />
          <button className="px-btn" onClick={() => setSeedText(String(Math.floor(Math.random() * 1e6)))}>Random</button>
        </div>
        <p className="hint">The same seed, size, terrain and options always make the same world.</p>
      </Section>
    </Page>
  );
}

function Saves({ onLoad, onBack }: { onLoad: (d: SaveData) => void; onBack: () => void }) {
  const [list, setList] = useState<SaveMeta[] | null>(null);
  useEffect(() => {
    listSaves().then(setList).catch(() => setList([]));
  }, []);
  return (
    <Page title="Saved worlds" onBack={onBack}>
      {list === null && <p className="empty">Loading...</p>}
      {list && list.length === 0 && <p className="empty">No saved worlds yet.</p>}
      {list &&
        list.map((m) => (
          <button key={m.slot} className="px-btn slot" onClick={() => getSave(m.slot).then((d) => d && onLoad(d))}>
            <b>{m.slot === 'auto' ? 'Autosave' : 'Slot ' + m.slot}</b>
            <span>Year {m.year} - {m.pop} people - {m.kingdoms} kingdoms</span>
            <span>{new Date(m.savedAt).toLocaleString()}</span>
          </button>
        ))}
    </Page>
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [start, setStart] = useState<StartConfig | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings());
  const update = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };
  if (screen === 'game' && start) {
    return <Game start={start} settings={settings} onExit={() => setScreen('title')} />;
  }
  if (screen === 'new') {
    return <NewWorld onBack={() => setScreen('title')} onStart={(c) => { setStart(c); setScreen('game'); }} />;
  }
  if (screen === 'saves') {
    return <Saves onBack={() => setScreen('title')} onLoad={(d) => { setStart({ mode: 'load', data: d }); setScreen('game'); }} />;
  }
  if (screen === 'settings') {
    return (
      <Page title="Settings" onBack={() => setScreen('title')}>
        <SettingsPanel settings={settings} onChange={update} />
      </Page>
    );
  }
  return <Title go={setScreen} />;
}
