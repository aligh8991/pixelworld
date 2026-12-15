import { KIND_NAMES, KINGDOM_COLORS } from '../shared/constants';
import type { GameEvent, KingdomInfo } from '../shared/protocol';
import type { Settings } from '../save/settings';
import { setWindTuning } from '../render/windTuning';
import { unitIcon } from './icons';

export function SettingsPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  // wind, water and day changes reach the renderer straight away
  const change = (s: Settings): void => {
    setWindTuning(s.windStrength, s.windSpeed, s.reflectStrength, s.dayMinutes);
    onChange(s);
  };
  return (
    <div className="panel-body">
      <label>Graphics quality</label>
      <div className="seg">
        {(['low', 'medium', 'high'] as const).map((q) => (
          <button key={q} className={'px-btn' + (settings.quality === q ? ' on' : '')} onClick={() => change({ ...settings, quality: q })}>{q}</button>
        ))}
      </div>
      <p className="hint">Applies the next time a world starts.</p>
      <label>Wind strength: {settings.windStrength.toFixed(1)}</label>
      <input type="range" min={0} max={2} step={0.1} value={settings.windStrength} style={{ width: '100%' }} onChange={(e) => change({ ...settings, windStrength: Number(e.target.value) })} />
      <label>Wind speed: {settings.windSpeed.toFixed(1)}</label>
      <input type="range" min={0} max={3} step={0.1} value={settings.windSpeed} style={{ width: '100%' }} onChange={(e) => change({ ...settings, windSpeed: Number(e.target.value) })} />
      <div className="seg">
        <button className="px-btn" onClick={() => change({ ...settings, windStrength: 1, windSpeed: 1 })}>reset wind</button>
      </div>
      <p className="hint">Applies at once. Strength 0 keeps the plants still, speed 0 freezes the gusts.</p>
      <label>Water reflections: {settings.reflectStrength.toFixed(1)}</label>
      <input type="range" min={0} max={2} step={0.1} value={settings.reflectStrength} style={{ width: '100%' }} onChange={(e) => change({ ...settings, reflectStrength: Number(e.target.value) })} />
      <p className="hint">Reflections of trees, docks and ships, and the sun and moon glitter. 0 turns them off.</p>
      <label>Day length: {settings.dayMinutes === 0 ? 'always day' : settings.dayMinutes + ' min'}</label>
      <input type="range" min={0} max={30} step={1} value={settings.dayMinutes} style={{ width: '100%' }} onChange={(e) => change({ ...settings, dayMinutes: Number(e.target.value) })} />
      <p className="hint">How many real minutes a day and a night last. 0 keeps it daytime for ever.</p>
      <label>Autosave</label>
      <div className="seg">
        {[0, 1, 3, 5].map((m) => (
          <button key={m} className={'px-btn' + (settings.autosave === m ? ' on' : '')} onClick={() => change({ ...settings, autosave: m })}>{m === 0 ? 'off' : m + ' min'}</button>
        ))}
      </div>
      <label>Sound</label>
      <div className="seg">
        <button className={'px-btn' + (settings.sound ? ' on' : '')} onClick={() => change({ ...settings, sound: !settings.sound })}>{settings.sound ? 'on' : 'off'}</button>
      </div>
      <p className="hint">Sound effects arrive in a later milestone.</p>
    </div>
  );
}

export function KingdomList({ list, onJump }: { list: KingdomInfo[]; onJump: (x: number, y: number) => void }) {
  const rows = list.slice().sort((a, b) => Number(b.alive) - Number(a.alive) || b.pop - a.pop);
  if (rows.length === 0) return <p className="hint">No kingdoms yet. Spawn a few people of one race close together and they will found one.</p>;
  return (
    <div className="panel-body">
      {rows.map((k) => (
        <button key={k.id} className={'px-btn row-k' + (k.alive ? '' : ' dead')} onClick={() => onJump(k.x, k.y)}>
          <span className="chip" style={{ background: KINGDOM_COLORS[k.color % KINGDOM_COLORS.length] }} />
          <img src={unitIcon(k.race)} className="mini" alt="" />
          <b>{k.name}</b>
          <span>{k.alive ? 'Pop ' + k.pop : 'Fallen'}</span>
          <span>Wealth {k.wealth}</span>
          <span>Popularity {k.popularity}</span>
          <span>Castle {k.stageDone}/{k.stage}</span>
          <span>War: none</span>
        </button>
      ))}
    </div>
  );
}

export function HistoryLog({ events, onJump }: { events: GameEvent[]; onJump: (x: number, y: number) => void }) {
  if (events.length === 0) return <p className="hint">Nothing has happened yet.</p>;
  return (
    <div className="panel-body">
      {events.slice().reverse().map((e, i) => (
        <button key={i} className="px-btn row-e" onClick={() => onJump(e.x, e.y)}>
          <span className="yr">Y{e.year}</span>
          <span>{e.text}</span>
        </button>
      ))}
    </div>
  );
}

export { KIND_NAMES };
