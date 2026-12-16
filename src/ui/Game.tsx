import { useCallback, useEffect, useRef, useState } from 'react';
import { T, R, KIND_NAMES, TERRAIN_NAMES, TILE, KINGDOM_COLORS } from '../shared/constants';
import type { TerrainStyle } from '../shared/constants';
import type { Brush, EditOp, FromWorker, GameEvent, GenOptions, InspectInfo, Laws, SaveData, Stats } from '../shared/protocol';
import { GameRenderer } from '../render/GameRenderer';
import { setFireData } from '../render/weatherFx';
import { setWindTuning } from '../render/windTuning';
import { periodOf } from '../render/sky';
import { SimClient } from './SimClient';
import { putSave } from '../save/storage';
import { resolutionCap, saveSettings } from '../save/settings';
import type { Settings, TimeMode } from '../save/settings';
import { terrainIcon, treeIcon, unitIcon, smiteIcon, wreckIcon, handIcon, menuIcon, pauseIcon, playIcon, sunIcon, moonIcon, autoIcon } from './icons';
import { rainIcon, snowIcon, heatIcon, clearSkyIcon, lightningIcon, fireIcon, putOutIcon, meteorIcon, quakeIcon } from './weatherIcons';
import { magnetIcon, editIcon, lawsIcon, boulderIcon, clearResourceIcon, raiseIcon, smoothIcon, islandIcon } from './influenceIcons';
import { KingdomList, HistoryLog, SettingsPanel } from './Panels';
import { Section } from './kit';

export type StartConfig = { mode: 'new'; seed: number; size: number; style: TerrainStyle; options?: GenOptions } | { mode: 'load'; data: SaveData };

interface Tool {
  id: string;
  label: string;
  icon: string;
  brush: Brush | null;
}

type Cat = 'god' | 'terrain' | 'life' | 'weather' | 'disasters' | 'influence';

function buildTools(): Record<Cat, Tool[]> {
  const terrain: Tool[] = [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.FOREST, T.HILLS, T.MOUNTAIN, T.SNOW, T.SWAMP, T.LAVA, T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN].map((t) => ({
    id: 't' + t,
    label: TERRAIN_NAMES[t],
    icon: terrainIcon(t),
    brush: { kind: 'terrain', terrain: t } as Brush,
  }));
  terrain.push({ id: 'tree', label: 'Tree', icon: treeIcon(), brush: { kind: 'tree' } });
  // the map tools: raise or lower the ground a step, smooth out odd patches, stamp an island into the sea
  terrain.push({ id: 'm-raise', label: 'Raise', icon: raiseIcon(true), brush: { kind: 'map', op: 'raise' } });
  terrain.push({ id: 'm-lower', label: 'Lower', icon: raiseIcon(false), brush: { kind: 'map', op: 'lower' } });
  terrain.push({ id: 'm-smooth', label: 'Smooth', icon: smoothIcon(), brush: { kind: 'map', op: 'smooth' } });
  terrain.push({ id: 'm-island', label: 'Island', icon: islandIcon(), brush: { kind: 'map', op: 'island' } });
  // ores and stone are painted on the land like trees; the last tool clears whatever lies on the ground
  terrain.push({ id: 'r-rock', label: 'Stone', icon: boulderIcon('#8f8c9a', '#b4b1c0', '#615e6e'), brush: { kind: 'resource', res: R.ROCK } });
  terrain.push({ id: 'r-iron', label: 'Iron ore', icon: boulderIcon('#7a8aa8', '#aab8d0', '#4a5878'), brush: { kind: 'resource', res: R.IRON } });
  terrain.push({ id: 'r-copper', label: 'Copper ore', icon: boulderIcon('#d98a4a', '#f2b478', '#9a5a2a'), brush: { kind: 'resource', res: R.COPPER } });
  terrain.push({ id: 'r-gold', label: 'Gold ore', icon: boulderIcon('#ffd23a', '#fff4a8', '#c4901a'), brush: { kind: 'resource', res: R.GOLD } });
  terrain.push({ id: 'r-gems', label: 'Gems', icon: boulderIcon('#46d2ff', '#c9f4ff', '#1f8fc0'), brush: { kind: 'resource', res: R.GEMS } });
  terrain.push({ id: 'r-clear', label: 'Clear ground', icon: clearResourceIcon(), brush: { kind: 'resource', res: R.NONE } });
  const life: Tool[] = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ id: 'k' + k, label: KIND_NAMES[k], icon: unitIcon(k), brush: { kind: 'spawn', unit: k } as Brush }));
  life.push({ id: 'erase', label: 'Smite', icon: smiteIcon(), brush: { kind: 'erase' } });
  life.push({ id: 'wreck', label: 'Wreck', icon: wreckIcon(), brush: { kind: 'wreck' } });
  const weather: Tool[] = [
    { id: 'rain', label: 'Rain', icon: rainIcon(), brush: { kind: 'weather', what: 'rain' } },
    { id: 'snow', label: 'Snow', icon: snowIcon(), brush: { kind: 'weather', what: 'snow' } },
    { id: 'heat', label: 'Heat', icon: heatIcon(), brush: { kind: 'weather', what: 'heat' } },
    { id: 'clear', label: 'Clear sky', icon: clearSkyIcon(), brush: { kind: 'weather', what: 'clear' } },
  ];
  const disasters: Tool[] = [
    { id: 'lightning', label: 'Lightning', icon: lightningIcon(), brush: { kind: 'disaster', what: 'lightning' } },
    { id: 'meteor', label: 'Meteor', icon: meteorIcon(), brush: { kind: 'disaster', what: 'meteor' } },
    { id: 'quake', label: 'Earthquake', icon: quakeIcon(), brush: { kind: 'disaster', what: 'quake' } },
    { id: 'fire', label: 'Fire', icon: fireIcon(), brush: { kind: 'disaster', what: 'fire' } },
    { id: 'putout', label: 'Put out', icon: putOutIcon(), brush: { kind: 'disaster', what: 'extinguish' } },
  ];
  // the Edit tool has no brush: tapping with it opens the inspect window, which has the edit buttons; Laws opens the laws menu
  const influence: Tool[] = [
    { id: 'magnet', label: 'Magnet', icon: magnetIcon(), brush: { kind: 'magnet', phase: 'grab' } },
    { id: 'edit', label: 'Edit', icon: editIcon(), brush: null },
    { id: 'laws', label: 'Laws', icon: lawsIcon(), brush: null },
  ];
  return { god: [{ id: 'inspect', label: 'Inspect', icon: handIcon(), brush: null }], terrain, life, weather, disasters, influence };
}

// the world laws, with the words the player sees
const LAW_LIST: { key: keyof Laws; label: string; hint: string }[] = [
  { key: 'fire', label: 'Fire spreads', hint: 'When off, nothing catches fire and burning stops.' },
  { key: 'weather', label: 'Weather changes the land', hint: 'When off, rain, snow and heat do not change the ground, the trees or the farms.' },
  { key: 'harm', label: 'Disasters hurt people', hint: 'When off, lightning, fire, meteors and earthquakes leave people and animals unharmed.' },
  { key: 'rulers', label: 'Rulers and taxes matter', hint: 'When off, a ruler\'s trait and the tax level change nothing, and kingdoms play as they did before rulers existed.' },
  { key: 'politics', label: 'Diplomacy and rebellions', hint: 'When off, kingdoms do not form alliances, nurse rivalries or rebel on their own. Your war, peace, alliance and rebellion buttons still work.' },
  { key: 'culture', label: 'Faith, culture and knowledge', hint: 'When off, a kingdom\'s culture gives no bonus, faith does not change how kingdoms feel about each other, and kingdoms gather no knowledge. Names, clans, families and faiths still show.' },
];
const LAW_KEYS: (keyof Laws)[] = ['fire', 'weather', 'harm', 'rulers', 'politics', 'culture'];
const LAWS_KEY = 'pixelworld.laws';

function loadLaws(): Laws {
  const laws: Laws = { fire: true, weather: true, harm: true, rulers: true, politics: true, culture: true };
  try {
    const raw = window.localStorage.getItem(LAWS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      for (const k of LAW_KEYS) if (typeof p[k] === 'boolean') laws[k] = p[k];
    }
  } catch (err) {
    // an unreadable choice means the defaults
  }
  return laws;
}

// the game speeds you can step through; pause is its own button
const RUN_SPEEDS = [1, 2, 5, 10];
const BRUSH_SIZES = [1, 2, 4];
const BRUSH_DOT = [8, 16, 28];
const BRUSH_NAME = ['Small', 'Medium', 'Large'];
const TOAST_KINDS = ['found', 'fall', 'starve', 'stage', 'predator', 'war', 'peace', 'rebel', 'alliance', 'info', 'discovery'];
const CAT_LABEL: Record<Cat, string> = { god: 'God', terrain: 'Terrain', life: 'Life', weather: 'Weather', disasters: 'Disasters', influence: 'Influence' };
const CATS: Cat[] = ['god', 'terrain', 'life', 'weather', 'disasters', 'influence'];
// the realms list has its own button on the dock, so it is not one of the menu's tabs
const MENU_TABS = ['main', 'history', 'save', 'laws', 'settings'];
const MENU_LABEL: Record<string, string> = { main: 'Menu', kingdoms: 'Realms', history: 'History', save: 'Save', laws: 'Laws', settings: 'Settings' };
const TIME_NEXT: Record<TimeMode, TimeMode> = { auto: 'day', day: 'night', night: 'auto' };
const TIME_NAME: Record<TimeMode, string> = { auto: 'Auto', day: 'Always day', night: 'Always night' };

interface Toast {
  id: number;
  text: string;
  x: number;
  y: number;
}

export function Game({ start, settings, onExit }: { start: StartConfig; settings: Settings; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const labelBox = useRef<HTMLDivElement>(null);
  const rend = useRef<GameRenderer | null>(null);
  const sim = useRef<SimClient | null>(null);
  const statsRef = useRef<Stats | null>(null);
  const quitAfterSave = useRef(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const [tools] = useState(buildTools);
  const [cat, setCat] = useState<Cat>('god');
  const [toolId, setToolId] = useState('inspect');
  const [size, setSize] = useState(1);
  const [runIdx, setRunIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [year, setYear] = useState(0);
  const [period, setPeriod] = useState('');
  const [fps, setFps] = useState(0);
  const [hudNote, setHudNote] = useState('');
  const [log, setLog] = useState<GameEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [info, setInfo] = useState<InspectInfo | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const [localSettings, setLocalSettings] = useState(settings);
  const [laws, setLaws] = useState<Laws>(loadLaws);

  const toolRef = useRef<Tool>(tools.god[0]);
  const sizeRef = useRef(1);
  const lawsRef = useRef(laws);
  lawsRef.current = laws;
  const toastId = useRef(1);
  const hudTimer = useRef(0);
  const pendingSlot = useRef<string>('auto');

  const post = useCallback((m: Parameters<SimClient['post']>[0]) => sim.current?.post(m), []);

  useEffect(() => {
    toolRef.current = Object.values(tools).flat().find((t) => t.id === toolId) as Tool;
    sizeRef.current = BRUSH_SIZES[size];
    const r = rend.current;
    if (r) {
      r.mode = toolRef.current.brush ? 'brush' : 'pan';
      r.setBrush(sizeRef.current);
    }
  }, [toolId, size, tools, ready]);

  useEffect(() => {
    let dead = false;
    const r = new GameRenderer({
      onTap: (x, y) => {
        post({ type: 'inspect', x, y, req: 1 });
      },
      onStroke: (x, y, first) => {
        const b = toolRef.current.brush;
        if (!b) return;
        // the magnet picks up on the first touch of a stroke and carries after that
        const brush: Brush = b.kind === 'magnet' ? { kind: 'magnet', phase: first ? 'grab' : 'move' } : b;
        post({ type: 'apply', brush, x, y, radius: sizeRef.current });
      },
      onStrokeEnd: () => {
        if (toolRef.current.brush && toolRef.current.brush.kind === 'magnet') post({ type: 'apply', brush: { kind: 'magnet', phase: 'drop' }, x: 0, y: 0, radius: sizeRef.current });
      },
    });
    const handle = (m: FromWorker) => {
      if (m.type === 'ready') {
        r.setTiles(m.tiles, m.kmeta);
        post({ type: 'speed', value: 1 });
        post({ type: 'laws', laws: lawsRef.current });
        setReady(true);
      } else if (m.type === 'frame') {
        r.applyPatches(m.patches, m.kmeta);
        r.applyFrame(m.units);
        r.setClouds(m.clouds);
        setFireData(m.fires, m.bolts, m.effects);
        setYear(m.year);
        if (m.stats) {
          statsRef.current = m.stats;
          setStats(m.stats);
        }
        if (m.events.length > 0) {
          setLog((l) => l.concat(m.events).slice(-400));
          const fresh = m.events.filter((e) => TOAST_KINDS.indexOf(e.kind) >= 0).slice(0, 3);
          if (fresh.length > 0) {
            const add = fresh.map((e) => ({ id: toastId.current++, text: e.text, x: e.x, y: e.y }));
            setToasts((t) => t.concat(add).slice(-3));
            for (const a of add) setTimeout(() => setToasts((t) => t.filter((q) => q.id !== a.id)), 7000);
          }
        }
      } else if (m.type === 'inspect') {
        setInfo(m.info);
      } else if (m.type === 'saved') {
        // leave the game only after the save is really stored; if the browser refuses it, stay and say so
        putSave(m.slot, m.meta, m.data).then(
          () => {
            setNote('Saved to ' + (m.slot === 'auto' ? 'autosave' : 'slot ' + m.slot));
            if (quitAfterSave.current) exitRef.current();
          },
          () => {
            quitAfterSave.current = false;
            setNote('Could not save: the browser refused to store it. The game is still open.');
          },
        );
      }
    };
    const client = new SimClient(handle);
    sim.current = client;
    rend.current = r;
    r.init(host.current as HTMLElement, resolutionCap(settings.quality)).then(() => {
      if (dead) return;
      if (start.mode === 'new') client.post({ type: 'init', seed: start.seed, size: start.size, style: start.style, options: start.options });
      else client.post({ type: 'load', data: start.data });
    });
    return () => {
      dead = true;
      client.destroy();
      r.destroy();
      setFireData(new Int32Array(0), new Float32Array(0), new Float32Array(0));
      sim.current = null;
      rend.current = null;
    };
  }, []);

  // the time of day on the top bar follows the sky on the map
  useEffect(() => {
    const id = setInterval(() => {
      const r = rend.current;
      if (r) setPeriod(periodOf(r.getDay()));
    }, 800);
    return () => clearInterval(id);
  }, []);

  // the frame rate counter, only while it is switched on
  useEffect(() => {
    if (!localSettings.showFps) return;
    const id = setInterval(() => {
      const r = rend.current;
      if (r) setFps(Math.round(r.getFps()));
    }, 500);
    return () => clearInterval(id);
  }, [localSettings.showFps]);

  // kingdom name labels: shown on the far map, fading out as you zoom in
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const els = new Map<number, HTMLDivElement>();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const r = rend.current;
      const box = labelBox.current;
      const st = statsRef.current;
      if (!r || !box || !st) return;
      const a = r.tileAt(0, 0);
      const b = r.tileAt(100, 100);
      const perTile = 100 / (b[0] - a[0]);
      const zoom = perTile / TILE;
      const alpha = Math.max(0, Math.min(1, (0.95 - zoom) / 0.35));
      const seen = new Set<number>();
      if (alpha > 0) {
        for (const k of st.list) {
          if (!k.alive) continue;
          seen.add(k.id);
          let el = els.get(k.id);
          if (!el) {
            el = document.createElement('div');
            el.style.cssText = 'position:absolute;left:0;top:0;padding:2px 6px;border:2px solid #fff;background:rgba(42,31,45,.8);color:#fff;font:bold 11px "Courier New",monospace;white-space:nowrap;pointer-events:none';
            box.appendChild(el);
            els.set(k.id, el);
          }
          el.textContent = k.name + ' ' + k.pop;
          el.style.borderColor = KINGDOM_COLORS[k.color % KINGDOM_COLORS.length];
          el.style.opacity = String(alpha);
          el.style.transform = 'translate(' + (k.x + 0.5 - a[0]) * perTile + 'px,' + (k.y + 0.5 - a[1]) * perTile + 'px) translate(-50%,-50%)';
        }
      }
      els.forEach((el, id) => {
        if (!seen.has(id)) {
          el.remove();
          els.delete(id);
        }
      });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      els.forEach((el) => el.remove());
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || settings.autosave <= 0) return;
    const id = setInterval(() => post({ type: 'save', slot: 'auto' }), settings.autosave * 60000);
    const vis = () => {
      if (document.visibilityState === 'hidden') post({ type: 'save', slot: 'auto' });
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ready, settings.autosave, post]);

  const jump = (x: number, y: number) => {
    rend.current?.centerOn(x, y, 3);
    closeMenu();
  };
  const closeMenu = () => {
    setMenu(null);
    setConfirmQuit(false);
  };
  const sendSpeed = (isPaused: boolean, idx: number) => post({ type: 'speed', value: isPaused ? 0 : RUN_SPEEDS[idx] });
  const togglePause = () => {
    const p = !paused;
    setPaused(p);
    sendSpeed(p, runIdx);
  };
  const cycleSpeed = () => {
    const i = (runIdx + 1) % RUN_SPEEDS.length;
    setRunIdx(i);
    setPaused(false);
    sendSpeed(false, i);
  };
  // settings from the menu and from the time button share one path: remember them and tell the renderer
  const applySettings = (s: Settings) => {
    setLocalSettings(s);
    saveSettings(s);
    setWindTuning(s);
  };
  const cycleTime = () => {
    const next = TIME_NEXT[localSettings.timeMode];
    applySettings({ ...localSettings, timeMode: next });
    setHudNote('Time: ' + TIME_NAME[next]);
    window.clearTimeout(hudTimer.current);
    hudTimer.current = window.setTimeout(() => setHudNote(''), 2200);
  };
  // a law is remembered in this browser and applies to every world you open
  const toggleLaw = (key: keyof Laws) => {
    const next = { ...laws, [key]: !laws[key] };
    setLaws(next);
    try {
      window.localStorage.setItem(LAWS_KEY, JSON.stringify(next));
    } catch (err) {
      // the choice still holds for this game
    }
    post({ type: 'laws', laws: next });
  };
  const pick = (c: Cat, id: string) => {
    if (id === 'laws') {
      setMenu('laws');
      return;
    }
    setCat(c);
    setToolId(id);
    if (c === 'god') setInfo(null);
  };
  // the buttons of the inspect window: they change the person or the kingdom that was inspected, then show it again
  const edit = (op: EditOp, name?: string) => {
    if (!info) return;
    post({ type: 'edit', op, unit: info.unit, kingdom: info.kingdom, name });
    const at = info;
    window.setTimeout(() => post({ type: 'inspect', x: at.x, y: at.y, req: 1 }), 150);
  };
  const rename = () => {
    if (!info) return;
    const current = stats ? stats.list.filter((k) => k.id === info.kingdom).map((k) => k.name)[0] || '' : '';
    const next = window.prompt('New name for this realm', current);
    if (next) edit('rename', next);
  };
  const saveAndQuit = () => {
    if (!ready) {
      onExit();
      return;
    }
    quitAfterSave.current = true;
    setNote('Saving...');
    post({ type: 'save', slot: 'auto' });
  };
  const list = tools[cat];
  const timeIcon = localSettings.timeMode === 'day' ? sunIcon() : localSettings.timeMode === 'night' ? moonIcon() : autoIcon();
  // only people have a lifespan to edit; the inspect window shows it as a line
  const hasLifespan = !!info && info.unit >= 0 && info.lines.some((l) => l.indexOf('Lifespan') === 0);

  return (
    <div className="game">
      <div ref={host} className="map-host" />
      <div ref={labelBox} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 1 }} />

      <div className="hud px-panel">
        <button className="px-btn sq" aria-label="Menu" onClick={() => setMenu(menu ? null : 'main')}>
          <img className="ico" src={menuIcon()} alt="" />
        </button>
        <div className="hud-info">
          <div className="hud-year">
            Year {year}
            {period && <span className="period">{period}</span>}
          </div>
          <div className="hud-sub">{hudNote || (stats ? stats.persons + ' people, ' + stats.kingdoms + ' realms' : '...')}</div>
        </div>
        <button className={'px-btn sq' + (paused ? ' on' : '')} aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}>
          <img className="ico" src={paused ? playIcon() : pauseIcon()} alt="" />
        </button>
        <button className="px-btn sq" aria-label="Game speed" onClick={cycleSpeed}>
          {RUN_SPEEDS[runIdx]}x
        </button>
        <button className="px-btn sq" aria-label="Time of day" onClick={cycleTime}>
          <img className="ico" src={timeIcon} alt="" />
        </button>
      </div>

      {localSettings.showFps && (
        <div className="px-panel" style={{ position: 'absolute', right: 8, top: 'calc(env(safe-area-inset-top, 0px) + 80px)', padding: '2px 8px', fontSize: 11, zIndex: 6, pointerEvents: 'none' }}>
          {fps} fps
        </div>
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <button key={t.id} className="toast px-panel" onClick={() => jump(t.x, t.y)}>{t.text}</button>
        ))}
      </div>

      {info && (
        <div className="inspect px-panel">
          <button className="px-btn sq close" aria-label="Close" onClick={() => setInfo(null)}>x</button>
          <b>{info.title}</b>
          {info.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
          {info.unit >= 0 && (
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              <button className="px-btn" onClick={() => edit('heal')}>Heal</button>
              <button className="px-btn" onClick={() => edit('feed')}>Feed</button>
              <button className="px-btn" onClick={() => edit('older')}>+10 years</button>
              <button className="px-btn" onClick={() => edit('younger')}>-10 years</button>
              {hasLifespan && <button className="px-btn" onClick={() => edit('longer')}>Longer life</button>}
              {hasLifespan && <button className="px-btn" onClick={() => edit('shorter')}>Shorter life</button>}
              <button className="px-btn danger" onClick={() => edit('smite')}>Smite</button>
            </div>
          )}
          {info.kingdom >= 0 && (
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              <button className="px-btn" onClick={rename}>Rename realm</button>
              <button className="px-btn" onClick={() => edit('gift')}>Gift supplies</button>
              <button className="px-btn" onClick={() => edit('teach')}>Teach</button>
              <button className="px-btn" onClick={() => edit('tax')}>Change taxes</button>
            </div>
          )}
          {info.kingdom >= 0 && info.unit < 0 && (
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              <button className="px-btn danger" onClick={() => edit('war')}>Make war</button>
              <button className="px-btn" onClick={() => edit('peace')}>Make peace</button>
              <button className="px-btn" onClick={() => edit('ally')}>Ally</button>
              <button className="px-btn" onClick={() => edit('unally')}>End alliances</button>
              <button className="px-btn danger" onClick={() => edit('rebel')}>Rebellion</button>
            </div>
          )}
        </div>
      )}

      {menu && (
        <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) closeMenu(); }}>
          <div className="sheet px-panel">
            <div className="sheet-head">
              <h2 className="sheet-title">{MENU_LABEL[menu]}</h2>
              <button className="px-btn sq" aria-label="Close" onClick={closeMenu}>x</button>
            </div>
            {menu !== 'kingdoms' && (
              <div className="seg" role="group">
                {MENU_TABS.map((m) => (
                  <button key={m} className={'px-btn' + (menu === m ? ' on' : '')} onClick={() => { setMenu(m); setConfirmQuit(false); }}>{MENU_LABEL[m]}</button>
                ))}
              </div>
            )}
            <div className="sheet-body">
              {menu === 'main' && (
                <Section title="Game">
                  <button className="px-btn big primary wide" onClick={closeMenu}>Resume</button>
                  <button className="px-btn big wide" onClick={saveAndQuit}>Save and quit</button>
                  {!confirmQuit && <button className="px-btn big danger wide" onClick={() => setConfirmQuit(true)}>Quit without saving</button>}
                  {confirmQuit && (
                    <div className="stack">
                      <p className="hint">Everything since your last save is lost. Quit anyway?</p>
                      <div className="row">
                        <button className="px-btn big" style={{ flex: 1 }} onClick={() => setConfirmQuit(false)}>Stay</button>
                        <button className="px-btn big danger" style={{ flex: 1 }} onClick={onExit}>Quit</button>
                      </div>
                    </div>
                  )}
                  {note && <p className="hint">{note}</p>}
                </Section>
              )}
              {menu === 'kingdoms' && <KingdomList list={stats ? stats.list : []} onJump={jump} />}
              {menu === 'history' && <HistoryLog events={log} onJump={jump} />}
              {menu === 'save' && (
                <Section title="Save your world">
                  {['1', '2', '3'].map((s) => (
                    <button key={s} className="px-btn big wide" onClick={() => { pendingSlot.current = s; post({ type: 'save', slot: s }); }}>Save to slot {s}</button>
                  ))}
                  {note && <p className="hint">{note}</p>}
                </Section>
              )}
              {menu === 'laws' && (
                <Section title="World laws">
                  {LAW_LIST.map((l) => (
                    <div key={l.key} className="stack">
                      <button className={'px-btn big wide' + (laws[l.key] ? ' on' : '')} onClick={() => toggleLaw(l.key)}>
                        {l.label}: {laws[l.key] ? 'On' : 'Off'}
                      </button>
                      <p className="hint">{l.hint}</p>
                    </div>
                  ))}
                  <p className="hint">Your choices are remembered in this browser and apply to every world you open.</p>
                </Section>
              )}
              {menu === 'settings' && <SettingsPanel settings={localSettings} onChange={applySettings} />}
            </div>
          </div>
        </div>
      )}

      <div className="dock px-panel">
        <div className="tabs-row">
          {CATS.map((c) => (
            <button key={c} className={'px-btn' + (cat === c ? ' on' : '')} onClick={() => pick(c, tools[c][0].id)}>{CAT_LABEL[c]}</button>
          ))}
          <button className="px-btn" onClick={() => setMenu('kingdoms')}>Realms</button>
        </div>
        <div className="tools">
          {cat !== 'god' && cat !== 'influence' && (
            <button className="px-btn tool" aria-label={'Brush size: ' + BRUSH_NAME[size]} onClick={() => setSize((size + 1) % BRUSH_SIZES.length)}>
              <span className="brush-dot">
                <i style={{ width: BRUSH_DOT[size], height: BRUSH_DOT[size] }} />
              </span>
              <span>{BRUSH_NAME[size]}</span>
            </button>
          )}
          {cat === 'influence' && toolId === 'magnet' && (
            <button className="px-btn tool" aria-label={'Magnet reach: ' + BRUSH_NAME[size]} onClick={() => setSize((size + 1) % BRUSH_SIZES.length)}>
              <span className="brush-dot">
                <i style={{ width: BRUSH_DOT[size], height: BRUSH_DOT[size] }} />
              </span>
              <span>{BRUSH_NAME[size]}</span>
            </button>
          )}
          {list.map((t) => (
            <button key={t.id} className={'px-btn tool' + (toolId === t.id ? ' on' : '')} onClick={() => pick(cat, t.id)}>
              <img src={t.icon} alt="" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>
      {!ready && <div className="loading">Shaping the world...</div>}
    </div>
  );
}
