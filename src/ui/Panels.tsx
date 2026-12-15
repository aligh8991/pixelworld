import { KIND_NAMES, KINGDOM_COLORS } from '../shared/constants';
import type { GameEvent, KingdomInfo } from '../shared/protocol';
import type { Settings, TimeMode } from '../save/settings';
import { setWindTuning } from '../render/windTuning';
import { unitIcon } from './icons';
import { Seg, Slider, Section } from './kit';

export function SettingsPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  // wind, water, day and quality changes reach the renderer straight away
  const change = (s: Settings): void => {
    setWindTuning(s);
    onChange(s);
  };
  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => change({ ...settings, [key]: value });
  return (
    <div className="stack">
      <Section title="Graphics">
        <Seg<Settings['quality']> options={['low', 'medium', 'high']} labels={['Low', 'Medium', 'High']} value={settings.quality} onChange={(v) => set('quality', v)} />
        <p className="hint">Applies at once. Low draws fewer flowers, reflections, sparkles and night glows, at a lower resolution, for a smoother game on weaker phones.</p>
        <label>Frame rate counter</label>
        <Seg<string> options={['off', 'on']} labels={['Off', 'On']} value={settings.showFps ? 'on' : 'off'} onChange={(v) => set('showFps', v === 'on')} />
      </Section>
      <Section title="Time of day">
        <Seg<TimeMode> options={['auto', 'day', 'night']} labels={['Auto', 'Day', 'Night']} value={settings.timeMode} onChange={(v) => set('timeMode', v)} />
        <Slider label="Day length" value={settings.dayMinutes} min={0} max={30} step={1} format={(v) => (v === 0 ? 'always day' : v + ' min')} onChange={(v) => set('dayMinutes', v)} hint="Real minutes for a whole day and night on auto. 0 keeps it daytime." />
      </Section>
      <Section title="Wind">
        <Slider label="Strength" value={settings.windStrength} min={0} max={2} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('windStrength', v)} />
        <Slider label="Speed" value={settings.windSpeed} min={0} max={3} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('windSpeed', v)} hint="Strength 0 keeps plants still, speed 0 freezes the gusts." />
        <button className="px-btn wide" onClick={() => change({ ...settings, windStrength: 1, windSpeed: 1 })}>Reset wind</button>
      </Section>
      <Section title="Water">
        <Slider label="Reflections" value={settings.reflectStrength} min={0} max={2} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('reflectStrength', v)} hint="Reflections of trees, docks and ships, and the sun and moon glitter. 0 turns them off." />
      </Section>
      <Section title="Game">
        <label>Autosave</label>
        <Seg<number> options={[0, 1, 3, 5]} labels={['Off', '1 min', '3 min', '5 min']} value={settings.autosave} onChange={(v) => set('autosave', v)} />
        <label>Sound</label>
        <Seg<string> options={['on', 'off']} labels={['On', 'Off']} value={settings.sound ? 'on' : 'off'} onChange={(v) => set('sound', v === 'on')} />
        <p className="hint">Sound effects arrive in a later milestone.</p>
      </Section>
    </div>
  );
}

export function KingdomList({ list, onJump }: { list: KingdomInfo[]; onJump: (x: number, y: number) => void }) {
  const rows = list.slice().sort((a, b) => Number(b.alive) - Number(a.alive) || b.pop - a.pop);
  if (rows.length === 0) return <p className="hint">No kingdoms yet. Spawn a few people of one race close together and they will found one.</p>;
  return (
    <div className="stack">
      {rows.map((k) => (
        <button key={k.id} className={'realm' + (k.alive ? '' : ' dead')} onClick={() => onJump(k.x, k.y)}>
          <div className="realm-head">
            <span className="chip" style={{ background: KINGDOM_COLORS[k.color % KINGDOM_COLORS.length] }} />
            <img src={unitIcon(k.race)} className="mini" alt="" />
            <b>{k.name}</b>
            <span className="pill">{k.alive ? 'Alive' : 'Fallen'}</span>
          </div>
          <div className="realm-stats">
            <span>Population <b>{k.pop}</b></span>
            <span>Wealth <b>{k.wealth}</b></span>
            <span>Popularity <b>{k.popularity}</b></span>
            <span>Castle <b>{k.stageDone}/{k.stage}</b></span>
          </div>
        </button>
      ))}
    </div>
  );
}

export function HistoryLog({ events, onJump }: { events: GameEvent[]; onJump: (x: number, y: number) => void }) {
  if (events.length === 0) return <p className="hint">Nothing has happened yet.</p>;
  return (
    <div className="stack">
      {events.slice().reverse().map((e, i) => (
        <button key={i} className="log-row" onClick={() => onJump(e.x, e.y)}>
          <span className="yr">Y{e.year}</span>
          <span>{e.text}</span>
        </button>
      ))}
    </div>
  );
}

export { KIND_NAMES };
