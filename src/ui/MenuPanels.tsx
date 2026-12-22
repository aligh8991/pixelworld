import type { CSSProperties, ReactNode } from 'react';
import type { GameEvent } from '../shared/protocol';
import type { Settings, TimeMode } from '../save/settings';
import { setWindTuning } from '../render/windTuning';
import { applyMotion } from './motion';

// The inside of the menu windows (history, settings and the pieces they are made of; the kingdoms are in KingdomsWindow.tsx), in the colours of the theme.
// They sit in the frame of wbWindow.tsx, so they use the same spaces: 8 pixels inside a group, 16 between groups, and controls 48 pixels high.
// The text sizes are those of type.ts (--fs-s for hints, --fs-m for everything else), and the edges are the bevel of theme.ts:
// what can be pressed (a row you tap, a switch, a choice) is raised, and the choice that is picked is pressed in.
export const MENU_CSS = `
.wb-sec{display:flex;flex-direction:column;gap:8px}
.wb-sec h3{margin:0;padding:8px 12px;background:var(--wb-wood);box-shadow:var(--bv-raised,none);color:var(--wb-title);font-size:var(--fs-m,16px)}
.wb-seg{display:flex;gap:4px}
.wb-segb{flex:1;min-width:0;height:48px;padding:0 4px;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none);color:var(--wb-ink);font-weight:bold;font-size:var(--fs-m,16px);font-family:inherit;cursor:pointer}
.wb-segb.on{background:var(--wb-accent);border-color:var(--wb-wood-dark);box-shadow:var(--bv-pressed,none);color:#fff}
.wb-hint{margin:0;font-size:var(--fs-s,12px);line-height:1.3;opacity:.75}
.wb-sltop{display:flex;justify-content:space-between;gap:8px;font-weight:bold}
.wb-range{width:100%;height:32px;margin:0;accent-color:var(--wb-accent)}
.wb-rowbtn{display:flex;flex-direction:column;gap:8px;width:100%;padding:8px;text-align:left;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none);color:var(--wb-ink);font:inherit;cursor:pointer}
.wb-rowbtn:active,.wb-log:active,.wb-toggle:active,.wb-segb:active{transform:translateY(2px);box-shadow:var(--bv-pressed,none)}
.wb-rowbtn.dead{opacity:.55}
.wb-rowtop{display:flex;align-items:center;gap:8px;font-weight:bold}
.wb-rowtop .name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-rownums{display:flex;flex-wrap:wrap;gap:8px 16px;color:var(--wb-num);font-weight:bold}
.wb-log{display:flex;gap:8px;width:100%;min-height:48px;padding:8px;align-items:center;text-align:left;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none);color:var(--wb-ink);font:inherit;cursor:pointer}
.wb-log .yr{flex:none;color:var(--wb-accent);font-weight:bold}
.wb-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:48px;padding:8px 12px;text-align:left;background:var(--wb-paper-dark);border:2px solid var(--wb-paper-line);box-shadow:var(--bv-raised,none);color:var(--wb-ink);font-weight:bold;font-size:var(--fs-m,16px);font-family:inherit;cursor:pointer}
.wb-toggle .on{color:var(--wb-ok)}
.wb-toggle .off{color:var(--wb-danger)}
.wb-btn.primary{background:var(--wb-ok);color:#fff}
.wb-group{display:flex;flex-direction:column;gap:8px}
`;

export function MSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="wb-sec">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function MSeg<T extends string | number>({ options, value, onChange, labels }: { options: T[]; value: T; onChange: (v: T) => void; labels?: string[] }) {
  return (
    <div className="wb-seg" role="group">
      {options.map((o, i) => (
        <button key={String(o)} className={'wb-segb' + (o === value ? ' on' : '')} onClick={() => onChange(o)}>
          {labels ? labels[i] : String(o)}
        </button>
      ))}
    </div>
  );
}

export function MSlider({ label, value, min, max, step, format, onChange, hint }: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="wb-group">
      <div className="wb-sltop">
        <span>{label}</span>
        <span style={{ color: 'var(--wb-num)' }}>{format ? format(value) : value}</span>
      </div>
      <input type="range" className="wb-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <p className="wb-hint">{hint}</p>}
    </div>
  );
}

export function MToggle({ label, on, onClick, hint }: { label: string; on: boolean; onClick: () => void; hint?: string }) {
  return (
    <div className="wb-group">
      <button className="wb-toggle" onClick={onClick}>
        <span>{label}</span>
        <span className={on ? 'on' : 'off'}>{on ? 'On' : 'Off'}</span>
      </button>
      {hint && <p className="wb-hint">{hint}</p>}
    </div>
  );
}

export function MenuSettings({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  // wind, water, day and quality changes reach the renderer straight away, and so does the motion of the interface
  const change = (s: Settings): void => {
    setWindTuning(s);
    applyMotion(s.uiMotion);
    onChange(s);
  };
  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => change({ ...settings, [key]: value });
  const musicOn = settings.music !== false;
  const percent = (v: number): string => Math.round(v * 100) + '%';
  return (
    <>
      <MSection title="Graphics">
        <MSeg<Settings['quality']> options={['low', 'medium', 'high']} labels={['Low', 'Medium', 'High']} value={settings.quality} onChange={(v) => set('quality', v)} />
        <p className="wb-hint">Applies at once. Low draws fewer flowers, reflections, sparkles and night glows, at a lower resolution, for a smoother game on weaker phones.</p>
        <MToggle label="Frame rate counter" on={settings.showFps} onClick={() => set('showFps', !settings.showFps)} />
        <MToggle label="Screen shaking" on={settings.screenShake} onClick={() => set('screenShake', !settings.screenShake)} hint="The screen shakes in an earthquake and when a meteor hits. Off keeps it still." />
        <MToggle label="Interface motion" on={settings.uiMotion} onClick={() => set('uiMotion', !settings.uiMotion)} hint="Windows open in a few steps, bars slide and a number flashes when it changes. Off keeps the interface still." />
      </MSection>
      <MSection title="Sound">
        <MToggle label="Sound effects" on={settings.sound} onClick={() => set('sound', !settings.sound)} hint="Fights, falling buildings, crowns, meteors, quakes and thunder, the news of the realms, and the wind, the rain, the birds by day and the crickets by night. Sound starts at your first touch." />
        <MToggle label="Music" on={musicOn} onClick={() => set('music', !musicOn)} hint="Five songs: two for the day, one for the night, one for the rain and one while there is a war. The song changes with the weather and the war, and the next one fades in as one ends." />
        <MSlider label="Master volume" value={settings.volume === undefined ? 0.7 : settings.volume} min={0} max={1} step={0.05} format={percent} onChange={(v) => set('volume', v)} hint="How loud everything is." />
        <MSlider label="Music volume" value={settings.musicVolume === undefined ? 0.8 : settings.musicVolume} min={0} max={1} step={0.05} format={percent} onChange={(v) => set('musicVolume', v)} />
        <MSlider label="Effects volume" value={settings.soundVolume === undefined ? 1 : settings.soundVolume} min={0} max={1} step={0.05} format={percent} onChange={(v) => set('soundVolume', v)} hint="The sound effects and the sounds of the world: wind, rain, birds and crickets." />
      </MSection>
      <MSection title="Time of day">
        <MSeg<TimeMode> options={['auto', 'day', 'night']} labels={['Auto', 'Day', 'Night']} value={settings.timeMode} onChange={(v) => set('timeMode', v)} />
        <MSlider label="Day length" value={settings.dayMinutes} min={0} max={30} step={1} format={(v) => (v === 0 ? 'always day' : v + ' min')} onChange={(v) => set('dayMinutes', v)} hint="Real minutes for a whole day and night on auto. 0 keeps it daytime." />
      </MSection>
      <MSection title="Wind">
        <MSlider label="Strength" value={settings.windStrength} min={0} max={2} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('windStrength', v)} />
        <MSlider label="Speed" value={settings.windSpeed} min={0} max={3} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('windSpeed', v)} hint="Strength 0 keeps plants still, speed 0 freezes the gusts. The strength also sets how loud the wind is." />
        <button className="wb-btn wide" onClick={() => change({ ...settings, windStrength: 1, windSpeed: 1 })}>Reset wind</button>
      </MSection>
      <MSection title="Water">
        <MSlider label="Reflections" value={settings.reflectStrength} min={0} max={2} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => set('reflectStrength', v)} hint="Reflections of trees, docks and ships, and the sun and moon glitter. 0 turns them off." />
      </MSection>
      <MSection title="Game">
        <MSeg<number> options={[0, 1, 3, 5]} labels={['Off', '1 min', '3 min', '5 min']} value={settings.autosave} onChange={(v) => set('autosave', v)} />
        <p className="wb-hint">Autosave: how often the game saves itself.</p>
      </MSection>
    </>
  );
}

export function HistoryList({ events, onJump }: { events: GameEvent[]; onJump: (x: number, y: number) => void }) {
  if (events.length === 0) return <p className="wb-hint">Nothing has happened yet.</p>;
  const wrap: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };
  return (
    <div style={wrap}>
      {events.slice().reverse().map((e, i) => (
        <button key={i} className="wb-log" onClick={() => onJump(e.x, e.y)}>
          <span className="yr">Y{e.year}</span>
          <span>{e.text}</span>
        </button>
      ))}
    </div>
  );
}
